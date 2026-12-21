// NOVA EHK 2D — prototype jouable de la direction isométrique. Aucune dépendance : Canvas 2D natif.
// Architecture : état du jeu (entités en coordonnées de cases) séparé de l'affichage ; un joueur distant sera une entité de plus, alimentée par le réseau.
// Sauvegarde : le même enregistrement que la version 3D (IndexedDB « nova »), seuls les champs de progression sont mis à jour.
import { TW, TH, drawHuman, drawSlime, drawWolf, drawGolem, makeProps, drawTile } from './art.js';

export const VERSION = '0.11.0';
const N = 112, CX = 56, CY = 56, R_PLAY = 50, CH = 8;
const RARITY = [{ name: 'Commun', color: '#c8ccd4', k: 1 }, { name: 'Rare', color: '#4aa8ff', k: 1.6 }, { name: 'Épique', color: '#b56bff', k: 2.4 }, { name: 'Légendaire', color: '#ffb020', k: 3.6 }, { name: 'Mythique', color: '#ff4a6a', k: 5.5 }];
const SLOT_NAMES = { arme: ['Épée', 'Lame', 'Glaive', 'Hache'], armure: ['Plastron', 'Cuirasse', 'Haubert'], bijou: ['Anneau', 'Amulette', 'Talisman'] }, SLOT_LABEL = { arme: 'Arme', armure: 'Armure', bijou: 'Bijou' };
const SUFFIX = ['du voyageur', 'de l\'aube', 'des ruines', 'du loup', 'd\'Aethel', 'du dragon endormi', 'des brumes'];
const TYPES = {
  slime: { name: 'Gelée des prés', hp: 0.55, dmg: 0.6, speed: 2.0, wind: 0.55, wait: [1.6, 1.2], reach: 1.1, xp: 22, gold: [4, 9], aggro: 4.2, size: 0.5, draw: drawSlime, h: 34 },
  wolf: { name: 'Loup sombre', hp: 0.85, dmg: 0.95, speed: 3.9, wind: 0.34, wait: [0.9, 0.7], reach: 1.25, xp: 35, gold: [8, 16], aggro: 5.5, size: 0.6, draw: drawWolf, h: 50 },
  golem: { name: 'Golem d\'Aethel', hp: 3.2, dmg: 1.5, speed: 1.9, wind: 0.9, wait: [1.8, 1], reach: 1.9, heavy: true, boss: true, xp: 90, gold: [80, 120], aggro: 6.5, size: 1.1, draw: drawGolem, h: 185 },
};
const ZONES = [{ name: 'Hameau d\'Aurore', sub: 'Zone protégée', x: CX, y: CY, r: 9 }, { name: 'Prairie des gelées', sub: 'Monstres de niveau 1 à 2', x: 82, y: 82, r: 13 }, { name: 'Bois sombre', sub: 'Monstres de niveau 3 à 4', x: 28, y: 84, r: 14 },
  { name: 'Ruines d\'Aethel', sub: 'Gardien de niveau 6', x: 80, y: 24, r: 11 }, { name: 'Col du Nord', sub: 'Passage scellé', x: 24, y: 24, r: 10 }];
const PACKS = [['slime', 1, 78, 78, 1], ['slime', 1, 74, 84, 2], ['slime', 2, 85, 75, 2], ['slime', 2, 86, 86, 3], ['wolf', 3, 32, 81, 1], ['wolf', 3, 25, 87, 2], ['wolf', 4, 30, 90, 2], ['golem', 6, 80, 24, 1]];
const QUESTS = [
  { type: 'slime', n: 3, zone: 1, text: 'Chasser 3 gelées dans la prairie', ask: 'Les gelées dévorent nos récoltes. Chassez-en trois dans la prairie : suivez la flèche dorée.', xp: 100, gold: 40, item: ['arme', 1] },
  { type: 'wolf', n: 3, zone: 2, text: 'Abattre 3 loups sombres dans le bois', ask: 'Des loups sombres rôdent dans le bois. Abattez-en trois.', xp: 250, gold: 90, item: ['armure', 1] },
  { type: 'golem', n: 1, zone: 3, text: 'Vaincre le Golem d\'Aethel dans les ruines', ask: 'Une machine ancienne s\'est réveillée dans les ruines d\'Aethel. Sa frappe lourde traverse la garde : esquivez-la.', xp: 600, gold: 300, item: ['bijou', 2] }];
const SKILLS = [['light', 'Frappe', 'J'], ['heavy', 'Fendoir', 'K'], ['dodge', 'Roulade', '␣'], ['guard', 'Garde', 'Q'], ['whirl', 'Tourbillon', 'R'], ['heal', 'Souffle', 'T']];
const COST = { heavy: 15, dodge: 25, whirl: 40, heal: 30 }, CD = { light: 0.38, heavy: 0.95, dodge: 0.8, guard: 1, whirl: 6, heal: 14 };
const KEYS = { KeyJ: 'light', KeyK: 'heavy', Space: 'dodge', KeyQ: 'guard', KeyR: 'whirl', KeyT: 'heal' };
const MODES = [['manuel', 'Manuel'], ['semi', 'Semi-auto'], ['auto', 'Auto']];
const $ = (id) => document.getElementById(id), lcg = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- monde ----------
const tiles = new Uint8Array(N * N), block = new Uint8Array(N * N), solids = new Map(), props = [];
const T = ['grass', 'dark', 'dirt', 'stone', 'metal', 'water', 'snow', 'cliff'], ti = (x, y) => (y | 0) * N + (x | 0);
function buildWorld() {
  const r = lcg(2026), seg = (x, y, z) => { const dx = z.x - CX, dy = z.y - CY, l2 = dx * dx + dy * dy, t = clamp(((x - CX) * dx + (y - CY) * dy) / l2, 0, 1); return Math.hypot(x - CX - dx * t, y - CY - dy * t); };
  const onPath = (x, y, w) => ZONES.slice(1).some((z) => seg(x, y, z) < w);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x + 0.5 - CX, y + 0.5 - CY); let t = 0;
    if (d > R_PLAY) t = 7; else if (Math.hypot(x - 69, (y - 57) * 1.4) < 4.2) t = 5; else if (d < 3.6) t = 3; else if (onPath(x + 0.5, y + 0.5, 0.9) || d < 6) t = 2;
    else if (Math.hypot(x - 80, y - 24) < 6.5) t = 4; else if (Math.hypot(x - 24, y - 24) < 9) t = 6; else if (Math.hypot(x - 28, y - 84) < 15) t = 1;
    tiles[ti(x, y)] = t; if (t === 7 || t === 5) block[ti(x, y)] = 1; }
  const solid = (x, y, rad) => { const k = ti(x, y); (solids.get(k) || solids.set(k, []).get(k)).push({ x, y, r: rad }); };
  const add = (kind, v, x, y, o = {}) => props.push({ kind, v, x, y, key: x + y + (o.bias || 0), ...o });
  for (const [i, [x, y]] of [[50, 45], [45, 52], [62, 54], [53, 63]].entries()) { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) block[ti(x + a, y + b)] = 1; add('house', i % 3, x + 3, y + 3, { key: x + y + 3 }); }
  add('well', 0, CX, CY); solid(CX, CY, 0.75); add('portal', 0, 51.5, 57.5); for (const [x, y] of [[53, 53], [59, 53], [53, 59], [59, 59]]) add('torch', 0, x, y);
  add('seal', 0, 22, 22, { key: 44 }); for (let a = -2; a <= 2; a++) block[ti(22 + a, 22 - a)] = 1;
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 0.3, d = 7 + (i % 3) * 0.8, x = 80 + Math.cos(a) * d, y = 24 + Math.sin(a) * d; add('pillar', i % 3, x, y); solid(x, y, 0.55); }
  const clear = (x, y) => Math.hypot(x - CX, y - CY) < 11 || onPath(x, y, 1.7) || PACKS.some((p) => Math.hypot(x - p[2], y - p[3]) < 3.2) || Math.hypot(x - 80, y - 24) < 9.5 || Math.hypot(x - 22, y - 22) < 4 || block[ti(x, y)] && tiles[ti(x, y)] === 5;
  for (let i = 0; i < 5200; i++) { const x = 2 + r() * (N - 4), y = 2 + r() * (N - 4), d = Math.hypot(x - CX, y - CY); if (d > R_PLAY + 9 || clear(x, y)) continue;
    const wood = Math.hypot(x - 28, y - 84) < 15, prairie = Math.hypot(x - 82, y - 82) < 14, edge = d > R_PLAY - 2; if (!edge && !wood && r() < (prairie ? 0.96 : 0.86)) continue; if (wood && r() < 0.55) continue;
    const pine = x + y < 78 || (edge && r() < 0.5); add(pine ? 'pine' : 'tree', Math.floor(r() * (pine ? 2 : 3)), x, y, { s: 0.8 + r() * 0.5 }); if (!edge) solid(x, y, 0.38); }
  for (let i = 0; i < 90; i++) { const x = 8 + r() * (N - 16), y = 8 + r() * (N - 16); if (Math.hypot(x - CX, y - CY) > R_PLAY - 1 || clear(x, y)) continue; add('rock', Math.floor(r() * 2), x, y, { s: 0.6 + r() * 0.7 }); solid(x, y, 0.45); }
  props.sort((a, b) => a.key - b.key);
}
const free = (x, y, rad = 0.3) => { if (x < 1 || y < 1 || x > N - 1 || y > N - 1 || block[ti(x, y)]) return false;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const l = solids.get(ti(x + a, y + b)); if (l) for (const s of l) if (Math.hypot(x - s.x, y - s.y) < s.r + rad) return false; } return true; };
const moveBy = (e, dx, dy) => { if (free(e.x + dx, e.y)) e.x += dx; if (free(e.x, e.y + dy)) e.y += dy; };
const dirOf = (dx, dy, cur) => { const sx = dx - dy, sy = dx + dy; if (Math.abs(sx) + Math.abs(sy) < 1e-4) return cur; return sy >= 0 ? (sx >= 0 ? 0 : 1) : (sx >= 0 ? 3 : 2); };

