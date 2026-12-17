import { Settings, PROFILES, VERSION } from './core/Settings.js';
import { EventBus } from './core/EventBus.js';
import { Loop } from './core/Loop.js';
import { SaveManager } from './save/SaveManager.js';
import { Renderer } from './render/Renderer.js';
import { World } from './world/World.js';
import { Weather } from './world/Weather.js';
import { Character } from './character/Character.js';
import { PlayerController } from './player/PlayerController.js';
import { CameraRig } from './camera/CameraRig.js';
import { InputManager } from './input/InputManager.js';
import { UIManager } from './ui/UIManager.js';

// Assemblage des modules. Aucun module ne dépend de main.js : ils communiquent par leurs
// interfaces publiques et par le bus d'événements.
const SLOT = 'slot-1';

async function boot() {
  const settings = new Settings();
  const bus = new EventBus();
  const ui = new UIManager(settings, bus);
  const profileName = settings.resolvedProfile();
  const profile = PROFILES[profileName];

  ui.progress(0.05, 'Moteur de rendu');
  const gfx = new Renderer(document.getElementById('view'), profile);
  const world = new World(gfx.scene, profile);
  await world.build((v, t) => ui.progress(0.1 + v * 0.8, t));
  const weather = new Weather(gfx.scene, profile);
  const character = new Character(gfx.scene);
  const player = new PlayerController(world, character);
  const rig = new CameraRig(gfx.camera, settings);
  const input = new InputManager();
  input.onCamToggle = () => { rig.toggle(); document.getElementById('btn-cam').classList.toggle('on', rig.firstPerson); };
  input.onZoom = (d) => { rig.zoom(d); settings.save(); };

  // --- sauvegarde locale du personnage ---
  ui.progress(0.95, 'Sauvegarde');
  const saves = new SaveManager();
  await saves.init();
  const rec = await saves.load(SLOT).catch(() => null);
  if (rec?.position) {
    player.teleport(rec.position, rec.yaw || 0);
    rig.yaw = rec.camYaw ?? rec.yaw ?? 0;
    if (rec.cameraMode === 'first') { rig.mode = 'first'; document.getElementById('btn-cam').classList.add('on'); }
  }
  const snapshot = () => ({
    position: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
    yaw: player.yaw, camYaw: rig.yaw, cameraMode: rig.mode,
  });
  const save = () => saves.save(SLOT, snapshot()).catch((e) => console.warn('[Save]', e));
  setInterval(save, 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('pagehide', save);

  bus.on('ui:menu', (open) => { input.enabled = !open; if (open) { input.reset(); document.exitPointerLock?.(); } });
  bus.on('player:respawn', () => player.teleport(world.spawn));
  bus.on('settings:profile', async () => { await save(); location.reload(); });

  // --- boucle ---
  let clock = 22 * 60; // minutes de jeu ; le cycle jour/nuit complet arrive en phase 8
  let lastClock = '';
  const loop = new Loop((dt, t) => {
    input.update();
    player.update(dt, input, rig.yaw, rig.firstPerson);
    if (player.pos.y < -20) player.teleport(world.spawn);   // filet de sécurité
    rig.update(dt, player, input.consumeLook(), world.colliders);
    world.update(t);
    world.followShadows(player.pos);
    weather.update(t, gfx.camera.position);
    clock = (clock + dt * 0.5) % 1440;
    const text = String(Math.floor(clock / 60)).padStart(2, '0') + ':' + String(Math.floor(clock % 60)).padStart(2, '0');
    if (text !== lastClock) ui.clock(lastClock = text);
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
        gfx.profile = PROFILES[settings.autoResolved]; gfx.resize();   // effet immédiat sur la résolution
        ui.hint('Graphismes ajustés pour la fluidité');
      }
    }
  };

  // crochet de test / débogage (lecture seule pour les tests automatisés)
  window.NOVA = { version: VERSION, player, rig, input, world, settings, loop, gfx, save, profileName };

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
