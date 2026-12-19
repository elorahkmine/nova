import * as THREE from 'three';
import { Settings, PROFILES, VERSION } from './core/Settings.js';
import { EventBus } from './core/EventBus.js';
import { Loop } from './core/Loop.js';
import { SaveManager } from './save/SaveManager.js';
import { Renderer } from './render/Renderer.js';
import { World } from './world/World.js';
import { Sky } from './world/Sky.js';
import { Weather } from './world/Weather.js';
import { Character } from './character/Character.js';
import { HumanAssets, makeCharacter } from './character/Human.js';
import { normalizeLook } from './character/Wardrobe.js';
import { WardrobeUI } from './ui/WardrobeUI.js';
import { PlayerController } from './player/PlayerController.js';
import { CameraRig } from './camera/CameraRig.js';
import { InputManager } from './input/InputManager.js';
import { InteractionManager } from './interaction/InteractionManager.js';
import { NpcManager } from './npc/NpcManager.js';
import { Vehicle, setVehicleGlow } from './vehicle/Vehicle.js';
import { setAnisotropy } from './world/Textures.js';
import { AudioManager } from './audio/AudioManager.js';
import { UIManager } from './ui/UIManager.js';

// Assemblage des modules. Aucun module ne dépend de main.js : ils communiquent par leurs
// interfaces publiques et par le bus d'événements.
const SLOT_KEY = 'nova.slot';
let SLOT = 'slot-1';
try { SLOT = localStorage.getItem(SLOT_KEY) || 'slot-1'; } catch { /* stockage indisponible */ }
const START_CLOCK = 21 * 60;           // minutes de jeu au premier lancement
const CLOCK_RATE = 0.5;                // minutes de jeu par seconde (une journée = 48 min réelles)

