import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/addons/utils/BufferGeometryUtils.js';
import { Reflector } from '../../vendor/addons/objects/Reflector.js';

// Logement du joueur : un appartement au rez-de-chaussée, voisin du SYNTH//BAR, porte côté rue.
// Coin dressing (penderie ouverte, armoires, grand miroir), chambre, salon devant la baie vitrée.
// On s'y change réellement : le dressing et le miroir sont des objets utilisables qui ouvrent la
// garde-robe sans quitter la pièce. Le décor fixe passe par les lots du monde ; seuls la porte, le
// miroir et les rubans lumineux (dont la couleur se choisit) sont des objets à part.
const G = 0.15, H = 3.2, CEIL = G + H + 0.2, DEPTH = 9, FRONT = 4.5;
export const MOODS = [{ id: 'chaud', label: 'Chaude', led: 0xffc890, light: 0xffe6cc }, { id: 'neutre', label: 'Neutre', led: 0xf2f2ff, light: 0xffffff },
  { id: 'cyan', label: 'Cyan', led: 0x52d8f0, light: 0xd4f0ff }, { id: 'rose', label: 'Rose', led: 0xf070c8, light: 0xffdcf0 }];

export function buildHome(world, lot) {
  const x0 = lot.x0, x1 = lot.x1, z1 = lot.z1, za = z1 - DEPTH, zb = z1 - 0.3, xb = x1 - 0.3, mid = (x0 + x1) / 2, w = x1 - x0, zm = (za + zb) / 2;
  const b = (key, bw, h, d, x, y, z, o) => world.box(key, bw, h, d, x, y, z, o);
  const leds = [], led = (bw, h, d, x, y, z) => { const g = new THREE.BoxGeometry(bw, h, d); g.translate(x, y + h / 2, z); leds.push(g); };
  const WALL = 0xe8dccf, WOOD = 0xc8a488, DARK = 0x6a564a, OUT = 0x9a96a4, FRAME = 0x30323c;

  // --- gros œuvre ---
  b('store1', w, FRONT, za - lot.z0, mid, G, (lot.z0 + za) / 2, { tile: [8, FRONT], solid: true });      // reste du rez-de-chaussée : commerce voisin
  b('wood', w - 0.4, 0.03, DEPTH - 0.3, mid, G, zm, { tile: [5, 4] });                                   // parquet
  b('plaster', w, 0.2, DEPTH, mid, G + H, (za + z1) / 2, { color: 0xffffff });                           // plafond clair
  b('plaster', w, H, 0.1, mid, G, za + 0.05, { color: WALL });                                            // mur du fond
  b('plaster', 0.1, H, DEPTH, x0 + 0.05, G, (za + z1) / 2, { color: WALL }); world.solid(x0 - 0.2, G, za, x0 + 0.1, CEIL, z1);
  // façade sur rue (z = z1) : mur enduit, porte coulissante, intérieur clair
  const dx = x0 + 3, DW = 1.05, DH = 2.6;
  b('fabric', dx - DW - x0, FRONT, 0.3, (x0 + dx - DW) / 2, G, z1 - 0.15, { solid: true, color: OUT });
  b('fabric', x1 - dx - DW, FRONT, 0.3, (dx + DW + x1) / 2, G, z1 - 0.15, { solid: true, color: OUT });
  b('fabric', DW * 2, FRONT - DH, 0.3, dx, G + DH, z1 - 0.15, { color: OUT });
  b('plaster', x1 - dx - DW - 0.4, H, 0.04, (dx + DW + x1 - 0.4) / 2, G, z1 - 0.32, { color: WALL });      // doublage intérieur
  b('plaster', dx - DW - x0 - 0.1, H, 0.04, (x0 + 0.1 + dx - DW) / 2, G, z1 - 0.32, { color: WALL });
  b('neon', DW * 2 + 0.3, 0.05, 0.05, dx, G + DH + 0.06, z1 + 0.03, { color: 0x2a9aa8 });
  b('metal', 1.1, 0.5, 0.05, dx + 2.2, G + 1.5, z1 + 0.03, { color: FRAME });                             // plaque « domicile »
  b('neon', 0.5, 0.06, 0.02, dx + 2.2, G + 1.72, z1 + 0.07, { color: 0x2a9aa8 });
  // façade est (x = x1) : grande baie vitrée sur la ville
  const wz0 = za + 1.0, wz1 = zb - 0.8, wl = wz1 - wz0, wm = (wz0 + wz1) / 2, WH = 2.4;
  b('fabric', 0.3, FRONT, wz0 - za, x1 - 0.15, G, (za + wz0) / 2, { color: OUT }); b('fabric', 0.3, FRONT, z1 - wz1, x1 - 0.15, G, (wz1 + z1) / 2, { color: OUT });
  b('metal', 0.3, 0.4, wl, x1 - 0.15, G, wm, { color: 0x50525e }); b('fabric', 0.3, FRONT - 0.4 - WH, wl, x1 - 0.15, G + 0.4 + WH, wm, { color: OUT });
  b('glass', 0.05, WH, wl, x1 - 0.15, G + 0.4, wm);
  for (let k = 0; k <= 4; k++) b('metal', 0.1, WH, 0.07, x1 - 0.15, G + 0.4, wz0 + k * wl / 4, { color: FRAME });
  world.solid(x1 - 0.3, G, za, x1, CEIL, z1);
  world.solid(x0, G + H, za, x1, FRONT + G, z1);                     // plafond : la caméra ne passe pas au-dessus
  for (const s of [-1, 1]) b('fabric', 0.1, H - 0.1, 0.8, x1 - 0.45, G, s > 0 ? wz1 - 0.3 : wz0 + 0.3, { color: 0x8a8494 });   // rideaux

  // --- porte coulissante automatique ---
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a3e4a, roughness: 0.5, metalness: 0.5 });
  const panels = [-1, 1].map((s) => { const p = new THREE.Mesh(new THREE.BoxGeometry(DW, DH, 0.08), doorMat); p.position.set(dx + s * DW / 2, G + DH / 2, z1 - 0.15); world.scene.add(p); return { p, s }; });
  const doorCol = world.solid(dx - DW, G, z1 - 0.34, dx + DW, CEIL, z1), door = { open: 0, x: dx, z: z1 - 0.15 };
  world.animated.push((t, dt, pp) => {
    const want = pp && Math.hypot(pp.x - door.x, pp.z - door.z) < 3 && pp.y < 2 ? 1 : 0, before = door.open;
    door.open += Math.sign(want - door.open) * Math.min(Math.abs(want - door.open), dt * 2.2);
    for (const { p, s } of panels) p.position.x = dx + s * (DW / 2 + door.open * (DW - 0.07));
    doorCol.off = door.open > 0.55;
    if ((before === 0 && door.open > 0) || (before === 1 && door.open < 1)) world.onDoor?.(door);
  });

  // --- dressing ouvert, le long du mur ouest ---
  const dz0 = za + 0.45, dl = 4.8, dzm = dz0 + dl / 2, dxf = x0 + 0.1, dd = 0.62, DH2 = 2.5, r = rngLocal(71);
  b('wood', 0.04, DH2, dl, dxf + 0.02, G, dzm, { color: DARK });                                          // fond
  b('wood', dd, 0.1, dl, dxf + dd / 2, G, dzm, { color: DARK }); b('wood', dd, 0.06, dl, dxf + dd / 2, G + DH2 - 0.06, dzm, { color: DARK });
  for (let k = 0; k <= 4; k++) b('wood', dd, DH2, 0.05, dxf + dd / 2, G, dz0 + k * dl / 4, { color: DARK });   // montants
  const CLOTH = [0x2a2c38, 0x3a3f5c, 0x7a1420, 0x101014, 0xe8e8f0, 0x70583a, 0x2a6a40, 0x9a5bff, 0x1a8a90, 0xc8c8d0];
  for (let k = 0; k < 4; k++) {
    const c = dz0 + (k + 0.5) * dl / 4, bw = dl / 4 - 0.08;
    b('wood', dd - 0.04, 0.04, bw, dxf + dd / 2, G + 2.05, c, { color: WOOD }); led(0.04, 0.025, bw - 0.1, dxf + dd - 0.06, G + 2.02, c);     // tablette haute + ruban
    for (let i = 0; i < 2; i++) b('fabric', 0.42, 0.24, 0.46, dxf + 0.3, G + 2.09, c - 0.27 + i * 0.54, { color: i ? 0xd8d0c4 : 0x8a8478 });   // boîtes de rangement
    if (k % 2 === 0) {                                                                                                                     // penderie
      world.batch.add('metal', new THREE.CylinderGeometry(0.015, 0.015, bw, 6), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(dxf + 0.32, G + 1.92, c), 0xd0d0e0);
      for (let z = c - bw / 2 + 0.1; z < c + bw / 2 - 0.05; z += 0.11 + r() * 0.05) { const h = 0.7 + r() * 0.35; b('fabric', 0.46, h, 0.05, dxf + 0.32, G + 1.88 - h, z, { color: CLOTH[Math.floor(r() * CLOTH.length)] }); }
      b('wood', dd - 0.04, 0.04, bw, dxf + dd / 2, G + 0.5, c, { color: WOOD }); led(0.04, 0.025, bw - 0.1, dxf + dd - 0.06, G + 0.47, c);
      for (let i = 0; i < 3; i++) for (const s of [-0.07, 0.07]) b('leather', 0.26, 0.1, 0.1, dxf + 0.3, G + 0.54, c - 0.36 + i * 0.36 + s, { color: [0x40302a, 0xe8e8f0, 0x101014][i] });   // chaussures
      for (let i = 0; i < 2; i++) for (const s of [-0.07, 0.07]) b('leather', 0.26, 0.16, 0.1, dxf + 0.3, G + 0.1, c - 0.27 + i * 0.54 + s, { color: i ? 0x101014 : 0x5a2a20 });        // bottes
    } else {                                                                                                                               // tablettes et tiroirs
      for (const y of [1.0, 1.5]) { b('wood', dd - 0.04, 0.04, bw, dxf + dd / 2, G + y, c, { color: WOOD }); led(0.04, 0.025, bw - 0.1, dxf + dd - 0.06, G + y - 0.03, c);
        for (let z = c - bw / 2 + 0.25; z < c + bw / 2 - 0.15; z += 0.42) { const n = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) b('fabric', 0.36, 0.055, 0.3, dxf + 0.3, G + y + 0.04 + i * 0.058, z, { color: CLOTH[Math.floor(r() * CLOTH.length)] }); } }
      for (const y of [0.1, 0.52]) { b('wood', dd - 0.02, 0.4, bw - 0.02, dxf + dd / 2, G + y, c, { color: WOOD }); b('metal', 0.02, 0.02, 0.4, dxf + dd, G + y + 0.3, c, { color: FRAME }); }
    }
  }
  led(0.04, 0.025, dl, dxf + dd - 0.04, G + 0.02, dzm);                                                   // ruban au sol
  world.solid(x0, G, dz0, dxf + dd, G + DH2, dz0 + dl);
  // --- grand miroir, à la suite du dressing ---
  const mz = dz0 + dl + 1.05, MW = 1.2, MH = 2.2, mx = x0 + 0.14;
  b('wood', 0.08, MH + 0.16, MW + 0.16, x0 + 0.1, G + 0.1, mz, { color: FRAME });
  for (const s of [-1, 1]) led(0.03, MH, 0.04, mx + 0.012, G + 0.18, mz + s * (MW / 2 + 0.035));
  led(0.03, 0.04, MW, mx + 0.012, G + 0.18 + MH, mz);
  let mirror = null;
  if (!world.profile.cheap) {                                        // vrai reflet, calculé seulement quand on est dans la pièce
    mirror = new Reflector(new THREE.PlaneGeometry(MW, MH), { textureWidth: 320, textureHeight: 640, color: 0xa8acb4, clipBias: 0.003, multisample: 0 });
    const draw = mirror.onBeforeRender; let tick = 0;                 // reflet rafraîchi une image sur deux, corps du joueur toujours visible dedans
    mirror.onBeforeRender = function (...a) { if (tick++ & 1) return; const s = world.reflectShow?.(); try { draw.apply(this, a); } finally { world.reflectHide?.(s); } };
    mirror.position.set(mx + 0.01, G + 0.18 + MH / 2, mz); mirror.rotation.y = Math.PI / 2; mirror.visible = false; world.scene.add(mirror);
  } else b('metal', 0.02, MH, MW, mx, G + 0.18, mz, { color: 0xc8ccd8 });
  // tapis et banc du coin dressing
  b('fabric', 2.3, 0.015, 3.4, x0 + 2.3, G + 0.03, dzm + 0.3, { color: 0xb8b2a8 });

  // --- armoires fermées, contre le mur du fond ---
  const ax = x0 + 2.75;
  b('wood', 2.6, DH2, 0.6, ax, G, za + 0.4, { solid: true, color: DARK });
  for (let k = -1; k <= 1; k++) b('metal', 0.015, DH2 - 0.2, 0.02, ax + k * 0.65, G + 0.1, za + 0.71, { color: 0x202228 });
  for (let k = 0; k < 4; k++) b('metal', 0.02, 0.3, 0.02, ax - 0.975 + k * 0.65 + (k % 2 ? -0.26 : 0.26), G + 1.1, za + 0.72, { color: 0xb0b0c0 });
  led(2.6, 0.025, 0.04, ax, G + 0.02, za + 0.72); led(2.6, 0.025, 0.04, ax, G + DH2 + 0.02, za + 0.5);
  // --- lit, tête de lit en bois, tables de chevet ---
  const bx = x0 + 7.6, bz = za + 1.3;
  b('wood', 4.4, 1.5, 0.08, bx, G, za + 0.14, { color: WOOD });                                           // panneau mural
  b('wood', 2.1, 0.28, 2.25, bx, G, bz, { solid: true, color: DARK });
  b('fabric', 1.9, 0.2, 2.05, bx, G + 0.28, bz, { color: 0xfff8f0 }); b('fabric', 1.94, 0.09, 1.35, bx, G + 0.46, bz + 0.38, { color: 0x6a6a78 });
  for (const s of [-1, 1]) b('fabric', 0.72, 0.13, 0.42, bx + s * 0.46, G + 0.48, bz - 0.74, { color: 0xf0e8e0 });
  b('fabric', 2.3, 0.95, 0.14, bx, G + 0.1, za + 0.24, { color: 0x5a5868 });                              // tête de lit capitonnée
  led(4.4, 0.03, 0.04, bx, G + 1.52, za + 0.16);
  for (const s of [-1, 1]) { const nx = bx + s * 1.45; b('wood', 0.5, 0.48, 0.45, nx, G, za + 0.42, { solid: true, color: DARK }); b('metal', 0.1, 0.03, 0.1, nx, G + 0.48, za + 0.42, { color: FRAME }); led(0.13, 0.2, 0.13, nx, G + 0.52, za + 0.42); }
  world.seat(bx, G + 0.42, bz + 1.6, Math.PI);
  b('fabric', 3.4, 0.015, 2.0, bx, G + 0.03, bz + 2.3, { color: 0x9a9488 });
  b('fabric', 1.5, 0.42, 0.5, bx, G, bz + 1.6, { solid: true, color: 0x6a6478 });                         // banc de pied de lit                              // tapis
  // --- coin salon, tourné vers la baie ---
  const sx = x1 - 3.6, sz = wm + 0.4;
  b('fabric', 0.95, 0.42, 2.4, sx, G, sz, { solid: true, color: 0x565468 }); b('fabric', 0.26, 0.6, 2.4, sx - 0.36, G + 0.42, sz, { color: 0x565468 });
  for (const s of [-1, 1]) { b('fabric', 0.95, 0.62, 0.26, sx, G, sz + s * 1.33, { solid: true, color: 0x565468 }); b('fabric', 0.4, 0.34, 0.12, sx + 0.05, G + 0.44, sz + s * 0.8, { color: s > 0 ? 0x8a6ac8 : 0x3aa0a8 }); }
  for (const o of [-0.6, 0.6]) world.seat(sx + 0.1, G + 0.42, sz + o, -Math.PI / 2);
  b('wood', 0.7, 0.34, 1.3, sx + 1.5, G, sz, { solid: true, color: DARK }); led(0.6, 0.015, 1.2, sx + 1.5, G + 0.34, sz);          // table basse
  b('fabric', 3.2, 0.015, 3.2, sx + 0.9, G + 0.03, sz, { color: 0x77726a });
  // lampadaire, plante, étagère murale, tableau
  b('metal', 0.3, 0.03, 0.3, sx - 0.2, G, sz + 2.0, { color: FRAME }); b('metal', 0.04, 1.6, 0.04, sx - 0.2, G, sz + 2.0, { color: FRAME }); led(0.24, 0.3, 0.24, sx - 0.2, G + 1.6, sz + 2.0);
  b('fabric', 0.42, 0.5, 0.42, xb - 0.5, G, zb - 0.5, { solid: true, color: 0xe0dcd4 });
  world.batch.add('leaf', new THREE.IcosahedronGeometry(0.45, 0), new THREE.Matrix4().makeTranslation(xb - 0.5, G + 0.98, zb - 0.5));
  for (const y of [1.3, 1.8]) { b('wood', 1.6, 0.04, 0.24, x0 + 11.4, G + y, za + 0.22, { color: WOOD }); for (let i = 0; i < 4; i++) b('fabric', 0.12 + (i % 2) * 0.1, 0.2 + (i % 3) * 0.05, 0.16, x0 + 10.85 + i * 0.36, G + y + 0.04, za + 0.22, { color: CLOTH[(i * 3 + (y > 1.5 ? 1 : 4)) % CLOTH.length] }); }
  b('metal', 1.9, 1.05, 0.04, dx + 4.6, G + 1.25, zb - 0.06, { color: 0x202228 }); b('fabric', 1.76, 0.91, 0.02, dx + 4.6, G + 1.32, zb - 0.09, { color: 0x8a6aa8 });
  b('neon', 0.5, 0.5, 0.012, dx + 4.2, G + 1.5, zb - 0.105, { color: 0x503a80 }); b('neon', 0.34, 0.34, 0.012, dx + 5.1, G + 1.72, zb - 0.105, { color: 0x1a7a80 });
  // plafond : gorges lumineuses sur le pourtour
  for (const [lx, lz, ll, along] of [[mid, za + 0.3, w - 1, 1], [mid, zb - 0.25, w - 1, 1], [xb - 0.3, zm, DEPTH - 1.2, 0], [x0 + 0.3, zm, DEPTH - 1.2, 0]]) led(along ? ll : 0.06, 0.03, along ? 0.06 : ll, lx, G + H - 0.04, lz);
  for (const cx of [x0 + 3.2, mid + 0.6, x1 - 3.2]) b('metal', 0.34, 0.03, 0.34, cx, G + H - 0.03, zm, { color: 0xe8e8f0 });   // spots
  b('metal', 0.22, 0.32, 0.03, dx + 1.75, G + 1.25, zb - 0.06, { color: 0x202228 }); led(0.14, 0.05, 0.02, dx + 1.75, G + 1.42, zb - 0.085);   // commande d'ambiance

  // --- rubans lumineux (couleur au choix) et éclairage ---
  const ledMat = new THREE.MeshBasicMaterial({ toneMapped: false }), ledMesh = new THREE.Mesh(mergeGeometries(leds), ledMat); world.scene.add(ledMesh); for (const g of leds) g.dispose();
  const L = (world.profile.cheap ? [[mid - 1.5, zm, 52, 15]] : [[x0 + 3.0, zm - 0.2, 26, 11], [mid + 0.8, zm, 30, 13], [x1 - 3.0, zm, 22, 11]])
    .map(([lx, lz, power, reach]) => { const l = new THREE.PointLight(0xffe6cc, power, reach, 1.7); l.position.set(lx, G + H - 0.95, lz); world.scene.add(l); return { l, power }; });

  const home = world.home = {
    center: new THREE.Vector3(mid, G, zm), door: new THREE.Vector3(dx, G, z1), spawn: new THREE.Vector3(x0 + 4.4, G, zm + 1.2),
    inside: (p) => p.x > x0 && p.x < x1 - 0.3 && p.z > za && p.z < z1 - 0.3 && p.y < CEIL,
    mood: 'chaud', lights: L.map((e) => e.l),
    /** Ambiance lumineuse : couleur des rubans et des lampes. `k` = réglage « intensité lumineuse » du joueur. */
    setMood(id, k = world.glow ?? 1) { const m = MOODS.find((q) => q.id === id) || MOODS[0]; home.mood = m.id; ledMat.color.set(m.led).multiplyScalar(0.7 * k); for (const e of L) { e.l.color.set(m.light); e.l.intensity = e.power * (0.55 + 0.45 * k); } },
    nextMood() { return MOODS[(MOODS.findIndex((q) => q.id === home.mood) + 1) % MOODS.length]; },
  };
  home.setMood('chaud');
  // les lampes ne comptent dans le rendu que lorsque le joueur est à proximité (allumées à 26 m, éteintes à 32 m)
  let lit = true;
  world.animated.push((t, dt, pp) => {
    if (mirror) mirror.visible = !!pp && home.inside(pp);
    if (!pp) return;
    const dist = Math.hypot(pp.x - mid, pp.z - zm), want = lit ? dist < 32 : dist < 26;
    if (want !== lit) { lit = want; for (const e of L) e.l.visible = lit; }
  });
  const here = () => !!world.playerPos && home.inside(world.playerPos);   // utilisables seulement depuis l'intérieur (pas à travers un mur)
  // --- objets utilisables ---
  const camYaw = Math.PI / 2;                                        // vestiaire : la caméra se place côté pièce, le dressing en arrière-plan
  world.interactables.push(
    { type: 'dressing', pos: new THREE.Vector3(dxf + dd + 0.4, G, dzm), radius: 2.3, label: 'Accéder au dressing', camYaw, available: here, stand: new THREE.Vector3(x0 + 1.9, G, dzm + 1.3) },
    { type: 'mirror', pos: new THREE.Vector3(mx + 0.6, G, mz), radius: 1.5, label: 'Se regarder dans le miroir', camYaw, available: here, stand: new THREE.Vector3(x0 + 1.5, G, mz) },
    { type: 'mood', pos: new THREE.Vector3(dx + 1.75, G, zb - 0.3), radius: 1.2, label: 'Changer l\'ambiance lumineuse', available: here });
}

function rngLocal(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
