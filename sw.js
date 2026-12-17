// Service worker de NOVA (portée : ce dossier uniquement).
// Réseau d'abord pour toujours servir la dernière version ; copie locale si hors ligne.
const CACHE = 'nova-v0.4.0';
const CORE = ['./', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'vendor/three.module.min.js', 'vendor/addons/postprocessing/EffectComposer.js', 'vendor/addons/postprocessing/RenderPass.js',
  'vendor/addons/postprocessing/ShaderPass.js', 'vendor/addons/postprocessing/UnrealBloomPass.js', 'vendor/addons/postprocessing/OutputPass.js',
  'vendor/addons/postprocessing/Pass.js', 'vendor/addons/postprocessing/MaskPass.js', 'vendor/addons/shaders/CopyShader.js',
  'vendor/addons/shaders/LuminosityHighPassShader.js', 'vendor/addons/shaders/OutputShader.js', 'vendor/addons/loaders/GLTFLoader.js', 'vendor/addons/utils/SkeletonUtils.js',
  'vendor/addons/utils/BufferGeometryUtils.js', 'src/character/Human.js', 'src/character/Wardrobe.js', 'src/ui/WardrobeUI.js',
  ...['anims', 'body_m', 'body_f', 'body_m_lod', 'body_f_lod', 'hair_simpleparted', 'hair_buzzed', 'hair_long', 'hair_buns'].map((n) => `assets/human/${n}.glb`),
  'assets/human/skin_m_light.webp', 'assets/human/skin_f_light.webp', 'src/main.js',
  'src/core/Settings.js', 'src/core/EventBus.js', 'src/core/Loop.js', 'src/save/SaveManager.js',
  'src/render/Renderer.js', 'src/world/World.js', 'src/world/Weather.js', 'src/world/Batch.js', 'src/world/Textures.js',
  'src/world/Interior.js', 'src/world/Sky.js', 'src/interaction/InteractionManager.js', 'src/npc/NpcManager.js',
  'src/vehicle/Vehicle.js', 'src/audio/AudioManager.js', 'src/character/Character.js',
  'src/player/PlayerController.js', 'src/camera/CameraRig.js', 'src/input/InputManager.js', 'src/ui/UIManager.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('nova-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || Response.error()))
  );
});
