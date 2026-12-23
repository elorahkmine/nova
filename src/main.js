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
import { Vehicle, setVehicleGlow, setCabinView } from './vehicle/Vehicle.js';
import { setAnisotropy } from './world/Textures.js';
import { AudioManager } from './audio/AudioManager.js';
import { UIManager } from './ui/UIManager.js';
import { Social } from './social/Social.js';
import { Combat } from './combat/Combat.js';
import { Activities } from './world/Activities.js';
import { Realm } from './realm/Realm.js';
import { Mmo } from './ui/Mmo.js';
import { Title } from './ui/Title.js';
import { applyGear, updateGear } from './character/Gear.js';
import { classOf, normalizeKit } from './realm/Classes.js';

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
  const driveTarget = { pos: car.pos, eye: 1.12, camScale: 1.9, eyePos: new THREE.Vector3(), character: { setFirstPerson(on) { character.setFirstPerson(on); setCabinView(on); } } };
  const tmp = new THREE.Vector3(), V2 = new THREE.Vector3();

  let carAsk = true;                    // voiture arrêtée avec un passager : les gestes à deux sont proposés une fois par arrêt
  const enterVehicle = (v) => {
    const comp = social.companion; if (comp && comp.pos.distanceTo(player.pos) < 9) { comp.ride = v; carAsk = true; }
    driving = v; v.enter(); player.seat = null; player.crouch = false; rig.yaw = v.yaw; rig.pitch = rig.firstPerson ? 0.06 : 0.22;
    driveTarget.pos = v.pos; audio.carDoor(); ui.hint('Joystick : accélérer / tourner · Sortir : bouton d\'action', 5000);
  };
  const exitVehicle = () => {
    const comp = social.companion; if (comp?.ride) { social.cancel(); social.close(); comp.ride = null; comp.scripted = false; }
    const v = driving, out = v.exit(); player.teleport(out, v.yaw); driving = null;
    if (comp && !comp.scripted && comp.follow) { v.local(comp.pos, 1.7, 0.15, 0.2); if (comp.pos.distanceTo(out) < 1.2 || world.blocked(comp.pos)) v.local(comp.pos, -1.7, 0.15, 0.2); if (comp.pos.distanceTo(out) < 1.2) v.local(comp.pos, 0, 0.15, 3.6); }   /* le passager descend de son côté */ setCabinView(false); character.setFirstPerson(false); audio.carDoor(); ui.speed(null);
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
  let saveSoon = () => {};
  const social = new Social({ npcs, player, character: () => character, hint: (t, ms) => ui.hint(t, ms), onChange: () => saveSoon() });
  social.load(rec?.social);
  const combat = new Combat({ scene: gfx.scene, world, player, character: () => character, rig, camera: gfx.camera, hint: (t, ms) => ui.hint(t, ms), audio, shadows: profile.shadows, onChange: () => saveSoon() });
  combat.load(rec?.combat);
  const activities = new Activities({ scene: gfx.scene, world, player, character: () => character, combat, social, hint: (t, ms) => ui.hint(t, ms), audio, onChange: () => saveSoon() });
  activities.load(rec?.activities); social.wallet = activities;
  // NOVA EHK : la première région du monde. Les nouvelles parties et les sauvegardes d'avant la refonte y commencent ; l'ancienne ville reste accessible par le portail.
  let mmo = null;
  const realm = new Realm({ scene: gfx.scene, world, player, character: () => character, combat, rig, hint: (t, ms) => { ui.hint(t, ms); mmo?.log(t); }, audio, shadows: profile.shadows, profile, onChange: () => saveSoon(),
    onTravel: (toRealm) => { for (const n of npcs.npcs) n.follow = false; social.close(); if (toRealm && (clock < 7 * 60 || clock > 18 * 60)) clock = 9 * 60; activities.refresh(); } });
  realm.load(rec?.realm);
  if (realm.inside && world.blocked(player.pos)) player.teleport(realm.spawn, Math.PI);      /* un obstacle occupe désormais la place enregistrée : retour au hameau */
  // L'ancienne ville n'est plus un lieu du jeu : toute partie se déroule dans le val. (?zone=cite reste un accès technique pour les anciens tests.)
  const query = new URLSearchParams(location.search), startInCity = query.get('zone') === 'cite';
  let resume = false; try { resume = sessionStorage.getItem('nova.enter') === '1'; sessionStorage.removeItem('nova.enter'); } catch { /* stockage indisponible */ }
  const skipTitle = startInCity || resume || query.has('jeu');
  const firstVisit = !realm.data.seen;
  if (!startInCity && !realm.inside) { realm.travel(true, true); clock = 9 * 60; }
  // héros : classe, équipement visible, date de création (absent des sauvegardes d'avant la 0.13.0, qui restent valables)
  let hero = rec?.hero && typeof rec.hero === 'object' ? { cls: classOf(rec.hero.cls).id, kit: normalizeKit(rec.hero.kit), created: rec.hero.created || 0, intro: rec.hero.intro !== false } : null;
  if (hero) realm.setClass(hero.cls);
  let title = null, previewKit = null, previewCls = null;
  const dressHero = () => { const kit = title?.open && previewKit ? previewKit : hero?.kit, cls = title?.open && previewCls ? previewCls : realm.data.cls; applyGear(character, kit || null, { shield: !!kit && cls === 'paladin', shadows: profile.shadows, tunic: kit ? kit.tunique || look.parts.top.color : null }); };
  if (rec?.social && Number.isInteger(rec.social.follow) && npcs.npcs[rec.social.follow]) npcs.npcs[rec.social.follow].follow = true;
  if (rec?.home?.mood) world.home.setMood(rec.home.mood);            // ambiance lumineuse du logement
  // --- apparence, tenues et personnages (chaque personnage = une sauvegarde indépendante) ---
  let look = normalizeLook(rec?.look), outfits = Array.isArray(rec?.outfits) ? rec.outfits.filter((o) => o && typeof o === 'object' && o.parts && typeof o.parts === 'object').slice(0, 8) : [], charName = rec?.name || 'Personnage';
  let bare = false;                                               // vestiaire, onglet lingerie : aperçu sans la tenue (rien n'est enregistré)
  const shown = () => { if (!bare) return look; const b = normalizeLook(look); b.outfit.id = ''; for (const k in b.parts) b.parts[k].cut = 'aucun'; return b; };
  let setLook = (l) => {
    look = normalizeLook(l);
    if (character.applyLook && character.applyLook(shown())) return;
    if (!HumanAssets.ready) return;
    const old = character;                                         // changement de silhouette : on remplace le corps, pas le joueur
    character = makeCharacter(gfx.scene, shown(), { shadows: profile.shadows });
    character.root.position.copy(old.root.position); character.root.rotation.y = old.root.rotation.y;
    gfx.scene.remove(old.root); old.dispose?.(); player.character = character;
  };
  { const base = setLook; setLook = (l) => { base(l); dressHero(); }; }
  setLook(look);
  const show = { yaw: 0, camYaw: 0, view: 'corps', zoom: 1, place: null };   // place : dressing ou miroir d'où le vestiaire a été ouvert
  // le personnage est décalé à gauche de l'écran (le panneau est à droite) : il se tourne vers la caméra, pas vers l'axe de visée
  const lead = () => Math.atan(Math.tan(THREE.MathUtils.degToRad(gfx.camera.fov / 2)) * gfx.camera.aspect * 0.5);
  let saveTimer = 0; saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => save(), 500); };   // les curseurs n'écrivent pas la sauvegarde à chaque pixel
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
  const openWardrobe = (tab, place = null) => { if (combat.active || social.busy) return; if (driving) { ui.hint('Descendez du véhicule pour changer de tenue', 3000); return; } show.place = place; wardrobe.show(tab, !!place); };
  document.getElementById('btn-wardrobe').addEventListener('click', () => (wardrobe.open ? wardrobe.hide() : openWardrobe()));

  mmo = new Mmo({ realm, combat, player, bus, version: VERSION, getName: () => charName, canOpen: () => !wardrobe.open && !driving && !social.busy && !combat.active,
    onOpen: (open) => { input.enabled = !open; if (open) { input.reset(); document.exitPointerLock?.(); } audio.click(); } });
  const snapshot = () => {
    const p = combat.back ? combat.back.pos : driving ? driving.exitSpot() : show.back || player.pos;   // vestiaire ouvert au dressing : on enregistre la place d'origine            // au volant : on enregistre la position à pied équivalente
    return { name: charName, look, outfits, position: { x: p.x, y: p.y, z: p.z }, yaw: player.yaw, camYaw: rig.yaw, cameraMode: rig.mode, clock,
      vehicle: { x: car.pos.x, z: car.pos.z, yaw: car.yaw }, home: { mood: world.home.mood },
      social: { ...social.data, follow: social.companion ? social.companion.id : null }, combat: combat.data, activities: activities.data, realm: realm.data, ...(hero ? { hero } : {}) };
  };
  // tant que l'écran d'accueil est ouvert, rien n'est écrit : un héros en cours de création n'écrase jamais une sauvegarde
  const save = () => (title?.open ? Promise.resolve(false) : saves.save(SLOT, snapshot()).catch((e) => console.warn('[Save]', e)));

  // --- écran d'accueil, création du héros, entrée dans le monde ---
  const stage = { pos: new THREE.Vector3(realm.spawn.x - 1.5, 0, realm.spawn.z + 12), yaw: Math.PI, t: 0 }, TITLE_CLOCK = 17.6 * 60;
  const reloadInto = (id) => { try { localStorage.setItem(SLOT_KEY, id); sessionStorage.setItem('nova.enter', '1'); } catch { /* stockage indisponible */ } location.reload(); };
  const intro = () => new Promise((done) => {
    const el = document.createElement('div'); el.id = 'intro'; el.innerHTML = '<p></p><small>Toucher pour passer</small>'; document.body.appendChild(el); const p = el.firstChild;
    const lines = ['Élyndor. Trois âges ont passé depuis la chute d\'Aethel, la cité des machines-mages.', 'Au nord, une tour noire s\'est rallumée. Les bêtes quittent les bois, les sceaux faiblissent.', `Vous êtes ${charName}, ${classOf(realm.data.cls).name.toLowerCase()} sans renom. Votre route commence au hameau d\'Aurore.`];
    let i = -1, timer = 0, over = false; const end = () => { if (over) return; over = true; clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 1300); done(); };
    const next = () => { i++; if (i >= lines.length) return end(); p.style.opacity = 0; setTimeout(() => { p.textContent = lines[i]; p.style.opacity = 1; }, i ? 450 : 0); timer = setTimeout(next, 4300); };
    el.addEventListener('click', () => { clearTimeout(timer); next(); }); next();
  });
  const enterWorld = async () => {
    title?.hide(); previewKit = previewCls = null; dressHero(); showLight.visible = false; input.enabled = true; input.reset();
    if (!startInCity) { rig.pitch = 0.2; }
    ui.ready();
    if (hero && !hero.intro) { input.enabled = false; await intro(); input.enabled = true; hero.intro = true; save(); ui.hint(`Bienvenue au hameau d'Aurore, ${charName}. Suivez le tutoriel, en haut à gauche.`, 8000); }
    else if (firstVisit && !startInCity) ui.hint('Bienvenue au Val d\'Aurore. Parlez à la doyenne Maëlle, près du puits.', 9000);
  };
  title = new Title({
    version: VERSION, click: () => audio.click(),
    info: async () => { const list = await saves.list().catch(() => []); return { hasSave: !!rec || !!hero, name: charName, cls: realm.data.cls, level: combat.data.level, slot: SLOT, count: list.length }; },
    list: () => saves.list().catch(() => []),
    enter: () => enterWorld(),
    play: (id) => (id === SLOT ? enterWorld() : reloadInto(id)),
    remove: async (id) => { await saves.remove(id); if (id === SLOT) { const rest = await saves.list().catch(() => []); try { localStorage.setItem(SLOT_KEY, rest[0]?.id || 'slot-' + Date.now().toString(36)); } catch { /* stockage indisponible */ } location.reload(); await new Promise(() => {}); } },
    settings: (which) => { if (document.getElementById('settings').hidden) document.getElementById('btn-settings').click(); const p = document.getElementById('settings'); p.scrollTop = which === 'gfx' ? 0 : p.querySelectorAll('h3')[1]?.offsetTop - 8 || 0; },
    rotate: (d) => { stage.yaw += d; },
    preview: (l, kit, cls) => { previewKit = kit; previewCls = cls; realm.setClass(cls); setLook(l); },
    restore: () => { previewKit = previewCls = null; realm.setClass(hero?.cls || rec?.realm?.cls || 'guerrier'); setLook(rec?.look); stage.yaw = Math.PI; },
    create: async ({ name, look: l, cls, kit }) => {
      const data = { name, look: normalizeLook(l), outfits: [], hero: { cls, kit, created: Date.now(), intro: false }, position: { x: realm.spawn.x, y: 0, z: realm.spawn.z }, yaw: Math.PI, camYaw: Math.PI, cameraMode: 'third', clock: 9 * 60, realm: { seen: true, cls, tuto: 0 } };
      if (rec && saves.available) { const id = 'slot-' + Date.now().toString(36); await saves.create(id, data); reloadInto(id); return new Promise(() => {}); }
      // première partie sur cet appareil : tous les systèmes sont neufs, le héros entre directement
      charName = name; hero = data.hero; previewKit = previewCls = null; realm.setClass(cls); realm.data.tuto = 0; realm.data.seen = true; setLook(data.look); clock = 9 * 60; player.teleport(realm.spawn, Math.PI); rig.yaw = Math.PI; realm.refresh();
      await enterWorld(); save();
    },
  });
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
  bus.on('player:respawn', () => { if (combat.active) combat.leave(); if (driving) exitVehicle(); player.teleport(realm.inside ? realm.spawn : world.spawn); });
  bus.on('player:home', () => { if (combat.active) combat.leave(); if (driving) exitVehicle(); if (player.seated) player.rise(); player.teleport(world.home.spawn, Math.PI / 2); rig.yaw = Math.PI / 2; ui.hint('Votre logement : le dressing et le miroir sont le long du mur', 6000); });
  bus.on('settings:profile', async () => { await save(); location.reload(); });
  bus.on('settings:volume', () => audio.applyVolumes());

  // --- boucle ---
  let lastClock = '';
  const loop = new Loop((dt, t) => {
    input.update();
    const act = input.consumeAct();
    let focus;
    if (title.open) {                                                // écran d'accueil : le héros pose devant le hameau, la caméra flâne ou cadre le personnage
      stage.t += dt; character.root.position.copy(stage.pos); character.root.rotation.y = stage.yaw + (title.mode === 'creator' ? lead() : 0); character.setFirstPerson(false); character.update(dt, { speed: 0, onGround: true });
      input.consumeJump(); input.consumeCrouch(); input.consumeLook(); ui.action(null); const cam = gfx.camera, sp = stage.pos;
      if (title.mode === 'creator') {
        const eyeH = character.eyeHeight ?? 1.66, [d, h] = title.view === 'visage' ? [0.75, eyeH - 0.04] : [2.75, eyeH * 0.56], off = d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect * 0.5;
        tmp.set(sp.x + off, sp.y + h, sp.z + d); if (cam.position.distanceTo(tmp) > 25) cam.position.copy(tmp); else cam.position.lerp(tmp, Math.min(1, dt * 6)); cam.rotation.set(-0.03, 0, 0, 'YXZ');
        showLight.visible = true; showLight.intensity = 7; showLight.position.set(sp.x - 0.9, sp.y + 2.2, sp.z + 1.8);
      } else { const a = Math.sin(stage.t * 0.045) * 0.5; showLight.visible = false; stage.yaw += (Math.PI - stage.yaw) * Math.min(1, dt * 3);
        tmp.set(sp.x + 2.6 + Math.sin(a) * 5, 2.1 + Math.sin(stage.t * 0.07) * 0.5, sp.z + 6.5 + Math.cos(a) * 2); if (cam.position.distanceTo(tmp) > 25) cam.position.copy(tmp); else cam.position.lerp(tmp, Math.min(1, dt * 1.5)); V2.set(sp.x - 1.5, 3.4, sp.z - 20); cam.lookAt(V2); }
      focus = sp;
    } else if (wardrobe.open) {                                             // vestiaire : le jeu continue autour, le personnage pose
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
      driving.seat(tmp); character.root.position.copy(tmp); character.root.rotation.y = driving.yaw; driving.eye(driveTarget.eyePos);
      player.pos.copy(driving.pos); player.yaw = driving.yaw;
      character.update(dt, { speed: 0, onGround: true, seated: true, driving: true });
      input.consumeJump(); input.consumeCrouch();
      ui.action(Math.abs(driving.speed) < 1.5 ? 'Sortir' : null);
      { const comp = social.companion?.ride ? social.companion : null, still = Math.abs(driving.speed) < 0.3; social.still = still;      /* gestes à deux : uniquement à l'arrêt complet */
        if (comp && !still) { if (social.busy) social.cancel(); if (social.target) social.close(); carAsk = true; }
        else if (comp && carAsk && !social.target && !social.busy) { social.open(comp, true); carAsk = false; } }
      setCabinView(rig.firstPerson || social.busy);                    /* pendant un geste à deux, les vitres s'éclaircissent pour que la scène reste lisible de l'extérieur */
      ui.speed(Math.abs(driving.speed) * 3.6);
      focus = driving.pos;
      if (social.busy) {                                             // geste à deux dans la voiture arrêtée : caméra posée devant le pare-brise, les deux personnages visibles
        character.setFirstPerson(false); input.consumeLook(); driving.local(tmp, 0, 1.24, -1.7); gfx.camera.position.lerp(tmp, Math.min(1, dt * 5)); driving.local(tmp, 0, 1.0, 0.3); gfx.camera.lookAt(tmp);
      } else rig.update(dt, driveTarget, input.consumeLook(), world.colliders);
      if (act && Math.abs(driving.speed) < 1.5) exitVehicle();
    } else if (combat.active) {                                      // arène : le temps de jeu suit la vitesse choisie (x1, x2, x4)
      const cdt = dt * combat.speed;
      player.update(cdt, combat.input(input), rig.yaw, false);
      combat.update(cdt);
      if (combat.active) { rig.update(dt, player, input.consumeLook(), world.colliders); if (character.stepped) audio.step(false, player.speed > 4); }
      ui.action(null); focus = player.pos;
    } else if (social.busy) {                                        // scène à deux : le joueur ne se déplace pas ; bouger l'interrompt
      if (Math.hypot(input.move.x, input.move.y) > 0.7 || input.consumeJump()) social.cancel();
      input.consumeCrouch(); rig.update(dt, player, input.consumeLook(), world.colliders); ui.action(null); focus = player.pos;
    } else if (activities.dancing && activities.update(dt, input, null)) {
      rig.update(dt, player, input.consumeLook(), world.colliders); ui.action(null); focus = player.pos;
    } else {
      social.still = true;
      player.update(dt, input, rig.yaw, rig.firstPerson);
      if (player.pos.y < -20) player.teleport(realm.inside ? realm.spawn : world.spawn);          // filet de sécurité
      if (character.stepped) audio.step(indoors(player.pos), player.speed > 4);
      if (player.landed) audio.land();
      rig.update(dt, player, input.consumeLook(), world.colliders);
      const it = player.seated ? null : interactions.update(player.pos, rig.forward);
      ui.action(player.seated ? 'Se lever' : it ? it.label : null);
      if (act) {
        if (player.seated) player.rise();
        else if (it?.type === 'seat') { player.sit(it); audio.click(); }
        else if (it?.type === 'vehicle') { social.close(); enterVehicle(it.vehicle); }
        else if (it?.type === 'npc') { if (social.target === it.npc) social.close(); else { social.close(); social.open(it.npc); audio.click(); } }
        else if (it && realm.use(it)) { social.close(); audio.click(); }
        else if (it && activities.use(it)) social.close();
        else if (it?.type === 'arena') { social.close(); combat.enter(); audio.click(); }
        else if (it?.type === 'dressing') openWardrobe('tenue', it);   // on se change sur place, dans la pièce
        else if (it?.type === 'mirror') openWardrobe('corps', it);
        else if (it?.type === 'door') { it.use(); audio.click(); }
        else if (it?.type === 'mood') { const m = world.home.nextMood(); world.home.setMood(m.id); audio.click(); ui.hint('Ambiance : ' + m.label, 2500); save(); }
      }
      focus = player.pos;
    }
    const camPos = gfx.camera.position, indoor = indoors(camPos);
    npcs.update(dt, player.pos, t);
    social.update(dt, driving);
    if (!activities.dancing) activities.update(dt, input, driving); activities.refresh();
    realm.night = sky.night || 0; if (title.open) { realm.wet = false; realm.rain = 0; }
    realm.update(dt, t, title.open || wardrobe.open || !!driving || social.busy || mmo.open); mmo.update(dt);
    sky.setRealm(realm.inside); sky.rain = realm.rain; sky.uniforms.uTime.value = t;
    world.update(t, dt, player.pos);
    clock = (clock + dt * CLOCK_RATE) % 1440;
    sky.update(title.open ? TITLE_CLOCK : clock, focus, camPos);
    weather.update(t, camPos, dt, indoor, realm.inside ? realm.rain : 1);
    gfx.soft = world.home.inside(camPos);                              // chez soi : halo réduit, les murs clairs ne rayonnent pas
    audio.update(dt, { rain: weather.intensity, indoor: indoor ? 1 : 0, inBar: world.bar.inside(camPos) ? 1 : 0, barDist: camPos.distanceTo(world.bar.door),
      doorOpen: world.barDoor.open, driving: !!driving, speed: driving ? driving.speed : 0, night: sky.night, realm: realm.inside, theme: title.open ? 'title' : realm.inside ? 'realm' : null });
    const text = String(Math.floor(clock / 60)).padStart(2, '0') + ':' + String(Math.floor(clock % 60)).padStart(2, '0');
    if (text !== lastClock) ui.clock(lastClock = text);
    gfx.night = sky.night;
    if (studioHidden) { gfx.scene.fog.density = 0; for (const o of gfx.scene.children) if (o.visible && o !== studio && o !== character.root && o !== showLight) { o.visible = false; studioHidden.push(o); } }   /* rien ne revient devant le personnage tant que l'aperçu est ouvert (ciel, passants, pluie…) */                      // studio : ni brume ni décor
    updateGear(character, dt, player.speed || 0);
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
  window.NOVA = { version: VERSION, wardrobe, get look() { return look; }, get slot() { return SLOT; }, player, rig, input, world, settings, loop, gfx, save, profileName, sky, npcs, car, audio, interactions, social, combat, activities, realm, mmo, weather, title, stage, get hero() { return hero; }, get name() { return charName; },
    get driving() { return driving; }, get clock() { return clock; }, set clock(v) { clock = v; } };

  ui.progress(1, 'Prêt');
  dressHero();
  loop.start();
  if (skipTitle) await enterWorld(); else { document.getElementById('loading').hidden = true; input.enabled = false; await title.show(); }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('[SW]', e));
  }
}

addEventListener('error', (e) => console.error('[NOVA]', e.message));
boot().catch((e) => {
  console.error(e);
  const box = document.getElementById('error');
  box.hidden = false; document.getElementById('loading').hidden = true;
  box.textContent = 'NOVA EHK n\'a pas pu démarrer.\n\n' + (e?.message || e) +
    '\n\nVérifie que ton navigateur est à jour (WebGL 2 requis), puis recharge la page.';
});
