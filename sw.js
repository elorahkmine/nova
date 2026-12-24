// Service worker de NOVA (portée : ce dossier uniquement).
// Réseau d'abord pour toujours servir la dernière version ; copie locale si hors ligne.
const CACHE = 'nova-v0.14.0';
const CORE = ['./', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'vendor/three.module.min.js', 'vendor/addons/postprocessing/EffectComposer.js', 'vendor/addons/postprocessing/RenderPass.js',
  'vendor/addons/postprocessing/ShaderPass.js', 'vendor/addons/postprocessing/UnrealBloomPass.js', 'vendor/addons/postprocessing/OutputPass.js',
  'vendor/addons/postprocessing/Pass.js', 'vendor/addons/postprocessing/MaskPass.js', 'vendor/addons/shaders/CopyShader.js',
  'vendor/addons/shaders/LuminosityHighPassShader.js', 'vendor/addons/shaders/OutputShader.js', 'vendor/addons/loaders/GLTFLoader.js', 'vendor/addons/utils/SkeletonUtils.js',
  'vendor/addons/utils/BufferGeometryUtils.js', 'src/character/Human.js', 'src/character/Wardrobe.js', 'src/ui/WardrobeUI.js',
  'src/character/Morphs.js', 'assets/mh/human.bin', 'assets/mh/anims.bin', 'assets/mh/pieces.bin', 'assets/mh/eye.webp', 'assets/mh/tex/masks.webp',
  ...['caucasian', 'asian', 'african'].flatMap((t) => [`assets/mh/tex/skin_${t}_f.webp`, `assets/mh/tex/skin_${t}_m.webp`]), 'src/main.js',
  'src/core/Settings.js', 'src/core/EventBus.js', 'src/core/Loop.js', 'src/save/SaveManager.js',
  'src/render/Renderer.js', 'src/world/World.js', 'src/world/Weather.js', 'src/world/Batch.js', 'src/world/Textures.js',
  'src/world/Interior.js', 'src/world/Home.js', 'src/world/Venues.js', 'vendor/addons/objects/Reflector.js', 'src/world/Sky.js', 'src/interaction/InteractionManager.js', 'src/npc/NpcManager.js',
  'src/vehicle/Vehicle.js', 'src/social/Social.js', 'src/combat/Combat.js', 'src/world/Activities.js', 'src/realm/Realm.js', 'src/ui/Mmo.js', 'src/ui/Title.js', 'src/character/Gear.js', 'src/realm/Classes.js', 'src/realm/Partners.js', 'src/audio/AudioManager.js', 'src/character/Character.js',
  'src/player/PlayerController.js', 'src/camera/CameraRig.js', 'src/input/InputManager.js', 'src/ui/UIManager.js'];

// coiffures, sourcils, cils, tenues, lingerie, chaussures : mis en copie locale en second, sans bloquer l'installation
const PIECES = ['afro01','bob01','bob02','boots_ankle_f','boots_ankle_m','boots_hero','boots_heroine','boots_overknee','bra_bow','bra_crop','bra_lace','bra_plain','bra_seamless','bra_sport','bra_top','bra_triangle','braid01','brow001','brow002','brow003','brow004','brow006','brow008','brow010','brow012','female_casual01','female_casual02','female_elegant01','female_sport01','flats','hose_belt','hose_stockings','lash01','lash04','long01','male_casual01','male_casual02','male_casual03','male_casual04','male_casual05','male_casual06','male_elegant01','male_work01','panty_high','panty_lace','panty_plain','panty_seamless','panty_shorty','panty_sport','panty_tanga','ponytail01','pumps','pumps_low','shoes01','shoes02','shoes03','shoes04','shoes05','shoes06','short_ample','short_cyber','short_haut','short_mini','short01','short02','short03','short04','top_brassiere','top_brassiere_m','top_crop','top_crop_m','top_debardeur','top_debardeur_m','top_manches','top_manches_m','top_tshirt','top_tshirt_m'].map((n) => `assets/mh/tex/${n}.webp`);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).then(() => { c.addAll(PIECES).catch(() => {}); })).catch(() => {}).then(() => self.skipWaiting()));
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
