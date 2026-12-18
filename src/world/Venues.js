import * as THREE from 'three';
import { atlasPlane } from './Batch.js';

// Intérieurs réutilisables : un même gros œuvre (salle creusée dans le rez-de-chaussée d'un immeuble existant, vitrine,
// porte coulissante automatique, sol, plafond, collisions, éclairage) reçoit un aménagement selon l'activité.
// Tout est écrit dans le repère de la façade (u le long de la rue, v vers le fond) : le module s'oriente sur
// n'importe laquelle des quatre faces d'un terrain. Le décor passe par les lots du monde (aucun appel de dessin
// en plus, hormis les deux vantaux de la porte).
const G = 0.15, H = 4.5, CEIL = G + H, RD = 9, DW = 1.15;
const CYAN = 0x3af0ff, PINK = 0xff2bd6, AMBER = 0xffb020, RED = 0xff3048;

/** Bâtiments ouverts : terrain (pâté bx, bz, rang i), façade d'entrée, activité. Les autres restent décoratifs. */
export const VENUES = [
  { id: 'market', name: 'DATA BAZAAR', kind: 'market', sign: 4, lot: [-1, 0, 0], face: '+x', color: CYAN, light: 0xcfe8ff },
  { id: 'boutique', name: 'CHROME ATELIER', kind: 'boutique', sign: 9, lot: [0, -1, 0], face: '+z', color: PINK, light: 0xffd8f0 },
  { id: 'noodles', name: 'KAIJU NOODLES', kind: 'noodles', sign: 0, lot: [0, 1, 1], face: '-z', color: AMBER, light: 0xffc890 },
];
export const venueFor = (bx, bz, i) => VENUES.find((v) => v.lot[0] === bx && v.lot[1] === bz && v.lot[2] === i) || null;
export const faceName = (f) => (f.nx ? (f.nx > 0 ? '+x' : '-x') : (f.nz > 0 ? '+z' : '-z'));

