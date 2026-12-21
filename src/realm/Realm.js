import * as THREE from 'three';
import { makeCharacter, HumanAssets } from '../character/Human.js';
import { randomLook } from '../character/Wardrobe.js';

// NOVA EHK — première région du monde : le Val d'Aurore (royaume d'Élyndor).
// Un hameau (zone protégée), trois zones de progression (prairie, bois, ruines technologiques d'Aethel), des monstres présents dans le décor,
// le combat en monde ouvert (moteur de Combat.js), le butin à raretés, l'équipement, et une première chaîne de quêtes.
// La région est posée loin de l'ancienne ville : celle-ci reste intacte et accessible par le portail (« la Cité oubliée »).
export const C = new THREE.Vector3(1600, 0, 1600);
const R_PLAY = 128, SAFE = 24;
export const RARITY = [{ name: 'Commun', color: '#c8ccd4', k: 1 }, { name: 'Rare', color: '#4aa8ff', k: 1.6 }, { name: 'Épique', color: '#b56bff', k: 2.4 },
  { name: 'Légendaire', color: '#ffb020', k: 3.6 }, { name: 'Mythique', color: '#ff4a6a', k: 5.5 }];
const SLOT_NAMES = { arme: ['Épée', 'Lame', 'Glaive', 'Hache'], armure: ['Plastron', 'Cuirasse', 'Haubert'], bijou: ['Anneau', 'Amulette', 'Talisman'] };
const SUFFIX = ['du voyageur', 'de l\'aube', 'des ruines', 'du loup', 'd\'Aethel', 'du dragon endormi', 'des brumes'];
const SLOT_LABEL = { arme: 'Arme', armure: 'Armure', bijou: 'Bijou' };
export const CLASS = { id: 'guerrier', name: 'Guerrier', labels: { light: 'Frappe', heavy: 'Fendoir', dodge: 'Roulade', parry: 'Garde', wave: 'Tourbillon', heal: 'Souffle' } };
const TYPES = {
  slime: { name: 'Gelée des prés', hp: 0.55, dmg: 0.6, speed: 0.7, wind: 0.55, wait: [1.6, 1.2], reach: 1.3, xp: 22, gold: [4, 9], aggro: 6.5 },
  wolf: { name: 'Loup sombre', hp: 0.85, dmg: 0.95, speed: 1.45, wind: 0.34, wait: [0.9, 0.7], reach: 1.55, xp: 35, gold: [8, 16], aggro: 8 },
  golem: { name: 'Golem d\'Aethel', hp: 3.2, dmg: 1.5, speed: 0.7, wind: 0.9, wait: [1.8, 1], reach: 2.4, heavy: true, boss: true, xp: 90, gold: [80, 120], aggro: 10 },
};
const ZONES = [
  { id: 'hameau', name: 'Hameau d\'Aurore', sub: 'Zone protégée', x: 0, z: 0, r: SAFE },
  { id: 'prairie', name: 'Prairie des gelées', sub: 'Monstres de niveau 1 à 2', x: 0, z: 62, r: 30 },
  { id: 'bois', name: 'Bois sombre', sub: 'Monstres de niveau 3 à 4', x: -72, z: -8, r: 32 },
  { id: 'ruines', name: 'Ruines d\'Aethel', sub: 'Gardien de niveau 6', x: 76, z: -18, r: 28 },
  { id: 'col', name: 'Col du Nord', sub: 'Passage scellé', x: 0, z: -96, r: 22 },
];
const PACKS = [['slime', 1, 0, 48, 1], ['slime', 1, -16, 64, 2], ['slime', 2, 16, 70, 2], ['slime', 2, -4, 84, 3],
  ['wolf', 3, -58, -2, 1], ['wolf', 3, -76, 10, 2], ['wolf', 4, -84, -20, 2], ['golem', 6, 80, -20, 1]];
const QUESTS = [
  { type: 'slime', n: 3, zone: 1, text: 'Chasser 3 gelées dans la prairie, au sud du hameau', ask: 'Les gelées dévorent nos récoltes. Chassez-en trois dans la prairie, au sud.', xp: 100, gold: 40, item: ['arme', 1] },
  { type: 'wolf', n: 3, zone: 2, text: 'Abattre 3 loups sombres dans le bois, à l\'ouest', ask: 'Des loups sombres rôdent dans le bois, à l\'ouest. Abattez-en trois.', xp: 250, gold: 90, item: ['armure', 1] },
  { type: 'golem', n: 1, zone: 3, text: 'Vaincre le Golem d\'Aethel dans les ruines, à l\'est', ask: 'Une machine ancienne s\'est réveillée dans les ruines d\'Aethel, à l\'est. Elle ne se pare pas : esquivez ses coups lourds.', xp: 600, gold: 300, item: ['bijou', 2] },
];
const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; };

