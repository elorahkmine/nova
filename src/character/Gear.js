import * as THREE from 'three';
import { CAPES } from '../realm/Classes.js';

// Équipement visible du héros : armes par classe, épaulières, plastron, ceinture, cape, coiffe.
// Les pièces sont posées dans le repère du personnage et suivent la position des os à chaque image
// (elles restent droites quel que soit le mouvement : aucune dépendance à l'orientation des os).
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; };
const V = new THREE.Vector3();
const METAL = {
  cuir: { main: std(0x5a3c24, { roughness: 0.75 }), trim: std(0x9a8a6a, { metalness: 0.7, roughness: 0.4 }) },
  acier: { main: std(0xb8c0cc, { metalness: 0.85, roughness: 0.32 }), trim: std(0x70788a, { metalness: 0.8, roughness: 0.4 }) },
  or: { main: std(0xd8d4c8, { metalness: 0.8, roughness: 0.3 }), trim: std(0xd8a830, { metalness: 0.9, roughness: 0.3 }) },
  ebene: { main: std(0x22242c, { metalness: 0.8, roughness: 0.35 }), trim: std(0xc89a30, { metalness: 0.9, roughness: 0.3 }) },
  arcane: { main: std(0x3a3080, { roughness: 0.6 }), trim: std(0x9a7aff, { emissive: 0x6a4ae0, emissiveIntensity: 0.8, roughness: 0.3 }) },
};

/** Arme d'une classe, tenue dans la main droite (poignée à l'origine, lame vers +Y). */
export function buildWeapon(type) {
  const g = new THREE.Group(), steel = std(0xe4e8f0, { metalness: 0.6, roughness: 0.3, emissive: 0x30343c }), gold = std(0xb08a3a, { metalness: 0.8, roughness: 0.4 }), wood = std(0x4a3626, { roughness: 0.8 });
  if (type === 'baton') { g.add(box(0.032, 1.25, 0.032, wood, 0, 0.4, 0)); const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.085), new THREE.MeshBasicMaterial({ color: 0xb090ff })); o.position.y = 1.1; g.add(o, box(0.1, 0.03, 0.1, gold, 0, 1.0, 0)); g.userData.orb = o; }
  else if (type === 'dagues') { g.add(box(0.045, 0.34, 0.012, steel, 0, 0.27, 0), box(0.12, 0.025, 0.035, gold, 0, 0.09, 0), box(0.028, 0.13, 0.028, std(0x1c1c24), 0, 0.01, 0)); }
  else if (type === 'arc') { const c = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.018, 6, 20, Math.PI * 0.9), wood); c.rotation.z = -Math.PI * 0.45; c.position.set(0, 0.05, -0.42); c.rotation.y = Math.PI / 2; g.add(c, box(0.004, 0.96, 0.004, std(0xe8e0c8), 0, 0.05, 0.06)); }
  else if (type === 'masse') { g.add(box(0.035, 0.62, 0.035, wood, 0, 0.3, 0)); const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), steel); h.position.y = 0.66; g.add(h, box(0.06, 0.05, 0.06, gold, 0, 0.56, 0), box(0.05, 0.05, 0.05, gold, 0, -0.03, 0)); }
  else g.add(box(0.075, 0.78, 0.016, steel, 0, 0.51, 0), box(0.24, 0.035, 0.05, gold, 0, 0.11, 0), box(0.03, 0.18, 0.03, std(0x3a2a1c), 0, 0.01, 0), box(0.05, 0.05, 0.05, gold, 0, -0.1, 0));
  return g;
}