// ---------- état ----------
const S = { t: 0, speed: 1, mode: 'manuel', rng: Math.random, fx: [], floats: [], shots: [], grace: 0, told: false, zone: null, target: null, panel: false };
const data = { xp: 0, level: 1, credits: 0, wins: 0, losses: 0 };                 // = combat de la sauvegarde commune
const realm = { seen: true, cls: 'guerrier', inv: [], eq: { arme: null, armure: null, bijou: null }, quest: { i: 0, n: 0, on: false }, kills: 0, golem: false };
const hero = { x: CX + 1.5, y: CY + 3.5, dir: 0, walk: 0, moving: 0, hp: 100, en: 100, cd: {}, busy: 0, iframe: 0, guardT: 0, stun: 0, roll: 0, atk: 0, atkLen: 0.3, hit: 0, combo: 0, comboT: 0, pending: [], goal: null, last: { x: 1, y: 1 } };
const lyra = { x: CX - 1.6, y: CY + 1.5, dir: 0, walk: 0, moving: 0, joined: false, cast: 0, cd: 1, healCd: 5, name: 'Lyra' };
const elder = { x: CX + 1.7, y: CY - 0.9, dir: 1 }, monsters = [];
const bonus = () => { const e = realm.eq; return { dmg: e.arme ? e.arme.power / 100 : 0, hp: e.armure ? e.armure.power * 4 : 0, en: e.bijou ? e.bijou.power / 100 : 0 }; };
const maxHp = () => 100 + (data.level - 1) * 12 + bonus().hp, maxEn = () => Math.round(100 * (1 + bonus().en)), dmgK = () => (1 + (data.level - 1) * 0.08) * (1 + bonus().dmg);
const makeItem = (lvl, rar, slot, name) => { const r = S.rng; slot = slot || ['arme', 'armure', 'bijou'][Math.floor(r() * 3)]; const n = SLOT_NAMES[slot]; return { slot, rar, lvl, power: Math.round((4 + lvl * 2.2) * RARITY[rar].k), name: name || n[Math.floor(r() * n.length)] + ' ' + SUFFIX[Math.floor(r() * SUFFIX.length)] }; };
const effect = (it) => (it.slot === 'arme' ? `+${it.power} % de dégâts` : it.slot === 'armure' ? `+${it.power * 4} points de vie` : `+${it.power} % d'énergie`);
const rollRarity = (b = 1) => { const r = S.rng(); return r < 0.002 * b ? 4 : r < 0.015 * b ? 3 : r < 0.08 * b ? 2 : r < 0.3 ? 1 : 0; };
function give(it) { const cur = realm.eq[it.slot]; let note = ''; if (!cur || it.power > cur.power) { realm.eq[it.slot] = it; if (cur) realm.inv.push(cur); note = ' (équipé)'; } else realm.inv.push(it);
  while (realm.inv.length > 24) { realm.inv.sort((a, b) => b.power - a.power); data.credits += realm.inv.pop().power * 2; } return note; }
function gainXp(v) { let up = ''; data.xp += v; while (data.xp >= data.level * 100) { data.xp -= data.level * 100; data.level++; up = ` · Niveau ${data.level} !`; hero.hp = maxHp(); burst(hero, '#ffd040', 26); } return up; }
function initMonsters() { let pk = 0; for (const [type, lvl, x, y, n] of PACKS) { for (let i = 0; i < n; i++) { const F = TYPES[type], a = i / n * 6.283, home = { x: x + Math.cos(a) * (n > 1 ? 1.4 : 0), y: y + Math.sin(a) * (n > 1 ? 1.4 : 0) }, base = 60 + lvl * 22;
  monsters.push({ type, F, lvl, pack: pk, home, x: home.x, y: home.y, dir: 0, t: S.rng() * 6, moving: 0, name: `${F.name} · niv. ${lvl}`, max: Math.round(base * F.hp), hp: Math.round(base * F.hp), dmg: (8 + lvl * 1.6) * F.dmg, wait: 1, wind: 0, windLen: 1, stun: 0, dead: 0, respawn: 0, atk: 0, hit: 0, aggro: false, idle: S.rng() * 3, goal: null, heavy: false }); } pk++; } }

// ---------- effets ----------
const float = (e, text, color, big) => S.floats.push({ x: e.x, y: e.y, h: (e.F ? e.F.h : 70) + 8, text, color, t: 0, big });
function burst(e, color, n = 10) { for (let i = 0; i < n; i++) S.fx.push({ k: 'p', x: e.x, y: e.y, h: 20 + Math.random() * 40, vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 90, t: 0, life: 0.5 + Math.random() * 0.4, color }); }
let hintT = 0; const hint = (text, ms = 4000) => { const h = $('hint'); h.textContent = text; h.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('on'), ms); };