/** Monstre procédural : même interface qu'un personnage pour le moteur de combat (root, update, gesture, dispose), plus die/revive. */
class Monster {
  constructor(scene, type, shadows) {
    this.type = type; this.t = Math.random() * 6; this.atk = 0; this.hit = 0;
    const r = this.root = new THREE.Group(), b = this.body = new THREE.Group(); r.add(b); scene.add(r); this.legs = []; this.arms = [];
    if (type === 'slime') {
      const m = new THREE.MeshStandardMaterial({ color: 0x58d878, roughness: 0.25, transparent: true, opacity: 0.86, emissive: 0x0c3a18 });
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), m); s.scale.y = 0.78; s.position.y = 0.42; b.add(s);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshBasicMaterial({ color: 0xc8ffd0 })); core.position.y = 0.4; b.add(core);
      for (const x of [-0.17, 0.17]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0x10202a })); e.position.set(x, 0.55, -0.45); b.add(e); }
    } else if (type === 'wolf') {
      const fur = std(0x2a2c36), dark = std(0x15161c);
      b.add(box(0.46, 0.5, 1.15, fur, 0, 0.72, 0.05), box(0.4, 0.42, 0.46, fur, 0, 0.92, -0.72), box(0.2, 0.2, 0.34, dark, 0, 0.84, -1.05), box(0.12, 0.12, 0.5, dark, 0, 0.86, 0.82));
      for (const x of [-0.14, 0.14]) { b.add(box(0.1, 0.2, 0.08, dark, x, 1.2, -0.62)); const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 })); e.position.set(x * 0.8, 0.98, -0.96); b.add(e); }
      for (const [x, z] of [[-0.17, -0.38], [0.17, -0.38], [-0.17, 0.5], [0.17, 0.5]]) { const l = new THREE.Group(); l.position.set(x, 0.5, z); l.add(box(0.12, 0.5, 0.12, dark, 0, -0.25, 0)); b.add(l); this.legs.push(l); }
    } else {
      const stone = std(0x6c7080, { roughness: 0.8, metalness: 0.15 }), glow = new THREE.MeshBasicMaterial({ color: 0x3af0ff });
      b.add(box(1.5, 1.3, 0.9, stone, 0, 2.0, 0), box(0.6, 0.55, 0.6, stone, 0, 2.95, -0.05), box(1.0, 0.5, 0.7, stone, 0, 1.15, 0), box(0.44, 0.1, 0.05, glow, 0, 2.98, -0.36), box(1.1, 0.06, 0.05, glow, 0, 1.7, -0.46));
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), glow); core.position.set(0, 2.15, -0.48); b.add(core); this.core = core;
      for (const x of [-0.34, 0.34]) { const l = new THREE.Group(); l.position.set(x, 0.95, 0); l.add(box(0.45, 0.95, 0.5, stone, 0, -0.475, 0)); b.add(l); this.legs.push(l); }
      for (const x of [-1.02, 1.02]) { const a = new THREE.Group(); a.position.set(x, 2.5, 0); a.add(box(0.44, 1.5, 0.48, stone, 0, -0.75, 0), box(0.5, 0.42, 0.54, stone, 0, -1.6, 0), box(0.46, 0.06, 0.5, glow, 0, -1.3, 0)); b.add(a); this.arms.push(a); }
    }
    if (shadows) r.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }
  gesture(name) { if (/Punch/.test(name)) { this.atk = this.atkLen = /Cross/.test(name) ? 0.75 : 0.5; } else if (/Hit/.test(name)) this.hit = 0.3; return 0.5; }
  update(dt, s = {}) {
    const sp = s.speed || 0, b = this.body; this.t += dt * (1 + sp * 1.4); this.atk = Math.max(0, this.atk - dt); this.hit = Math.max(0, this.hit - dt);
    const a = this.atk > 0 ? Math.sin((1 - this.atk / this.atkLen) * Math.PI) : 0, h = this.hit > 0 ? this.hit / 0.3 : 0;
    if (this.type === 'slime') { const hop = Math.abs(Math.sin(this.t * 2.6)); b.position.set(0, hop * (0.12 + sp * 0.18) + a * 0.35, -a * 0.7 + h * 0.3); b.scale.set(1 + 0.12 * (1 - hop) + h * 0.2, 1 - 0.14 * (1 - hop) - h * 0.2, 1 + 0.12 * (1 - hop) + a * 0.3); }
    else if (this.type === 'wolf') { const sw = Math.sin(this.t * 5) * Math.min(1, 0.12 + sp * 0.35); this.legs.forEach((l, i) => { l.rotation.x = (i === 0 || i === 3 ? sw : -sw); });
      b.position.set(0, Math.abs(Math.sin(this.t * 5)) * 0.04 * sp + a * 0.25, -a * 0.9 + h * 0.3); b.rotation.x = a * 0.35 - h * 0.25; }
    else { const sw = Math.sin(this.t * 2.2) * Math.min(0.5, sp * 0.3); this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw; b.position.y = Math.abs(Math.sin(this.t * 2.2)) * 0.05 * sp;
      const up = this.atk > 0 ? Math.min(1, (1 - this.atk / this.atkLen) * 1.6) : 0, slam = this.atk > 0 && this.atk / this.atkLen < 0.35 ? 1 : 0;
      for (const [i, arm] of this.arms.entries()) arm.rotation.x = slam ? 1.25 : up * 2.9 + (i ? -sw : sw) * 0.6; b.rotation.x = slam ? -0.22 : up * 0.12 - h * 0.08; this.core.rotation.y = this.t * 1.5; }
  }
  die(k) { const e = Math.min(1, k * 1.4); this.root.scale.set(1 + e * 0.25, Math.max(0.06, 1 - e), 1 + e * 0.25); if (k >= 1) this.root.visible = false; }
  revive() { this.root.scale.set(1, 1, 1); this.root.visible = true; this.atk = this.hit = 0; }
  dispose() {}
}

export class Realm {
  constructor({ scene, world, player, character, combat, rig, hint, audio, shadows, profile, onChange, onTravel }) {
    Object.assign(this, { scene, world, player, character, combat, rig, hint, audio, shadows, profile, onChange: onChange || (() => {}), onTravel: onTravel || (() => {}) });
    this.data = { seen: false, cls: CLASS.id, inv: [], eq: { arme: null, armure: null, bijou: null }, quest: { i: 0, n: 0, on: false }, kills: 0, golem: false };
    this.rng = Math.random; this.grace = 0; this.zone = null; this.busy = false; this.animated = [];
    this.spawn = new THREE.Vector3(C.x + 1.5, 0, C.z + 7); this.cityGate = null;
    this.g = new THREE.Group(); this.g.position.copy(C); scene.add(this.g);
    this.terrain(); this.village(); this.scenery(); this.monstersInit(); this.cityPortal(); this.buildSword(); this.buildUi();
    combat.ext = () => this.bonus();
    if (!this.data.eq.arme) this.data.eq.arme = this.makeItem(1, 0, 'arme', 'Épée d\'apprenti');
  }

