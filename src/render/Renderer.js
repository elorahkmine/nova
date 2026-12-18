import * as THREE from 'three';
import { EffectComposer } from '../../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/addons/postprocessing/OutputPass.js';

// Encapsule le WebGLRenderer, la scène, la caméra et l'application du profil graphique.
export class Renderer {
  constructor(canvas, profile) {
    this.profile = profile;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: profile.antialias, powerPreference: 'high-performance', stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.bloomK = 0.5; this.exposureK = 1; this.reflK = 0.7; this.glowK = 0.8; this.calm = false; this.soft = false;   // réglages de confort (Settings) ; calm : vestiaire, lumière neutre
    this.renderer.shadowMap.enabled = profile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x120a26);
    this.scene.fog = new THREE.FogExp2(0x140c28, profile.fog);

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.08, profile.far);
    // Halo lumineux (bloom) : rendu HDR intermédiaire, uniquement sur les profils qui peuvent se le permettre.
    this.night = 1;
    if (profile.bloom) {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: profile.antialias ? 4 : 0 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.4, 0.85);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.resize = this.resize.bind(this);
    addEventListener('resize', this.resize);
    this.resize();

    // Perte de contexte WebGL (fréquente sur mobile en arrière-plan) : on suspend le rendu au lieu de planter.
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; });
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.profile.pixelRatio));
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  render() {
    if (this.lost) return;
    if (!this.composer) return this.renderer.render(this.scene, this.camera);
    // Halo discret : faible force, un peu plus la nuit ; réduit en intérieur et dans le vestiaire pour que les murs
    // clairs, la peau ou les vêtements ne « bavent » pas ; le joueur règle la force (0 = coupé).
    const n = this.night, k = this.bloomK * (this.calm ? 0.35 : this.soft ? 0.4 : 1);
    this.bloom.enabled = k > 0.01;
    // le seuil suit l'éclat des néons (réglage « intensité lumineuse ») : ce sont eux qui rayonnent, pas les murs éclairés
    this.bloom.threshold = (1.3 - 0.68 * n) * Math.min(1, this.glowK); this.bloom.strength = (0.16 + 0.44 * n) * k;
    this.composer.render();
  }
}