// ---------- combat ----------
const living = () => monsters.filter((m) => m.hp > 0 && m.respawn <= 0);
function pick() { let best = null, bd = 9; for (const m of monsters) { if (m.hp <= 0 || m.respawn > 0) continue; const d = dist(m, hero) - (m.aggro ? 2 : 0); if (d < bd) { bd = d; best = m; } } return (S.target = best); }
const ready = (a) => hero.hp > 0 && !(hero.cd[a] > 0) && hero.en >= (COST[a] || 0) && hero.busy <= 0 && hero.stun <= 0;
const face = (t) => { if (t) hero.dir = dirOf(t.x - hero.x, t.y - hero.y, hero.dir); };
function act(a) {
  if (!ready(a)) return false; const t = pick(); hero.en -= COST[a] || 0; hero.cd[a] = CD[a]; hero.goal = null;
  if (a === 'light') { face(t); const fin = hero.combo >= 2 && hero.comboT > 0; hero.busy = 0.3; hero.atk = 0.001; hero.atkLen = 0.3; hero.pending.push({ t: 0.14, dmg: fin ? 15 : 8, range: 1.35, light: true, fin }); S.fx.push({ k: 'slash', x: hero.x, y: hero.y, dir: hero.dir, t: 0, life: 0.22, color: realm.eq.arme ? RARITY[realm.eq.arme.rar].color : '#fff' }); }
  else if (a === 'heavy') { face(t); hero.busy = 0.75; hero.atk = 0.001; hero.atkLen = 0.6; hero.pending.push({ t: 0.38, dmg: 22, range: 1.5, heavy: true }); S.fx.push({ k: 'slash', x: hero.x, y: hero.y, dir: hero.dir, t: -0.25, life: 0.32, color: '#ffb020', big: true }); }
  else if (a === 'dodge') { hero.busy = 0.45; hero.iframe = 0.5; hero.roll = 0.42; let d = hero.last; if (Math.hypot(d.x, d.y) < 0.2) d = { x: 1, y: 1 }; const l = Math.hypot(d.x, d.y); hero.rollDir = { x: d.x / l, y: d.y / l }; }
  else if (a === 'guard') { face(t); hero.guardT = 0.45; hero.busy = 0.3; }
  else if (a === 'whirl') { hero.busy = 0.5; hero.atk = 0.001; hero.atkLen = 0.45; S.fx.push({ k: 'ring', x: hero.x, y: hero.y, t: 0, life: 0.5, color: '#3af0ff', r: 2.7 }); for (const m of living()) if (dist(m, hero) < 2.7) { hurt(m, 30, true); const d = dist(m, hero) || 1; moveBy(m, (m.x - hero.x) / d * 1.2, (m.y - hero.y) / d * 1.2); } }
  else if (a === 'heal') { const v = Math.round(maxHp() * 0.35); hero.hp = Math.min(maxHp(), hero.hp + v); float(hero, '+' + v, '#6dff9a'); burst(hero, '#6dff9a', 14); hero.busy = 0.4; }
  return true;
}
function hurt(m, base, stagger, by) {
  const crit = S.rng() < 0.12, v = Math.round(base * (by ? 1 + (data.level - 1) * 0.08 : dmgK()) * (crit ? 1.6 : 1)); m.hp = Math.max(0, m.hp - v); m.aggro = true; m.hit = 1; float(m, (crit ? '✦ ' : '') + v, by ? '#c9a0ff' : crit ? '#ffd040' : '#fff', crit); burst(m, by ? '#b56bff' : '#fff', 5);
  for (const o of monsters) if (o.pack === m.pack) o.aggro = true;
  if (m.hp <= 0) kill(m); else if (stagger) { m.stun = Math.max(m.stun, 0.9); m.wind = 0; }
}
function kill(m) {
  m.dead = 0.001; m.wind = 0; m.aggro = false; realm.kills++; data.wins++; const q = QUESTS[realm.quest.i]; if (q && realm.quest.on && q.type === m.type) realm.quest.n = Math.min(q.n, realm.quest.n + 1);
  const xp = m.F.xp * m.lvl, gold = m.F.gold[0] + Math.floor(S.rng() * (m.F.gold[1] - m.F.gold[0] + 1)); data.credits += gold; const up = gainXp(xp); float(m, `+${xp} XP · +${gold}`, '#ffe9b0');
  let it = null; if (m.F.boss) { const first = !realm.golem; realm.golem = true; it = makeItem(m.lvl, Math.max(first ? 2 : 1, rollRarity(6))); } else if (S.rng() < 0.35) it = makeItem(m.lvl, rollRarity());
  if (it) { const note = give(it); S.lastDrop = it; hint(`Butin — ${RARITY[it.rar].name} : ${it.name}${note}${up}`, 5000); burst(m, RARITY[it.rar].color, 22); } else if (up) hint('Niveau supérieur' + up, 4000);
  S.dirty = true; saveSoon();
}
function strike(m) {
  const d = dist(m, hero); if (d > m.F.reach + 0.55) return;
  if (hero.iframe > 0) { float(hero, 'Esquive', '#9ad8ff'); return; }
  if (hero.guardT > 0 && !m.heavy) { float(hero, 'Garde !', '#9ad8ff'); m.stun = 1.4; m.hit = 1; hero.en = Math.min(maxEn(), hero.en + 15); return; }
  if (hero.guardT > 0) float(hero, 'Garde brisée !', '#ff7a7a');
  const v = Math.round(m.dmg * (m.heavy ? 1.8 : 1) * (0.85 + S.rng() * 0.3)); hero.hp = Math.max(0, hero.hp - v); hero.combo = 0; hero.stun = 0.25; hero.pending = []; hero.hit = 1; float(hero, '-' + v, '#ff6a6a', true); S.shake = 0.2;
  if (hero.hp <= 0) defeat();
}
function defeat() { data.losses++; for (const m of monsters) { m.aggro = false; if (m.hp > 0) m.hp = m.max; } hero.x = CX + 1.5; hero.y = CY + 3.5; hero.hp = maxHp(); hero.en = maxEn(); hero.goal = null; S.grace = 4; if (lyra.joined) { lyra.x = hero.x - 1; lyra.y = hero.y; }
  if (S.mode === 'auto') setMode('manuel'); hint('Vous reprenez connaissance au hameau. Rien n\'est perdu.', 5000); S.dirty = true; saveSoon(); }
function setMode(m) { S.mode = m; const b = $('b-mode'); b.textContent = MODES.find((x) => x[0] === m)[1]; b.classList.toggle('on', m !== 'manuel'); }

/** Modes semi-automatique et automatique. Renvoie le déplacement voulu (monde) en automatique. */
function brain() {
  const out = { x: 0, y: 0 }; if (S.mode === 'manuel' || hero.hp <= 0) return out; const t = pick(), d = t ? dist(t, hero) : 99;
  if (S.mode === 'semi') { if (t && t.aggro && d < 1.35 + t.F.size * 0.4) act('light'); return out; }
  const danger = monsters.find((m) => m.hp > 0 && m.wind > 0 && m.wind < 0.22 && dist(m, hero) < m.F.reach + 0.6);
  if (danger && !S.dodged) { S.dodged = true; if (danger.heavy) act('dodge'); else if (!act('guard')) act('dodge'); } if (!danger) S.dodged = false;
  if (hero.hp < maxHp() * 0.4) act('heal');
  const weak = hero.hp < maxHp() * 0.3 && !ready('heal') && !(t && t.aggro);       // danger : on n'engage plus de nouveau combat tant que la vie est basse
  if (!t || weak || d > 16) { S.autoIdle = true; return out; } S.autoIdle = false;
  const reach = 1.25 + t.F.size * 0.4; if (d > reach) { out.x = (t.x - hero.x) / d; out.y = (t.y - hero.y) / d; }
  else if (living().filter((m) => dist(m, hero) < 2.6).length > 1 && ready('whirl')) act('whirl'); else if (t.stun > 0.3 && ready('heavy')) act('heavy'); else act('light');
  return out;
}

