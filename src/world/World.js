import * as THREE from 'three';
import { Batch, uvBox, atlasPlane } from './Batch.js';
import * as T from './Textures.js';
import { buildBar } from './Interior.js';
import { buildHome } from './Home.js';
import { buildVenue, venueFor, faceName } from './Venues.js';

// Quartier « Néon-Lotus » : 3 × 3 pâtés reliés par des rues, place centrale, ceinture de tours.
// Génération déterministe (graine fixe) : le monde est identique d'une session à l'autre, donc
// les positions sauvegardées restent valides. Toute surface solide est un collider (Box3).

export const BLOCK = 34, STREET = 14, PITCH = BLOCK + STREET, RANGE = 1;
export const ZONE = 14;                 // demi-largeur de la zone bâtie d'un pâté (trottoir de 3 m autour)
export const LIMIT = 79;                // demi-largeur de la zone jouable
const GROUND = 0.15;                    // hauteur des trottoirs
const PODIUM = 4.5, FLOOR2 = 6.4;       // rez-de-chaussée commercial ; 2 étages = 1 tuile de façade

export const NEON = [0xff2bd6, 0x3af0ff, 0xffb020, 0x7cff4f, 0x9a5bff, 0xff4060];
const SIGNS = ['KAIJU NOODLES', 'NEON LOTUS', 'SYNTH//BAR', 'HOTEL ORBITAL', 'DATA BAZAAR', 'ZERO KELVIN', 'PULSE CLUB', 'MEDI+CORP',
  'RAMEN 24H', 'CHROME ATELIER', 'VOID ARCADE', 'NOVA TRANSIT', 'ラーメン', 'GHOST MARKET', 'KARAOKE 9', 'CYBER CLINIC']
  .map((text, i) => ({ text, color: NEON[i % NEON.length] }));
const BLADES = ['バー', 'ホテル', 'RAMEN', 'CLUB', '電気', 'NOVA', 'カフェ', 'TECH'].map((text, i) => ({ text, color: NEON[(i + 2) % NEON.length] }));
const TINTS = { tower: [0xffffff, 0xbfd8ff, 0xd8c8ff, 0xa8e8e8], resid: [0xffffff, 0xe8d8c8, 0xc8d0e0, 0xe0c8d0, 0xd0e0d0], shop: [0xffffff, 0xd8d8f0, 0xf0d8d8], tech: [0xffffff, 0xc8d8e8, 0xe0d0c0] };

const _o = new THREE.Object3D();
/** Matrice de transformation (position, rotation Y, puis rotation X optionnelle). */
function M(x, y, z, ry = 0, rx = 0, s = 1) {
  _o.position.set(x, y, z); _o.rotation.set(rx, ry, 0, 'YXZ'); _o.scale.setScalar(s); _o.updateMatrix();
  return _o.matrix.clone();
}
const pick = (r, a) => a[Math.floor(r() * a.length)];

export class World {
  constructor(scene, profile) {
    this.scene = scene; this.profile = profile;
    this.colliders = [];        // { box: Box3, off?: bool }
    this.animated = [];         // f(t, dt, positionJoueur)
    this.interactables = [];    // objets utilisables (sièges, véhicules…), lus par InteractionManager
    this.nightMats = [];        // matériaux dont l'émission suit le cycle jour/nuit
    this.lampLights = []; this.glowLights = []; this.glowMats = []; this.glow = 1;
    this.sidewalkLoops = [];    // circuits piétons (PNJ)
    this.lots = [];             // terrains bâtis : { x0, x1, z0, z1, type, faces, k } (audit, intérieurs)
    this.batch = new Batch();
    this.spawn = new THREE.Vector3(0, GROUND, 8);
    this.night = 1;
  }