async function boot() {
  const settings = new Settings();
  const bus = new EventBus();
  const ui = new UIManager(settings, bus);
  const profileName = settings.resolvedProfile();
  const profile = settings.effective();                           // profil + réglages indépendants (ombres, textures)
  setAnisotropy(profile.aniso); HumanAssets.aniso = profile.aniso;

  ui.progress(0.05, 'Moteur de rendu');
  const gfx = new Renderer(document.getElementById('view'), profile);
  const world = new World(gfx.scene, profile);
  await world.build((v, t) => ui.progress(0.1 + v * 0.7, t));
  ui.progress(0.82, 'Ciel');
  const sky = new Sky(gfx, world, profile);
  const weather = new Weather(gfx.scene, profile);
  ui.progress(0.8, 'Personnages');
  await HumanAssets.load(profile).catch((e) => console.warn('[Human] ressources indisponibles, modèle simple utilisé', e));
  let character = makeCharacter(gfx.scene, undefined, { shadows: profile.shadows });
  const player = new PlayerController(world, character);
  const rig = new CameraRig(gfx.camera, settings);
  const input = new InputManager();
  const interactions = new InteractionManager(world);
  const audio = new AudioManager(settings);
  ui.progress(0.88, 'Habitants');
  const npcs = new NpcManager(gfx.scene, world, profile);
  // véhicules : un utilisable près de la place, d'autres garés dans le quartier
  const car = new Vehicle(gfx.scene, world, { x: 20.2, z: 9, yaw: 0, drivable: true, shadows: profile.shadows });
  for (const [x, z, yaw, color, glowColor] of [[-20.2, -8, Math.PI, 0x8a3050, 0x3af0ff], [27.8, -52, 0, 0x30324a, 0xffb020],
    [-52, 20.2, Math.PI / 2, 0xd0d4e0, 0xff2bd6], [44, -27.8, -Math.PI / 2, 0x2a6a50, 0x7cff4f], [-27.8, 56, Math.PI, 0x6a4a9a, 0x3af0ff]])
    new Vehicle(gfx.scene, world, { x, z, yaw, color, glowColor, shadows: profile.shadows });

  input.onCamToggle = () => { rig.toggle(); document.getElementById('btn-cam').classList.toggle('on', rig.firstPerson); };
  input.onZoom = (d) => { rig.zoom(d); settings.save(); };
  world.onDoor = () => audio.door();
  // miroir : le corps reste visible dans le reflet, même en vue à la première personne
  world.reflectShow = () => { const m = character.model; if (!m) return null; const v = m.visible; m.visible = true; return [m, v]; };
  world.reflectHide = (s) => { if (s) s[0].visible = s[1]; };
  // confort visuel : halo, exposition, reflets et éclat des néons se règlent à chaud
  const applyFx = () => { gfx.bloomK = settings.bloom; gfx.glowK = settings.glow; gfx.exposureK = settings.exposure; gfx.reflK = settings.reflections; world.setGlow(settings.glow); setVehicleGlow(settings.glow); sky.refresh(); };
  applyFx(); bus.on('settings:fx', applyFx);
  const indoors = (p) => world.bar.inside(p) || world.home.inside(p) || (world.venues || []).some((v) => v.inside(p));

  // --- état de jeu ---
  let clock = START_CLOCK;
  let driving = null;                   // véhicule conduit, ou null
  const driveTarget = { pos: car.pos, eye: 1.12, camScale: 1.9, character: { setFirstPerson() {} } };
  const tmp = new THREE.Vector3();

  const enterVehicle = (v) => {
    driving = v; v.enter(); player.seat = null; player.crouch = false; rig.yaw = v.yaw; rig.pitch = 0.22;
    driveTarget.pos = v.pos; audio.carDoor(); ui.hint('Joystick : accélérer / tourner · Sortir : bouton d\'action', 5000);
  };
  const exitVehicle = () => {
    const out = driving.exit(); player.teleport(out, driving.yaw); driving = null; audio.carDoor(); ui.speed(null);
  };

  // --- sauvegarde locale du personnage (compatible avec les sauvegardes 0.1.0) ---
  ui.progress(0.95, 'Sauvegarde');
  const saves = new SaveManager();
  await saves.init();
  const rec = await saves.load(SLOT).catch(() => null);
  if (rec?.position) {
    player.teleport(rec.position, rec.yaw || 0);
    if (world.blocked(player.pos)) player.teleport(world.spawn);      // le quartier a changé : retour au point de départ
    rig.yaw = rec.camYaw ?? rec.yaw ?? 0;
    if (rec.cameraMode === 'first') { rig.mode = 'first'; document.getElementById('btn-cam').classList.add('on'); }
    if (typeof rec.clock === 'number') clock = rec.clock;
    if (rec.vehicle) { car.pos.set(rec.vehicle.x, 0, rec.vehicle.z); car.yaw = rec.vehicle.yaw; car.sync(); car.park(); }
  }
  if (rec?.home?.mood) world.home.setMood(rec.home.mood);            // ambiance lumineuse du logement
  // --- apparence, tenues et personnages (chaque personnage = une sauvegarde indépendante) ---
  let look = normalizeLook(rec?.look), outfits = Array.isArray(rec?.outfits) ? rec.outfits.filter((o) => o && typeof o === 'object' && o.parts && typeof o.parts === 'object').slice(0, 8) : [], charName = rec?.name || 'Personnage';
  let bare = false;                                               // vestiaire, onglet lingerie : aperçu sans la tenue (rien n'est enregistré)
  const shown = () => { if (!bare) return look; const b = normalizeLook(look); b.outfit.id = ''; for (const k in b.parts) b.parts[k].cut = 'aucun'; return b; };
  const setLook = (l) => {
    look = normalizeLook(l);
    if (character.applyLook && character.applyLook(shown())) return;
    if (!HumanAssets.ready) return;
    const old = character;                                         // changement de silhouette : on remplace le corps, pas le joueur
    character = makeCharacter(gfx.scene, shown(), { shadows: profile.shadows });
    character.root.position.copy(old.root.position); character.root.rotation.y = old.root.rotation.y;
    gfx.scene.remove(old.root); old.dispose?.(); player.character = character;
  };
  setLook(look);
  const show = { yaw: 0, camYaw: 0, view: 'corps', zoom: 1, place: null };   // place : dressing ou miroir d'où le vestiaire a été ouvert
  // le personnage est décalé à gauche de l'écran (le panneau est à droite) : il se tourne vers la caméra, pas vers l'axe de visée
  const lead = () => Math.atan(Math.tan(THREE.MathUtils.degToRad(gfx.camera.fov / 2)) * gfx.camera.aspect * 0.5);
  let saveTimer = 0; const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => save(), 500); };   // les curseurs n'écrivent pas la sauvegarde à chaque pixel
  const showLight = new THREE.PointLight(0xffffff, 9, 7, 1.6); showLight.visible = false; gfx.scene.add(showLight);
  // Studio du vestiaire : pendant la personnalisation, seul le personnage est dessiné, sur un fond neutre et un sol clair.
  // (La caméra d'aperçu était posée dans le monde : un banc, un mur ou un meuble pouvait masquer presque tout le personnage.)
  const studio = new THREE.Group(); studio.visible = false; gfx.scene.add(studio);
  { const floor = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshStandardMaterial({ color: 0x4a4e5c, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; studio.add(floor);
    studio.add(new THREE.HemisphereLight(0xffffff, 0x50546a, 1.5)); const key = new THREE.DirectionalLight(0xfff4ea, 1.6); key.position.set(1.2, 2.4, 2.2); studio.add(key, key.target); studio.userData.key = key; }
  const studioBg = new THREE.Color(0x30333f); let studioHidden = null;
  const setStudio = (on) => {
    if (on === !!studioHidden) return;
    if (on) { studioHidden = gfx.scene.children.filter((o) => o.visible && o !== studio && o !== character.root && o !== showLight); for (const o of studioHidden) o.visible = false; gfx.scene.background = studioBg; }
    else { for (const o of studioHidden) o.visible = true; studioHidden = null; gfx.scene.background = null; }
    studio.visible = on;
  };     // vestiaire : lumière blanche et douce pour juger couleurs et proportions
  const wardrobe = new WardrobeUI({
    getLook: () => look, setLook: (l) => { setLook(l); saveSoon(); }, setBare: (b) => { if (bare !== !!b) { bare = !!b; setLook(look); } }, zoom: (f) => { show.zoom = Math.min(1.7, Math.max(0.55, show.zoom * f)); },
    getOutfits: () => outfits, setOutfits: (o) => { outfits = o.slice(0, 8); save(); },
    getName: () => charName, setName: (n) => { charName = n; save(); },
    get activeId() { return SLOT; },
    listCharacters: async () => { await save(); return saves.list(); },
    switchTo: async (id) => { await save(); try { localStorage.setItem(SLOT_KEY, id); } catch { return; } location.reload(); },
    create: async (sex) => {
      await save();
      const id = 'slot-' + Date.now().toString(36), n = (await saves.list()).length + 1;
      const s = world.spawn;
      await saves.create(id, { name: 'Personnage ' + n, look: normalizeLook({ parts: {}, sex }), outfits: [], position: { x: s.x, y: s.y, z: s.z }, yaw: 0, camYaw: 0, cameraMode: 'third', clock });
      try { localStorage.setItem(SLOT_KEY, id); } catch { return; }
      location.reload();
    },
    remove: (id) => (id === SLOT ? Promise.resolve() : saves.remove(id)),
    onOpen: () => { if (player.seated) player.stand(); input.enabled = false; input.reset(); document.exitPointerLock?.(); show.back = null;
      if (show.place?.stand) { show.back = player.pos.clone(); player.pos.copy(show.place.stand); player.vel?.set(0, 0, 0); }   // on se place devant le dressing ou le miroir : la caméra tient dans la pièce
      show.camYaw = show.place ? show.place.camYaw : rig.yaw; show.yaw = show.camYaw + Math.PI + lead(); show.view = 'corps'; show.zoom = 1; showLight.visible = true; showLight.intensity = show.place ? 5 : 9;
      gfx.calm = true; sky.refresh(); setStudio(true); document.getElementById('hud').classList.add('showcase'); },
    onClose: () => { showLight.visible = false; gfx.calm = false; setStudio(false); sky.refresh(); if (show.back) player.pos.copy(show.back); if (show.place) rig.yaw = show.camYaw; show.place = null; show.back = null; input.enabled = true; player.yaw = show.yaw; document.getElementById('hud').classList.remove('showcase'); save(); },
    rotate: (d) => { show.yaw += d; }, setView: (v) => { show.view = v; show.zoom = 1; },
    face: (a) => { show.yaw = show.camYaw + Math.PI + lead() + a; },      // 0 = de face, π/2 = de profil, π = de dos
  });
  const openWardrobe = (tab, place = null) => { if (driving) { ui.hint('Descendez du véhicule pour changer de tenue', 3000); return; } show.place = place; wardrobe.show(tab, !!place); };
  document.getElementById('btn-wardrobe').addEventListener('click', () => (wardrobe.open ? wardrobe.hide() : openWardrobe()));

  const snapshot = () => {
    const p = driving ? driving.exitSpot() : show.back || player.pos;   // vestiaire ouvert au dressing : on enregistre la place d'origine            // au volant : on enregistre la position à pied équivalente
    return { name: charName, look, outfits, position: { x: p.x, y: p.y, z: p.z }, yaw: player.yaw, camYaw: rig.yaw, cameraMode: rig.mode, clock,
      vehicle: { x: car.pos.x, z: car.pos.z, yaw: car.yaw }, home: { mood: world.home.mood } };
  };
  const save = () => saves.save(SLOT, snapshot()).catch((e) => console.warn('[Save]', e));
  setInterval(save, 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('pagehide', save);

  // Export / import : la sauvegarde est liée à l'adresse du site ; ce code permet de l'emporter ailleurs.
  const codeBox = document.getElementById('save-code'), note = (m) => { document.getElementById('save-note').textContent = m; };
  document.getElementById('save-export').addEventListener('click', async () => {
    await save(); codeBox.value = await saves.exportCode(SLOT); codeBox.select();
    try { await navigator.clipboard.writeText(codeBox.value); note('Code copié. Gardez-le précieusement.'); } catch { note('Copiez ce code et gardez-le précieusement.'); }
  });
  document.getElementById('save-import').addEventListener('click', async () => {
    try { await saves.importCode(SLOT, codeBox.value); note('Sauvegarde importée, redémarrage…'); setTimeout(() => location.reload(), 400); }
    catch (e) { note('Code invalide : ' + e.message); }
  });

  bus.on('ui:menu', (open) => { input.enabled = !open; audio.click(); if (open) { input.reset(); document.exitPointerLock?.(); } });
  bus.on('player:respawn', () => { if (driving) exitVehicle(); player.teleport(world.spawn); });
  bus.on('player:home', () => { if (driving) exitVehicle(); if (player.seated) player.rise(); player.teleport(world.home.spawn, Math.PI / 2); rig.yaw = Math.PI / 2; ui.hint('Votre logement : le dressing et le miroir sont le long du mur', 6000); });
  bus.on('settings:profile', async () => { await save(); location.reload(); });
  bus.on('settings:volume', () => audio.applyVolumes());

  // --- boucle ---
  let lastClock = '';
  const loop = new Loop((dt, t) => {
    input.update();
    const act = input.consumeAct();
    let focus;
    if (wardrobe.open) {                                             // vestiaire : le jeu continue autour, le personnage pose
      character.root.position.copy(player.pos); character.root.rotation.y = show.yaw;
      character.setFirstPerson(false); character.update(dt, { speed: 0, onGround: true });
      input.consumeJump(); input.consumeCrouch(); input.consumeLook(); ui.action(null);
      const cam = gfx.camera, eyeH = character.eyeHeight ?? (look.sex === 'f' ? 1.69 : 1.8) * look.height * 0.925;
      const [d0, h] = { visage: [0.62, eyeH - 0.03], buste: [1.15, eyeH - 0.3], jambes: [1.6, eyeH * 0.32], corps: [2.45, eyeH * 0.58] }[show.view] || [2.45, eyeH * 0.58], d = d0 * show.zoom;
      const sy = Math.sin(show.camYaw), cy = Math.cos(show.camYaw), off = d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect * 0.5;
      tmp.set(player.pos.x + sy * d + cy * off, player.pos.y + h, player.pos.z + cy * d - sy * off);
      cam.position.lerp(tmp, Math.min(1, dt * 8)); cam.rotation.set(-0.03, show.camYaw, 0, 'YXZ');
      showLight.position.set(player.pos.x + sy * 1.6 - cy * 0.8, player.pos.y + 2.1, player.pos.z + cy * 1.6 + sy * 0.8);
      studio.position.copy(player.pos); studio.userData.key.target.position.set(0, 1, 0);
      focus = player.pos;
    } else if (driving) {
      const dyaw = driving.update(dt, input);
      rig.yaw += dyaw;                                               // la caméra suit le cap de la voiture
      if (driving.impact) audio.bump();
      driving.seat(tmp); character.root.position.copy(tmp); character.root.rotation.y = driving.yaw;
      player.pos.copy(driving.pos); player.yaw = driving.yaw;
      character.update(dt, { speed: 0, onGround: true, seated: true, driving: true });
      input.consumeJump(); input.consumeCrouch();
      ui.action(Math.abs(driving.speed) < 1.5 ? 'Sortir' : null);
      ui.speed(Math.abs(driving.speed) * 3.6);
      focus = driving.pos;
      rig.update(dt, driveTarget, input.consumeLook(), world.colliders);
      if (act && Math.abs(driving.speed) < 1.5) exitVehicle();
    } else {
      player.update(dt, input, rig.yaw, rig.firstPerson);
      if (player.pos.y < -20) player.teleport(world.spawn);          // filet de sécurité
      if (character.stepped) audio.step(indoors(player.pos), player.speed > 4);
      if (player.landed) audio.land();
      rig.update(dt, player, input.consumeLook(), world.colliders);
      const it = player.seated ? null : interactions.update(player.pos, rig.forward);
      ui.action(player.seated ? 'Se lever' : it ? it.label : null);
      if (act) {
        if (player.seated) player.rise();
        else if (it?.type === 'seat') { player.sit(it); audio.click(); }
        else if (it?.type === 'vehicle') enterVehicle(it.vehicle);
        else if (it?.type === 'dressing') openWardrobe('tenue', it);   // on se change sur place, dans la pièce
        else if (it?.type === 'mirror') openWardrobe('corps', it);
        else if (it?.type === 'door') { it.use(); audio.click(); }
        else if (it?.type === 'mood') { const m = world.home.nextMood(); world.home.setMood(m.id); audio.click(); ui.hint('Ambiance : ' + m.label, 2500); save(); }
      }
      focus = player.pos;
    }
    const camPos = gfx.camera.position, indoor = indoors(camPos);
    npcs.update(dt, player.pos, t);
    world.update(t, dt, player.pos);
    clock = (clock + dt * CLOCK_RATE) % 1440;
    sky.update(clock, focus, camPos);
    weather.update(t, camPos, dt, indoor);
    gfx.soft = world.home.inside(camPos);                              // chez soi : halo réduit, les murs clairs ne rayonnent pas
    audio.update(dt, { rain: weather.intensity, indoor: indoor ? 1 : 0, inBar: world.bar.inside(camPos) ? 1 : 0, barDist: camPos.distanceTo(world.bar.door),
      doorOpen: world.barDoor.open, driving: !!driving, speed: driving ? driving.speed : 0, night: sky.night });
    const text = String(Math.floor(clock / 60)).padStart(2, '0') + ':' + String(Math.floor(clock % 60)).padStart(2, '0');
    if (text !== lastClock) ui.clock(lastClock = text);
    gfx.night = sky.night;
    if (studioHidden) { gfx.scene.fog.density = 0; for (const o of gfx.scene.children) if (o.visible && o !== studio && o !== character.root && o !== showLight) { o.visible = false; studioHidden.push(o); } }   /* rien ne revient devant le personnage tant que l'aperçu est ouvert (ciel, passants, pluie…) */                      // studio : ni brume ni décor
    gfx.render();
  });

  // adaptation automatique : si le profil estimé est trop lourd, on descend d'un cran
  let samples = 0, slow = 0;
  loop.onFps = (fps) => {
    ui.fps(fps);
    if (settings.profile !== 'auto' || settings.autoResolved || document.hidden) return;
    samples++; if (samples < 5) return;          // on ignore le démarrage
    if (fps < 33) slow++;
    if (samples >= 15) {
      const order = ['performance', 'balanced', 'max'];
      const i = order.indexOf(profileName);
      settings.autoResolved = slow >= 6 && i > 0 ? order[i - 1] : profileName;
      settings.save();
      if (settings.autoResolved !== profileName) {
        gfx.profile = { ...profile, pixelRatio: PROFILES[settings.autoResolved].pixelRatio }; gfx.resize();   // effet immédiat sur la résolution
        ui.hint('Graphismes ajustés pour la fluidité (complet au prochain lancement)');
      }
    }
  };

  // crochet de test / débogage
  window.NOVA = { version: VERSION, wardrobe, get look() { return look; }, get slot() { return SLOT; }, player, rig, input, world, settings, loop, gfx, save, profileName, sky, npcs, car, audio, interactions,
    get driving() { return driving; }, get clock() { return clock; }, set clock(v) { clock = v; } };

  ui.progress(1, 'Prêt');
  loop.start();
  ui.ready();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('[SW]', e));
  }
}

addEventListener('error', (e) => console.error('[NOVA]', e.message));
boot().catch((e) => {
  console.error(e);
  const box = document.getElementById('error');
  box.hidden = false; document.getElementById('loading').hidden = true;
  box.textContent = 'NOVA n\'a pas pu démarrer.\n\n' + (e?.message || e) +
    '\n\nVérifie que ton navigateur est à jour (WebGL 2 requis), puis recharge la page.';
});