function updateMonster(m, dt) {
  m.t += dt * (1 + m.moving); m.hit = Math.max(0, m.hit - dt * 4);
  if (m.respawn > 0) { m.respawn -= dt; if (m.respawn <= 0) Object.assign(m, { x: m.home.x, y: m.home.y, hp: m.max, dead: 0, aggro: false, stun: 0, wind: 0 }); return; }
  if (m.hp <= 0) { m.dead += dt * 1.8; if (m.dead >= 1) m.respawn = m.F.boss ? 90 : 40; return; }
  m.stun = Math.max(0, m.stun - dt); if (m.atk) { m.atk += dt / (m.heavy ? 0.5 : 0.35); if (m.atk >= 1) m.atk = 0; }
  const d = dist(m, hero), safe = Math.hypot(hero.x - CX, hero.y - CY) < 9; let sp = 0, tx = 0, ty = 0;
  if (!m.aggro && S.grace <= 0 && !safe && d < m.F.aggro) { for (const o of monsters) if (o.pack === m.pack && o.hp > 0) { o.aggro = true; o.wait = 0.7 + S.rng() * 0.9; } if (!S.told) { S.told = true; hint('Frappe J · Fendoir K · Roulade Espace · Garde Q · Tourbillon R · Souffle T', 7000); } }
  if (m.aggro && (safe || dist(m, m.home) > 16)) { m.aggro = false; m.hp = m.max; m.wind = 0; }
  if (m.aggro && m.stun <= 0) {
    m.dir = dirOf(hero.x - m.x, hero.y - m.y, m.dir);
    if (m.wind > 0) { m.wind -= dt; if (m.wind <= 0) { m.atk = 0.001; strike(m); } }
    else if (d > m.F.reach) { sp = Math.min(m.F.speed, (d - m.F.reach + 0.2) * 4); tx = (hero.x - m.x) / d; ty = (hero.y - m.y) / d; }
    else { m.wait -= dt; if (m.wait <= 0) { m.heavy = !!m.F.heavy && S.rng() < 0.45; m.wind = m.windLen = m.heavy ? m.F.wind * 1.5 : m.F.wind; m.wait = m.F.wait[0] + S.rng() * m.F.wait[1]; if (m.heavy) float(m, '⚠ Frappe lourde', '#ff7a7a'); } }
  } else if (!m.aggro) {
    if (m.goal) { const gd = dist(m, m.goal); if (gd < 0.25) { m.goal = null; m.idle = 1.5 + S.rng() * 4; } else { sp = m.F.speed * 0.4; tx = (m.goal.x - m.x) / gd; ty = (m.goal.y - m.y) / gd; m.dir = dirOf(tx, ty, m.dir); } }
    else { m.idle -= dt; if (m.idle <= 0) { const a = S.rng() * 6.283, r = dist(m, m.home) > 4 ? 0 : S.rng() * (m.F.boss ? 1 : 3); m.goal = { x: m.home.x + Math.cos(a) * r, y: m.home.y + Math.sin(a) * r }; } }
  }
  if (sp) { const ox = m.x, oy = m.y; moveBy(m, tx * sp * dt, ty * sp * dt); if (!m.aggro && Math.hypot(m.x - ox, m.y - oy) < sp * dt * 0.3) m.goal = null; }
  for (const o of monsters) if (o !== m && o.hp > 0 && o.respawn <= 0) { const od = dist(m, o), min = (m.F.size + o.F.size) * 0.8; if (od < min && od > 1e-3) { m.x += (m.x - o.x) / od * (min - od) * 0.5; m.y += (m.y - o.y) / od * (min - od) * 0.5; } }
  m.moving += ((sp > 0.1 ? 1 : 0) - m.moving) * Math.min(1, dt * 8);
}
function updateLyra(dt) {
  const L = lyra; if (!L.joined) return; const d = dist(L, hero), t = S.target && S.target.hp > 0 && S.target.aggro ? S.target : null; let sp = 0;
  if (d > 14) { L.x = hero.x - 0.8; L.y = hero.y + 0.4; } else if (d > 1.9) { sp = Math.min(5.2, (d - 1.6) * 4); const tx = (hero.x - L.x) / d, ty = (hero.y - L.y) / d; moveBy(L, tx * sp * dt, ty * sp * dt); L.dir = dirOf(tx, ty, L.dir); }
  L.moving += ((sp > 0.2 ? 1 : 0) - L.moving) * Math.min(1, dt * 8); L.walk += dt * 9 * L.moving; L.cd -= dt; L.healCd -= dt; if (L.cast) { L.cast += dt / 0.5; if (L.cast >= 1) L.cast = 0; }
  if (t && L.cd <= 0 && dist(L, t) < 7.5) { L.cd = 1.7; L.cast = 0.001; L.dir = dirOf(t.x - L.x, t.y - L.y, L.dir); S.shots.push({ x: L.x, y: L.y, h: 46, target: t, speed: 11, dmg: 9, color: '#b56bff' }); }
  if (L.healCd <= 0 && hero.hp > 0 && hero.hp < maxHp() * 0.5) { L.healCd = 11; L.cast = 0.001; const v = Math.round(maxHp() * 0.18); hero.hp = Math.min(maxHp(), hero.hp + v); float(hero, '+' + v + ' Lyra', '#6dff9a'); burst(hero, '#6dff9a', 12); }
}

// ---------- quêtes, interactions ----------
const interact = () => { const L = [{ id: 'elder', x: elder.x, y: elder.y, label: elderLabel() }, { id: 'portal', x: 51.5, y: 57.5, label: 'Portail · version 3D (0.10.0)' }, { id: 'seal', x: 23, y: 23, label: 'Sceau du col du Nord', r: 3 }];
  if (!lyra.joined) L.push({ id: 'lyra', x: lyra.x, y: lyra.y, label: 'Lyra · mage errante' }); let best = null, bd = 9; for (const o of L) { const d = dist(o, hero); if (d < (o.r || 1.9) && d < bd) { bd = d; best = o; } } return best; };
const elderLabel = () => { const q = QUESTS[realm.quest.i]; return !q ? 'Doyenne Maëlle' : !realm.quest.on ? 'Doyenne Maëlle · nouvelle quête' : realm.quest.n >= q.n ? 'Doyenne Maëlle · rendre la quête' : 'Doyenne Maëlle'; };
function use(o) {
  if (!o) return; const Q = realm.quest, q = QUESTS[Q.i];
  if (o.id === 'portal') { save().then(() => { location.href = '../?zone=cite'; }); }
  else if (o.id === 'seal') hint('Le sceau résiste. Au-delà : les Monts de Givre (prochaine région).', 5000);
  else if (o.id === 'lyra') { lyra.joined = true; hint('Lyra : « Une épée seule ne suffira pas contre ce qui s\'éveille. Je viens avec vous. » — Lyra, mage, rejoint votre équipe.', 8000); burst(lyra, '#b56bff', 20); }
  else if (!q) hint('Doyenne Maëlle : « Le val vous doit la paix. Le sceau du col du Nord faiblit… préparez-vous. »', 6000);
  else if (!Q.on) { Q.on = true; Q.n = 0; hint('Doyenne Maëlle : « ' + q.ask + ' »', 8000); }
  else if (Q.n >= q.n) { const it = makeItem(Math.max(1, data.level), q.item[1], q.item[0]); data.credits += q.gold; const up = gainXp(q.xp), note = give(it); realm.quest = { i: Q.i + 1, n: 0, on: false }; hint(`Quête accomplie : +${q.xp} XP · +${q.gold} crédits · ${RARITY[it.rar].name} : ${it.name}${note}${up}`, 8000); burst(hero, '#ffd040', 24); }
  else hint(`Doyenne Maëlle : « ${q.ask} » (${Q.n}/${q.n})`, 6000);
  S.dirty = true; saveSoon();
}