const M = (x, y, z, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function buildVenue(world, lot, def) {
  const f = world.streetFaces(lot).find((q) => faceName(q) === def.face);
  if (!f) return null;
  const D = f.nx ? lot.x1 - lot.x0 : lot.z1 - lot.z0;                               // profondeur du terrain derrière la façade
  const uc = (f.a0 + f.a1) / 2, RW = Math.min(f.a1 - f.a0 - 2, 12), r = rng(700 + def.sign * 31);
  // repère de façade → monde
  const P = (ru, v) => world.onFace(f, uc + ru, -v);
  const b = (key, su, h, sv, ru, y, v, o) => { const [x, z] = P(ru, v); world.box(key, f.nx ? sv : su, h, f.nx ? su : sv, x, y, z, o); };
  const solid = (ra, va, rb, vb, y0 = G, y1 = CEIL) => { const [xa, za] = P(ra, va), [xb, zb] = P(rb, vb); return world.solid(Math.min(xa, xb), y0, Math.min(za, zb), Math.max(xa, xb), y1, Math.max(za, zb)); };
  const cyl = (key, rad, h, ru, y, v, color, seg) => { const [x, z] = P(ru, v); world.cyl(key, rad, h, x, y, z, color, seg); };
  const neon = (su, h, sv, ru, y, v, color) => b('neon', su, h, sv, ru, y, v, { color });
  const yawTo = (du, dv) => Math.atan2(-(f.nx ? -f.nx * dv : du), -(f.nx ? du : -f.nz * dv));   // lacet d'un personnage tourné vers (du, dv)
  const vec = (ru, y, v) => { const [x, z] = P(ru, v); return new THREE.Vector3(x, y, z); };
  const seat = (ru, y, v, du, dv) => { const [x, z] = P(ru, v); world.seat(x, y, z, yawTo(du, dv)); };
  const npcSeat = (ru, y, v, du, dv) => ({ type: 'sit', pos: vec(ru + du * 0.3, y, v + dv * 0.3), yaw: yawTo(du, dv) });   // la racine (les pieds) est devant l'assise
  const stool = (ru, v, du, dv) => { cyl('metal', 0.05, 0.72, ru, G, v); cyl('leather', 0.24, 0.1, ru, G + 0.72, v, 0xffffff, 12); solid(ru - 0.15, v - 0.15, ru + 0.15, v + 0.15, G, G + 0.8); seat(ru, G + 0.82, v, du, dv); };
  const hw = RW / 2;

  // --- gros œuvre : le reste du rez-de-chaussée garde ses vitrines peintes, la salle est creusée derrière la façade ---
  const store = 'store' + (lot.store ?? 0), fill = (ra, va, rb, vb) => { if (rb - ra < 0.05 || vb - va < 0.05) return;
    b(store, rb - ra, H, vb - va, (ra + rb) / 2, G, (va + vb) / 2, { tile: [8, H] }); solid(ra, va, rb, vb); };
  fill(f.a0 - uc, 0, -hw, D); fill(hw, 0, f.a1 - uc, D); fill(-hw, RD, hw, D);
  const T = { market: { wall: ['concrete', 0xd4dce8], floor: ['concrete', 0xb8c0cc], ceil: 0x8a94a4 }, boutique: { wall: ['concrete', 0x4a3a58], floor: ['wood', 0x8a7a88], ceil: 0x2a2234 },
    noodles: { wall: ['wood', 0xc09070], floor: ['wood', 0xa08468], ceil: 0x4a3024 } }[def.kind];
  b(T.floor[0], RW, 0.03, RD, 0, G, RD / 2, { color: T.floor[1] });
  b('concrete', RW, 0.2, RD, 0, CEIL - 0.2, RD / 2, { color: T.ceil });
  for (const s of [-1, 1]) b(T.wall[0], 0.1, H, RD, s * (hw - 0.05), G, RD / 2, { color: T.wall[1] });
  b(T.wall[0], RW, H, 0.1, 0, G, RD - 0.05, { color: T.wall[1] });
  // façade vitrée de part et d'autre de la porte : allège, vitrage, meneaux, linteau
  for (const s of [-1, 1]) {
    const len = hw - DW, c = s * (DW + len / 2);
    b('metal', len, 0.9, 0.3, c, G, 0.15); b('glass', len, 2.7, 0.06, c, G + 0.9, 0.15);
    for (let k = 0; k <= 3; k++) b('metal', 0.08, 2.7, 0.12, s * (DW + k * len / 3), G + 0.9, 0.15);
    solid(Math.min(s * DW, s * hw), 0, Math.max(s * DW, s * hw), 0.3);
    neon(0.06, 3.4, 0.06, s * (DW + 0.03), G, -0.02, def.color);
  }
  b('metal', RW, 0.9, 0.3, 0, G + 3.6, 0.15);
  neon(2.4, 0.06, 0.06, 0, G + 3.55, -0.02, def.color);
  b('metal', 4, 0.12, 1.4, 0, G + 3.7, -0.7);                                                                                 // auvent
  { const [x, z] = P(0, -0.06); world.batch.add('signs', atlasPlane(3.4, 0.85, def.sign % 2, Math.floor(def.sign / 2), 2, 8), M(x, G + 4.28, z, world.faceRy(f))); }
  world.streak(f, uc, 5, def.color, 1.2);

  // --- porte coulissante automatique à deux vantaux ---
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.9 });
  const panels = [-1, 1].map((s) => { const p = new THREE.Mesh(new THREE.BoxGeometry(f.nx ? 0.06 : DW, 3.45, f.nx ? DW : 0.06), doorMat); p.position.copy(vec(s * DW / 2, G + 1.725, 0.15)); world.scene.add(p); return { p, s }; });
  const doorCol = solid(-DW, 0, DW, 0.3), dp = vec(0, G, 0.15), door = { open: 0, x: dp.x, z: dp.z };
  world.animated.push((t, dt, pp) => {
    const want = pp && Math.hypot(pp.x - door.x, pp.z - door.z) < 3.2 && pp.y < 2 ? 1 : 0;
    if (want === door.open) return;
    const before = door.open;
    door.open += Math.sign(want - door.open) * Math.min(Math.abs(want - door.open), dt * 2.2);
    for (const { p, s } of panels) { const [x, z] = P(s * (DW / 2 + door.open * 1.1), 0.15); p.position.x = x; p.position.z = z; }
    doorCol.off = door.open > 0.55;
    if (before === 0 || before === 1) world.onDoor?.(door);
  });

  // --- aménagement ---
  const npcSpots = [];
  for (const v of [2.2, 4.5, 6.8]) neon(RW - 2, 0.04, 0.1, 0, CEIL - 0.25, v, def.light);                                     // rampes au plafond
  if (def.kind === 'market') {
    // caisse près de l'entrée, vendeur derrière
    b('metal', 0.8, 1.0, 2.6, -4.4, G, 2.6, { solid: true, color: 0x9aa4b8 }); b('metal', 0.9, 0.05, 2.7, -4.4, G + 1.0, 2.6, { color: 0xe0e4f0 });
    b('metal', 0.34, 0.3, 0.4, -4.4, G + 1.05, 2.2, { color: 0x30343c }); neon(0.3, 0.2, 0.02, -4.36, G + 1.36, 2.2, CYAN);
    neon(0.04, 0.05, 2.6, -3.98, G + 0.12, 2.6, CYAN);
    npcSpots.push({ type: 'stand', pos: vec(-5.3, G, 2.6), yaw: yawTo(1, 0) });
    // gondoles garnies
    for (const ru of [-1.3, 1.3, 3.9]) {
      b('metal', 0.9, 1.75, 4.2, ru, G, 5.2, { solid: true, color: 0x8a92a4 });
      for (let lv = 0; lv < 4; lv++) for (const s of [-1, 1]) {
        b('metal', 0.26, 0.03, 4.2, ru + s * 0.56, G + 0.22 + lv * 0.42, 5.2, { color: 0xd0d4e0 });
        for (let v = 3.2; v < 7.2; v += 0.24 + r() * 0.14) neon(0.16, 0.2 + r() * 0.14, 0.16, ru + s * 0.56, G + 0.25 + lv * 0.42, v, new THREE.Color().setHSL(r(), 0.75, 0.5).multiplyScalar(0.6));
      }
      neon(0.9, 0.04, 0.04, ru, G + 1.78, 3.1, CYAN);
    }
    // armoires réfrigérées au fond
    b('metal', 9, 2.4, 0.7, 1.2, G, RD - 0.45, { solid: true, color: 0x6a7488 }); b('glass', 8.8, 2.0, 0.04, 1.2, G + 0.3, RD - 0.82);
    for (let k = 0; k <= 6; k++) b('metal', 0.06, 2.0, 0.08, -3.2 + k * 8.8 / 6, G + 0.3, RD - 0.84);
    for (let lv = 0; lv < 4; lv++) { neon(8.6, 0.03, 0.03, 1.2, G + 0.34 + lv * 0.5, RD - 0.78, 0x9af0ff);
      for (let u = -3; u < 5.4; u += 0.2 + r() * 0.12) neon(0.12, 0.26, 0.12, u, G + 0.37 + lv * 0.5, RD - 0.6, new THREE.Color().setHSL(0.45 + r() * 0.25, 0.7, 0.5).multiplyScalar(0.55)); }
    // coin café en vitrine : tablette et deux tabourets
    b('metal', 2.8, 0.05, 0.45, 3.9, G + 1.02, 0.62, { color: 0xe0e4f0 }); for (const u of [2.7, 5.1]) cyl('metal', 0.04, 1.02, u, G, 0.62);
    stool(3.3, 1.25, 0, -1); stool(4.5, 1.25, 0, -1);
    b('metal', 0.7, 1.9, 0.7, 5.4, G, 2.6, { solid: true, color: 0x2a3040 }); neon(0.5, 1.2, 0.02, 5.4, G + 0.5, 2.24, AMBER);   // distributeur de boissons
  } else if (def.kind === 'boutique') {
    // portants le long des murs
    for (const s of [-1, 1]) {
      const ru = s * (hw - 0.55);
      b('metal', 0.04, 0.04, 5, ru, G + 1.7, 4.4); for (const v of [1.9, 4.4, 6.9]) cyl('metal', 0.03, 1.72, ru, G, v);
      for (let v = 2.05; v < 6.8; v += 0.2 + r() * 0.08) { const h = 0.75 + r() * 0.55; b('fabric', 0.52, h, 0.05, ru, G + 1.66 - h, v, { color: new THREE.Color().setHSL(r(), 0.35 + r() * 0.5, 0.2 + r() * 0.45) }); }
      solid(ru - 0.28, 1.9, ru + 0.28, 6.9, G, G + 1.8);
      neon(0.04, 0.04, 5, s * (hw - 0.12), G + 2.3, 4.4, PINK);
    }
    // table de présentation
    b('wood', 2.4, 0.78, 1.2, 0.6, G, 4.3, { solid: true, color: 0xe0d4d8 });
    for (const [u, v] of [[-0.2, 4.1], [0.5, 4.5], [1.3, 4.1]]) for (let k = 0; k < 3 + Math.floor(r() * 3); k++) b('fabric', 0.5, 0.05, 0.38, u, G + 0.78 + k * 0.05, v, { color: new THREE.Color().setHSL(r(), 0.5, 0.3 + r() * 0.4) });
    neon(2.4, 0.03, 0.03, 0.6, G + 0.04, 3.68, PINK);
    // comptoir et vendeur au fond
    b('wood', 2.4, 1.0, 0.7, 3.6, G, RD - 2.0, { solid: true, color: 0x3a3044 }); b('metal', 2.5, 0.05, 0.8, 3.6, G + 1.0, RD - 2.0, { color: 0xe8d8f0 });
    neon(2.4, 0.04, 0.04, 3.6, G + 0.12, RD - 2.37, PINK);
    npcSpots.push({ type: 'stand', pos: vec(3.6, G, RD - 1.1), yaw: yawTo(0, -1) });
    // cabine d'essayage : cloisons, rideau tiré, psyché (panneau poli, sans reflet réel)
    for (const u of [-5.0, -2.6]) b('wood', 0.08, 2.4, 1.6, u, G, RD - 0.9, { solid: true, color: 0x3a3044 });
    b('metal', 2.4, 0.04, 0.04, -3.8, G + 2.38, RD - 1.68); b('fabric', 0.7, 2.2, 0.05, -4.6, G + 0.16, RD - 1.68, { color: 0x7a1440 });
    b('metal', 0.9, 1.9, 0.04, -3.8, G + 0.25, RD - 0.14, { color: 0xdfe6f4 }); neon(1.0, 0.04, 0.04, -3.8, G + 2.2, RD - 0.16, PINK);
    world.interactables.push({ type: 'dressing', pos: vec(-3.8, G, RD - 1.5), radius: 1.9, label: 'Essayer des vêtements', camYaw: yawTo(0, 1), stand: vec(-3.8, G, RD - 2.6) });
    // banquette d'attente en vitrine
    b('leather', 2.2, 0.42, 0.7, -3.2, G, 1.1, { solid: true }); seat(-3.7, G + 0.42, 1.1, 0, 1); seat(-2.7, G + 0.42, 1.1, 0, 1);
  } else {
    // comptoir à nouilles, cuisine ouverte derrière
    b('wood', 7, 1.1, 0.9, -2.2, G, RD - 2.7, { solid: true, color: 0x8a5a3a }); b('metal', 7.2, 0.05, 1.0, -2.2, G + 1.1, RD - 2.7, { color: 0xd8c8b8 });
    neon(7, 0.04, 0.04, -2.2, G + 0.12, RD - 3.17, AMBER);
    b('metal', 10, 0.95, 0.7, -0.6, G, RD - 0.5, { solid: true, color: 0xa0a4b0 });
    for (const u of [-4.2, -2.6, -1]) { cyl('metal', 0.26, 0.34, u, G + 0.95, RD - 0.5, 0xc8ccd8, 14); neon(0.36, 0.02, 0.36, u, G + 0.94, RD - 0.5, RED); }
    b('metal', 10, 0.5, 1.1, -0.6, CEIL - 1.3, RD - 0.6, { color: 0x70747e });                                               // hotte
    for (let k = 0; k < 6; k++) b('fabric', 1.0, 0.55, 0.03, -5.1 + k * 1.16, G + 2.35, RD - 3.15, { color: k % 2 ? 0x8a1420 : 0x1a2a5a });   // noren
    for (const u of [-4.6, -2.2, 0.2]) { neon(0.3, 0.4, 0.3, u, CEIL - 1.25, RD - 3.6, AMBER); cyl('metal', 0.01, 0.6, u, CEIL - 0.85, RD - 3.6); }   // lanternes
    npcSpots.push({ type: 'stand', pos: vec(-2.2, G, RD - 1.6), yaw: yawTo(0, -1) });
    for (const u of [-4.8, -3.3, -1.8, -0.3]) stool(u, RD - 3.7, 0, 1);
    // deux box avec banquettes le long du mur
    for (const tv of [2.3, 5.5]) {
      b('wood', 1.3, 0.74, 0.7, 4.6, G, tv, { solid: true, color: 0x9a6a44 }); neon(1.2, 0.02, 0.6, 4.6, G + 0.745, tv, new THREE.Color(AMBER).multiplyScalar(0.25));
      for (const s of [-1, 1]) {
        b('leather', 1.5, 0.42, 0.55, 4.6, G, tv + s * 1.25, { solid: true }); b('leather', 1.5, 0.5, 0.14, 4.6, G + 0.42, tv + s * 1.48);
        if (tv > 5 && s > 0) npcSpots.push(npcSeat(4.6, G + 0.42, tv + s * 1.25, 0, -s));
        else { seat(4.25, G + 0.42, tv + s * 1.25, 0, -s); seat(4.95, G + 0.42, tv + s * 1.25, 0, -s); }
      }
    }
    b('metal', 0.5, 1.3, 0.5, -5.4, G, 1.0, { solid: true, color: 0x30343c }); neon(0.36, 0.5, 0.02, -5.4, G + 0.7, 1.26, AMBER);   // borne de commande
  }

  const c = vec(0, G, RD / 2), venue = { ...def, lot, door, doorPos: dp, center: c, npcSpots, light: new THREE.Color(def.light),
    inside: (p) => { const v = f.nx ? (f.pos - p.x) * f.nx : (f.pos - p.z) * f.nz, u = (f.nx ? p.z : p.x) - uc; return v > 0.3 && v < RD && Math.abs(u) < hw && p.y < CEIL; },
    entry: vec(0, G, -1.6), spot: vec(0, G, 1.6), yawIn: yawTo(0, 1) };
  (world.venues ||= []).push(venue);
  // une seule lampe pour tous les intérieurs : elle éclaire celui dont le joueur est le plus proche (aucune recompilation, coût constant)
  if (!world.venueLight) {
    const l = world.venueLight = new THREE.PointLight(0xffffff, 150, 20, 2); l.position.set(c.x, G + 3.6, c.z); l.color.copy(venue.light); world.scene.add(l); world.glowLights.push({ l, base: 150 });
    let cur = venue;
    world.animated.push((t, dt, pp) => {
      if (!pp) return; let best = cur, bd = Infinity;
      for (const q of world.venues) { const d = (q.center.x - pp.x) ** 2 + (q.center.z - pp.z) ** 2; if (d < bd) { bd = d; best = q; } }
      if (best !== cur) { cur = best; l.position.set(cur.center.x, G + 3.6, cur.center.z); l.color.copy(cur.light); }
    });
  }
  return venue;
}