  // ---------- données ----------
  load(d) {
    if (!d || typeof d !== 'object') return; const D = this.data, it = (o) => (o && typeof o === 'object' && SLOT_NAMES[o.slot] && Number.isFinite(o.power) && RARITY[o.rar] ? { slot: o.slot, name: String(o.name).slice(0, 60), rar: o.rar, power: Math.max(1, Math.round(o.power)), lvl: Math.max(1, Math.floor(o.lvl) || 1) } : null);
    D.seen = !!d.seen; D.kills = Math.max(0, Math.floor(d.kills) || 0); D.golem = !!d.golem;
    if (Array.isArray(d.inv)) D.inv = d.inv.map(it).filter(Boolean).slice(0, 24);
    if (d.eq && typeof d.eq === 'object') for (const s in D.eq) { const v = it(d.eq[s]); if (v && v.slot === s) D.eq[s] = v; }
    if (d.quest && typeof d.quest === 'object') D.quest = { i: Math.min(QUESTS.length, Math.max(0, Math.floor(d.quest.i) || 0)), n: Math.max(0, Math.floor(d.quest.n) || 0), on: !!d.quest.on };
    this.refresh();
  }
  bonus() { const e = this.data.eq; return { dmg: e.arme ? e.arme.power / 100 : 0, hp: e.armure ? e.armure.power * 4 : 0, en: e.bijou ? e.bijou.power / 100 : 0 }; }
  makeItem(lvl, rar, slot, name) {
    const r = this.rng; slot = slot || ['arme', 'armure', 'bijou'][Math.floor(r() * 3)]; const n = SLOT_NAMES[slot];
    return { slot, rar, lvl, power: Math.round((4 + lvl * 2.2) * RARITY[rar].k), name: name || n[Math.floor(r() * n.length)] + ' ' + SUFFIX[Math.floor(r() * SUFFIX.length)] };
  }
  effect(it) { return it.slot === 'arme' ? `+${it.power} % de dégâts` : it.slot === 'armure' ? `+${it.power * 4} points de vie` : `+${it.power} % d'énergie`; }
  rollRarity(boost = 1) { const r = this.rng(); return r < 0.002 * boost ? 4 : r < 0.015 * boost ? 3 : r < 0.08 * boost ? 2 : r < 0.3 ? 1 : 0; }
  /** Ajoute un objet : équipé d'office s'il est meilleur que l'objet porté, sinon rangé dans le sac (24 places ; le moins bon est vendu si le sac est plein). */
  give(it) {
    const D = this.data, cur = D.eq[it.slot]; let note = '';
    if (!cur || it.power > cur.power) { D.eq[it.slot] = it; if (cur) D.inv.push(cur); note = ' (équipé)'; } else D.inv.push(it);
    while (D.inv.length > 24) { D.inv.sort((a, b) => b.power - a.power); const s = D.inv.pop(); this.combat.data.credits += s.power * 2; }
    return note;
  }
  equip(i) { const D = this.data, it = D.inv[i]; if (!it || this.combat.active) return; const cur = D.eq[it.slot]; D.eq[it.slot] = it; D.inv.splice(i, 1); if (cur) D.inv.push(cur); this.refresh(); this.onChange(); }
  sell(i) { const D = this.data, it = D.inv[i]; if (!it) return; D.inv.splice(i, 1); this.combat.data.credits += it.power * 2; this.refresh(); this.onChange(); }
  gainXp(v) { const d = this.combat.data; let up = ''; d.xp += v; while (d.xp >= d.level * 100) { d.xp -= d.level * 100; d.level++; up = ` · Niveau ${d.level} !`; } return up; }
  get inside() { const p = this.player.pos; return Math.hypot(p.x - C.x, p.z - C.z) < 400; }