/** Pose (ou remplace) l'équipement visible d'un personnage. kit = { armure, cape, coiffe } ; shield : bouclier au bras gauche. */
export function applyGear(ch, kit, { shield = false, shadows = false, tunic = null } = {}) {
  if (ch.gear) { ch.root.remove(ch.gear.g); ch.gear.g.traverse((o) => { o.geometry?.dispose(); }); ch.gear = null; }
  if (!ch.bones || !kit) return;
  const g = new THREE.Group(), parts = [], add = (bone, obj, x, y, z) => { g.add(obj); parts.push({ bone, obj, x, y, z }); return obj; };
  const M = METAL[kit.armure];
  if (M) {
    for (const s of [-1, 1]) { const p = new THREE.Group(), d = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M.main); d.scale.set(1.15, 0.8, 1.25); p.add(d);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.012, 6, 16), M.trim); rim.rotation.x = Math.PI / 2; rim.scale.set(1.15, 1.25, 1); rim.position.y = -0.012; p.add(rim);
      if (kit.armure === 'ebene') { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 6), M.trim); sp.position.set(s * 0.05, 0.1, 0); sp.rotation.z = -s * 0.5; p.add(sp); }
      p.rotation.z = -s * 0.28; add(s < 0 ? 'upperarm_l' : 'upperarm_r', p, s * 0.035, 0.035, 0); }
    if (kit.armure === 'arcane') { const col = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 20), M.main); col.rotation.x = Math.PI / 2; col.scale.set(1.25, 0.8, 1); const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), M.trim); gem.position.set(0, -0.03, -0.11); const pl = new THREE.Group(); pl.add(col, gem); add('neck_01', pl, 0, -0.05, 0.02); }
    const belt = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.022, 6, 22), kit.armure === 'arcane' ? M.main : std(0x3a2a1c, { roughness: 0.8 })); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 0.74, 1); belt.add(ring, box(0.06, 0.055, 0.02, M.trim, 0, 0, -0.118)); add('pelvis', belt, 0, 0.1, 0);
  }
  if (tunic) { const plate = M && kit.armure !== 'cuir' && kit.armure !== 'arcane', sk = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.235, 0.27, 16, 1, true), std(tunic, { roughness: 0.9, side: THREE.DoubleSide })); sk.material.side = THREE.DoubleSide; sk.scale.set(1, 1, 0.8);
    const tg = new THREE.Group(); tg.add(sk); if (plate) { const hem = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.01, 6, 20), M.trim); hem.rotation.x = Math.PI / 2; hem.scale.set(1, 0.8, 1); hem.position.y = -0.135; tg.add(hem); } add('pelvis', tg, 0, -0.03, 0); }
  const cape = CAPES.find((c) => c.id === kit.cape);
  if (cape?.c != null) { const geo = new THREE.PlaneGeometry(0.56, 1.02, 4, 6); geo.translate(0, -0.51, 0); const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const y = -pos.getY(i), x = pos.getX(i); pos.setX(i, x * (1 + y * 0.45)); pos.setZ(i, y * 0.12 + Math.abs(x) * -0.12); } geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, std(cape.c, { side: THREE.DoubleSide, roughness: 0.85 })); const cg = new THREE.Group(); cg.add(m); add('neck_01', cg, 0, -0.035, 0.105).userData.cape = m; }
  if (kit.coiffe) { const mat = kit.coiffe === 'diademe' ? METAL.or.trim : kit.coiffe === 'bandeau' ? std(0x5a1c20, { roughness: 0.9 }) : METAL.acier.trim, hg = new THREE.Group();
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.098, kit.coiffe === 'bandeau' ? 0.014 : 0.009, 6, 24), mat); r.rotation.x = Math.PI / 2 - 0.12; r.scale.set(1, 1.18, 1); hg.add(r);
    if (kit.coiffe === 'diademe') { const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.02), new THREE.MeshBasicMaterial({ color: 0x6ad8ff })); gem.position.set(0, 0.012, -0.118); hg.add(gem); }
    add('head', hg, 0, 0.115, -0.01); }
  if (shield) { const sm = METAL[kit.armure] || METAL.acier, sg = new THREE.Group(), d = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 18), sm.main); d.rotation.z = Math.PI / 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), sm.trim); b.position.x = -0.03; sg.add(d, b); add('lowerarm_l', sg, -0.07, -0.1, 0); }
  if (shadows) g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  ch.root.add(g); ch.gear = { g, parts, t: 0 };
}

/** À appeler après la mise à jour du personnage : les pièces suivent leurs os. */
export function updateGear(ch, dt, speed = 0) {
  const G = ch.gear; if (!G) return; G.g.visible = ch.model ? ch.model.visible : true; if (!G.g.visible) return; G.t += dt;
  ch.root.updateWorldMatrix(true, false); const k = 1 / (ch.root.scale.x || 1);
  for (const p of G.parts) { const b = ch.bones[p.bone]; if (!b) continue; b.updateWorldMatrix(true, false); V.setFromMatrixPosition(b.matrixWorld); ch.root.worldToLocal(V); p.obj.position.set(V.x + p.x * k, V.y + p.y * k, V.z + p.z * k);
    if (p.obj.userData.cape) p.obj.userData.cape.rotation.x = 0.06 + Math.min(0.5, speed * 0.085) + Math.sin(G.t * 2.1) * 0.025 * (1 + speed * 0.4); }
}
