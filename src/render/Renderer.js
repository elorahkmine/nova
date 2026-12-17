import * as THREE from 'three';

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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  render() { if (!this.lost) this.renderer.render(this.scene, this.camera); }
}
