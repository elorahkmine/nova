import * as THREE from 'three';
import { makeCharacter, HumanAssets } from '../character/Human.js';
import { randomLook } from '../character/Wardrobe.js';
import { classOf } from './Classes.js';
import { buildWeapon } from '../character/Gear.js';

// NOVA EHK — première région du monde : le Val d'Aurore (royaume d'Élyndor).
// Un hameau (zone protégée), trois zones de progression (prairie, bois, ruines technologiques d'Aethel), des monstres présents dans le décor,
// le combat en monde ouvert (moteur de Combat.js), le butin à raretés, l'équipement, et une première chaîne de quêtes.
// La région est posée loin de l'ancienne ville : celle-ci reste intacte et accessible par le portail (« la Cité oubliée »).
export const C = new THREE.Vector3(1600, 0, 1600);
export const R_PLAY = 128;
const SAFE = 24;
export const RARITY = [{ name: 'Commun', color: '#c8ccd4', k: 1 }, { name: 'Rare', color: '#4aa8ff', k: 1.6 }, { name: 'Épique', color: '#b56bff', k: 2.4 },
  { name: 'Légendaire', color: '#ffb020', k: 3.6 }, { name: 'Mythique', color: '#ff4a6a', k: 5.5 }];
const SLOT_NAMES = { arme: ['Épée', 'Lame', 'Glaive', 'Hache'], armure: ['Plastron', 'Cuirasse', 'Haubert'], bijou: ['Anneau', 'Amulette', 'Talisman'] };
const SUFFIX = ['du voyageur', 'de l\'aube', 'des ruines', 'du loup', 'd\'Aethel', 'du dragon endormi', 'des brumes'];
export const SLOT_LABEL = { arme: 'Arme', armure: 'Armure', bijou: 'Bijou' };
export const CLASS = { id: 'guerrier', name: 'Guerrier', labels: { light: 'Frappe', heavy: 'Fendoir', dodge: 'Roulade', parry: 'Garde', wave: 'Tourbillon', heal: 'Souffle' } };
const TYPES = {
  slime: { name: 'Gelée des prés', hp: 0.55, dmg: 0.6, speed: 0.7, wind: 0.55, wait: [1.6, 1.2], reach: 1.3, xp: 22, gold: [4, 9], aggro: 6.5 },
  wolf: { name: 'Loup sombre', hp: 0.85, dmg: 0.95, speed: 1.45, wind: 0.34, wait: [0.9, 0.7], reach: 1.55, xp: 35, gold: [8, 16], aggro: 8 },
  golem: { name: 'Golem d\'Aethel', hp: 3.2, dmg: 1.5, speed: 0.7, wind: 0.9, wait: [1.8, 1], reach: 2.4, heavy: true, boss: true, xp: 90, gold: [80, 120], aggro: 10 },
};
export const ZONES = [
  { id: 'hameau', name: 'Hameau d\'Aurore', sub: 'Zone protégée', x: 0, z: 0, r: SAFE },
  { id: 'prairie', name: 'Prairie des gelées', sub: 'Monstres de niveau 1 à 2', x: 0, z: 62, r: 30 },
  { id: 'bois', name: 'Bois sombre', sub: 'Monstres de niveau 3 à 4', x: -72, z: -8, r: 32 },
  { id: 'ruines', name: 'Ruines d\'Aethel', sub: 'Gardien de niveau 6', x: 76, z: -18, r: 28 },
  { id: 'col', name: 'Col du Nord', sub: 'Passage scellé', x: 0, z: -96, r: 22 },
];
const PACKS = [['slime', 1, 0, 48, 1], ['slime', 1, -16, 64, 2], ['slime', 2, 16, 70, 2], ['slime', 2, -4, 84, 3],
  ['wolf', 3, -58, -2, 1], ['wolf', 3, -76, 10, 2], ['wolf', 4, -84, -20, 2], ['golem', 6, 80, -20, 1]];