// ---------- entrées ----------
const input = { x: 0, y: 0, keys: new Set(), joy: null };
addEventListener('keydown', (e) => { if (e.repeat) return; input.keys.add(e.code); const a = KEYS[e.code]; if (a) { e.preventDefault(); press(a); } else if (e.code === 'KeyE' || e.code === 'KeyF') use(interact()); else if (e.code === 'KeyX') cycleMode(); else if (e.code === 'KeyB') cycleSpeed(); else if (e.code === 'KeyC' || e.code === 'KeyI') togglePanel(); });
addEventListener('keyup', (e) => input.keys.delete(e.code)); addEventListener('blur', () => input.keys.clear());
function press(a) { if (S.mode === 'auto') { setMode('manuel'); hint('Contrôle manuel repris', 2000); } act(a); }
const cycleMode = () => { setMode(MODES[(MODES.findIndex((m) => m[0] === S.mode) + 1) % 3][0]); hint({ manuel: 'Mode manuel : vous contrôlez tout.', semi: 'Mode semi-automatique : les frappes partent seules, vous gardez le déplacement et les compétences.', auto: 'Mode automatique : l\'équipe combat seule. Toute action reprend la main.' }[S.mode], 3500); };
const cycleSpeed = () => { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 4 : 1; $('b-speed').textContent = 'x' + S.speed; $('b-speed').classList.toggle('on', S.speed > 1); };
function bindUi() {
  const view = $('view'), joy = $('joy'), knob = joy.firstElementChild;
  $('skills').innerHTML = SKILLS.map(([a, l, k]) => `<button data-a="${a}"><span>${l}</span><small>${k}</small><u></u></button>`).join('');
  $('skills').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); press(b.dataset.a); } });
  $('b-mode').addEventListener('click', cycleMode); $('b-speed').addEventListener('click', cycleSpeed); $('b-hero').addEventListener('click', togglePanel); $('act').addEventListener('click', () => use(interact()));
  $('panel').addEventListener('click', (e) => { const t = e.target.closest('[data-do]'); if (!t) return; const i = +t.dataset.i, d = t.dataset.do; if (d === 'close') S.panel = false; else if (d === 'equip') { const it = realm.inv[i], cur = realm.eq[it.slot]; realm.eq[it.slot] = it; realm.inv.splice(i, 1); if (cur) realm.inv.push(cur); } else if (d === 'sell') { data.credits += realm.inv[i].power * 2; realm.inv.splice(i, 1); } S.dirty = true; saveSoon(); });
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { const w = toWorld(e.clientX, e.clientY); hero.goal = w; if (S.mode === 'auto') setMode('manuel'); return; }
    if (input.joy || e.clientX > innerWidth * 0.55) return; input.joy = { id: e.pointerId, x: e.clientX, y: e.clientY }; joy.style.display = 'block'; joy.style.left = e.clientX + 'px'; joy.style.top = e.clientY + 'px'; knob.style.transform = ''; });
  addEventListener('pointermove', (e) => { const j = input.joy; if (!j || e.pointerId !== j.id) return; let dx = e.clientX - j.x, dy = e.clientY - j.y; const l = Math.hypot(dx, dy), m = 48; if (l > m) { dx *= m / l; dy *= m / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; input.x = dx / m; input.y = dy / m; });
  const end = (e) => { const j = input.joy; if (j && e.pointerId === j.id) { input.joy = null; input.x = input.y = 0; joy.style.display = 'none'; } }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('contextmenu', (e) => e.preventDefault());
}
function togglePanel() { S.panel = !S.panel; S.dirty = true; }

