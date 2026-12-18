import * as THREE from 'three';
import { atlasPlane } from './Batch.js';

// Premier intérieur visitable : le SYNTH//BAR, au rez-de-chaussée d'un immeuble face à la place.
// Le rez-de-chaussée est réellement creux : murs, vitrine transparente et porte coulissante qui
// s'ouvre à l'approche. Tout le décor passe par les lots du monde (aucun appel de dessin en plus,
// hormis la porte animée).
const G = 0.15, CEIL = 4.65;
const M = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));

export function buildBar(world, lot) {
  const x0 = lot.x0, x1 = lot.x1, Z = 9, mid = (x0 + x1) / 2, depth = x1 - x0;   // salle : x0..x1, z -9..9
  const b = (key, w, h, d, x, y, z, o) => world.box(key, w, h, d, x, y, z, o);
  const neon = (w, h, d, x, y, z, color) => b('neon', w, h, d, x, y, z, { color });
  const RED = 0xff3048, CYAN = 0x3af0ff, PINK = 0xff2bd6, AMBER = 0xffb020;

  // --- gros œuvre ---
  for (const s of [-1, 1]) b('store' + (s > 0 ? 0 : 2), depth, 4.5, 5, mid, G, s * 11.5, { tile: [8, 4.5], solid: true });   // commerces voisins
  for (const s of [-1, 1]) b('wood', depth, 4.5, 0.1, mid, G, s * (Z - 0.05), { color: 0xd08080 });                         // habillage des murs latéraux
  b('wood', 0.3, 4.5, Z * 2, x1 - 0.15, G, 0, { solid: true, color: 0xb06868 });                                             // mur du fond
  b('wood', depth - 0.3, 0.03, Z * 2, mid, G, 0, { color: 0xc09a88 });                                                       // parquet
  b('concrete', depth, 0.2, Z * 2, mid, CEIL - 0.2, 0, { color: 0x4a2a30 });                                                 // plafond
  for (const z of [-5, 0, 5]) world.batch.add('metal', new THREE.CylinderGeometry(0.22, 0.22, depth - 0.6, 10), M(mid, CEIL - 0.55, z, 0, 0, Math.PI / 2), 0xb04040); // gaines
  // façade vitrée : allège, vitrage, linteau, de part et d'autre de la porte
  for (const s of [-1, 1]) {
    const zc = s * (1.15 + (Z - 1.15) / 2), len = Z - 1.15;
    b('metal', 0.3, 0.9, len, x0 + 0.15, G, zc);
    b('glass', 0.06, 2.7, len, x0 + 0.15, G + 0.9, zc);
    for (let k = 0; k <= 3; k++) b('metal', 0.12, 2.7, 0.08, x0 + 0.15, G + 0.9, s * (1.15 + k * len / 3));
    world.solid(x0, G, Math.min(s * 1.15, s * Z), x0 + 0.3, CEIL, Math.max(s * 1.15, s * Z));
  }
  b('metal', 0.3, 0.9, Z * 2, x0 + 0.15, G + 3.6, 0);
  neon(0.06, 0.06, 2.4, x0 - 0.02, G + 3.55, 0, PINK);
  for (const s of [-1, 1]) neon(0.06, 3.4, 0.06, x0 - 0.02, G, s * 1.18, PINK);
  b('metal', 1.4, 0.12, 4, x0 - 0.7, G + 3.7, 0);                                                                            // auvent
  world.batch.add('signs', atlasPlane(6, 1.5, 0, 1, 2, 8), M(x0 - 0.1, G + 5.4, 0, -Math.PI / 2));                           // SYNTH//BAR
  world.streak({ nx: -1, nz: 0, pos: x0, a0: -Z, a1: Z }, 0, 5, PINK, 1.2);

  // --- porte coulissante automatique ---
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.9 });
  const panels = [-1, 1].map((s) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.45, 1.15), doorMat);
    p.position.set(x0 + 0.15, G + 1.725, s * 0.575); world.scene.add(p); return { p, s };
  });
  const doorCol = world.solid(x0, G, -1.15, x0 + 0.3, CEIL, 1.15);
  const door = world.barDoor = { open: 0, x: x0 + 0.15, z: 0 };
  world.animated.push((t, dt, pp) => {
    let want = pp && Math.hypot(pp.x - door.x, pp.z - door.z) < 3.4 && pp.y < 2 ? 1 : 0;
    for (const q of world.doorUsers || []) if (Math.hypot(q.x - door.x, q.z - door.z) < 2.6) want = 1;   // PNJ
    const before = door.open;
    door.open += Math.sign(want - door.open) * Math.min(Math.abs(want - door.open), dt * 2.2);
    for (const { p, s } of panels) p.position.z = s * (0.575 + door.open * 1.1);
    doorCol.off = door.open > 0.55;
    if ((before === 0 && door.open > 0) || (before === 1 && door.open < 1)) world.onDoor?.(door);
  });

  // --- comptoir, étagères, bouteilles ---
  const cx = x1 - 2.6;
  b('wood', 1, 1.1, 9, cx, G, -2, { solid: true, color: 0xc09080 });
  b('metal', 1.2, 0.06, 9.2, cx, G + 1.1, -2, { color: 0xd0d0f0 });
  neon(0.04, 0.05, 9, cx - 0.52, G + 0.12, -2, PINK); neon(0.04, 0.05, 9, cx - 0.62, G + 1.06, -2, CYAN);
  b('metal', 0.45, 2.7, 9, x1 - 0.55, G, -2, { color: 0x9090b0 });
  const r = rngLocal(55);
  for (let s = 0; s < 3; s++) {
    neon(0.04, 0.03, 9, x1 - 0.8, G + 1.25 + s * 0.6, -2, s === 1 ? CYAN : AMBER);
    for (let z = -6.2; z < 2.3; z += 0.22 + r() * 0.2)
      neon(0.1, 0.22 + r() * 0.16, 0.1, x1 - 0.9, G + 1.28 + s * 0.6, z, new THREE.Color().setHSL(r(), 0.8, 0.5).multiplyScalar(0.75));
  }
  for (let i = 0; i < 5; i++) {                                                                                              // tabourets
    const z = -6 + i * 2, x = cx - 1.05;
    world.cyl('metal', 0.05, 0.72, x, G, z); world.cyl('leather', 0.24, 0.1, x, G + 0.72, z, 0xffffff, 12);
    world.solid(x - 0.15, G, z - 0.15, x + 0.15, G + 0.8, z + 0.15);
    world.seat(x, G + 0.82, z, -Math.PI / 2);
    neon(0.12, 0.5, 0.12, cx, CEIL - 0.95, z, AMBER);                                                                        // suspensions
    world.cyl('metal', 0.01, 0.5, cx, CEIL - 0.5, z);
  }

  // --- salons : canapés de cuir rouge, tables basses lumineuses ---
  const npcSeats = [];
  for (const s of [-1, 1]) {
    const sx = x0 + 5, len = 5.2, zw = s * (Z - 0.1);
    b('leather', len, 0.42, 0.95, sx, G, zw - s * 0.62, { solid: true });
    b('leather', len, 0.62, 0.28, sx, G + 0.42, zw - s * 0.26);
    for (const e of [-1, 1]) b('leather', 0.3, 0.68, 1.0, sx + e * (len / 2 + 0.15), G, zw - s * 0.62, { solid: true });
    neon(len + 0.6, 0.04, 0.04, sx, G + 0.03, zw - s * 1.12, RED);
    const yaw = s > 0 ? 0 : Math.PI;
    for (const o of [-1.7, 0, 1.7]) {
      if (s > 0 && o === 1.7) npcSeats.push({ type: 'sit', pos: new THREE.Vector3(sx + o - Math.sin(yaw) * 0.3, G + 0.42, zw - s * 0.7 - Math.cos(yaw) * 0.3), yaw });   // la racine (les pieds) est devant l'assise
      else world.seat(sx + o, G + 0.42, zw - s * 0.7, yaw);
    }
    b('metal', 2.2, 0.4, 0.95, sx, G, zw - s * 2.1, { solid: true, color: 0x6a3038 });
    neon(2.0, 0.02, 0.75, sx, G + 0.4, zw - s * 2.1, new THREE.Color(RED).multiplyScalar(0.5));
    // art mural néon (cercles concentriques)
    const wall = zw - s * 0.08;
    for (const [rad, col] of [[1.0, CYAN], [0.68, CYAN], [0.3, PINK]])
      world.batch.add('neon', new THREE.TorusGeometry(rad, 0.035, 6, 40), M(sx + 3.9, G + 2.6, wall), col);
    for (let k = 0; k < 8; k++) world.batch.add('neon', new THREE.BoxGeometry(0.03, 0.34, 0.03), M(sx + 3.9 + Math.sin(k * Math.PI / 4) * 0.84, G + 2.6 + Math.cos(k * Math.PI / 4) * 0.84, wall, 0, 0, -k * Math.PI / 4), CYAN);
    neon(3, 0.05, 0.05, sx - 1, G + 3.2, wall, s > 0 ? RED : PINK);
  }
  // fauteuil isolé + enceinte lumineuse
  b('leather', 1.1, 0.42, 1.0, x0 + 1.6, G, 0 + 5.2, { solid: true }); b('leather', 0.28, 0.62, 1.0, x0 + 1.2, G + 0.42, 5.2);
  world.seat(x0 + 1.7, G + 0.42, 5.2, -Math.PI / 2);
  b('metal', 0.7, 1.5, 0.7, x1 - 1.0, G, 6.6, { solid: true });
  for (const y of [0.45, 1.05]) world.batch.add('neon', new THREE.TorusGeometry(0.2, 0.03, 6, 20), M(x1 - 1.36, G + y, 6.6, Math.PI / 2), y < 1 ? PINK : CYAN);

  for (const z of [-7.5, -2.5, 2.5, 7.5]) neon(depth - 2, 0.04, 0.08, mid, CEIL - 0.24, z, z * z > 30 ? 0xff3048 : 0xff9ad8);   // rampes au plafond
  // --- éclairage ---
  const warm = new THREE.PointLight(0xffa080, 200, 24, 2); warm.position.set(mid - 1, 3.6, 0); world.scene.add(warm); world.glowLights.push({ l: warm, base: 200 });
  if (!world.profile.cheap) { const cool = new THREE.PointLight(0x40d8ff, 55, 14, 2); cool.position.set(cx - 1, 3.2, -2); world.scene.add(cool); world.glowLights.push({ l: cool, base: 55 }); }

  world.bar = {
    center: new THREE.Vector3(mid, G, 0), door: new THREE.Vector3(x0, G, 0),
    inside: (p) => p.x > x0 + 0.3 && p.x < x1 && Math.abs(p.z) < Z && p.y < CEIL,
    npcSpots: [{ type: 'stand', pos: new THREE.Vector3(cx + 1.0, G, -2), yaw: Math.PI / 2 }, ...npcSeats],
  };
}

function rngLocal(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