export const QUESTS = [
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
    this.data = { seen: false, cls: CLASS.id, inv: [], eq: { arme: null, armure: null, bijou: null }, quest: { i: 0, n: 0, on: false }, kills: 0, golem: false, lyra: false, tuto: 4 };
    this.rng = Math.random; this.grace = 0; this.zone = null; this.busy = false; this.animated = []; this.cols = []; this.houses = []; this.night = 0; this.rain = 0; this.wet = false; this.wT = 140; this.onUi = null;
    this.spawn = new THREE.Vector3(C.x + 1.5, 0, C.z + 7); this.cityGate = new THREE.Vector3(-4.5, 0.15, 13.5);      /* repère technique dans l'ancienne ville (tests) : plus aucun portail n'y mène */
    this.g = new THREE.Group(); this.g.position.copy(C); scene.add(this.g);
    this.terrain(); this.village(); this.scenery(); this.ambiance(); this.monstersInit(); this.buildSword(); this.buildLyra(); this.villagers(); this.buildUi(); this.setClass(this.data.cls);
    combat.ext = () => this.bonus();
    if (!this.data.eq.arme) this.data.eq.arme = this.makeItem(1, 0, 'arme', 'Épée d\'apprenti');
  }

  // ---------- données ----------
  load(d) {
    if (!d || typeof d !== 'object') return; const D = this.data, it = (o) => (o && typeof o === 'object' && SLOT_NAMES[o.slot] && Number.isFinite(o.power) && RARITY[o.rar] ? { slot: o.slot, name: String(o.name).slice(0, 60), rar: o.rar, power: Math.max(1, Math.round(o.power)), lvl: Math.max(1, Math.floor(o.lvl) || 1) } : null);
    D.seen = !!d.seen; D.lyra = !!d.lyra; if (typeof d.cls === 'string') this.setClass(d.cls); if (Number.isInteger(d.tuto)) D.tuto = Math.min(4, Math.max(0, d.tuto)); D.kills = Math.max(0, Math.floor(d.kills) || 0); D.golem = !!d.golem;
    if (Array.isArray(d.inv)) D.inv = d.inv.map(it).filter(Boolean).slice(0, 24);
    if (d.eq && typeof d.eq === 'object') for (const s in D.eq) { const v = it(d.eq[s]); if (v && v.slot === s) D.eq[s] = v; }
    if (d.quest && typeof d.quest === 'object') D.quest = { i: Math.min(QUESTS.length, Math.max(0, Math.floor(d.quest.i) || 0)), n: Math.max(0, Math.floor(d.quest.n) || 0), on: !!d.quest.on };
    if (D.lyra) this.lyraJoin(true);
    this.refresh();
  }
  /** Classe du héros : statistiques de combat, noms des compétences, arme en main. */
  get cls() { return classOf(this.data.cls); }
  setClass(id) {
    const c = classOf(id); this.data.cls = c.id; this.combat.cls = c;
    const w0 = { epee: 'Épée', baton: 'Bâton', dagues: 'Dagues', arc: 'Arc', masse: 'Masse' }, arme = this.data.eq.arme; if (arme && / d'apprenti$/.test(arme.name)) arme.name = w0[c.weapon] + ' d\'apprenti';
    if (this.sword?.userData.type !== c.weapon) { this.sword?.removeFromParent(); this.sword = buildWeapon(c.weapon); this.sword.userData.type = c.weapon; if (this.shadows) this.sword.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
    this.refresh?.();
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
  solid(x0, z0, x1, z1, h = 4) { const c = this.world.solid(C.x + x0, 0, C.z + z0, C.x + x1, h, C.z + z1); c.extra = true; this.cols.push(c); return c; }
  /** Repousse un cercle (monstre, partenaire) hors des obstacles de la région : personne ne traverse un mur, un arbre ou un rocher. */
  push(pos, r) {
    for (let pass = 0; pass < 5; pass++) { if (pass === 4) r = 0.03;      /* dernier passage : entre deux obstacles trop proches pour le cercle, on sort au moins du volume */
     for (const c of this.cols) { if (c.off) continue; const b = c.box, qx = Math.max(b.min.x, Math.min(pos.x, b.max.x)), qz = Math.max(b.min.z, Math.min(pos.z, b.max.z)), dx = pos.x - qx, dz = pos.z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-10) { const d = Math.sqrt(d2); pos.x += dx / d * (r - d); pos.z += dz / d * (r - d); }
      else { const l = pos.x - b.min.x, rr = b.max.x - pos.x, n = pos.z - b.min.z, f = b.max.z - pos.z, m = Math.min(l, rr, n, f); if (m === l) pos.x = b.min.x - r; else if (m === rr) pos.x = b.max.x + r; else if (m === n) pos.z = b.min.z - r; else pos.z = b.max.z + r; } } }
  }
  /** Vrai si le point (repère de la région) doit rester dégagé : hameau, chemins, tanières des monstres, ruines. */
  onPath(x, z, w = 3.4) { return ZONES.slice(1).some((zn) => { const l = Math.hypot(zn.x, zn.z), t = Math.max(0, Math.min(1, (x * zn.x + z * zn.z) / (l * l))); return Math.hypot(x - zn.x * t, z - zn.z * t) < w; }); }
  clearAt(x, z) { return Math.hypot(x, z) < SAFE + 3 || this.onPath(x, z) || PACKS.some((p) => Math.hypot(x - p[2], z - p[3]) < 5) || Math.hypot(x - 76, z + 18) < 20; }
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
    const lit = this.winMat || (this.winMat = new THREE.MeshStandardMaterial({ color: 0x40382a, emissive: 0xffb050, emissiveIntensity: 0.7 })); for (const sx of [-1, 1]) g.add(box(0.8, 0.8, 0.1, lit, sx * w * 0.3, 1.8, d / 2 + 0.02), box(0.9, 0.08, 0.14, beam, sx * w * 0.3, 1.36, d / 2 + 0.04));
    const base = std(0x7d7f86, { flatShading: true }); g.add(box(w + 0.16, 0.5, d + 0.16, base, 0, 0.25, 0), box(0.7, 1.6, 0.7, base, w * 0.28, 4.4, -d * 0.18));
    if (this.shadows) g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.g.add(g);
    const sw = Math.abs(Math.sin(ry)) > 0.5; const hw = (sw ? d : w) / 2, hd = (sw ? w : d) / 2; this.solid(x - hw - 0.08, z - hd - 0.08, x + hw + 0.08, z + hd + 0.08, 7); this.houses.push({ x, z, hw, hd });
  }
  village() {
    for (const [x, z, ry, w, d, t] of [[-15, -8, Math.PI / 2, 6, 5], [-14, 6, Math.PI / 2, 5, 5, 0xcfc0b0], [15, -9, -Math.PI / 2, 7, 5, 0xe0d2b4], [15, 6, -Math.PI / 2, 5, 5], [-5, -17, 0, 6, 5, 0xd0c4a0], [7, -17, 0, 6, 5]]) this.house(x, z, ry, w, d, t);
    // puits au centre de la place
    const stone = std(0x8a8e96, { flatShading: true }), wood = std(0x5a3d26);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 12, 1, true), stone); well.position.y = 0.45; well.material.side = THREE.DoubleSide; const water = new THREE.Mesh(new THREE.CircleGeometry(1.05, 16), new THREE.MeshStandardMaterial({ color: 0x2a5a7a, roughness: 0.1 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.6;
    this.g.add(well, water, box(0.14, 2.3, 0.14, wood, -1.05, 1.15, 0), box(0.14, 2.3, 0.14, wood, 1.05, 1.15, 0), box(2.5, 0.14, 0.9, wood, 0, 2.35, 0)); this.solid(-1.25, -1.25, 1.25, 1.25, 3);
    // portail vers la Cité oubliée (l'ancienne ville de NOVA)
    /* le portail vers l'ancienne ville a été retiré (0.13.0) : le val est le monde de départ */
    // torches
    const n = Math.min(4, this.profile?.lights ?? 2);
    for (const [i, [x, z]] of [[4.5, 4.5], [-4.5, -4.5], [-4.5, 4.5], [4.5, -4.5]].entries()) { this.g.add(box(0.12, 1.9, 0.12, wood, x, 0.95, z)); const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040 })); f.position.set(x, 2.02, z); this.g.add(f); this.solid(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 2.2);
      if (i < n) { const l = new THREE.PointLight(0xff9a40, 14, 16, 1.8); l.position.set(x, 2.3, z); this.g.add(l); this.animated.push((t) => { l.intensity = (6 + this.night * 16) * (0.85 + 0.15 * Math.sin(t * 9 + i * 2) * Math.sin(t * 5.3 + i)); f.scale.setScalar(0.9 + 0.2 * Math.sin(t * 11 + i)); }); } }
    // caisses et tonneaux au pied des maisons, bannières du hameau
    const crate = std(0x8a6a44), barrel = std(0x6a4a30), cloth = std(0x2a5ab0, { side: THREE.DoubleSide });
    for (const [x, z, k] of [[-10.6, -11, 0], [-10.4, -9.8, 1], [10.6, -6, 1], [10.8, 9.4, 0], [-1, -13.4, 1], [11.2, -13.2, 0], [-9.8, 9.6, 1]]) { const m = k ? new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 10), barrel) : box(0.9, 0.9, 0.9, crate); m.position.set(x, k ? 0.5 : 0.45, z); if (this.shadows) m.castShadow = true; this.g.add(m); this.solid(x - 0.46, z - 0.46, x + 0.46, z + 0.46, 3); }
    for (const [x, z] of [[-7.5, 15.5], [7.5, 15.5]]) { const fl = box(0.9, 1.5, 0.03, cloth, x + 0.5, 3.4, z); this.g.add(box(0.12, 4.4, 0.12, wood, x, 2.2, z), fl); this.solid(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 4.4); this.animated.push((t) => { fl.rotation.y = Math.sin(t * 1.6 + x) * 0.25; }); }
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
    const clear = (x, z) => this.clearAt(x, z);
    for (let i = 0; i < 900 && trees.length + pines.length < 330; i++) { const a = r() * Math.PI * 2, d = 20 + Math.sqrt(r()) * 150, x = Math.sin(a) * d, z = Math.cos(a) * d; if (clear(x, z)) continue;
      const wood = Math.hypot(x + 72, z + 8) < 46, prairie = Math.hypot(x, z - 62) < 34; if (prairie && r() < 0.85) continue; if (!wood && d < R_PLAY && r() < 0.45) continue;
      const sc = 0.8 + r() * 0.7; (z < -45 ? pines : trees).push([x, z, sc, r() * 6]); if (d < R_PLAY + 4) { const tr = 0.3 * sc + 0.04; this.solid(x - tr, z - tr, x + tr, z + tr, 8); } }
    const inst = (geo, mat, list, f) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((e, i) => { f(e); m.setMatrixAt(i, M); }); m.castShadow = !!this.shadows; m.receiveShadow = !!this.shadows; m.frustumCulled = false; this.g.add(m); };
    const trunk = std(0x4f3824), leaf = std(0x2f6a2c, { flatShading: true }), leaf2 = std(0x3f8236, { flatShading: true }), pine = std(0x1f4a30, { flatShading: true });
    const at = (x, y, z, s, ry, sy = s) => M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, ry), S.set(s, sy, s));
    inst(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 6), trunk, [...trees, ...pines], ([x, z, s, ry]) => at(x, 1.2 * s, z, s, ry));
    inst(new THREE.IcosahedronGeometry(1.7, 0), leaf, trees, ([x, z, s, ry]) => at(x, 3.3 * s, z, s, ry, s * 0.9));
    inst(new THREE.IcosahedronGeometry(1.15, 0), leaf2, trees, ([x, z, s, ry]) => at(x + 0.6 * s, 4.3 * s, z - 0.3 * s, s, ry + 1));
    inst(new THREE.ConeGeometry(1.5, 3.2, 7), pine, pines, ([x, z, s, ry]) => at(x, 3.0 * s, z, s, ry));
    inst(new THREE.ConeGeometry(1.05, 2.4, 7), pine, pines, ([x, z, s, ry]) => at(x, 4.7 * s, z, s, ry));
    for (let i = 0; i < 70; i++) { const a = r() * Math.PI * 2, d = 26 + r() * 110, x = Math.sin(a) * d, z = Math.cos(a) * d; if (!clear(x, z)) rocks.push([x, z, 0.4 + r() * 1.1, r() * 6]); }
    inst(new THREE.DodecahedronGeometry(1, 0), std(0x7c8088, { flatShading: true }), rocks, ([x, z, s, ry]) => at(x, s * 0.35, z, s, ry, s * 0.7)); for (const [x, z, s] of rocks) this.solid(x - s * 0.8, z - s * 0.8, x + s * 0.8, z + s * 0.8, 4);      /* tous les rochers sont solides, petits compris */
    // fleurs de la prairie
    const fl = []; for (let i = 0; i < 260; i++) fl.push([(r() - 0.5) * 60, 62 + (r() - 0.5) * 56, 0.5 + r() * 0.6, r() * 6]);
    for (const [col, k] of [[0xffe060, 0], [0xff80c0, 1], [0xf4f4ff, 2]]) inst(new THREE.ConeGeometry(0.16, 0.34, 5), new THREE.MeshBasicMaterial({ color: col }), fl.filter((_, i) => i % 3 === k), ([x, z, s, ry]) => at(x, 0.17 * s, z, s, ry));
    // ruines technologiques d'Aethel : piliers de métal ancien, veines d'énergie encore actives
    const metal = std(0x66707e, { metalness: 0.35, roughness: 0.6 }), vein = new THREE.MeshBasicMaterial({ color: 0x3af0ff }), rz = ZONES[3];
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, d = 15 + (i % 3) * 2.5, x = rz.x + Math.sin(a) * d, z = rz.z + Math.cos(a) * d, h = 3 + ((i * 7) % 5) * 1.3, tilt = (i % 4 === 0) ? 0.22 : 0;
      const p = box(1.5, h, 1.5, metal, x, h / 2, z); p.rotation.z = tilt; const v = box(0.1, h * 0.8, 1.54, vein, x, h / 2, z); v.rotation.z = tilt; if (this.shadows) p.castShadow = true; this.g.add(p, v); this.solid(x - 0.8 - (tilt ? 0.35 : 0), z - 0.8, x + 0.8 + (tilt ? 0.35 : 0), z + 0.8, 9); }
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
    let speed = 0; if (m.goal) { const dx = m.goal.x - m.pos.x, dz = m.goal.z - m.pos.z, d = Math.hypot(dx, dz); if (d < 0.3) { m.goal = null; m.idle = 1.5 + this.rng() * 4; } else { speed = (m.far ? 3 : 1.1) * m.F.speed; m.pos.x += dx / d * speed * dt; m.pos.z += dz / d * speed * dt; this.push(m.pos, m.type === 'golem' ? 0.95 : 0.42); m.goalT = (m.goalT || 0) + dt; if (m.goalT > 7) { m.goal = null; m.goalT = 0; m.idle = 1; return; } let da = Math.atan2(-dx, -dz) - m.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); m.yaw += da * Math.min(1, dt * 5); } }
    else { m.idle -= dt; m.far = m.pos.distanceTo(m.home) > 7; if (m.idle <= 0 || m.far) { const a = this.rng() * 6.28, d = m.far ? 0 : this.rng() * (m.type === 'golem' ? 1.5 : 5); m.goal = { x: m.home.x + Math.sin(a) * d, z: m.home.z + Math.cos(a) * d }; m.goalT = 0; } }
    m.cur += (speed - m.cur) * Math.min(1, dt * 6); m.c.root.position.copy(m.pos); m.c.root.rotation.y = m.yaw; m.c.update(dt, { speed: m.cur });
  }
  engage(m) {
    const p = this.player, foes = this.monsters.filter((o) => o.pack === m.pack && o.respawn <= 0 && o.hp > 0);
    foes.forEach((f, i) => { Object.assign(f, { wait: 0.9 + i * 0.7, wind: 0, stun: 0, dead: 0, guard: 0, heavy: false, goal: null }); });
    const center = V.copy(p.pos).add(m.pos).multiplyScalar(0.5).setY(0).clone();
    if (!this.combat.engage({ center, radius: 15, foes, labels: this.cls.labels, reward: (win, g) => this.reward(win, g, foes), end: (st) => this.endFight(st, foes),
      fix: (e) => this.push(e.pos, e.type === 'golem' ? 0.95 : 0.42), strike: (e) => this.lyraHit(e) })) return;
    this.onUi?.('close'); this.audio?.click?.();
    if (!this.told) { this.told = true; this.hint('Frappe J · Fendoir K · Roulade Espace · Garde Q · Tourbillon R · Souffle T · Semi G · Auto X', 7000); }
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
    const L = this.lyra; if (this.data.lyra) { L.ko = 0; L.c.root.rotation.x = 0; L.hp = Math.max(L.hp, L.max * 0.3); for (const b of L.bolts) this.scene.remove(b.m); L.bolts = []; }
    this.refresh(); this.onChange();
  }

  // ---------- voyage, quêtes ----------
  elderLabel() { const D = this.data, q = QUESTS[D.quest.i]; return !q ? 'Doyenne Maëlle' : !D.quest.on ? 'Doyenne Maëlle · nouvelle quête' : D.quest.n >= q.n ? 'Doyenne Maëlle · rendre la quête' : 'Doyenne Maëlle'; }
  use(it) {
    if (it.type !== 'realm') return false; const D = this.data;
    if (it.kind === 'portal') this.travel(false);
    else if (it.kind === 'portal-city') this.travel(true);
    else if (it.kind === 'seal') this.hint('Le sceau du col du Nord résiste. Au-delà : les Monts de Givre (prochaine région).', 5000);
    else if (it.kind === 'folk') { const f = this.folk[it.who]; f.c.gesture?.('Idle_Talking_Loop'); this.hint(`${f.v.name.split(' · ')[0]} : « ${f.v.lines[f.i++ % f.v.lines.length]} »`, 8000); }
    else if (it.kind === 'lyra') { this.lyraJoin(false); this.onChange(); }
    else if (it.kind === 'elder') { const q = QUESTS[D.quest.i]; this.elder.gesture?.('Idle_Talking_Loop');
      if (!q) this.hint('Doyenne Maëlle : « Le val vous doit la paix. Le sceau du col du Nord faiblit… préparez-vous. »', 6000);
      else if (!D.quest.on) { D.quest.on = true; D.quest.n = 0; this.tutoEvent('quest'); this.hint('Doyenne Maëlle : « ' + q.ask + ' »', 8000); }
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

  // ---------- partenaire : Lyra ----------
  /** Tient un objet dans la main d'un personnage (le squelette est à une autre échelle que le monde). */
  hold(obj, hb, tune) {
    if (obj.parent !== hb) { hb.add(obj); hb.updateWorldMatrix(true, false); }
    V.setFromMatrixScale(hb.matrixWorld); obj.scale.set(1 / V.x, 1 / V.y, 1 / V.z); obj.position.set(tune.pos[0] / V.x, tune.pos[1] / V.y, tune.pos[2] / V.z); obj.rotation.set(tune.rot[0], tune.rot[1], tune.rot[2]);
  }
  buildLyra() {
    const look = HumanAssets.ready ? randomLook(lcg(4321), 'f') : undefined; if (look) { look.outfit = { id: 'female_elegant01', color: '#6a4ab8' }; look.footwear = { id: 'flats', color: '#30264a' }; look.hairColor = '#cdb8ff'; }
    const c = makeCharacter(this.scene, look, { shadows: this.shadows, detail: false }), pos = new THREE.Vector3(C.x - 3.6, 0, C.z + 3.0);
    const L = this.lyra = { c, pos, yaw: -2.2, cur: 0, hp: 80, max: 80, cd: 1.2, healCd: 0, ko: 0, bolts: [], heals: 0, shots: 0 }; c.root.position.copy(pos); c.root.rotation.y = L.yaw;
    L.col = this.solid(-3.6 - 0.3, 3.0 - 0.3, -3.6 + 0.3, 3.0 + 0.3, 1.8);
    const orbM = new THREE.MeshBasicMaterial({ color: 0xc8a0ff }), st = this.staff = new THREE.Group(); st.add(box(0.03, 1.05, 0.03, std(0x4a3626), 0, 0.3, 0)); const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), orbM); orb.position.y = 0.9; st.add(orb);
    this.staffTune = { pos: [0, 0.08, 0.03], rot: [0, 0, 0] }; this.animated.push((t) => { orb.rotation.y = t * 2; });
    this.boltGeo = new THREE.SphereGeometry(0.16, 10, 8); this.boltMat = new THREE.MeshBasicMaterial({ color: 0xd0a8ff });
    const ring = this.healFx = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: 0x7affb0, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; this.scene.add(ring);
    this.world.interactables.push({ type: 'realm', kind: 'lyra', pos: new THREE.Vector3(C.x - 3.2, 0.2, C.z + 3.9), radius: 2.3, label: 'Lyra · mage errante', available: () => !this.data.lyra });
  }
  lyraJoin(quiet) {
    const L = this.lyra; this.data.lyra = true; L.col.off = true; L.max = 70 + this.combat.data.level * 10; L.hp = L.max;
    if (!quiet) { L.c.gesture?.('Idle_Talking_Loop'); this.hint('Lyra : « Une épée seule ne suffira pas contre ce qui s\'éveille. Je viens avec vous. » — Lyra, mage, rejoint votre équipe.', 8000); this.refresh(); }
  }
  /** Un ennemi frappe : Lyra encaisse si elle est à portée (le coup lourd du golem balaie large). À terre, elle se relève à la fin du combat. */
  lyraHit(e) {
    const L = this.lyra; if (!this.data.lyra || L.hp <= 0) return; const d = Math.hypot(e.pos.x - L.pos.x, e.pos.z - L.pos.z); if (d > (e.reach || 1.45) + (e.heavy ? 2.6 : 0.65)) return;
    const v = Math.round(e.dmg * (e.heavy ? 1.5 : 0.9)); L.hp = Math.max(0, L.hp - v); this.combat.float(L.pos, '-' + v, 'pain'); L.c.gesture?.('Hit_Chest');
    if (L.hp <= 0) { L.ko = 1; this.hint('Lyra est à terre. Elle se relèvera à la fin du combat.', 4000); }
  }
  lyraUpdate(dt, t) {
    const L = this.lyra, p = this.player, c = this.combat, fight = c.active && c.field && c.state === 'fight'; if (c.active) dt *= c.speed;
    L.max = 70 + c.data.level * 10; let speed = 0, gx = null, gz = null, face = null; const hb = L.c.bones?.hand_r; if (hb) this.hold(this.staff, hb, this.staffTune);
    if (L.ko) { L.c.root.rotation.x += (-Math.PI / 2 - L.c.root.rotation.x) * Math.min(1, dt * 6); }
    else if (fight) { const e = c.target && c.target.hp > 0 ? c.target : c.living[0];
      if (e) { const dx = e.pos.x - L.pos.x, dz = e.pos.z - L.pos.z, d = Math.hypot(dx, dz) || 1e-3; face = Math.atan2(-dx, -dz);
        if (d > 8) { gx = dx / d; gz = dz / d; speed = 4.2; } else if (d < 4.5) { gx = -dx / d; gz = -dz / d; speed = 3.4; }
        L.cd -= dt; if (L.cd <= 0 && d < 11) { L.cd = 1.7; L.shots++; L.c.gesture?.('Interact'); const m = new THREE.Mesh(this.boltGeo, this.boltMat); m.position.set(L.pos.x, 1.5, L.pos.z); this.scene.add(m); L.bolts.push({ m, e }); } }
      L.healCd -= dt; if (c.hp > 0 && c.hp < c.maxHp * 0.5 && L.healCd <= 0) { const v = Math.round(c.maxHp * 0.25); c.hp = Math.min(c.maxHp, c.hp + v); L.healCd = 12; L.heals++; c.float(p.pos, '+' + v + ' Lyra', 'heal'); L.c.gesture?.('Interact'); this.healT = 0.7; this.healFx.visible = true; } }
    else { const bx = p.pos.x + Math.sin(p.yaw) * 1.5 + Math.cos(p.yaw) * 0.9, bz = p.pos.z + Math.cos(p.yaw) * 1.5 - Math.sin(p.yaw) * 0.9, dx = bx - L.pos.x, dz = bz - L.pos.z, d = Math.hypot(dx, dz);
      if (d > 30 || Math.abs(p.pos.y) > 3) { if (Math.abs(p.pos.y) < 3) { L.pos.set(bx, 0, bz); this.push(L.pos, 0.35); } } else if (d > 0.9) { gx = dx / d; gz = dz / d; speed = Math.min(6, d * 2.4); face = Math.atan2(-dx, -dz); }
      if (!c.active && L.hp < L.max) L.hp = Math.min(L.max, L.hp + L.max * 0.05 * dt); }
    if (gx !== null) { const n = Math.max(1, Math.ceil(speed * dt / 0.2)); for (let i = 0; i < n; i++) { L.pos.x += gx * speed * dt / n; L.pos.z += gz * speed * dt / n; this.push(L.pos, 0.35); } }
    const px = L.pos.x - p.pos.x, pz = L.pos.z - p.pos.z, pd = Math.hypot(px, pz); if (pd < 0.7 && pd > 1e-3) { L.pos.x += px / pd * (0.7 - pd); L.pos.z += pz / pd * (0.7 - pd); }
    if (face !== null) { let da = face - L.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); L.yaw += da * Math.min(1, dt * 10); }
    L.cur += ((gx !== null ? speed : 0) - L.cur) * Math.min(1, dt * 8); L.c.root.position.copy(L.pos); L.c.root.rotation.y = L.yaw; L.c.update(dt, { speed: L.cur, onGround: true, fight });
    // traits d'arcane : ils filent vers la cible et la blessent à l'impact
    for (const b of L.bolts) { const e = b.e; if (!c.active || e.hp <= 0) { b.done = true; continue; } V2.set(e.pos.x, (e.type === 'golem' ? 2 : 0.8), e.pos.z).sub(b.m.position); const d = V2.length(), st = 18 * dt;
      if (d <= st + 0.3) { b.done = true; c.hurt(e, 9, false, (1 + (c.data.level - 1) * 0.08) * 0.9); } else { b.m.position.addScaledVector(V2, st / d); b.m.scale.setScalar(0.8 + 0.3 * Math.sin(t * 30)); } }
    if (L.bolts.some((b) => b.done)) { for (const b of L.bolts) if (b.done) this.scene.remove(b.m); L.bolts = L.bolts.filter((b) => !b.done); }
    if (this.healFx.visible) { this.healT -= dt; const k = 1 - Math.max(0, this.healT) / 0.7; this.healFx.position.set(p.pos.x, 0.1, p.pos.z); this.healFx.scale.setScalar(0.6 + k * 2.2); this.healFx.material.opacity = 0.9 * (1 - k); if (this.healT <= 0) this.healFx.visible = false; }
  }

  // ---------- ambiance : brume, lucioles d'arcane, îles célestes, tour du Nord ----------
  ambiance() {
    const cheap = !!this.profile?.cheap, r = lcg(555), g = this.g;
    // herbes hautes
    { const n = cheap ? 1400 : 3600, m = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 0.42, 3), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), col = new THREE.Color(); let k = 0;
      for (let i = 0; i < n * 3 && k < n; i++) { const a = r() * 6.283, d = 12 + Math.sqrt(r()) * 118, x = Math.sin(a) * d, z = Math.cos(a) * d; if (this.onPath(x, z, 2.2) || Math.hypot(x - 76, z + 18) < 10 || this.houses.some((h) => Math.abs(x - h.x) < h.hw + 0.4 && Math.abs(z - h.z) < h.hd + 0.4)) continue;
        const s = 0.7 + r() * 0.9; M.compose(V.set(x, 0.27 * s, z), Q.setFromAxisAngle(V2.set(0, 1, 0), r() * 6), S.set(s * (1 + r()), s, s * (1 + r()))); m.setMatrixAt(k, M); m.setColorAt(k, col.setHSL(0.27 + r() * 0.06, 0.55, 0.16 + r() * 0.1)); k++; }
      m.count = k; m.frustumCulled = false; m.receiveShadow = !!this.shadows; g.add(m); }
    // taches de sol : sous-bois sombre, terre corrompue près du sceau
    const soft = (c0) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, c0); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; return tx; };
    for (const [x, z, rad, c0] of [[-72, -8, 40, 'rgba(20,40,24,.7)'], [0, -96, 26, 'rgba(70,40,110,.6)'], [76, -18, 24, 'rgba(40,60,80,.55)']]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(rad * 2, rad * 2), new THREE.MeshBasicMaterial({ map: soft(c0), transparent: true, depthWrite: false })); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.03, z); p.renderOrder = 1; g.add(p); }
    // nappes de brume (bois sombre, ruines, col)
    { const tx = soft('rgba(255,255,255,.55)'), n = cheap ? 10 : 24; this.mist = [];
      for (let i = 0; i < n; i++) { const zn = [ZONES[2], ZONES[2], ZONES[3], ZONES[4]][i % 4], sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: zn.id === 'col' ? 0xb8a0ff : zn.id === 'ruines' ? 0x9adfff : 0xcfe0d8, transparent: true, opacity: 0.2, depthWrite: false }));
        const x = zn.x + (r() - 0.5) * zn.r * 1.7, z = zn.z + (r() - 0.5) * zn.r * 1.7, s = 12 + r() * 12; sp.position.set(x, 1.4 + r() * 1.2, z); sp.scale.set(s, s * 0.45, 1); g.add(sp); this.mist.push({ sp, x, z, k: r() * 6 }); }
      this.animated.push((t) => { for (const m of this.mist) { m.sp.position.x = m.x + Math.sin(t * 0.07 + m.k) * 5; m.sp.position.z = m.z + Math.cos(t * 0.05 + m.k) * 4; m.sp.material.opacity = (0.13 + 0.07 * Math.sin(t * 0.3 + m.k)) * (1 + this.rain * 0.8 + this.night * 0.5); } }); }
    // lucioles d'arcane
    { const n = cheap ? 160 : 420, pos = new Float32Array(n * 3), ph = new Float32Array(n);
      for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 120; pos.set([Math.sin(a) * d, 0.6 + r() * 5, Math.cos(a) * d], i * 3); ph[i] = r() * 6.283; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
      const u = this.moteU = { uTime: { value: 0 }, uK: { value: 0.5 } };
      const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'uniform float uTime; attribute float ph; varying float vA; varying float vP; void main(){ vec3 p = position; p.y += sin(uTime * 0.6 + ph) * 0.7; p.x += sin(uTime * 0.23 + ph * 2.0) * 1.2; p.z += cos(uTime * 0.19 + ph) * 1.2; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(150.0 / -mv.z, 1.0, 14.0); vA = 0.55 + 0.45 * sin(uTime * 1.7 + ph * 3.0); vP = ph; }',
        fragmentShader: 'uniform float uK; varying float vA; varying float vP; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); vec3 c = mix(vec3(1.0, 0.85, 0.4), vec3(0.45, 0.9, 1.0), step(3.14, vP)); gl_FragColor = vec4(c * a * vA * uK, 1.0); }' }));
      pts.frustumCulled = false; g.add(pts); this.animated.push((t) => { u.uTime.value = t; u.uK.value = 0.35 + this.night * 0.65; }); }
    // cristaux d'Aethel en lévitation au-dessus des ruines
    { const cm = new THREE.MeshBasicMaterial({ color: 0x66f0ff }), list = [];
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5 + (i % 3) * 0.25), cm); m.scale.y = 1.9; m.position.set(76 + Math.sin(a) * 11, 5 + (i % 3) * 1.6, -18 + Math.cos(a) * 11); g.add(m); list.push(m); }
      this.animated.push((t) => { list.forEach((m, i) => { m.rotation.y = t * 0.6 + i; m.position.y = 5 + (i % 3) * 1.6 + Math.sin(t * 0.9 + i) * 0.5; }); }); }
    // îles célestes à l'horizon
    { const rock = std(0x6b6470, { flatShading: true }), grass = std(0x5fae4c, { flatShading: true }), fall = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), isles = [];
      for (const [x, y, z, s] of [[150, 62, 90, 1.3], [-170, 80, 60, 1.7], [-120, 70, -150, 1.2], [185, 95, -70, 2.0], [40, 110, 200, 1.5]]) { const is = new THREE.Group(); is.position.set(x, y, z); is.scale.setScalar(s);
        const under = new THREE.Mesh(new THREE.ConeGeometry(11, 16, 7), rock); under.rotation.x = Math.PI; under.position.y = -8; const top = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 11, 2, 7), grass); top.position.y = 1;
        const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 7, 6), std(0xd8d4e4)); tw.position.set(-3, 5.5, 1); const cap = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.4, 6), std(0x3a62c8)); cap.position.set(-3, 10.7, 1);
        const wf = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 22), fall); wf.position.set(9.5, -10, 3); is.add(under, top, tw, cap, wf); g.add(is); isles.push(is); }
      this.animated.push((t) => { isles.forEach((is, i) => { is.position.y += Math.sin(t * 0.25 + i * 1.7) * 0.004; is.rotation.y = Math.sin(t * 0.03 + i) * 0.2; }); }); }
    // la tour du Nord : au-delà du sceau, une flèche noire et sa lueur corrompue (dark fantasy)
    { const dark = std(0x1c1a26, { flatShading: true }), glow = new THREE.MeshBasicMaterial({ color: 0xb060ff }), tw = new THREE.Group(); tw.position.set(14, 0, -168);
      tw.add(new THREE.Mesh(new THREE.CylinderGeometry(9, 14, 46, 8), dark)); tw.children[0].position.y = 23; const mid = new THREE.Mesh(new THREE.CylinderGeometry(5, 8.5, 44, 8), dark); mid.position.y = 66; const tip = new THREE.Mesh(new THREE.ConeGeometry(5.6, 40, 8), dark); tip.position.y = 108;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), glow); eye.position.y = 92; tw.add(mid, tip, eye); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, sp = new THREE.Mesh(new THREE.ConeGeometry(1.6, 16, 5), dark); sp.position.set(Math.sin(a) * 10.5, 50, Math.cos(a) * 10.5); tw.add(sp); }
      g.add(tw); this.animated.push((t) => { eye.scale.setScalar(1 + 0.25 * Math.sin(t * 1.3)); }); }
  }

  // ---------- interface ----------
  buildSword() { this.sword = null; this.swordTune = { pos: [0, 0.08, 0.03], rot: [0, 0, 0] }; }
  /** Habitants du hameau : ils parlent, donnent des repères et des conseils. */
  villagers() {
    const W = [
      { id: 'borin', name: 'Borin · forgeron', x: -6.2, z: 9.2, yaw: 2.3, sex: 'm', outfit: ['male_work01', '#8a7a6a'], hair: '#5a3420', lines: ['Une lame émoussée ne pardonne pas. Équipez ce que vous trouvez : ouvrez votre sac, touchez l\'objet, puis « Équiper ».', 'Les raretés ? Commun, Rare, Épique, Légendaire, Mythique. Plus c\'est rare, plus ça frappe fort.', 'Ma forge rouvrira bientôt. Rapportez-moi du minerai des ruines, et nous verrons.'] },
      { id: 'ysolde', name: 'Ysolde · marchande', x: 8.4, z: -2.6, yaw: -1.4, sex: 'f', outfit: ['female_casual01', '#b06a4a'], hair: '#9a2a20', lines: ['Bienvenue au hameau d\'Aurore ! Vendez vos trouvailles depuis votre sac : touchez l\'objet, puis « Vendre ».', 'Les routes ne sont plus sûres. On parle d\'une tour noire, au nord, qui s\'éveille la nuit.', 'Mon étal ouvrira quand les caravanes repasseront le col.'] },
      { id: 'theo', name: 'Théo · garde', x: 4.6, z: 13.4, yaw: 3.0, sex: 'm', outfit: ['male_casual05', '#4a5a7a'], hair: '#141018', lines: ['Au sud, la prairie : des gelées, faciles. À l\'ouest, le bois et ses loups. À l\'est, les ruines… n\'y allez pas seul.', 'En combat : attaquez, esquivez les coups lourds, parez les autres. Le mode SEMI frappe pour vous.', 'Une mage, Lyra, attend près du puits. Elle se bat bien : proposez-lui de vous accompagner.'] },
    ];
    this.folk = [];
    for (const v of W) { const look = HumanAssets.ready ? randomLook(lcg(v.id.length * 977 + v.x * 13), v.sex) : undefined; if (look) { look.outfit = { id: v.outfit[0], color: v.outfit[1] }; look.footwear = { id: 'shoes03', color: '#6a5a4a' }; look.hairColor = v.hair; }
      const c = makeCharacter(this.scene, look, { shadows: this.shadows, detail: false }); c.root.position.set(C.x + v.x, 0, C.z + v.z); c.root.rotation.y = v.yaw; this.solid(v.x - 0.3, v.z - 0.3, v.x + 0.3, v.z + 0.3, 1.8); this.folk.push({ c, v, i: 0 });
      this.world.interactables.push({ type: 'realm', kind: 'folk', who: this.folk.length - 1, pos: new THREE.Vector3(C.x + v.x - Math.sin(v.yaw) * 0.9, 0.2, C.z + v.z - Math.cos(v.yaw) * 0.9), radius: 2.2, label: v.name }); }
  }
  /** Tutoriel discret : une consigne à la fois, validée par l'action elle-même. */
  tutoText() { return ['Tutoriel · Déplacez-vous : manette à gauche (ou ZQSD), regard à droite (ou souris)', 'Tutoriel · Approchez la doyenne Maëlle, près du puits, puis touchez le bouton d\'action (ou E)', 'Tutoriel · Ouvrez votre sac : bouton « Sac » en bas (ou touche I)', 'Tutoriel · Gagnez la prairie, au sud, et affrontez une gelée'][this.data.tuto] || ''; }
  tutoEvent(ev) { const D = this.data, ok = { 0: 'move', 1: 'quest', 2: 'bag', 3: 'kill' }[D.tuto]; if (ok !== ev) return; D.tuto++; if (D.tuto >= 4) this.hint('Tutoriel terminé. Le val est à vous : suivez les quêtes de la doyenne.', 6000); this.refresh(); this.onChange(); }
  buildUi() {
    const hud = document.getElementById('hud'), mk = (tag, id, parent = hud) => { const e = document.createElement(tag); e.id = id; parent.appendChild(e); return e; };
    this.fade = mk('div', 'fade', document.body); this.banner = mk('div', 'zone'); this.questEl = mk('div', 'quest'); this.questEl.hidden = true;
  }
  questText() { const D = this.data, q = QUESTS[D.quest.i]; if (this.inside && D.tuto < 4) return this.tutoText(); return !this.inside ? '' : !q ? 'Val d\'Aurore pacifié · le col du Nord s\'ouvrira bientôt' : !D.quest.on ? 'Parlez à la doyenne Maëlle, au hameau' : D.quest.n >= q.n ? 'Quête accomplie : retournez voir la doyenne Maëlle' : `${q.text} · ${D.quest.n}/${q.n}`; }
  refresh() {
    const D = this.data, q = QUESTS[D.quest.i], qt = this.questText();
    if (this._qt !== qt) { this.questEl.textContent = this._qt = qt; this.questEl.hidden = !qt; }
    const z = q && D.quest.on && D.quest.n < q.n ? ZONES[q.zone] : null; this.marker.visible = !!z; if (z) this.marker.position.set(z.x, 30, z.z);
    this.onUi?.();
  }

  /** À appeler à chaque image. `paused` : le joueur n'est pas libre de ses mouvements (vestiaire, véhicule, scène). */
  update(dt, t, paused) {
    const p = this.player, inside = this.inside, ch = this.character(), hb = ch.bones?.hand_r;
    if (this._in !== inside) { this._in = inside; document.getElementById('hud').classList.toggle('realm', inside); this.g.visible = inside;      /* loin du val, son décor n'est pas dessiné */ this.refresh(); if (!inside) this.banner.classList.remove('on'); }
    // l'épée du guerrier : portée dans la région, rangée ailleurs
    if (this.sword) { if (inside && hb) this.hold(this.sword, hb, this.swordTune); else if (this.sword.parent) this.sword.removeFromParent(); if (this.sword.userData.orb) this.sword.userData.orb.rotation.y = t * 2; }
    if (this.data.tuto < 4) { if (this.data.tuto === 0) { if (!this._t0) this._t0 = p.pos.clone(); else if (this._t0.distanceTo(p.pos) > 4) this.tutoEvent('move'); } else if (this.data.tuto === 1 && this.data.quest.on) this.tutoEvent('quest'); else if (this.data.tuto === 3 && this.data.kills > 0) this.tutoEvent('kill'); }
    // météo du val : de longues éclaircies, des averses passagères
    this.wT -= dt; if (this.wT <= 0) { this.wet = !this.wet; this.wT = this.wet ? 60 + Math.random() * 50 : 150 + Math.random() * 160; } this.rain += ((this.wet ? 1 : 0) - this.rain) * Math.min(1, dt * 0.07);
    if (this.winMat) this.winMat.emissiveIntensity = 0.25 + this.night * 1.5;
    this.elder.update(dt, { speed: 0, onGround: true }); if (inside) for (const f of this.folk) f.c.update(dt, { speed: 0, onGround: true });
    for (const f of this.animated) f(t);
    if (!inside) return;
    const fighting = this.combat.active ? this.combat.enemies : null;
    for (const m of this.monsters) if (!fighting || !fighting.includes(m)) this.wander(m, dt);
    this.grace = Math.max(0, this.grace - dt);
    if (this.data.lyra) this.lyraUpdate(dt, t);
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