// ---------- affichage ----------
const cv = $('view'), ctx = cv.getContext('2d'); let P, W = 0, H = 0, Z = 1, DPR = 1; const cam = { x: hero.x, y: hero.y }, chunks = new Map();
const resize = () => { DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); Z = clamp(H / 460, 0.78, 1.9); };
const sx = (x, y) => (x - y) * TW / 2, sy = (x, y) => (x + y) * TH / 2;
const toWorld = (px, py) => { const wx = (px - W / 2) / Z + sx(cam.x, cam.y), wy = (py - H * 0.56) / Z + sy(cam.x, cam.y); return { x: wx / TW + wy / TH, y: wy / TH - wx / TW }; };
function chunk(cx, cy) {
  const key = cx * 1000 + cy; let c = chunks.get(key); if (c) { c.used = S.frame; return c; }
  const R = Z * DPR > 1.25 ? 2 : 1, w = CH * TW, h = CH * TH + TH, el = document.createElement('canvas'); el.width = w * R; el.height = h * R; const g = el.getContext('2d'); g.scale(R, R);
  const ox = sx(cx * CH, cy * CH + CH), oy = sy(cx * CH, cy * CH) - TH / 2;
  for (let y = cy * CH; y < cy * CH + CH; y++) for (let x = cx * CH; x < cx * CH + CH; x++) { if (x < 0 || y < 0 || x >= N || y >= N) continue; g.save(); g.translate(sx(x + 0.5, y + 0.5) - ox, sy(x + 0.5, y + 0.5) - oy); drawTile(g, T[tiles[ti(x, y)]], x * 7919 + y * 104729 + 1); g.restore(); }
  c = { el, ox, oy, w, h, used: S.frame }; chunks.set(key, c);
  if (chunks.size > 14) { let old = null; for (const [k, v] of chunks) if (!old || v.used < old[1].used) old = [k, v]; chunks.delete(old[0]); }
  return c;
}
const HERO_LOOK = { skin: '#f1cfb4', hair: '#262a44', eye: '#3a8fd8', top: '#2f3a66', bottom: '#23263a', accent: '#d8b040', cape: '#a02c3a', weapon: 'sword' };
const LYRA_LOOK = { skin: '#f6dcc8', hair: '#cdb8f0', eye: '#9a5bff', top: '#5a3f9a', bottom: '#2c2444', accent: '#e8d8ff', long: true, robe: true, weapon: 'staff', wcol: '#7df0ff' };
const ELDER_LOOK = { skin: '#d9b08c', hair: '#d0d0da', eye: '#5a7a4a', top: '#5c6a44', bottom: '#3a3226', accent: '#d8c890', long: true, robe: true, weapon: 'none' };
function render() {
  const c = ctx; c.setTransform(DPR, 0, 0, DPR, 0, 0); c.fillStyle = '#16261c'; c.fillRect(0, 0, W, H);
  const shake = S.shake > 0 ? (Math.random() - 0.5) * 10 * S.shake : 0; c.translate(W / 2 + shake, H * 0.56); c.scale(Z, Z); c.translate(-sx(cam.x, cam.y), -sy(cam.x, cam.y));
  const a = toWorld(0, 0), b = toWorld(W, 0), d = toWorld(0, H), e = toWorld(W, H), x0 = Math.floor(Math.min(a.x, d.x) / CH) - 1, x1 = Math.floor(Math.max(b.x, e.x) / CH) + 1, y0 = Math.floor(Math.min(a.y, b.y) / CH) - 1, y1 = Math.floor(Math.max(d.y, e.y) / CH) + 1;
  const vw = W / Z / 2 + 60, vh = H / Z / 2 + 60, mx = sx(cam.x, cam.y), my = sy(cam.x, cam.y) - (0.06 * H) / Z;
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const ox = sx(cx * CH, cy * CH + CH), oy = sy(cx * CH, cy * CH) - TH / 2; if (ox > mx + vw || ox + CH * TW < mx - vw || oy > my + vh + 40 || oy + CH * TH + TH < my - vh - 40) continue; const k = chunk(cx, cy); c.drawImage(k.el, k.ox, k.oy, k.w, k.h); }
  // marques au sol : cible, annonces d'attaque, repère de quête
  const ell = (x, y, r, fill, stroke, lw = 2) => { c.beginPath(); c.ellipse(sx(x, y), sy(x, y), r * TW / 2 * 1.0, r * TH / 2 * 1.0, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
  if (hero.goal) ell(hero.goal.x, hero.goal.y, 0.3, null, 'rgba(255,255,255,.7)');
  const q = QUESTS[realm.quest.i], qz = q && realm.quest.on && realm.quest.n < q.n ? ZONES[q.zone] : null; if (qz) ell(qz.x, qz.y, 3 + Math.sin(S.t * 2) * 0.3, 'rgba(255,208,64,.12)', 'rgba(255,208,64,.7)', 3);
  for (const m of monsters) { if (m.hp <= 0 || m.respawn > 0) continue; if (m.wind > 0) { const k = 1 - m.wind / m.windLen; ell(m.x, m.y, m.F.reach + 0.5, `rgba(255,${m.heavy ? 40 : 120},60,${0.12 + k * 0.3})`, m.heavy ? '#ff3030' : '#ff9a40', 2 + k * 3); } }
  if (S.target && S.target.hp > 0) ell(S.target.x, S.target.y, S.target.F.size + 0.15, null, '#ffd040', 2.5);
  for (const f of S.fx) if (f.k === 'ring') { const k = f.t / f.life; ell(f.x, f.y, f.r * k, null, f.color, 6 * (1 - k)); }
  // tout ce qui a une hauteur, trié par profondeur
  const list = []; for (const p of props) { const px = sx(p.x, p.y), py = sy(p.x, p.y); if (px < mx - vw - 180 || px > mx + vw + 180 || py < my - vh - 60 || py > my + vh + 260) continue; list.push(p); }
  const ent = (o, key, f) => list.push({ key: key ?? o.x + o.y, ent: o, f });
  ent(hero, null, () => { const roll = hero.roll > 0; if (roll) { c.rotate((0.42 - hero.roll) * 15 * (hero.dir === 1 || hero.dir === 2 ? -1 : 1)); c.translate(0, 26); c.scale(0.8, 0.8); } if (hero.iframe > 0 && !roll) c.globalAlpha = 0.6;
    drawHuman(c, { ...HERO_LOOK, wcol: realm.eq.arme ? RARITY[realm.eq.arme.rar].color : '#aab', armor: realm.eq.armure ? RARITY[realm.eq.armure.rar].color : null, dir: hero.dir, walk: hero.walk, moving: hero.moving, atk: hero.atk ? Math.min(1, hero.atk) : 0, guard: hero.guardT > 0, hit: hero.hit }); c.globalAlpha = 1; });
  ent(lyra, null, () => drawHuman(c, { ...LYRA_LOOK, dir: lyra.dir, walk: lyra.walk, moving: lyra.moving, cast: lyra.cast }));
  ent(elder, null, () => drawHuman(c, { ...ELDER_LOOK, dir: elder.dir, walk: 0, moving: 0 }));
  for (const m of monsters) if (m.respawn <= 0) ent(m, null, () => { if (m.hp <= 0) { c.globalAlpha = Math.max(0, 1 - m.dead); c.scale(1 + m.dead * 0.3, 1 - m.dead * 0.7); } if (m.hit > 0.5) c.filter = 'brightness(1.8)'; if (m.F.boss) c.scale(1.3, 1.3); m.F.draw(c, m); c.filter = 'none'; c.globalAlpha = 1; });
  list.sort((p, q2) => p.key - q2.key);
  for (const o of list) {
    if (o.ent) { const x = sx(o.ent.x, o.ent.y), y = sy(o.ent.x, o.ent.y), sz = o.ent.F ? o.ent.F.size : 0.36; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y, sz * 46, sz * 20, 0, 0, 7); c.fill(); c.save(); c.translate(x, y); o.f(); c.restore(); continue; }
    const s = P[o.kind], sp = Array.isArray(s) ? s[o.v] : s, k = o.s || 1, x = sx(o.x, o.y), y = sy(o.x, o.y);
    const hide = (o.kind === 'tree' || o.kind === 'pine' || o.kind === 'house') && o.key > hero.x + hero.y && Math.abs(x - sx(hero.x, hero.y)) < sp.w * k * 0.32 && sy(hero.x, hero.y) > y - sp.ay * k && sy(hero.x, hero.y) < y;
    if (hide) c.globalAlpha = 0.45; c.drawImage(sp.cv, x - sp.ax * k, y - sp.ay * k, sp.w * k, sp.h * k); c.globalAlpha = 1;
    if (o.kind === 'portal') { const g = c.createRadialGradient(x, y - 76, 4, x, y - 76, 60); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.4, `rgba(58,240,255,${0.6 + Math.sin(S.t * 2) * 0.15})`); g.addColorStop(1, 'rgba(120,80,255,.25)'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y - 76, 36, 62, 0, 0, 7); c.fill(); }
  }
  // effets au-dessus : entailles, projectiles, étincelles, nombres
  for (const f of S.fx) { const k = clamp(f.t / f.life, 0, 1), x = sx(f.x, f.y), y = sy(f.x, f.y);
    if (f.k === 'slash' && f.t >= 0) { const ang = [0.6, 2.5, 3.8, 5.6][f.dir], r = f.big ? 58 : 44; c.save(); c.translate(x, y - 36); c.strokeStyle = f.color; c.shadowColor = f.color; c.shadowBlur = 14; c.lineCap = 'round'; c.lineWidth = (f.big ? 11 : 7) * (1 - k); c.globalAlpha = 1 - k * 0.6; c.beginPath(); c.ellipse(0, 0, r, r * 0.55, 0, ang - 1.2 + k * 1.2, ang + 0.2 + k * 1.2); c.stroke(); c.restore(); }
    else if (f.k === 'p') { c.globalAlpha = 1 - k; c.fillStyle = f.color; c.beginPath(); c.arc(x + f.vx * f.t, y - f.h + f.vy * f.t + 140 * f.t * f.t, 3.2 * (1 - k * 0.5), 0, 7); c.fill(); c.globalAlpha = 1; } }
  for (const s of S.shots) { const x = sx(s.x, s.y), y = sy(s.x, s.y) - s.h; c.shadowColor = s.color; c.shadowBlur = 18; c.fillStyle = s.color; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); c.shadowBlur = 0; }
  c.textAlign = 'center'; for (const m of monsters) if (m.aggro && m.hp > 0 && m !== S.target) { const x = sx(m.x, m.y), y = sy(m.x, m.y) - m.F.h - 10; c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x - 22, y, 44, 5); c.fillStyle = '#f4506a'; c.fillRect(x - 22, y, 44 * m.hp / m.max, 5); }
  if (lyra.joined || dist(lyra, hero) < 6) { c.font = '600 12px system-ui'; c.fillStyle = '#e6d8ff'; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 3; const x = sx(lyra.x, lyra.y), y = sy(lyra.x, lyra.y) - 88; c.strokeText('Lyra', x, y); c.fillText('Lyra', x, y); }
  for (const f of S.floats) { const k = f.t / 0.9; c.globalAlpha = 1 - k * k; c.font = `800 ${f.big ? 20 : 15}px system-ui`; const x = sx(f.x, f.y), y = sy(f.x, f.y) - f.h - k * 34; c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = 4; c.strokeText(f.text, x, y); c.fillStyle = f.color; c.fillText(f.text, x, y); } c.globalAlpha = 1;
  // lumière d'ambiance et flèche de quête
  c.setTransform(DPR, 0, 0, DPR, 0, 0); const g = c.createRadialGradient(W / 2, H * 0.5, H * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,6,24,.5)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (qz && dist(qz, hero) > 7) { const dx = sx(qz.x, qz.y) - sx(hero.x, hero.y), dy = sy(qz.x, qz.y) - sy(hero.x, hero.y), an = Math.atan2(dy, dx), r = Math.min(W, H) * 0.3; c.save(); c.translate(W / 2 + Math.cos(an) * r, H * 0.56 + Math.sin(an) * r * 0.8); c.rotate(an); c.fillStyle = '#ffd040'; c.strokeStyle = '#3a2a00'; c.lineWidth = 2; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -10); c.lineTo(-3, 0); c.lineTo(-8, 10); c.closePath(); c.fill(); c.stroke(); c.restore(); }
}
let miniBase = null;
function minimap() { const m = $('mini'), g = m.getContext('2d'), s = m.width / N;
  if (!miniBase) { miniBase = document.createElement('canvas'); miniBase.width = miniBase.height = m.width; const b = miniBase.getContext('2d'), col = ['#4a9040', '#2f6a34', '#b08a5a', '#a4a8b2', '#5a6474', '#2f7fb8', '#dfe8f0', '#14241a']; b.translate(m.width / 2, m.width / 2); b.rotate(Math.PI / 4); b.scale(0.7, 0.7); b.translate(-m.width / 2, -m.width / 2); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { b.fillStyle = col[tiles[ti(x, y)]]; b.fillRect(x * s, y * s, s + 0.6, s + 0.6); } }
  g.clearRect(0, 0, m.width, m.width); g.drawImage(miniBase, 0, 0); g.save(); g.translate(m.width / 2, m.width / 2); g.rotate(Math.PI / 4); g.scale(0.7, 0.7); g.translate(-m.width / 2, -m.width / 2);
  const dot = (o, col, r) => { g.fillStyle = col; g.beginPath(); g.arc(o.x * s, o.y * s, r, 0, 7); g.fill(); }; for (const o of monsters) if (o.hp > 0 && o.respawn <= 0) dot(o, o.F.boss ? '#ff3a5a' : '#ff9a40', o.F.boss ? 5 : 3);
  const q = QUESTS[realm.quest.i]; if (q && realm.quest.on && realm.quest.n < q.n) { g.strokeStyle = '#ffd040'; g.lineWidth = 3; g.beginPath(); g.arc(ZONES[q.zone].x * s, ZONES[q.zone].y * s, 9, 0, 7); g.stroke(); }
  if (lyra.joined) dot(lyra, '#c9a0ff', 4); dot(hero, '#fff', 5); g.restore(); }
