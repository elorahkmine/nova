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
    this.renderer.toneMappingExposure = 1.25;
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
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.55, 0.4);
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
    // De jour, seules les sources vraiment intenses débordent ; la nuit, néons et fenêtres rayonnent.
    const n = this.night;
    this.bloom.threshold = 1.3 - 0.72 * n; this.bloom.strength = 0.12 + 0.38 * n;
    this.composer.render();
  }
}