  // ---------- décor ----------
  solid(x0, z0, x1, z1, h = 4) { const c = this.world.solid(C.x + x0, 0, C.z + z0, C.x + x1, h, C.z + z1); c.extra = true; return c; }
  terrain() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), r = lcg(7);
    x.fillStyle = '#4f8a3c'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { x.fillStyle = ['#437a34', '#5c9a44', '#3d6e30', '#6aa64e', '#557f3a'][Math.floor(r() * 5)]; x.fillRect(r() * 256, r() * 256, 1 + r() * 3, 2 + r() * 5); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(70, 70); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.profile?.aniso || 1;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(330, 72), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = !!this.shadows; this.g.add(ground);
    // chemins de terre : du hameau vers chaque zone
    const dirt = std(0x8a6f4a, { roughness: 1 });
    for (const z of ZONES.slice(1)) { const len = Math.hypot(z.x, z.z), p = new THREE.Mesh(new THREE.PlaneGeometry(3.2, len), dirt); p.rotation.x = -Math.PI / 2; p.rotation.z = Math.atan2(z.x, z.z); p.position.set(z.x / 2, 0.015, z.z / 2); p.receiveShadow = !!this.shadows; this.g.add(p); }
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(11, 32), dirt); plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.02; plaza.receiveShadow = !!this.shadows; this.g.add(plaza);
    // relief d'horizon : collines boisées autour du val, sommets enneigés au nord (future région)
    const hill = std(0x47693e, { flatShading: true }), rock = std(0x6a7078, { flatShading: true }), snow = std(0xe8eef4, { flatShading: true }), rr = lcg(21);
    for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2 + rr() * 0.1, north = Math.cos(a) < -0.45, d = 175 + rr() * 45, h = north ? 70 + rr() * 60 : 22 + rr() * 26, w = north ? 46 + rr() * 22 : 40 + rr() * 26;
      const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 7), north ? rock : hill); m.position.set(Math.sin(a) * d, h / 2 - 2, Math.cos(a) * d); m.rotation.y = rr() * 3; this.g.add(m);
      if (north) { const s = new THREE.Mesh(new THREE.ConeGeometry(w * 0.42, h * 0.42, 7), snow); s.position.set(m.position.x, h - h * 0.21 - 1.6, m.position.z); s.rotation.y = m.rotation.y; this.g.add(s); } }
  }
  house(x, z, ry, w = 6, d = 5, tint = 0xd8c8a8) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; const wall = std(tint), beam = std(0x4a3222), roof = std(0x8a3a2a, { flatShading: true });
    g.add(box(w, 3, d, wall, 0, 1.5, 0)); const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) * 0.62, 2.6, 4), roof); rf.position.y = 4.3; rf.rotation.y = Math.PI / 4; rf.scale.set(1, 1, d / w + 0.12); g.add(rf);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.22, 3, 0.22, beam, sx * w / 2, 1.5, sz * d / 2));
    g.add(box(w + 0.1, 0.2, d + 0.1, beam, 0, 3, 0), box(1, 2, 0.12, beam, 0, 1, d / 2 + 0.02));
    const lit = new THREE.MeshStandardMaterial({ color: 0x40382a, emissive: 0xffb050, emissiveIntensity: 0.7 }); for (const sx of [-1, 1]) g.add(box(0.8, 0.8, 0.1, lit, sx * w * 0.3, 1.8, d / 2 + 0.02));
    if (this.shadows) g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.g.add(g);
    const sw = Math.abs(Math.sin(ry)) > 0.5; const hw = (sw ? d : w) / 2, hd = (sw ? w : d) / 2; this.solid(x - hw, z - hd, x + hw, z + hd, 4);
  }
  village() {
    for (const [x, z, ry, w, d, t] of [[-15, -8, Math.PI / 2, 6, 5], [-14, 6, Math.PI / 2, 5, 5, 0xcfc0b0], [15, -9, -Math.PI / 2, 7, 5, 0xe0d2b4], [15, 6, -Math.PI / 2, 5, 5], [-5, -17, 0, 6, 5, 0xd0c4a0], [7, -17, 0, 6, 5]]) this.house(x, z, ry, w, d, t);
    // puits au centre de la place
    const stone = std(0x8a8e96, { flatShading: true }), wood = std(0x5a3d26);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 12, 1, true), stone); well.position.y = 0.45; well.material.side = THREE.DoubleSide; const water = new THREE.Mesh(new THREE.CircleGeometry(1.05, 16), new THREE.MeshStandardMaterial({ color: 0x2a5a7a, roughness: 0.1 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.6;
    this.g.add(well, water, box(0.14, 2.3, 0.14, wood, -1.05, 1.15, 0), box(0.14, 2.3, 0.14, wood, 1.05, 1.15, 0), box(2.5, 0.14, 0.9, wood, 0, 2.35, 0)); this.solid(-1.2, -1.2, 1.2, 1.2, 1);
    // portail vers la Cité oubliée (l'ancienne ville de NOVA)
    this.portalPos = new THREE.Vector3(C.x - 6, 0, C.z + 9); this.portal(this.g, -6, 9, Math.PI * 0.25, 1);
    this.world.interactables.push({ type: 'realm', kind: 'portal', pos: this.portalPos.clone().setY(0.2), radius: 2.6, label: 'Portail · la Cité oubliée' });
    // torches
    const n = Math.min(4, this.profile?.lights ?? 2);
    for (const [i, [x, z]] of [[4.5, 4.5], [-4.5, -4.5], [-4.5, 4.5], [4.5, -4.5]].entries()) { this.g.add(box(0.12, 1.9, 0.12, wood, x, 0.95, z)); const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040 })); f.position.set(x, 2.02, z); this.g.add(f);
      if (i < n) { const l = new THREE.PointLight(0xff9a40, 14, 16, 1.8); l.position.set(x, 2.3, z); this.g.add(l); } }
    // la doyenne du hameau : quêtes
    const look = HumanAssets.ready ? randomLook(lcg(1234), 'f') : undefined; if (look) { look.outfit = { id: 'female_elegant01', color: '#b8a888' }; look.footwear = { id: 'flats', color: '#ffffff' }; look.hairColor = '#c8c8d0'; }
    const c = this.elder = makeCharacter(this.scene, look, { shadows: this.shadows, detail: false }); this.elderPos = new THREE.Vector3(C.x + 3.2, 0, C.z + 2.2); c.root.position.copy(this.elderPos); c.root.rotation.y = Math.PI + 0.5;
    this.solid(3.2 - 0.3, 2.2 - 0.3, 3.2 + 0.3, 2.2 + 0.3, 1.8);
    this.world.interactables.push({ type: 'realm', kind: 'elder', pos: new THREE.Vector3(C.x + 3.0, 0.2, C.z + 3.4), radius: 2.4, owner: this, get label() { return this.owner.elderLabel(); } });
    // col du Nord : passage scellé vers la prochaine région
    const seal = new THREE.Group(); seal.position.set(0, 0, -104); seal.add(box(1.6, 9, 1.6, stone, -5, 4.5, 0), box(1.6, 9, 1.6, stone, 5, 4.5, 0), box(12.5, 1.4, 1.8, stone, 0, 9.4, 0));
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 8.6), new THREE.MeshBasicMaterial({ color: 0x9a6aff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); veil.position.y = 4.4; seal.add(veil); this.g.add(seal);
    this.animated.push((t) => { veil.material.opacity = 0.28 + Math.sin(t * 1.3) * 0.08; }); this.solid(-6, -105, 6, -103, 10);
    this.world.interactables.push({ type: 'realm', kind: 'seal', pos: new THREE.Vector3(C.x, 0.2, C.z - 101), radius: 3.5, label: 'Sceau du col du Nord' });
    // repère de quête : colonne de lumière sur la zone visée
    const mk = this.marker = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })); mk.position.y = 30; mk.visible = false; this.g.add(mk);
  }
  /** Arche de pierre et voile d'énergie. */
  portal(parent, x, z, ry, scale) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(scale);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.26, 8, 26), std(0x7a7e88, { flatShading: true })); arch.position.y = 1.75;
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28), new THREE.MeshBasicMaterial({ color: 0x3af0ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })); veil.position.y = 1.75;
    const swirl = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.3, 5, 1), new THREE.MeshBasicMaterial({ color: 0xb56bff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); swirl.position.set(0, 1.75, 0.02);
    g.add(arch, veil, swirl, box(4.2, 0.2, 1.4, std(0x7a7e88), 0, 0.1, 0)); parent.add(g); this.animated.push((t) => { swirl.rotation.z = t * 1.4; veil.material.opacity = 0.42 + Math.sin(t * 2) * 0.1; }); return g;
  }
  cityPortal() {
    const w = this.world, spot = [[-4.5, 13.5], [-7, 6], [6, 15], [0, 16]].map(([x, z]) => new THREE.Vector3(x, 0.15, z)).find((p) => !w.blocked(p)) || new THREE.Vector3(-4.5, 0.15, 13.5);
    this.portal(this.scene, spot.x, spot.z, 0, 0.8); this.cityGate = spot;
    w.interactables.push({ type: 'realm', kind: 'portal-city', pos: spot.clone(), radius: 2.3, label: 'Portail · Val d\'Aurore' });
  }
  scenery() {
    const r = lcg(99), trees = [], pines = [], rocks = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const clear = (x, z) => Math.hypot(x, z) < SAFE + 3 || ZONES.slice(1).some((zn) => { const l = Math.hypot(zn.x, zn.z), t = Math.max(0, Math.min(1, (x * zn.x + z * zn.z) / (l * l))); return Math.hypot(x - zn.x * t, z - zn.z * t) < 3.4; }) || PACKS.some((p) => Math.hypot(x - p[2], z - p[3]) < 5) || Math.hypot(x - 76, z + 18) < 20;
    for (let i = 0; i < 900 && trees.length + pines.length < 330; i++) { const a = r() * Math.PI * 2, d = 20 + Math.sqrt(r()) * 150, x = Math.sin(a) * d, z = Math.cos(a) * d; if (clear(x, z)) continue;
      const wood = Math.hypot(x + 72, z + 8) < 46, prairie = Math.hypot(x, z - 62) < 34; if (prairie && r() < 0.85) continue; if (!wood && d < R_PLAY && r() < 0.45) continue;
      (z < -45 ? pines : trees).push([x, z, 0.8 + r() * 0.7, r() * 6]); if (d < R_PLAY + 4) this.solid(x - 0.28, z - 0.28, x + 0.28, z + 0.28, 3); }
    const inst = (geo, mat, list, f) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((e, i) => { f(e); m.setMatrixAt(i, M); }); m.castShadow = !!this.shadows; m.receiveShadow = !!this.shadows; m.frustumCulled = false; this.g.add(m); };
    const trunk = std(0x4f3824), leaf = std(0x2f6a2c, { flatShading: true }), leaf2 = std(0x3f8236, { flatShading: true }), pine = std(0x1f4a30, { flatShading: true });
    const at = (x, y, z, s, ry, sy = s) => M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, ry), S.set(s, sy, s));
    inst(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 6), trunk, [...trees, ...pines], ([x, z, s, ry]) => at(x, 1.2 * s, z, s, ry));
    inst(new THREE.IcosahedronGeometry(1.7, 0), leaf, trees, ([x, z, s, ry]) => at(x, 3.3 * s, z, s, ry, s * 0.9));
    inst(new THREE.IcosahedronGeometry(1.15, 0), leaf2, trees, ([x, z, s, ry]) => at(x + 0.6 * s, 4.3 * s, z - 0.3 * s, s, ry + 1));
    inst(new THREE.ConeGeometry(1.5, 3.2, 7), pine, pines, ([x, z, s, ry]) => at(x, 3.0 * s, z, s, ry));
    inst(new THREE.ConeGeometry(1.05, 2.4, 7), pine, pines, ([x, z, s, ry]) => at(x, 4.7 * s, z, s, ry));
    for (let i = 0; i < 70; i++) { const a = r() * Math.PI * 2, d = 26 + r() * 110, x = Math.sin(a) * d, z = Math.cos(a) * d; if (!clear(x, z)) rocks.push([x, z, 0.4 + r() * 1.1, r() * 6]); }
    inst(new THREE.DodecahedronGeometry(1, 0), std(0x7c8088, { flatShading: true }), rocks, ([x, z, s, ry]) => at(x, s * 0.35, z, s, ry, s * 0.7)); for (const [x, z, s] of rocks) if (s > 0.75) this.solid(x - s * 0.7, z - s * 0.7, x + s * 0.7, z + s * 0.7, s * 0.8);
    // fleurs de la prairie
    const fl = []; for (let i = 0; i < 260; i++) fl.push([(r() - 0.5) * 60, 62 + (r() - 0.5) * 56, 0.5 + r() * 0.6, r() * 6]);
    for (const [col, k] of [[0xffe060, 0], [0xff80c0, 1], [0xf4f4ff, 2]]) inst(new THREE.ConeGeometry(0.16, 0.34, 5), new THREE.MeshBasicMaterial({ color: col }), fl.filter((_, i) => i % 3 === k), ([x, z, s, ry]) => at(x, 0.17 * s, z, s, ry));
    // ruines technologiques d'Aethel : piliers de métal ancien, veines d'énergie encore actives
    const metal = std(0x66707e, { metalness: 0.35, roughness: 0.6 }), vein = new THREE.MeshBasicMaterial({ color: 0x3af0ff }), rz = ZONES[3];
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, d = 15 + (i % 3) * 2.5, x = rz.x + Math.sin(a) * d, z = rz.z + Math.cos(a) * d, h = 3 + ((i * 7) % 5) * 1.3, tilt = (i % 4 === 0) ? 0.22 : 0;
      const p = box(1.5, h, 1.5, metal, x, h / 2, z); p.rotation.z = tilt; const v = box(0.1, h * 0.8, 1.54, vein, x, h / 2, z); v.rotation.z = tilt; if (this.shadows) p.castShadow = true; this.g.add(p, v); this.solid(x - 0.8, z - 0.8, x + 0.8, z + 0.8, h); }
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.6, 0.24, 28), metal); dais.position.set(rz.x, 0.02, rz.z); dais.receiveShadow = !!this.shadows; const ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 6.9, 48), vein); ring.rotation.x = -Math.PI / 2; ring.position.set(rz.x, 0.16, rz.z); this.g.add(dais, ring);
    this.animated.push((t) => { vein.color.setHSL(0.52, 1, 0.5 + Math.sin(t * 1.7) * 0.12); });
  }

  // ---------- monstres ----------
  monstersInit() {
    this.monsters = []; let pk = 0;
    for (const [type, lvl, x, z, n] of PACKS) { for (let i = 0; i < n; i++) { const F = TYPES[type], a = i / n * Math.PI * 2, home = new THREE.Vector3(C.x + x + Math.sin(a) * (n > 1 ? 2.2 : 0), 0, C.z + z + Math.cos(a) * (n > 1 ? 2.2 : 0));
      const base = 60 + lvl * 22, m = { c: new Monster(this.scene, type, this.shadows), type, F, lvl, pack: pk, home, pos: home.clone(), yaw: this.rng() * 6, name: `${F.name} · niv. ${lvl}`, max: Math.round(base * F.hp), dmg: (8 + lvl * 1.6) * F.dmg, reach: F.reach, cur: 0, respawn: 0, goal: null, idle: this.rng() * 3 };
      m.hp = m.max; m.c.root.position.copy(m.pos); m.c.root.rotation.y = m.yaw; this.monsters.push(m); } pk++; }
  }
  resetMonster(m) { Object.assign(m, { hp: m.max, wait: 0, wind: 0, stun: 0, dead: 0, guard: 0, heavy: false, cur: 0, goal: null }); m.c.revive(); }
  wander(m, dt) {
    if (m.respawn > 0) { m.respawn -= dt; if (m.respawn <= 0) { m.pos.copy(m.home); this.resetMonster(m); } return; }
    let speed = 0; if (m.goal) { const dx = m.goal.x - m.pos.x, dz = m.goal.z - m.pos.z, d = Math.hypot(dx, dz); if (d < 0.3) { m.goal = null; m.idle = 1.5 + this.rng() * 4; } else { speed = (m.far ? 3 : 1.1) * m.F.speed; m.pos.x += dx / d * speed * dt; m.pos.z += dz / d * speed * dt; let da = Math.atan2(-dx, -dz) - m.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); m.yaw += da * Math.min(1, dt * 5); } }
    else { m.idle -= dt; m.far = m.pos.distanceTo(m.home) > 7; if (m.idle <= 0 || m.far) { const a = this.rng() * 6.28, d = m.far ? 0 : this.rng() * (m.type === 'golem' ? 1.5 : 5); m.goal = { x: m.home.x + Math.sin(a) * d, z: m.home.z + Math.cos(a) * d }; } }
    m.cur += (speed - m.cur) * Math.min(1, dt * 6); m.c.root.position.copy(m.pos); m.c.root.rotation.y = m.yaw; m.c.update(dt, { speed: m.cur });
  }
  engage(m) {
    const p = this.player, foes = this.monsters.filter((o) => o.pack === m.pack && o.respawn <= 0 && o.hp > 0);
    foes.forEach((f, i) => { Object.assign(f, { wait: 0.9 + i * 0.7, wind: 0, stun: 0, dead: 0, guard: 0, heavy: false, goal: null }); });
    const center = V.copy(p.pos).add(m.pos).multiplyScalar(0.5).setY(0).clone();
    if (!this.combat.engage({ center, radius: 15, foes, labels: CLASS.labels, reward: (win, g) => this.reward(win, g, foes), end: (st) => this.endFight(st, foes) })) return;
    this.hero.hidden = true; this.audio?.click?.();
    if (!this.told) { this.told = true; this.hint('Frappe J · Fendoir K · Roulade Espace · Garde Q · Tourbillon R · Souffle T · Auto X', 7000); }
  }
  reward(win, g, foes) {
    if (!win) return 'Vous reprendrez connaissance au hameau. Rien n\'est perdu.';
    const k = [1, 1.15, 1.3, 1.5][g], d = this.combat.data, D = this.data, q = QUESTS[D.quest.i]; let xp = 0, gold = 0; const drops = [];
    for (const f of foes) { xp += f.F.xp * f.lvl; gold += f.F.gold[0] + Math.floor(this.rng() * (f.F.gold[1] - f.F.gold[0] + 1)); D.kills++;
      if (q && D.quest.on && q.type === f.type) D.quest.n = Math.min(q.n, D.quest.n + 1);
      if (f.F.boss) { const first = !D.golem; D.golem = true; drops.push(this.makeItem(f.lvl, Math.max(first ? 2 : 1, this.rollRarity(6)))); }
      else if (this.rng() < 0.35) drops.push(this.makeItem(f.lvl, this.rollRarity())); }
    xp = Math.round(xp * k); gold = Math.round(gold * k); d.credits += gold; d.wins++; let text = `+${xp} XP · +${gold} crédits` + this.gainXp(xp);
    for (const it of drops) text += ` · ${RARITY[it.rar].name} : ${it.name}${this.give(it)}`;
    this.lastDrops = drops; this.refresh(); return text;
  }
  endFight(state, foes) {
    const p = this.player;
    if (state === 'won') for (const f of foes) { f.respawn = f.F.boss ? 90 : 40; f.c.die(1); }
    else { for (const f of foes) this.resetMonster(f); this.grace = 6;
      if (state === 'lost') { p.teleport(this.spawn, Math.PI); this.rig.yaw = Math.PI; this.combat.keepHp = 0; this.hint('Vous reprenez connaissance au hameau.', 4000); } else this.hint('Vous prenez la fuite.', 2500); }
    this.refresh(); this.onChange();
  }

  // ---------- voyage, quêtes ----------
  elderLabel() { const D = this.data, q = QUESTS[D.quest.i]; return !q ? 'Doyenne Maëlle' : !D.quest.on ? 'Doyenne Maëlle · nouvelle quête' : D.quest.n >= q.n ? 'Doyenne Maëlle · rendre la quête' : 'Doyenne Maëlle'; }
  use(it) {
    if (it.type !== 'realm') return false; const D = this.data;
    if (it.kind === 'portal') this.travel(false);
    else if (it.kind === 'portal-city') this.travel(true);
    else if (it.kind === 'seal') this.hint('Le sceau du col du Nord résiste. Au-delà : les Monts de Givre (prochaine région).', 5000);
    else if (it.kind === 'elder') { const q = QUESTS[D.quest.i]; this.elder.gesture?.('Idle_Talking_Loop');
      if (!q) this.hint('Doyenne Maëlle : « Le val vous doit la paix. Le sceau du col du Nord faiblit… préparez-vous. »', 6000);
      else if (!D.quest.on) { D.quest.on = true; D.quest.n = 0; this.hint('Doyenne Maëlle : « ' + q.ask + ' »', 8000); }
      else if (D.quest.n >= q.n) { const item = this.makeItem(Math.max(1, this.combat.data.level), q.item[1], q.item[0]); this.combat.data.credits += q.gold; const up = this.gainXp(q.xp), note = this.give(item);
        D.quest = { i: D.quest.i + 1, n: 0, on: false }; this.hint(`Quête accomplie : +${q.xp} XP · +${q.gold} crédits · ${RARITY[item.rar].name} : ${item.name}${note}${up}`, 8000); }
      else this.hint(`Doyenne Maëlle : « ${q.ask} » (${D.quest.n}/${q.n})`, 6000);
      this.refresh(); this.onChange(); }
    return true;
  }
  /** Passage par le portail : fondu, puis arrivée de l'autre côté. */
  travel(toRealm, quick = false) {
    if (this.busy) return; this.busy = true; const f = this.fade; f.classList.add('on');
    const go = () => { const p = this.player;
      if (toRealm) { p.teleport(this.spawn, Math.PI); this.rig.yaw = Math.PI; this.data.seen = true; } else { const s = this.cityGate; p.teleport(V.set(s.x, 0, s.z + 2.2), 0); this.rig.yaw = 0; }
      this.rig.pitch = 0.2; this.zone = null; this.onTravel(toRealm); this.refresh(); this.onChange(); f.classList.remove('on'); this.busy = false; };
    if (quick) go(); else setTimeout(go, 450);
  }

  // ---------- interface ----------
  buildSword() {
    const s = this.sword = new THREE.Group(), steel = std(0xe4e8f0, { metalness: 0.55, roughness: 0.3, emissive: 0x30343c }), gold = std(0xb08a3a, { metalness: 0.8, roughness: 0.4 });
    s.add(box(0.075, 0.78, 0.016, steel, 0, 0.51, 0), box(0.24, 0.035, 0.05, gold, 0, 0.11, 0), box(0.03, 0.18, 0.03, std(0x3a2a1c), 0, 0.01, 0), box(0.05, 0.05, 0.05, gold, 0, -0.1, 0));
    if (this.shadows) s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.swordTune = { pos: [0, 0.08, 0.03], rot: [0, 0, 0] };
  }
  buildUi() {
    const hud = document.getElementById('hud'), mk = (tag, id, parent = hud) => { const e = document.createElement(tag); e.id = id; parent.appendChild(e); return e; };
    this.fade = mk('div', 'fade', document.body); this.banner = mk('div', 'zone'); this.questEl = mk('div', 'quest'); this.questEl.hidden = true;
    const b = this.btn = document.createElement('button'); b.id = 'btn-hero'; b.className = 'small'; b.textContent = '⚔'; b.setAttribute('aria-label', 'Héros, équipement et quêtes'); document.getElementById('topbar').insertBefore(b, document.getElementById('btn-wardrobe'));
    const h = this.hero = mk('div', 'hero'); h.hidden = true;
    b.addEventListener('click', () => { if (this.combat.active) return; h.hidden = !h.hidden; this.refresh(); });
    h.addEventListener('pointerdown', (e) => e.stopPropagation());
    h.addEventListener('click', (e) => { const t = e.target.closest('[data-do]'); if (!t) return; const i = +t.dataset.i; if (t.dataset.do === 'close') h.hidden = true; else if (t.dataset.do === 'equip') this.equip(i); else if (t.dataset.do === 'sell') this.sell(i); });
  }
  refresh() {
    const D = this.data, d = this.combat.data, q = QUESTS[D.quest.i], inside = this.inside, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const qt = !inside ? '' : !q ? 'Val d\'Aurore pacifié · le col du Nord s\'ouvrira bientôt' : !D.quest.on ? 'Parlez à la doyenne Maëlle, au hameau' : D.quest.n >= q.n ? 'Quête accomplie : retournez voir la doyenne Maëlle' : `${q.text} · ${D.quest.n}/${q.n}`;
    if (this._qt !== qt) { this.questEl.textContent = this._qt = qt; this.questEl.hidden = !qt; }
    const z = q && D.quest.on && D.quest.n < q.n ? ZONES[q.zone] : null; this.marker.visible = !!z; if (z) this.marker.position.set(z.x, 30, z.z);
    if (this.hero.hidden) return;
    const item = (it) => (it ? `<b style="color:${RARITY[it.rar].color}">${esc(it.name)}</b><small>${RARITY[it.rar].name} · niv. ${it.lvl} · ${this.effect(it)}</small>` : '<small>Aucun</small>');
    this.hero.innerHTML = `<button class="x" data-do="close" aria-label="Fermer">✕</button><h3>${CLASS.name} · niveau ${d.level}</h3>
<p class="xp"><i><em style="width:${Math.min(100, d.xp / (d.level * 100) * 100)}%"></em></i><span>${d.xp} / ${d.level * 100} XP</span></p>
<p>Points de vie ${this.combat.maxHp} · Dégâts ×${this.combat.dmgK.toFixed(2)} · Énergie ${this.combat.maxEn} · ${d.credits} crédits · ${D.kills} monstres vaincus</p>
<h4>Équipement</h4>${Object.keys(SLOT_LABEL).map((s) => `<div class="it"><span>${SLOT_LABEL[s]}</span><div>${item(D.eq[s])}</div></div>`).join('')}
<h4>Sac (${D.inv.length}/24)</h4>${D.inv.length ? D.inv.map((it, i) => `<div class="it"><span>${SLOT_LABEL[it.slot]}</span><div>${item(it)}</div><button data-do="equip" data-i="${i}">Équiper</button><button data-do="sell" data-i="${i}">Vendre ${it.power * 2}</button></div>`).join('') : '<p><small>Le sac est vide. Les monstres laissent parfois tomber de l\'équipement.</small></p>'}
<h4>Quête</h4><p>${esc(qt || 'Franchissez le portail pour rejoindre le Val d\'Aurore.')}</p>`;
  }

  /** À appeler à chaque image. `paused` : le joueur n'est pas libre de ses mouvements (vestiaire, véhicule, scène). */
  update(dt, t, paused) {
    const p = this.player, inside = this.inside, ch = this.character(), hb = ch.bones?.hand_r;
    if (this._in !== inside) { this._in = inside; this.refresh(); this.btn.hidden = false; if (!inside) { this.banner.classList.remove('on'); this.hero.hidden = true; } }
    // l'épée du guerrier : portée dans la région, rangée ailleurs
    if (inside && hb) { if (this.sword.parent !== hb) { hb.add(this.sword); hb.updateWorldMatrix(true, false); V.setFromMatrixScale(hb.matrixWorld); this.sword.scale.set(1 / V.x, 1 / V.y, 1 / V.z); }
      const s = this.swordTune; this.sword.position.set(s.pos[0] / V.setFromMatrixScale(hb.matrixWorld).x, s.pos[1] / V.y, s.pos[2] / V.z); this.sword.rotation.set(s.rot[0], s.rot[1], s.rot[2]); }
    else if (this.sword.parent) this.sword.removeFromParent();
    this.elder.update(dt, { speed: 0, onGround: true });
    for (const f of this.animated) f(t);
    if (!inside) return;
    const fighting = this.combat.active ? this.combat.enemies : null;
    for (const m of this.monsters) if (!fighting || !fighting.includes(m)) this.wander(m, dt);
    this.grace = Math.max(0, this.grace - dt);
    const c = this.combat; if (!c.active && c.keepHp > 0 && c.keepHp < c.maxHp) c.keepHp = Math.min(c.maxHp, c.keepHp + c.maxHp * 0.05 * dt);
    if (c.active || paused) return;
    // limites du val
    const dx = p.pos.x - C.x, dz = p.pos.z - C.z, r = Math.hypot(dx, dz); if (r > R_PLAY) { p.pos.x = C.x + dx / r * R_PLAY; p.pos.z = C.z + dz / r * R_PLAY; }
    // nom du lieu
    let zn = null; for (const z of ZONES) if (Math.hypot(dx - z.x, dz - z.z) < z.r) { zn = z; break; }
    if (zn !== this.zone) { this.zone = zn; if (zn) { this.banner.innerHTML = `<b>${zn.name}</b><span>${zn.sub}</span>`; this.banner.classList.add('on'); clearTimeout(this._bt); this._bt = setTimeout(() => this.banner.classList.remove('on'), 4200); } }
    // un monstre qui vous repère engage le combat (jamais dans le hameau)
    if (this.grace <= 0 && r > SAFE) for (const m of this.monsters) if (m.respawn <= 0 && m.hp > 0 && m.pos.distanceTo(p.pos) < m.F.aggro) { this.engage(m); break; }
  }
}