function hud() {
  const mh = maxHp(), q = QUESTS[realm.quest.i], Q = realm.quest; $('hp').firstElementChild.style.width = hero.hp / mh * 100 + '%'; $('en').firstElementChild.style.width = hero.en / maxEn() * 100 + '%'; $('xp').firstElementChild.style.width = data.xp / (data.level * 100) * 100 + '%';
  const info = `niv. ${data.level} · ${Math.ceil(hero.hp)} PV · ${data.credits} cr`; if (S._info !== info) $('p-info').textContent = S._info = info;
  const qt = !q ? 'Val d\'Aurore pacifié · le col du Nord s\'ouvrira bientôt' : !Q.on ? 'Parlez à la doyenne Maëlle, près du puits' : Q.n >= q.n ? 'Quête accomplie : retournez voir la doyenne Maëlle' : `${q.text} · ${Q.n}/${q.n}`; if (S._qt !== qt) $('quest').textContent = S._qt = qt;
  const t = S.target && S.target.hp > 0 && (S.target.aggro || dist(S.target, hero) < 7) ? S.target : null; $('foe').hidden = !t; if (t) { if (S._fn !== t.name) $('foe-name').textContent = S._fn = t.name; $('foe-hp').style.width = t.hp / t.max * 100 + '%'; }
  for (const b of $('skills').children) { const a = b.dataset.a; b.lastElementChild.style.height = Math.round((CD[a] ? (hero.cd[a] || 0) / CD[a] : 0) * 100) + '%'; b.classList.toggle('off', hero.en < (COST[a] || 0)); }
  const it = S.panel ? null : interact(), lab = it ? it.label : ''; if (S._act !== lab) { $('act').textContent = S._act = lab; $('act').hidden = !lab; }
  const p = $('panel'); if (p.hidden === S.panel) { p.hidden = !S.panel; S.dirty = true; } if (S.panel && S.dirty) { const item = (i) => (i ? `<b style="color:${RARITY[i.rar].color}">${esc(i.name)}</b><small>${RARITY[i.rar].name} · niv. ${i.lvl} · ${effect(i)}</small>` : '<small>Aucun</small>');
    p.innerHTML = `<button data-do="close" style="float:right">✕</button><h3>Guerrier · niveau ${data.level}</h3><p>${data.xp} / ${data.level * 100} XP · Points de vie ${mh} · Dégâts ×${dmgK().toFixed(2)} · Énergie ${maxEn()} · ${data.credits} crédits · ${realm.kills} monstres vaincus</p>
<h4>Équipe</h4><p>${lyra.joined ? '<b style="color:#c9a0ff">Lyra</b> · mage · trait d\'arcane à distance, soin quand vous êtes blessé' : '<small>Aucune partenaire. Une mage attend près du puits du hameau.</small>'}</p>
<h4>Équipement</h4>${Object.keys(SLOT_LABEL).map((s) => `<div class="it"><span>${SLOT_LABEL[s]}</span><div>${item(realm.eq[s])}</div></div>`).join('')}
<h4>Sac (${realm.inv.length}/24)</h4>${realm.inv.length ? realm.inv.map((i, k) => `<div class="it"><span>${SLOT_LABEL[i.slot]}</span><div>${item(i)}</div><button data-do="equip" data-i="${k}">Équiper</button><button data-do="sell" data-i="${k}">Vendre ${i.power * 2}</button></div>`).join('') : '<p><small>Le sac est vide.</small></p>'}<h4>Quête</h4><p>${esc(qt)}</p>`; }
  S.dirty = false;
}