  // ---------- aides de construction ----------
  solid(x0, y0, z0, x1, y1, z1) {
    const c = { box: new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)) };
    this.colliders.push(c); return c;
  }
  /** Boîte posée sur y (base), ajoutée au lot du matériau `key`. */
  box(key, w, h, d, x, y, z, { tile, color, solid = false, ry = 0 } = {}) {
    const g = tile ? uvBox(w, h, d, tile[0], tile[1]) : new THREE.BoxGeometry(w, h, d);
    this.batch.add(key, g, M(x, y + h / 2, z, ry), color);
    if (solid) {
      const hw = ry ? d / 2 : w / 2, hd = ry ? w / 2 : d / 2;   // ry = 0 ou ±90° uniquement pour les solides
      this.solid(x - hw, y, z - hd, x + hw, y + h, z + hd);
    }
  }
  cyl(key, r, h, x, y, z, color, seg = 8) { this.batch.add(key, new THREE.CylinderGeometry(r, r, h, seg), M(x, y + h / 2, z), color); }
  lit(p) {                      // matériau éclairé : version économique en profil Performance
    if (!this.profile.cheap) return new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
    const { roughness, metalness, ...q } = p; void roughness; void metalness;
    return new THREE.MeshLambertMaterial({ vertexColors: true, ...q });
  }
  nightMat(m, day, night) { this.nightMats.push({ m, day, night }); m.emissiveIntensity = night; return m; }

  materials() {
    const sh = this.profile.shadows, mats = this.mats = {};
    const def = (key, material, cast = sh, receive = sh) => { mats[key] = { material, cast, receive }; return material; };
    let seed = 40;
    for (const [style, n] of [['tower', 2], ['resid', 2], ['shop', 1], ['tech', 1]]) for (let i = 0; i < n; i++) {
      const f = T.facade(style, seed++);
      const glass = style === 'tower';
      // relief des encadrements + vitres réfléchissantes (profils Équilibré et Maximum)
      const rl = this.profile.cheap ? {} : T.relief(f.map, f.emissive, { wall: glass ? 0.45 : 0.82, glass: 0.08, strength: glass ? 2 : 3.5 });
      def(`f_${style}${i}`, this.nightMat(this.lit({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff,
        ...(rl.normal ? { normalMap: rl.normal, roughnessMap: rl.rough, roughness: 1, metalness: glass ? 0.6 : 0.25 }
          : { roughness: glass ? 0.22 : 0.7, metalness: glass ? 0.55 : 0.1 }) }), 0.1, 1.15));
    }
    ['#ffb060', '#40e0ff', '#ff50c8'].forEach((glow, i) => {
      const t = T.storefront(70 + i, glow);
      def('store' + i, this.nightMat(this.lit({ map: t, emissiveMap: t, emissive: 0xffffff, roughness: 0.5, metalness: 0.15 }), 0.4, 0.9));
    });
    def('concrete', this.lit({ map: T.plain('#33333d', 3), roughness: 0.9, metalness: 0 }));
    def('metal', this.lit({ map: T.plain('#40445a', 4, 500), roughness: 0.5, metalness: 0.6 }));
    def('sidewalk', this.lit({ map: T.pavement(), roughness: 0.64, metalness: 0.08 }), false, sh);
    def('wood', this.lit({ map: T.plain('#8a6448', 5, 900), roughness: 0.6, metalness: 0 }));
    def('fabric', this.lit({ map: T.plain('#b8b0a8', 11, 1400, -20, 20), roughness: 0.95, metalness: 0 }));
    def('plaster', this.lit({ map: T.plain('#cfc8c0', 21, 260, -6, 6), roughness: 0.93, metalness: 0 }));   // enduit clair des intérieurs
    def('leather', this.lit({ map: T.plain('#7a1420', 6, 500, -10, 10), roughness: 0.5, metalness: 0.03 }));
    def('leaf', this.lit({ emissive: 0x0a5a4c, emissiveIntensity: 0.4, roughness: 0.8, metalness: 0, flatShading: true }));
    def('neon', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), false, false);
    def('paint', new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), false, false);
    def('signs', new THREE.MeshBasicMaterial({ map: T.signAtlas(SIGNS), toneMapped: false, transparent: true, side: THREE.DoubleSide }), false, false);
    def('blades', new THREE.MeshBasicMaterial({ map: T.bladeAtlas(BLADES), toneMapped: false, transparent: true, side: THREE.DoubleSide }), false, false);
    this.streakMat = def('streak', new THREE.MeshBasicMaterial({ map: T.glow(), vertexColors: true, transparent: true, opacity: 0.32,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }), false, false);
    def('glass', new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.16, roughness: 0.14, metalness: 0.6, depthWrite: false, side: THREE.DoubleSide }), false, false);
    const far = T.facade('tower', 99);
    this.farMat = def('far', new THREE.MeshBasicMaterial({ map: far.emissive, color: 0x8890b0 }), false, false);
  }

  async build(progress = () => {}) {
    const r = rng(2077);
    this.materials();
    progress(0.15, 'Chaussées');
    this.ground();
    await tick();
    progress(0.3, 'Immeubles');
    let n = 0;
    for (let bx = -RANGE; bx <= RANGE; bx++) for (let bz = -RANGE; bz <= RANGE; bz++) {
      this.block(bx, bz, r);
      progress(0.3 + 0.4 * (++n / 9), 'Immeubles');
      if (n % 3 === 0) await tick();
    }
    progress(0.72, 'Horizon');
    this.skyline(r);
    progress(0.8, 'Mobilier urbain');
    this.furniture(r);
    this.plaza(0, 0);
    await tick();
    progress(0.9, 'Assemblage');
    this.batch.build(this.scene, (key) => this.mats[key]);
    this.bounds();
    progress(1, 'Prêt');
  }

  // ---------- sol ----------
  ground() {
    const a = T.asphalt(), size = 460;
    for (const t of [a.map, a.rough, a.normal]) t.repeat.set(size / 16, size / 16);
    const mat = new THREE.MeshStandardMaterial({ map: a.map, roughnessMap: a.rough, roughness: 1, metalness: 0.3, color: 0xa8a8bc,
      normalMap: a.normal, normalScale: new THREE.Vector2(0.45, 0.45) });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    g.rotation.x = -Math.PI / 2; g.receiveShadow = this.profile.shadows; g.name = 'ground';
    this.scene.add(g);
    // marquages : axes en pointillés et passages piétons
    const roads = [-72, -24, 24, 72], cross = (v) => roads.some((c) => Math.abs(v - c) < 9);
    const quad = (w, d, x, z, col) => this.batch.add('paint', new THREE.PlaneGeometry(w, d), M(x, 0.02, z, 0, -Math.PI / 2), col);
    for (const c of roads) for (let v = -76; v < 76; v += 7) {
      if (cross(v + 1.5)) continue;
      quad(0.22, 3, c, v + 1.5, 0xd8c070); quad(3, 0.22, v + 1.5, c, 0xd8c070);
    }
    for (const cx of [-24, 24]) for (const cz of [-24, 24]) for (const s of [-1, 1]) for (let i = -2.5; i <= 2.5; i++) {
      quad(0.7, 3.2, cx + i * 1.6, cz + s * 9.2, 0xc8c8d8); quad(3.2, 0.7, cx + s * 9.2, cz + i * 1.6, 0xc8c8d8);
    }
  }

  // ---------- pâtés ----------
  block(bx, bz, r) {
    const cx = bx * PITCH, cz = bz * PITCH;
    this.box('sidewalk', BLOCK, GROUND, BLOCK, cx, 0, cz, { tile: [2, 2], solid: true });
    const e = BLOCK / 2 - 2.3;       // circuit piéton, entre façades et jardinières
    this.sidewalkLoops.push([[cx - e, cz - e], [cx + e, cz - e], [cx + e, cz + e], [cx - e, cz + e]]);
    if (bx === 0 && bz === 0) return;
    const isBar = bx === 1 && bz === 0;
    const pattern = isBar ? 1 : Math.floor(r() * 4);
    const lots = [];
    const xs = pattern === 0 || pattern === 2 ? [[-ZONE, ZONE]] : [[-ZONE, 0], [0, ZONE]];
    const zs = pattern === 0 || pattern === 1 ? [[-ZONE, ZONE]] : [[-ZONE, 0], [0, ZONE]];
    for (const [x0, x1] of xs) for (const [z0, z1] of zs) lots.push({ x0: cx + x0, x1: cx + x1, z0: cz + z0, z1: cz + z1, cx, cz });
    lots.forEach((lot, i) => {
      const big = (lot.x1 - lot.x0) * (lot.z1 - lot.z0) > 300;
      let type = big ? pick(r, ['tower', 'tower', 'tech', 'resid']) : pick(r, ['resid', 'resid', 'shop', 'shop', 'tech', 'tower']);
      const bar = isBar && i === 0, home = isBar && i === 1;
      if (bar) type = 'resid';
      const venue = venueFor(bx, bz, i);                               // bâtiment ouvert : son rez-de-chaussée est creusé, le reste ne change pas
      Object.assign(lot, { type, bx, bz, i, use: bar ? 'bar' : home ? 'home' : venue ? venue.id : '', venue }); this.lots.push(lot);
      this.building(lot, type, r, { hollow: bar || home || !!venue, keepDraw: home || !!venue });
      if (bar) buildBar(this, lot);
      if (venue) buildVenue(this, lot, venue);
      if (home) buildHome(this, lot);                                  // logement du joueur, voisin du bar
    });
  }

  /** Faces donnant sur la rue : { nx, nz, pos, a0, a1 } (normale, plan de façade, étendue). */
  streetFaces(lot) {
    const f = [], { x0, x1, z0, z1, cx, cz } = lot;
    if (x1 >= cx + ZONE - 0.01) f.push({ nx: 1, nz: 0, pos: x1, a0: z0, a1: z1 });
    if (x0 <= cx - ZONE + 0.01) f.push({ nx: -1, nz: 0, pos: x0, a0: z0, a1: z1 });
    if (z1 >= cz + ZONE - 0.01) f.push({ nx: 0, nz: 1, pos: z1, a0: x0, a1: x1 });
    if (z0 <= cz - ZONE + 0.01) f.push({ nx: 0, nz: -1, pos: z0, a0: x0, a1: x1 });
    return f;
  }
  /** Point du monde sur une face : `along` le long de la façade, `out` vers la rue. */
  onFace(f, along, out) { return f.nx ? [f.pos + f.nx * out, along] : [along, f.pos + f.nz * out]; }
  faceRy(f) { return f.nx ? f.nx * Math.PI / 2 : (f.nz > 0 ? 0 : Math.PI); }

  building(lot, type, r, { hollow = false, keepDraw = false } = {}) {
    const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0, x = (lot.x0 + lot.x1) / 2, z = (lot.z0 + lot.z1) / 2;
    const faces = this.streetFaces(lot), tint = pick(r, TINTS[type]), neon = pick(r, NEON);
    const k = { tower: 5 + Math.floor(r() * 9), resid: 2 + Math.floor(r() * 4), shop: 1 + Math.floor(r() * 2), tech: 3 + Math.floor(r() * 5) }[type];
    const up = k * FLOOR2, y1 = GROUND + PODIUM + 0.5, H = y1 + up;
    const fkey = `f_${type}${type === 'tower' || type === 'resid' ? Math.floor(r() * 2) : 0}`;
    // rez-de-chaussée commercial + bandeau
    if (!hollow) {
      this.box('store' + Math.floor(r() * 3), w, PODIUM, d, x, GROUND, z, { tile: [8, PODIUM] });
      this.solid(lot.x0, GROUND, lot.z0, lot.x1, H, lot.z1);
    } else { if (keepDraw) lot.store = Math.floor(r() * 3); this.solid(lot.x0, GROUND + PODIUM, lot.z0, lot.x1, H, lot.z1); }   // keepDraw : même tirage qu'un rez-de-chaussée plein, le reste du quartier ne bouge pas
    this.box('metal', w + 0.6, 0.5, d + 0.6, x, GROUND + PODIUM, z);
    // étages
    if (type === 'tower') {
      const h1 = FLOOR2 * Math.max(2, Math.round(k * 0.65)), h2 = up - h1;
      this.box(fkey, w - 1.5, h1, d - 1.5, x, y1, z, { tile: [8, FLOOR2], color: tint });
      this.box('metal', w - 1.2, 0.4, d - 1.2, x, y1 + h1, z);
      this.box(fkey, w - 5, h2, d - 5, x, y1 + h1 + 0.4, z, { tile: [8, FLOOR2], color: tint });
      const top = H + 0.4, cw = w - 5, cd = d - 5;
      for (const s of [-1, 1]) { this.box('neon', cw + 0.3, 0.25, 0.15, x, top, z + s * cd / 2, { color: neon }); this.box('neon', 0.15, 0.25, cd + 0.3, x + s * cw / 2, top, z, { color: neon }); }
      for (const [sx, sz] of [[-1, -1], [1, 1]]) this.box('neon', 0.18, h1 * 0.9, 0.18, x + sx * (w - 1.5) / 2, y1, z + sz * (d - 1.5) / 2, { color: neon });
      this.cyl('metal', 0.12, 9, x, top, z);
      this.beacon(x, top + 9.2, z);
    } else if (type === 'resid') {
      this.box(fkey, w - 0.6, up, d - 0.6, x, y1, z, { tile: [8, FLOOR2], color: tint });
      for (const f of faces) {                                       // balcons côté rue
        const len = f.a1 - f.a0 - 2.4, mid = (f.a0 + f.a1) / 2;
        for (let fl = 1; fl < k * 2; fl++) {
          if (r() < 0.25) continue;
          const y = y1 + fl * 3.2 - 0.1, [bx_, bz_] = this.onFace(f, mid, 0.25), [rx, rz] = this.onFace(f, mid, 0.82);
          this.box('concrete', f.nx ? 1.15 : len, 0.12, f.nx ? len : 1.15, bx_, y, bz_);
          this.box('metal', f.nx ? 0.05 : len, 0.95, f.nx ? len : 0.05, rx, y + 0.12, rz);
        }
      }
      this.box('concrete', w - 0.2, 0.7, d - 0.2, x, H, z);
      this.cyl('metal', 1.1, 2.2, x + w * 0.2, H + 0.7, z - d * 0.2, 0x8a7a70, 10);
      this.box('metal', 2, 1.2, 1.4, x - w * 0.2, H + 0.7, z + d * 0.15);
    } else if (type === 'shop') {
      this.box(fkey, w - 0.4, up, d - 0.4, x, y1, z, { tile: [8, FLOOR2], color: tint });
      this.box('concrete', w, 0.5, d, x, H, z);
      const f = faces[Math.floor(r() * faces.length)];
      if (f) this.billboard(f, H + 0.5, Math.min(f.a1 - f.a0 - 2, 11), r);
    } else {
      this.box(fkey, w - 0.8, up, d - 0.8, x, y1, z, { tile: [8, FLOOR2], color: tint });
      this.box('metal', w - 0.4, 0.6, d - 0.4, x, H, z);
      for (let i = 0; i < 3; i++) this.box('metal', 1.6 + r(), 1 + r() * 1.5, 1.6 + r(), x + (r() - 0.5) * (w - 4), H + 0.6, z + (r() - 0.5) * (d - 4));
      for (const f of faces.slice(0, 2)) for (let i = 0; i < 3; i++) {   // conduites verticales
        const [px, pz] = this.onFace(f, f.a0 + 1 + i * 0.7, -0.15);
        this.cyl('metal', 0.18, up, px, y1, pz, i === 1 ? 0xb06030 : 0xffffff);
      }
      for (const [sx, sz] of [[-1, 1], [1, -1]]) this.box('neon', 0.14, up, 0.14, x + sx * (w - 0.8) / 2, y1, z + sz * (d - 0.8) / 2, { color: neon });
    }
    this.details(lot, type, faces, k, y1, H, hollow);
    // enseignes, liserés et reflets sur la chaussée
    for (const f of faces) {
      const fw = f.a1 - f.a0, mid = (f.a0 + f.a1) / 2, ry = this.faceRy(f), col = pick(r, NEON);
      const [lx, lz] = this.onFace(f, mid, 0.34);
      this.box('neon', f.nx ? 0.06 : fw, 0.08, f.nx ? fw : 0.06, lx, GROUND + PODIUM - 0.05, lz, { color: col });
      if (r() < 0.8 && !(hollow && !lot.venue && f.nx === -1)) {
        const idx = Math.floor(r() * SIGNS.length), sw = Math.min(fw * 0.55, 7.5), along = mid + (r() - 0.5) * (fw - sw) * 0.6;
        this.sign(f, idx, sw, along, GROUND + PODIUM + 1.5);
      }
      if (r() < 0.6 && up > 8) {
        const idx = Math.floor(r() * BLADES.length), along = f.a0 + 1.5 + r() * (fw - 3), y = y1 + 2.2 + r() * Math.min(8, up - 8);
        const [px, pz] = this.onFace(f, along, 1.0);
        this.batch.add('blades', atlasPlane(1.15, 4.6, idx, 0, 8, 1), M(px, y + 2.3, pz, ry + Math.PI / 2));
        this.box('metal', f.nx ? 1.6 : 0.08, 0.08, f.nx ? 0.08 : 1.6, ...this.onFaceY(f, along, 0.8, y + 4.6));
        this.streak(f, along, 2.2, BLADES[idx].color, 0.55);
      }
    }
  }
  /** Détails d'architecture : corniches, auvents, climatiseurs, équipements de toiture. Tirage aléatoire séparé
   *  (propre au terrain) pour ne pas modifier la disposition déjà validée des enseignes. */
  details(lot, type, faces, k, y1, H, hollow) {
    const r = rng(9000 + Math.round(lot.x0 * 13 + lot.z0 * 7)), w = lot.x1 - lot.x0, d = lot.z1 - lot.z0, x = (lot.x0 + lot.x1) / 2, z = (lot.z0 + lot.z1) / 2;
    const AWN = [0xb03040, 0x2a8a90, 0xc08030, 0x5a4a9a, 0x308050, 0x9a9aa8];
    if (type !== 'tower') {                                          // corniches à chaque niveau double
      const inset = type === 'resid' ? 0.6 : type === 'shop' ? 0.4 : 0.8;
      for (let fl = 1; fl < k; fl++) this.box('concrete', w - inset + 0.16, 0.16, d - inset + 0.16, x, y1 + fl * FLOOR2 - 0.08, z, { color: 0xd8d4d0 });
    }
    for (const f of faces) {
      const fw = f.a1 - f.a0;
      const draw = !(lot.venue && faceName(f) === lot.venue.face);   // façade d'entrée d'un bâtiment ouvert : mêmes tirages, sans toile devant la vitrine
      if (!hollow || lot.venue) for (let a = f.a0 + 1.2; a + 3 < f.a1; ) {        // auvents de toile au-dessus des vitrines
        const len = 3 + r() * 3.5; if (a + len > f.a1 - 1) break;
        if (r() < 0.55) {
          const col = pick(r, AWN), [ax, az] = this.onFace(f, a + len / 2, 0.75), y = GROUND + PODIUM - 1.05;
          if (draw) this.box('fabric', f.nx ? 1.5 : len, 0.07, f.nx ? len : 1.5, ax, y, az, { color: col });
          const [vx, vz] = this.onFace(f, a + len / 2, 1.48);
          if (draw) this.box('fabric', f.nx ? 0.04 : len, 0.3, f.nx ? len : 0.04, vx, y - 0.28, vz, { color: col });
        }
        a += len + 0.8 + r() * 2;
      }
      if (type === 'resid' || type === 'shop') for (let i = 0, n = Math.floor(fw / 5); i < n; i++) {   // climatiseurs
        if (r() < 0.45) continue;
        const [cx_, cz_] = this.onFace(f, f.a0 + 1.5 + r() * (fw - 3), type === 'resid' ? -0.05 : 0.05), y = y1 + 0.5 + Math.floor(r() * k * 2) * 3.2;
        if (y > H - 1.5) continue;
        this.box('metal', f.nx ? 0.5 : 0.95, 0.62, f.nx ? 0.95 : 0.5, cx_, y, cz_, { color: 0xd0d0d8 });
      }
    }
    // toiture : antennes, gaines, réservoirs, garde-corps
    const top = H + (type === 'resid' ? 0.7 : type === 'shop' ? 0.5 : type === 'tech' ? 0.6 : 0);
    if (type !== 'tower') {
      for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
        const px = x + (r() - 0.5) * (w - 5), pz = z + (r() - 0.5) * (d - 5), h = 2 + r() * 4;
        this.cyl('metal', 0.04, h, px, top, pz);
        for (let b = 0; b < 3; b++) this.box('metal', 0.9 - b * 0.2, 0.03, 0.03, px, top + h - 0.3 - b * 0.35, pz);
      }
      for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++)
        this.box('metal', 0.5, 0.5, 3 + r() * 5, x + (r() - 0.5) * (w - 6), top, z + (r() - 0.5) * (d - 9), { color: 0xb8b8c4 });
      for (const s of [-1, 1]) {
        this.box('metal', w - 1, 0.05, 0.05, x, top + 0.9, z + s * (d / 2 - 0.5)); this.box('metal', 0.05, 0.05, d - 1, x + s * (w / 2 - 0.5), top + 0.9, z);
      }
    }
  }
  onFaceY(f, along, out, y) { const [x, z] = this.onFace(f, along, out); return [x, y, z]; }

  sign(f, idx, sw, along, y) {
    const [px, pz] = this.onFace(f, along, 0.4);
    this.batch.add('signs', atlasPlane(sw, sw / 4, idx % 2, Math.floor(idx / 2), 2, 8), M(px, y, pz, this.faceRy(f)));
    this.streak(f, along, sw * 0.9, SIGNS[idx].color, 1);
  }
  /** Reflet d'une source lumineuse sur la chaussée mouillée, devant la façade. */
  streak(f, along, width, color, strength) {
    const len = 10, [px, pz] = this.onFace(f, along, 3 + len / 2);
    const c = new THREE.Color(color).multiplyScalar(strength);
    this.batch.add('streak', new THREE.PlaneGeometry(width, len), M(px, 0.03, pz, this.faceRy(f), -Math.PI / 2), c);
  }

  billboard(f, y, size, r) {
    const kind = this.billboards ? this.billboards.length : 0;
    if (!this.billboards) this.billboards = [];
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: T.billboard(kind, 300 + kind) }, uTime: { value: 0 }, uPower: { value: 1 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform float uTime, uPower; varying vec2 vUv;
        void main(){ vec2 uv = vUv; float band = step(0.96, fract(uv.y * 3.0 - uTime * 0.35));
          uv.x += band * 0.02 * sin(uTime * 40.0);
          vec3 c = texture2D(map, uv).rgb; c *= 0.82 + 0.18 * sin(uv.y * 420.0 + uTime * 6.0);
          c *= 0.92 + 0.08 * sin(uTime * 13.0); float edge = smoothstep(0.0, 0.04, uv.x) * smoothstep(1.0, 0.96, uv.x);
          gl_FragColor = vec4(c * uPower * 1.25, (0.55 + 0.4 * max(c.r, max(c.g, c.b))) * edge); }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    const mid = (f.a0 + f.a1) / 2, [px, pz] = this.onFace(f, mid, -0.6);
    m.position.set(px, y + size / 2 + 1.2, pz); m.rotation.y = this.faceRy(f);
    this.scene.add(m); this.billboards.push(mat);
    for (const s of [-0.4, 0.4]) { const [sx, sz] = this.onFace(f, mid + s * size, -0.7); this.cyl('metal', 0.1, 1.3, sx, y, sz); }
    this.streak(f, mid, size * 0.8, pick(r, NEON), 0.9);
  }

  beacon(x, y, z) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3040, toneMapped: false }));
    m.position.set(x, y, z); this.scene.add(m); this.glowMats.push(m.material);
    const phase = (x * 7 + z * 3) % 2;
    this.animated.push((t) => { m.visible = ((t + phase) % 2) < 0.9; });
  }

  // ---------- ceinture de tours et horizon ----------
  skyline(r) {
    const row = (horizontal, sign) => {
      const from = horizontal ? -105 : -LIMIT, to = horizontal ? 105 : LIMIT;
      for (let a = from; a < to - 1;) {
        const w = Math.min(to - a, 18 + r() * 12), depth = 25, k = 6 + Math.floor(r() * 12), h = k * FLOOR2;
        const c = sign * (LIMIT + depth / 2), x = horizontal ? a + w / 2 : c, z = horizontal ? c : a + w / 2;
        const type = pick(r, ['tower', 'tower', 'tech', 'resid']);
        const key = `f_${type}${type === 'tech' ? 0 : Math.floor(r() * 2)}`;
        const bw = horizontal ? w : depth, bd = horizontal ? depth : w;
        this.box('store' + Math.floor(r() * 3), bw, PODIUM, bd, x, 0, z, { tile: [8, PODIUM] });
        this.box(key, bw - 0.6, h, bd - 0.6, x, PODIUM, z, { tile: [8, FLOOR2], color: pick(r, TINTS[type]) });
        this.solid(x - bw / 2, 0, z - bd / 2, x + bw / 2, h + PODIUM, z + bd / 2);
        const f = horizontal ? { nx: 0, nz: -sign, pos: sign * LIMIT, a0: a, a1: a + w } : { nx: -sign, nz: 0, pos: sign * LIMIT, a0: a, a1: a + w };
        if (r() < 0.7) { const idx = Math.floor(r() * SIGNS.length); this.sign(f, idx, Math.min(w * 0.5, 8), a + w / 2, PODIUM + 2 + r() * 6); }
        if (r() < 0.5) { const [nx_, nz_] = this.onFace(f, a + 0.3, 0.1); this.box('neon', 0.2, h * 0.8, 0.2, nx_, PODIUM, nz_, { color: pick(r, NEON) }); }
        if (r() < 0.3) this.beacon(x, h + PODIUM + 0.5, z);
        a += w;
      }
    };
    row(true, 1); row(true, -1); row(false, 1); row(false, -1);
    for (let i = 0; i < 46; i++) {                      // silhouettes lointaines, noyées dans la brume
      const a = (i / 46) * Math.PI * 2 + r() * 0.1, dist = 150 + r() * 90, w = 22 + r() * 26, h = 90 + r() * 190;
      this.box('far', w, h, w, Math.cos(a) * dist, 0, Math.sin(a) * dist, { tile: [16, 12.8], color: pick(r, [0xffffff, 0xff9ad8, 0x9fe8ff, 0xffd9a0]) });
    }
  }

  // ---------- mobilier urbain ----------
  furniture(r) {
    const lampAt = [];
    for (let bx = -RANGE; bx <= RANGE; bx++) for (let bz = -RANGE; bz <= RANGE; bz++) {
      const cx = bx * PITCH, cz = bz * PITCH, e = BLOCK / 2 - 0.9;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {            // lampadaires aux angles
        const x = cx + sx * e, z = cz + sz * e, col = (bx + bz) % 2 ? 0xff9ad8 : 0x9fe8ff;
        this.cyl('metal', 0.09, 6.4, x, GROUND, z);
        this.solid(x - 0.12, GROUND, z - 0.12, x + 0.12, 6.5, z + 0.12);
        this.box('metal', 0.1, 0.1, 1.9, x, GROUND + 6.3, z + sz * 0.9);
        this.box('neon', 0.34, 0.1, 1.3, x, GROUND + 6.18, z + sz * 1.2, { color: col });
        lampAt.push({ x, z: z + sz * 1.2, col, d: Math.hypot(x, z) });
      }
      if (bx === 0 && bz === 0) continue;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const s of [-7, 7]) {   // arbres en jardinière
        if (r() < 0.2) continue;
        let x = cx + nx * (BLOCK / 2 - 1) + (nz ? s : 0), z = cz + nz * (BLOCK / 2 - 1) + (nx ? s : 0);
        // une jardinière ne reste pas devant l'entrée d'un bâtiment ouvert : elle glisse le long du trottoir
        if ((this.venues || []).some((v) => Math.hypot(v.doorPos.x - x, v.doorPos.z - z) < 4)) { if (nz) x += Math.sign(s) * 3.6; else z += Math.sign(s) * 3.6; }
        this.tree(x, z, r);
      }
    }
    lampAt.sort((a, b) => a.d - b.d).slice(0, this.profile.lights).forEach((l) => {
      const p = new THREE.PointLight(l.col, 62, 26, 2); p.position.set(l.x, 5.9, l.z); this.scene.add(p); this.lampLights.push(p);
    });
    // distributeurs lumineux sur la place : [x, z, direction de la façade lumineuse]
    for (const [x, z, fx, fz, col] of [[-12.4, -7, 1, 0, NEON[1]], [12.4, 8, -1, 0, NEON[0]], [5, -12.4, 0, 1, NEON[2]]]) {
      this.box('metal', fx ? 0.8 : 1, 2, fx ? 1 : 0.8, x, GROUND, z, { solid: true });
      this.box('neon', fx ? 0.04 : 0.8, 1.2, fx ? 0.8 : 0.04, x + fx * 0.41, GROUND + 0.6, z + fz * 0.41, { color: new THREE.Color(col).multiplyScalar(0.7) });
    }
    // câbles tendus au-dessus des rues, avec lanternes
    for (let i = 0; i < 12; i++) {
      const horizontal = i % 2 === 0, road = pick(r, [-24, 24]), along = -60 + r() * 120, y = 8 + r() * 5;
      if (Math.abs(Math.abs(along) - 24) < 8) continue;
      const x = horizontal ? road : along, z = horizontal ? along : road;
      this.box('metal', horizontal ? 20 : 0.05, 0.05, horizontal ? 0.05 : 20, x, y, z);
      for (let k = -2; k <= 2; k += 2) this.box('neon', 0.3, 0.42, 0.3, x + (horizontal ? k * 3 : 0), y - 0.5, z + (horizontal ? 0 : k * 3), { color: pick(r, [NEON[2], NEON[5], NEON[0]]) });
    }
  }

  tree(x, z, r) {
    this.box('concrete', 1.3, 0.55, 1.3, x, GROUND, z, { solid: true });
    this.box('neon', 1.34, 0.05, 1.34, x, GROUND + 0.3, z, { color: 0x1a8a7a });
    const h = 2.6 + r() * 1.4;
    this.cyl('metal', 0.09, h, x, GROUND + 0.55, z, 0x6a5a50, 6);
    for (let i = 0; i < 5; i++) {
      const s = 0.42 + r() * 0.4;
      this.batch.add('leaf', new THREE.IcosahedronGeometry(1, 0), M(x + (r() - 0.5) * 1.1, GROUND + 0.55 + h + (r() - 0.35) * 0.8, z + (r() - 0.5) * 1.1, r() * 3, r() * 3, s),
        pick(r, [0x1c7a68, 0x249a80, 0x1c6a88, 0x1c7a68, 0x6a3a98]));
    }
  }

  // ---------- place centrale ----------
  plaza(cx, cz) {
    this.box('metal', 6, 0.6, 6, cx, GROUND, cz - 6, { solid: true, color: 0xb0b0d0 });
    for (const s of [-1, 1]) { this.box('neon', 6.1, 0.06, 0.06, cx, GROUND + 0.3, cz - 6 + s * 3.02, { color: NEON[1] }); this.box('neon', 0.06, 0.06, 6.1, cx + s * 3.02, GROUND + 0.3, cz - 6, { color: NEON[1] }); }
    const holo = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 1),
      new THREE.MeshBasicMaterial({ color: 0x3af0ff, wireframe: true, transparent: true, opacity: 0.8, toneMapped: false }));
    holo.position.set(cx, 3.4, cz - 6);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0xff2bd6, toneMapped: false }));
    ring.position.copy(holo.position); ring.rotation.x = Math.PI / 2;
    this.scene.add(holo, ring);
    const glow = new THREE.PointLight(0x3af0ff, 80, 22, 2); glow.position.copy(holo.position); this.scene.add(glow); this.glowLights.push({ l: glow, base: 80 });
    this.glowMats.push(ring.material, holo.material);
    this.animated.push((t) => { holo.rotation.y = t * 0.6; holo.rotation.x = Math.sin(t * 0.4) * 0.3;
      ring.position.y = 3.4 + Math.sin(t * 1.3) * 0.4; ring.scale.setScalar(1 + Math.sin(t * 2) * 0.05); });
    // caisses (parcours de saut)
    for (const [w, h, d, x, z] of [[1.4, 1, 1.4, 6, 4], [1.4, 1, 1.4, 8, 3], [1.4, 2, 1.4, 9.8, 1.5], [3, 3, 3, 12, -1]])
    {
      this.box('wood', w, h, d, cx + x, GROUND, cz + z, { solid: true, color: 0xc8b8a0 });
      for (const e of [-1, 1]) {                                   // liserés lumineux : volumes lisibles de nuit
        this.box('neon', w + 0.04, 0.05, 0.05, cx + x, GROUND + h - 0.05, cz + z + e * d / 2, { color: NEON[2] });
        this.box('neon', 0.05, 0.05, d + 0.04, cx + x + e * w / 2, GROUND + h - 0.05, cz + z, { color: NEON[2] });
      }
    }
    // bancs (utilisables) et kiosque
    for (const s of [-1, 1]) {
      this.box('metal', 3, 0.45, 0.7, cx + s * 7, GROUND, cz + 11, { solid: true, color: 0xc0c0e0 });
      this.box('neon', 3, 0.04, 0.04, cx + s * 7, GROUND + 0.05, cz + 10.64, { color: NEON[0] });
      this.box('metal', 3, 0.5, 0.1, cx + s * 7, GROUND + 0.45, cz + 11.3, { color: 0xc0c0e0 });
      for (const o of [-0.8, 0.8]) this.seat(cx + s * 7 + o, GROUND + 0.45, cz + 10.95, 0);
    }
    this.box('metal', 3, 3, 2, cx - 9, GROUND, cz - 2, { solid: true });
    this.batch.add('signs', atlasPlane(2.8, 0.7, 1, 5, 2, 8), M(cx - 9, 2.75, cz - 0.97, 0));
    // dallage lumineux et jardinières
    for (const s of [-1, 1]) { this.box('neon', 0.08, 0.02, 26, cx + s * 13, GROUND, cz, { color: 0x144a5a }); this.box('neon', 26, 0.02, 0.08, cx, GROUND, cz + s * 13, { color: 0x144a5a }); }
    const r = rng(9);
    for (const [x, z] of [[-13, -13], [13, -13], [-13, 13], [13, 13], [-13, 3], [2.6, 13.2]]) this.tree(cx + x, cz + z, r);
  }

  /** Déclare un siège utilisable : point d'assise et orientation du personnage assis. */
  seat(x, y, z, yaw) { this.interactables.push({ type: 'seat', pos: new THREE.Vector3(x, y, z), yaw, radius: 1.5, label: 'S\'asseoir' }); }

  bounds() {
    const L = LIMIT + 0.5, H = 80;
    for (const [x, z, w, d] of [[0, L, L * 2, 1], [0, -L, L * 2, 1], [L, 0, 1, L * 2], [-L, 0, 1, L * 2]])
      this.solid(x - w / 2, -1, z - d / 2, x + w / 2, H, z + d / 2);
  }

  /** Vrai si le point est à l'intérieur d'un obstacle haut (sert à valider une position sauvegardée). */
  blocked(p) {
    return this.colliders.some((c) => !c.off && c.box.max.y > p.y + 0.5 && c.box.min.y < p.y + 1.6 &&
      p.x > c.box.min.x && p.x < c.box.max.x && p.z > c.box.min.z && p.z < c.box.max.z);
  }

  /** `night` (0 jour → 1 nuit) pilote l'émission des fenêtres, vitrines et reflets. */
  setNight(n) {
    if (Math.abs(n - this.night) < 0.004 && this._nightSet) return;
    this.night = n; this._nightSet = true;
    const g = this.glow;
    for (const e of this.nightMats) e.m.emissiveIntensity = (e.day + (e.night - e.day) * n) * g;
    this.streakMat.opacity = (0.06 + 0.18 * n) * g;
    this.farMat.color.setScalar((0.25 + 0.45 * n) * (0.6 + 0.4 * g));
    for (const l of this.lampLights) l.intensity = 62 * n * g;
    if (this.billboards) for (const b of this.billboards) b.uniforms.uPower.value = (0.55 + 0.45 * n) * g;
  }
  /** Réglage « Intensité lumineuse » : néons, enseignes, fenêtres, lampadaires et lampes d'intérieur. 1 = plein éclat. */
  setGlow(g) {
    this.glow = g; this._nightSet = false; this.setNight(this.night ?? 1);
    for (const k of ['neon', 'signs', 'blades']) this.mats[k].material.color.setScalar(g);
    for (const m of this.glowMats) { m.userData.base ??= m.color.clone(); m.color.copy(m.userData.base).multiplyScalar(g); }
    for (const e of this.glowLights) e.l.intensity = e.base * g;
    this.home?.setMood(this.home.mood, g);
  }

  update(t, dt = 0, playerPos = null) {
    this.playerPos = playerPos;
    for (const f of this.animated) f(t, dt, playerPos);
    if (this.billboards) for (const b of this.billboards) b.uniforms.uTime.value = t;
  }
}

const rng = T.rng;
const tick = () => new Promise(requestAnimationFrame);
