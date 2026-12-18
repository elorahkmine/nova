import * as THREE from 'three';

// Ciel, soleil / lune, brume et cycle jour-nuit. Une seule source de vérité : l'heure de jeu
// (minutes 0..1440). Tout le reste (lumières, brume, émission des fenêtres) en découle.
const K = (h, top, hor, fog, hemi, sunCol, sunI, night, env, exp) => ({ h, top: new THREE.Color(top), hor: new THREE.Color(hor),
  fog: new THREE.Color(fog), hemi, sunCol: new THREE.Color(sunCol), sunI, night, env, exp });
const KEYS = [
  K(0, 0x05030f, 0x3a1850, 0x1a0f30, 1.9, 0x9db4ff, 1.3, 1, 1.0, 1.0),
  K(5.2, 0x05030f, 0x3a1850, 0x1a0f30, 1.9, 0x9db4ff, 1.3, 1, 1.0, 1.0),
  K(6.6, 0x2a3a6a, 0xff9a6a, 0x6a4a5a, 2.3, 0xffb080, 1.8, 0.45, 0.8, 0.96),
  K(8.2, 0x587a9c, 0xb4c0c8, 0x8794a4, 3.0, 0xfff0dd, 3.0, 0, 0.55, 0.92),
  K(17.3, 0x587a9c, 0xb4c0c8, 0x8794a4, 3.0, 0xfff0dd, 3.0, 0, 0.55, 0.92),
  K(19.0, 0x2a1a55, 0xff5a8a, 0x5a2a55, 2.1, 0xff7a60, 1.5, 0.6, 0.85, 0.98),
  K(20.4, 0x05030f, 0x3a1850, 0x1a0f30, 1.9, 0x9db4ff, 1.3, 1, 1.0, 1.0),
  K(24, 0x05030f, 0x3a1850, 0x1a0f30, 1.9, 0x9db4ff, 1.3, 1, 1.0, 1.0),
];
const lerp = (a, b, t) => a + (b - a) * t;

export class Sky {
  constructor(gfx, world, profile) {
    this.gfx = gfx; this.world = world; this.profile = profile;
    const scene = gfx.scene;
    this.hemi = new THREE.HemisphereLight(0x8f86ff, 0x3a2550, 2);
    this.sun = new THREE.DirectionalLight(0x9db4ff, 1.3);
    if (profile.shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(profile.shadowSize, profile.shadowSize);
      const s = this.sun.shadow.camera; s.left = -38; s.right = 38; s.top = 38; s.bottom = -38; s.near = 1; s.far = 260;
      this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    }
    scene.add(this.hemi, this.sun, this.sun.target);
    this.dir = new THREE.Vector3(-0.4, 0.8, 0.3).normalize();

    this.uniforms = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, uNight: { value: 1 }, sunDir: { value: this.dir.clone() }, sunCol: { value: new THREE.Color() } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top, hor, sunDir, sunCol; uniform float uNight; varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.0);
          vec3 c = mix(hor, top, pow(h, 0.42));
          c += hor * 0.35 * exp(-h * 9.0);                                       // halo de la ville à l'horizon
          vec3 g = floor(d * 140.0); float st = step(0.9965, hash(g)) * smoothstep(0.08, 0.3, d.y) * uNight;
          c += vec3(0.8, 0.85, 1.0) * st * (0.4 + 0.6 * hash(g + 3.0));          // étoiles
          float s = dot(d, sunDir); c += sunCol * (smoothstep(0.9985, 0.9993, s) * 1.6 + pow(max(s, 0.0), 24.0) * 0.25);
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    this.dome.scale.setScalar(profile.far * 0.9);
    scene.add(this.dome);
    scene.background = null;
    this.environment();
    this._last = -1;
  }

  /** Carte d'environnement procédurale (lueurs de néon) : donne leurs reflets aux sols mouillés et aux carrosseries. */
  environment() {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x0c0818);
    const cols = [0xff2bd6, 0x3af0ff, 0xffb020, 0x9a5bff, 0xff4060, 0x3af0ff, 0xff2bd6, 0xffd9a0];
    cols.forEach((c, i) => {
      const a = i / cols.length * Math.PI * 2, m = new THREE.Mesh(new THREE.BoxGeometry(5, 3 + (i % 3) * 3, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) }));
      m.position.set(Math.cos(a) * 14, 1.5 + (i % 3) * 2, Math.sin(a) * 14); m.lookAt(0, m.position.y, 0); env.add(m);
    });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6a4aa0).multiplyScalar(1.6), side: THREE.DoubleSide }));
    top.position.y = 16; top.rotation.x = Math.PI / 2; env.add(top);
    const pm = new THREE.PMREMGenerator(this.gfx.renderer);
    this.gfx.scene.environment = pm.fromScene(env, 0.035).texture;
    pm.dispose();
  }

  /** minutes : heure de jeu ; focus : point suivi par les ombres ; cam : position de la caméra. */
  /** À appeler quand un réglage de confort change : le prochain update réapplique tout. */
  refresh() { this._last = -1; }
  update(minutes, focus, cam) {
    this.dome.position.copy(cam);
    const h = (minutes / 60) % 24;
    if (Math.abs(h - this._last) > 0.004 || this._last < 0) {
      this._last = h;
      let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1].h) i++;
      const a = KEYS[i], b = KEYS[i + 1], t = THREE.MathUtils.smoothstep((h - a.h) / Math.max(1e-6, b.h - a.h), 0, 1);
      const u = this.uniforms, scene = this.gfx.scene;
      u.top.value.lerpColors(a.top, b.top, t); u.hor.value.lerpColors(a.hor, b.hor, t);
      scene.fog.color.lerpColors(a.fog, b.fog, t);
      const night = lerp(a.night, b.night, t);
      scene.fog.density = this.profile.fog * (1 + 0.35 * night);
      this.hemi.intensity = lerp(a.hemi, b.hemi, t);
      this.hemi.color.lerpColors(a.top, b.top, t).lerp(new THREE.Color(0xffffff), 0.55);
      this.hemi.groundColor.lerpColors(a.fog, b.fog, t);
      this.sun.color.lerpColors(a.sunCol, b.sunCol, t); this.sun.intensity = lerp(a.sunI, b.sunI, t);
      scene.environmentIntensity = lerp(a.env, b.env, t) * this.gfx.reflK * (this.gfx.calm ? 0.5 : 1);
      this.gfx.renderer.toneMappingExposure = lerp(a.exp, b.exp, t) * this.gfx.exposureK;
      // soleil le jour (6 h → 18 h), lune la nuit, toujours assez haut pour des ombres lisibles
      const day = h > 6 && h < 18.5, ang = day ? (h - 6) / 12.5 * Math.PI : ((h + 5.5) % 24) / 11.5 * Math.PI;
      this.dir.set(Math.cos(ang) * 0.75, Math.max(0.28, Math.sin(ang)), 0.35).normalize();
      u.sunDir.value.copy(this.dir); u.sunCol.value.copy(this.sun.color); u.uNight.value = night;
      this.night = night;
      this.world.setNight(night);
    }
    this.sun.position.copy(focus).addScaledVector(this.dir, 110);
    this.sun.target.position.copy(focus);
  }
}