// ---------- sauvegarde commune avec la version 3D ----------
const SLOT = (() => { try { return localStorage.getItem('nova.slot') || 'slot-1'; } catch { return 'slot-1'; } })(); let db = null, saveT = 0;
const idb = () => new Promise((res) => { try { const r = indexedDB.open('nova', 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('characters')) r.result.createObjectStore('characters', { keyPath: 'id' }); }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
const getRec = () => new Promise((res) => { if (!db) return res(null); const r = db.transaction('characters', 'readonly').objectStore('characters').get(SLOT); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
async function load() {
  db = await idb(); const rec = await getRec(), n = (v, d, min = 0) => (Number.isFinite(v) ? Math.max(min, Math.floor(v)) : d), it = (o) => (o && SLOT_NAMES[o.slot] && Number.isFinite(o.power) && RARITY[o.rar] ? { slot: o.slot, name: String(o.name).slice(0, 60), rar: o.rar, power: Math.max(1, Math.round(o.power)), lvl: n(o.lvl, 1, 1) } : null);
  if (rec && rec.schema === 1) { const c = rec.combat || {}, r = rec.realm || {}, e = rec.ehk2d || {}; Object.assign(data, { xp: n(c.xp, 0), level: n(c.level, 1, 1), credits: n(c.credits, 0), wins: n(c.wins, 0), losses: n(c.losses, 0) });
    if (Array.isArray(r.inv)) realm.inv = r.inv.map(it).filter(Boolean).slice(0, 24); if (r.eq) for (const s in realm.eq) { const v = it(r.eq[s]); if (v && v.slot === s) realm.eq[s] = v; }
    if (r.quest) realm.quest = { i: clamp(n(r.quest.i, 0), 0, QUESTS.length), n: n(r.quest.n, 0), on: !!r.quest.on }; realm.kills = n(r.kills, 0); realm.golem = !!r.golem;
    if (Number.isFinite(e.x) && Number.isFinite(e.y) && free(e.x, e.y)) { hero.x = e.x; hero.y = e.y; } lyra.joined = !!e.lyra; if (lyra.joined) { lyra.x = hero.x - 1; lyra.y = hero.y; } if (MODES.some((m) => m[0] === e.mode)) setMode(e.mode); S.loaded = true; }
  if (!realm.eq.arme) realm.eq.arme = makeItem(1, 0, 'arme', 'Épée d\'apprenti'); hero.hp = maxHp(); hero.en = maxEn();
}
/** N'écrit que la progression commune ; l'apparence, les relations, la position 3D et le reste de l'enregistrement sont repris tels quels. */
function save() { return new Promise((res) => { if (!db) return res(); let tx; try { tx = db.transaction('characters', 'readwrite'); } catch { return res(); } const st = tx.objectStore('characters'), g = st.get(SLOT); tx.oncomplete = res; tx.onerror = res; tx.onabort = res;
  g.onsuccess = () => { const rec = g.result || { id: SLOT, schema: 1, name: 'Héros' }; if (rec.schema !== 1) return;      /* lecture et écriture dans la même transaction : aucune autre écriture ne peut s'intercaler */
    const c = rec.combat || {}; rec.combat = { ...c, xp: data.xp, level: data.level, credits: data.credits, wins: data.wins, losses: data.losses, gear: c.gear || [], best: c.best ?? -1 };
    rec.realm = { ...(rec.realm || {}), seen: true, cls: 'guerrier', inv: realm.inv, eq: realm.eq, quest: realm.quest, kills: realm.kills, golem: realm.golem }; rec.ehk2d = { x: hero.x, y: hero.y, lyra: lyra.joined, mode: S.mode }; rec.updatedAt = new Date().toISOString(); st.put(rec); }; }); }
const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 600); };

// ---------- boucle ----------
function step(dt) {
  S.t += dt; S.grace = Math.max(0, S.grace - dt); const h = hero;
  for (const k in h.cd) h.cd[k] = Math.max(0, h.cd[k] - dt); h.busy = Math.max(0, h.busy - dt); h.iframe = Math.max(0, h.iframe - dt); h.guardT = Math.max(0, h.guardT - dt); h.stun = Math.max(0, h.stun - dt); h.roll = Math.max(0, h.roll - dt); h.hit = Math.max(0, h.hit - dt * 4);
  h.comboT = Math.max(0, h.comboT - dt); if (h.comboT <= 0) h.combo = 0; if (h.atk) { h.atk += dt / h.atkLen; if (h.atk >= 1) h.atk = 0; }
  const fighting = monsters.some((m) => m.aggro && m.hp > 0); h.en = Math.min(maxEn(), h.en + 14 * dt); if (!fighting) h.hp = Math.min(maxHp(), h.hp + maxHp() * 0.05 * dt);
  // déplacement : clavier, manette tactile, clic, ou décision du mode automatique
  const k = input.keys; let ix = input.x + ((k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0)), iy = input.y + ((k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0));
  let mx = ix + iy * 2, my = iy * 2 - ix, l = Math.hypot(mx, my); const manual = Math.hypot(ix, iy) > 0.15; if (l > 0) { const f = Math.min(1, Math.hypot(ix, iy)) / l; mx *= f; my *= f; }
  if (manual) { h.goal = null; if (S.mode === 'auto') { setMode('manuel'); hint('Contrôle manuel repris', 2000); } }
  const ai = brain(); if (!manual && S.mode === 'auto') { mx = ai.x; my = ai.y; } else if (!manual && h.goal) { const d = dist(h.goal, h); if (d < 0.15) h.goal = null; else { mx = (h.goal.x - h.x) / d; my = (h.goal.y - h.y) / d; } }
  let sp = 4.6; if (h.roll > 0) { mx = h.rollDir.x; my = h.rollDir.y; sp = 9; } else if (h.busy > 0 || h.stun > 0) sp = 0.8;
  const mv = Math.hypot(mx, my); if (mv > 0.05) { const ox = h.x, oy = h.y; moveBy(h, mx * sp * dt, my * sp * dt); if (h.roll <= 0 && h.busy <= 0) h.dir = dirOf(mx, my, h.dir); h.last = { x: mx, y: my }; if (h.goal && Math.hypot(h.x - ox, h.y - oy) < sp * dt * 0.2) h.goal = null; }
  h.moving += ((mv > 0.05 && h.roll <= 0 ? 1 : 0) - h.moving) * Math.min(1, dt * 10); h.walk += dt * 10 * h.moving;
  for (const p of h.pending) { p.t -= dt; if (p.t > 0) continue; p.done = true; const t = pick(); if (!t || dist(t, h) > p.range + t.F.size * 0.5) { if (p.light) h.combo = 0; continue; } face(t); if (p.light) { h.combo = p.fin ? 0 : h.combo + 1; h.comboT = 0.95; } hurt(t, p.dmg, p.heavy || p.fin); if (p.heavy || p.fin) S.shake = 0.15; }
  h.pending = h.pending.filter((p) => !p.done);
  for (const m of monsters) updateMonster(m, dt); updateLyra(dt); pick();
  for (const s of S.shots) { const t = s.target, d = dist(t, s); if (t.hp <= 0 || d < 0.35) { s.done = true; if (t.hp > 0) hurt(t, s.dmg, false, true); continue; } s.x += (t.x - s.x) / d * s.speed * dt; s.y += (t.y - s.y) / d * s.speed * dt; }
  S.shots = S.shots.filter((s) => !s.done); for (const f of S.fx) f.t += dt; S.fx = S.fx.filter((f) => f.t < f.life); for (const f of S.floats) f.t += dt; S.floats = S.floats.filter((f) => f.t < 0.9);
  let zn = null; for (const z of ZONES) if (Math.hypot(h.x - z.x, h.y - z.y) < z.r) { zn = z; break; }
  if (zn !== S.zone) { S.zone = zn; if (zn) { const b = $('zone'); b.innerHTML = `<b>${zn.name}</b><span>${zn.sub}</span>`; b.classList.add('on'); clearTimeout(S._bt); S._bt = setTimeout(() => b.classList.remove('on'), 4000); } }
}
let last = 0, acc = 0, fpsN = 0, fpsT = 0;
function frame(now) {
  const raw = Math.min(0.1, (now - last) / 1000 || 0); last = now; S.frame = (S.frame || 0) + 1; S.shake = Math.max(0, (S.shake || 0) - raw);
  let left = raw * S.speed; while (left > 1e-5) { const d = Math.min(0.033, left); step(d); left -= d; }
  cam.x += (hero.x - cam.x) * Math.min(1, raw * 7); cam.y += (hero.y - cam.y) * Math.min(1, raw * 7);
  render(); hud(); acc += raw; if (acc > 0.3) { acc = 0; minimap(); } fpsN++; fpsT += raw; if (fpsT >= 1) { S.fps = Math.round(fpsN / fpsT); fpsN = fpsT = 0; }
  requestAnimationFrame(frame);
}
async function boot() {
  buildWorld(); P = makeProps(); initMonsters(); bindUi(); resize(); addEventListener('resize', () => { resize(); chunks.clear(); }); await load(); cam.x = hero.x; cam.y = hero.y;
  setInterval(save, 5000); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); addEventListener('pagehide', save);
  window.EHK = { version: VERSION, S, hero, lyra, elder, monsters, data, realm, input, act, press, use, interact, save, free, setMode, maxHp, toWorld, props, cam, get zoom() { return Z; } };
  $('load').remove(); requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
  setTimeout(() => hint(S.loaded ? 'NOVA EHK 2D — votre progression a été reprise. Parlez à la doyenne Maëlle, près du puits.' : 'Bienvenue au Val d\'Aurore. Parlez à la doyenne Maëlle, près du puits.', 7000), 600);
}
boot().catch((e) => { console.error(e); $('load').textContent = 'Erreur : ' + e.message; });
