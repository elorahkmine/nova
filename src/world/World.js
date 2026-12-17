import * as THREE from 'three';

// Premier quartier : grille de pâtés de maisons, rues, place centrale, enseignes néon.
// Toutes les surfaces solides sont déclarées comme colliders (Box3) : utilisées par le joueur
// et la caméra. Le monde est généré de façon déterministe (graine fixe) pour rester identique
// d'une session à l'autre (positions sauvegardées cohérentes).

export const BLOCK = 30;      // taille d'un pâté
export const STREET = 12;     // largeur des rues
export const PITCH = BLOCK + STREET;
export const RANGE = 3;       // pâtés de -RANGE à +RANGE
export const LIMIT = (RANGE + 0.5) * PITCH - 2;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const NEON = [0xff2bd6, 0x3af0ff, 0xffb020, 0x7cff4f, 0x9a5bff, 0xff4060];
const SIGNS = ['KAIJU NOODLES', 'NEON LOTUS', 'SYNTH//BAR', 'HOTEL ORBITAL', 'DATA BAZAAR', 'ZERO KELVIN',
  'PULSE CLUB', 'MEDI+CORP', 'RAMEN 24H', 'CHROME DOLLS', 'VOID ARCADE', 'NOVA TRANSIT'];

function windowTexture(r, lit, tint) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#0d0c16'; g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    const on = r() < lit;
    const warm = r() < 0.6;
    g.fillStyle = on ? (warm ? '#ffd9a0' : tint) : '#1a1a2a';
    g.globalAlpha = on ? 0.55 + r() * 0.45 : 1;
    g.fillRect(4 + x * 15, 5 + y * 15.5, 10, 10);
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function signTexture(text, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  const hex = '#' + color.toString(16).padStart(6, '0');
  g.fillStyle = 'rgba(5,3,12,0.85)'; g.fillRect(0, 0, 512, 96);
  g.strokeStyle = hex; g.lineWidth = 5; g.strokeRect(4, 4, 504, 88);
  g.font = 'bold 54px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = hex; g.shadowBlur = 18; g.fillStyle = '#fff'; g.fillText(text, 256, 50, 480);
  g.shadowBlur = 0; g.fillStyle = hex; g.globalAlpha = 0.35; g.fillText(text, 256, 50, 480);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function asphaltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1b24'; g.fillRect(0, 0, 256, 256);
  const r = rng(7);
  for (let i = 0; i < 2500; i++) { const v = 20 + r() * 30; g.fillStyle = `rgb(${v},${v},${v + 6})`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.anisotropy = 8;
  return t;
}

export class World {
  constructor(scene, profile) {
    this.scene = scene;
    this.profile = profile;
    this.colliders = [];   // { box: Box3 }
    this.animated = [];    // fonctions appelées chaque frame
    this.lampCount = 0;
    this.spawn = new THREE.Vector3(0, 0.15, 8);
  }

  addBox(w, h, d, x, y, z, mat, { solid = true, shadow = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    if (this.profile.shadows && shadow) { m.castShadow = true; m.receiveShadow = true; }
    else if (this.profile.shadows) m.receiveShadow = true;
    this.scene.add(m);
    if (solid) this.colliders.push({ box: new THREE.Box3().setFromObject(m) });
    return m;
  }

  async build(progress = () => {}) {
    const r = rng(1337);
    this.lights();
    this.ground();
    progress(0.3, 'Rues');
    const tints = ['#3af0ff', '#ff2bd6', '#b28cff'];
    const facades = [];
    for (let i = 0; i < 6; i++) facades.push(windowTexture(rng(100 + i), 0.25 + i * 0.07, tints[i % 3]));
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x15141d, roughness: 0.9 });
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x2b2a35, roughness: 0.55, metalness: 0.1 });
    let signIndex = 0;
    for (let bx = -RANGE; bx <= RANGE; bx++) {
      for (let bz = -RANGE; bz <= RANGE; bz++) {
        const cx = bx * PITCH, cz = bz * PITCH;
        // trottoir (marche de 15 cm, franchissable)
        this.addBox(BLOCK, 0.15, BLOCK, cx, 0, cz, sidewalkMat, { shadow: false });
        if (bx === 0 && bz === 0) { this.plaza(cx, cz); continue; }
        // 1 ou 4 bâtiments par pâté
        const split = r() < 0.5 ? 1 : 2;
        const cell = (BLOCK - 4) / split;
        for (let ix = 0; ix < split; ix++) for (let iz = 0; iz < split; iz++) {
          const w = cell - 1 - r() * 3, d = cell - 1 - r() * 3;
          const dist = Math.hypot(bx, bz);
          const h = 10 + r() * (25 + dist * 14) + (r() < 0.12 ? 50 : 0);
          const x = cx - (BLOCK - 4) / 2 + cell * (ix + 0.5);
          const z = cz - (BLOCK - 4) / 2 + cell * (iz + 0.5);
          const tex = facades[Math.floor(r() * facades.length)].clone();
          tex.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 8)));
          tex.needsUpdate = true;
          const side = new THREE.MeshStandardMaterial({
            map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9,
            roughness: 0.45, metalness: 0.2, color: 0x8a8aa0,
          });
          this.addBox(w, h, d, x, 0.15, z, [side, side, roofMat, roofMat, side, side]);
          // enseigne néon sur la façade côté rue
          if (r() < 0.55) {
            const col = NEON[Math.floor(r() * NEON.length)];
            const txt = SIGNS[signIndex++ % SIGNS.length];
            const mat = new THREE.MeshBasicMaterial({ map: signTexture(txt, col), toneMapped: false, transparent: true });
            const sw = Math.min(w * 0.85, 9);
            const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 96 / 512), mat);
            const faceZ = (iz === split - 1) ? 1 : -1;
            sign.position.set(x, 4 + r() * 4, z + faceZ * (d / 2 + 0.05));
            if (faceZ < 0) sign.rotation.y = Math.PI;
            this.scene.add(sign);
          }
          // bande néon verticale sur une arête
          if (r() < 0.35) {
            const col = NEON[Math.floor(r() * NEON.length)];
            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, h * 0.8, 0.25),
              new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
            strip.position.set(x + w / 2, 0.15 + h * 0.45, z + d / 2);
            this.scene.add(strip);
          }
        }
        if ((bx + bz) % 2 === 0) this.streetLamp(cx + BLOCK / 2 + 1, cz + BLOCK / 2 + 1, r);
      }
      progress(0.3 + 0.6 * (bx + RANGE + 1) / (2 * RANGE + 1), 'Bâtiments');
      await new Promise(requestAnimationFrame); // laisse respirer l'écran de chargement
    }
    this.bounds();
    progress(1, 'Prêt');
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight(0x8f86ff, 0x3a2550, 2.2));
    const moon = new THREE.DirectionalLight(0x9db4ff, 1.6);
    moon.position.set(-40, 80, 30);
    if (this.profile.shadows) {
      moon.castShadow = true;
      moon.shadow.mapSize.set(this.profile.shadowSize, this.profile.shadowSize);
      const s = moon.shadow.camera; s.left = -40; s.right = 40; s.top = 40; s.bottom = -40; s.near = 1; s.far = 220;
      moon.shadow.bias = -0.0005;
    }
    this.scene.add(moon); this.scene.add(moon.target);
    this.moon = moon;
  }

  /** La zone d'ombre suit le joueur (ombres nettes là où on regarde, coût constant). */
  followShadows(p) {
    if (!this.moon.castShadow) return;
    this.moon.position.set(p.x - 40, p.y + 80, p.z + 30);
    this.moon.target.position.copy(p);
  }

  ground() {
    const mat = new THREE.MeshStandardMaterial({ map: asphaltTexture(), color: 0xb0b0c4, roughness: 0.3, metalness: 0.15 });
    const size = (RANGE * 2 + 3) * PITCH;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = this.profile.shadows;
    this.scene.add(g);
    // marquages au sol (axe des rues)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x55536a });
    for (let i = -RANGE; i < RANGE; i++) {
      const c = (i + 0.5) * PITCH;
      for (const [w, d, x, z] of [[0.25, size, c, 0], [size, 0.25, 0, c]]) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
        l.rotation.x = -Math.PI / 2; l.position.set(x, 0.01, z); this.scene.add(l);
      }
    }
  }

  streetLamp(x, z, r) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x222230, metalness: 0.8, roughness: 0.4 });
    this.addBox(0.25, 6, 0.25, x, 0, z, mat);
    const col = NEON[Math.floor(r() * 2)];
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.4), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    head.position.set(x - 0.7, 6, z); this.scene.add(head);
    if (this.lampCount < this.profile.lights && Math.hypot(x, z) < 110) {
      const l = new THREE.PointLight(col, 90, 26, 2);
      l.position.set(x - 0.7, 5.6, z); this.scene.add(l); this.lampCount++;
    }
  }

  plaza(cx, cz) {
    const metal = new THREE.MeshStandardMaterial({ color: 0x4a4a6a, metalness: 0.4, roughness: 0.35 });
    const crate = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.8, metalness: 0.2 });
    // socle central + hologramme
    this.addBox(6, 0.6, 6, cx, 0.15, cz - 6, metal);
    const holo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 1),
      new THREE.MeshBasicMaterial({ color: 0x3af0ff, wireframe: true, transparent: true, opacity: 0.8, toneMapped: false }));
    holo.position.set(cx, 3.4, cz - 6);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.05, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xff2bd6, toneMapped: false }));
    ring.position.copy(holo.position); ring.rotation.x = Math.PI / 2;
    this.scene.add(holo, ring);
    const glow = new THREE.PointLight(0x3af0ff, 120, 22, 2); glow.position.copy(holo.position); this.scene.add(glow);
    this.animated.push((t) => { holo.rotation.y = t * 0.6; holo.rotation.x = Math.sin(t * 0.4) * 0.3;
      ring.position.y = 3.4 + Math.sin(t * 1.3) * 0.4; ring.scale.setScalar(1 + Math.sin(t * 2) * 0.05); });
    // parcours de caisses pour tester saut / montée
    const steps = [[1.4, 1, 1.4, 6, 4], [1.4, 1, 1.4, 8, 3], [1.4, 2, 1.4, 9.8, 1.5], [3, 3, 3, 12, -1]];
    for (const [w, h, d, x, z] of steps) this.addBox(w, h, d, cx + x, 0.15, cz + z, crate);
    // bancs
    for (const s of [-1, 1]) this.addBox(3, 0.5, 0.7, cx + s * 7, 0.15, cz + 11, metal);
    // kiosque néon
    this.addBox(3, 3, 2, cx - 9, 0.15, cz - 2, metal);
    const k = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.56), new THREE.MeshBasicMaterial({ map: signTexture('INFO', 0x7cff4f), toneMapped: false }));
    k.position.set(cx - 9, 2.6, cz - 0.94); this.scene.add(k);
  }

  bounds() {
    // murs invisibles en bordure du quartier
    const L = LIMIT + 1, H = 60;
    for (const [x, z, w, d] of [[0, L, L * 2, 1], [0, -L, L * 2, 1], [L, 0, 1, L * 2], [-L, 0, 1, L * 2]]) {
      this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - w / 2, -1, z - d / 2), new THREE.Vector3(x + w / 2, H, z + d / 2)) });
    }
  }

  update(t) { for (const f of this.animated) f(t); }
}
