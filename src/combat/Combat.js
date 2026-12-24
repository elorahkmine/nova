import * as THREE from 'three';
import { makeCharacter, HumanAssets } from '../character/Human.js';
import { randomLook } from '../character/Wardrobe.js';
import { LOOKS } from '../character/Character.js';

// Combat PvE en temps réel. Mécaniques originales de RPG d'action : attaques légères et lourdes, enchaînements, esquive avec invulnérabilité,
// parade, ciblage automatique, compétences à temps de recharge, mode automatique (plafonné au grade Épique), vitesse x1/x2/x4, grades et récompenses.
// Le combat se joue dans une arène d'entraînement à l'écart de la ville ; la progression (niveau, crédits, équipement) est enregistrée dans la sauvegarde.
export const GRADES = ['Réussite', 'Excellente', 'Épique', 'Légendaire'];
const ARENA = new THREE.Vector3(600, 0, 600), ARENA_R = 11;
const GEAR = [{ id: 'gants', name: 'Gants renforcés', at: 1, text: '+15 % de dégâts', dmg: 0.15 }, { id: 'veste', name: 'Veste blindée', at: 3, text: '+25 points de vie', hp: 25 },
  { id: 'implant', name: 'Implant réflexe', at: 6, text: 'Énergie +30 %', en: 0.3 }];
const ACTIONS = [['light', 'Léger', 'J'], ['heavy', 'Lourd', 'K'], ['dodge', 'Esquive', '␣'], ['parry', 'Parade', 'Q'], ['wave', 'Onde', 'R'], ['heal', 'Soin', 'T']];
const KEYS = { KeyJ: 'light', KeyK: 'heavy', KeyQ: 'parry', KeyR: 'wave', KeyT: 'heal', KeyX: 'auto', KeyG: 'semi', KeyB: 'speed' };
const COST = { heavy: 15, dodge: 25, wave: 40, heal: 30 }, CD = { light: 0.38, heavy: 0.95, dodge: 0.8, parry: 1, wave: 6, heal: 14 };
const V = new THREE.Vector3();
// Types d'ennemis : le Cogneur est équilibré, la Lame est rapide et fragile, le Colosse frappe fort et lentement (son coup lourd, signalé en rouge, ne se pare pas : il faut l'esquiver).
// Toutes les cinq victoires, un boss (le Champion) réunit les trois styles.
const FOES = {
  brute: { name: 'Cogneur des Reapers', hp: 1, dmg: 1, speed: 1, wind: 0.5, wait: [1.5, 1.1], scale: 1 },
  blade: { name: 'Lame d\'Iron Saints', hp: 0.7, dmg: 0.75, speed: 1.35, wind: 0.32, wait: [0.8, 0.6], scale: 0.97 },
  colossus: { name: 'Colosse de Black Ledger', hp: 1.7, dmg: 1.6, speed: 0.75, wind: 0.85, wait: [2, 1], scale: 1.12, heavy: true },
  boss: { name: 'Champion de Nightfall', hp: 2.6, dmg: 1.3, speed: 1.15, wind: 0.45, wait: [1, 0.7], scale: 1.08, heavy: true, boss: true },
};
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const yawTo = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

export class Combat {
  constructor({ scene, world, player, character, rig, camera, hint, audio, shadows, onChange }) {
    Object.assign(this, { scene, world, player, character, rig, camera, hint, audio, shadows, onChange: onChange || (() => {}) });
    this.data = { xp: 0, level: 1, credits: 0, wins: 0, losses: 0, gear: [], best: -1 };
    this.active = false; this.speed = 1; this.auto = false; this.semi = false; this.enemies = []; this.rng = Math.random; this.back = null; this.state = 'idle'; this.center = ARENA.clone(); this.radius = ARENA_R; this.field = null; this.ext = null;
    this.buildArena(); this.buildHud();
    addEventListener('keydown', (e) => { if (!this.active || e.repeat) return; const a = KEYS[e.code]; if (a) this.press(a); });
    // borne d'accès : sur la place, près du point de départ
    const spot = [[4.5, 12], [-4.5, 12], [6, 4], [0, 14]].map(([x, z]) => new THREE.Vector3(x, 0.15, z)).find((p) => !world.blocked(p)) || new THREE.Vector3(4.5, 0.15, 12);
    const post = new THREE.Group(); post.position.copy(spot);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a1c28, metalness: 0.6, roughness: 0.4 })); body.position.y = 0.65;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshBasicMaterial({ color: 0xff3a5a })); screen.position.set(0, 0.95, 0.155);
    const back = screen.clone(); back.position.z = -0.155; back.rotation.y = Math.PI; post.add(body, screen, back); scene.add(post);
    world.solid(spot.x - 0.25, 0, spot.z - 0.15, spot.x + 0.25, 1.45, spot.z + 0.15).extra = true;      /* mobilier ajouté par un système de jeu, hors tirage du quartier */
    world.interactables.push({ type: 'arena', pos: spot, radius: 2.2, label: 'Arène d\'entraînement', available: () => !this.active });
    this.post = spot;
  }

  load(d) { if (!d || typeof d !== 'object') return; const n = (v, def, min = 0) => (Number.isFinite(v) ? Math.max(min, v) : def);
    this.data = { xp: n(d.xp, 0), level: Math.floor(n(d.level, 1, 1)), credits: Math.floor(n(d.credits, 0)), wins: Math.floor(n(d.wins, 0)), losses: Math.floor(n(d.losses, 0)),
      gear: Array.isArray(d.gear) ? d.gear.filter((g) => GEAR.some((x) => x.id === g)) : [], best: Number.isInteger(d.best) ? Math.min(3, Math.max(-1, d.best)) : -1 }; }
  bonus(k) { let v = this.ext ? this.ext()[k] || 0 : 0; for (const g of GEAR) if (this.data.gear.includes(g.id) && g[k]) v += g[k]; return v; }
  get maxHp() { return Math.round((100 + (this.data.level - 1) * 12) * (this.cls?.hp || 1)) + this.bonus('hp'); }
  /** Portée ajoutée par la classe (mage, archer). */
  get far() { return this.field ? this.cls?.range || 0 : 0; }
  get maxEn() { return Math.round(100 * (1 + this.bonus('en'))); }
  get dmgK() { return (1 + (this.data.level - 1) * 0.08) * (1 + this.bonus('dmg')) * (this.field ? this.cls?.dmg || 1 : 1); }

  buildArena() {
    const g = this.arena = new THREE.Group(); g.position.copy(ARENA); g.visible = false; this.scene.add(g);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(ARENA_R + 3, 48), new THREE.MeshStandardMaterial({ color: 0x23252f, roughness: 0.85, metalness: 0.1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; floor.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + 0.2, ARENA_R + 0.45, 64), new THREE.MeshBasicMaterial({ color: 0xff3a5a })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
    const mid = new THREE.Mesh(new THREE.RingGeometry(2.9, 3, 48), new THREE.MeshBasicMaterial({ color: 0x3af0ff })); mid.rotation.x = -Math.PI / 2; mid.position.y = 0.03;
    g.add(floor, ring, mid, new THREE.HemisphereLight(0xb0c0ff, 0x302838, 1.1));
    const pm = new THREE.MeshStandardMaterial({ color: 0x181a24, metalness: 0.7, roughness: 0.4 }), nm = new THREE.MeshBasicMaterial({ color: 0xff3a5a });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = Math.sin(a) * (ARENA_R + 1.2), z = Math.cos(a) * (ARENA_R + 1.2);
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 0.5), pm); p.position.set(x, 2, z); const n = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.54), nm); n.position.set(x, 3.4, z); g.add(p, n);
      if (i % 3 === 0) { const l = new THREE.PointLight(i % 2 ? 0x3af0ff : 0xff5a7a, 30, 22, 1.6); l.position.set(x * 0.8, 4.2, z * 0.8); g.add(l); } }
    const wave = this.waveFx = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: 0x3af0ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide })); wave.rotation.x = -Math.PI / 2; wave.visible = false; this.scene.add(wave);
    const mark = this.mark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 32), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.85 })); mark.rotation.x = -Math.PI / 2; mark.visible = false; this.scene.add(mark);
  }

  buildHud() {
    const el = this.el = document.createElement('div'); el.id = 'combat'; el.hidden = true;
    el.innerHTML = `<div class="cb-foe"><b id="cb-foe-name"></b><i><em id="cb-foe-hp"></em></i></div>
<div class="cb-me"><i class="hp"><em id="cb-hp"></em></i><i class="en"><em id="cb-en"></em></i><span id="cb-info"></span></div>
<div id="cb-combo"></div><div id="cb-float"></div>
<div class="cb-top"><button data-a="semi" id="cb-semi">SEMI</button><button data-a="auto" id="cb-auto">AUTO</button><button data-a="speed" id="cb-speed">x1</button><button data-a="quit">Quitter</button></div>
<div class="cb-bar">${ACTIONS.map(([a, l, k]) => `<button data-a="${a}"><span>${l}</span><small>${k}</small><u></u></button>`).join('')}</div>
<div id="cb-end" hidden><h3 id="cb-title"></h3><p id="cb-grade"></p><p id="cb-reward"></p><div><button data-a="again">Rejouer</button><button data-a="quit">Quitter l'arène</button></div></div>`;
    document.getElementById('hud').appendChild(el);
    el.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); e.preventDefault(); this.press(b.dataset.a); });
    this.$ = (id) => el.querySelector('#' + id); this.btn = {}; for (const b of el.querySelectorAll('.cb-bar button')) this.btn[b.dataset.a] = b;
  }

  /** Entre dans l'arène et lance un combat. */
  enter() {
    if (this.active) return; const p = this.player; this.field = null; this.center.copy(ARENA); this.radius = ARENA_R; this.relabel(null);
    this.back = { pos: p.pos.clone(), yaw: p.yaw, camYaw: this.rig.yaw }; this.active = true; p.fight = true; p.crouch = false;
    this.arena.visible = true; this.el.hidden = false; document.getElementById('hud').classList.add('fighting');
    this.begin();
    this.hint('Léger J · Lourd K · Esquive Espace · Parade Q · Onde R · Soin T · Auto X', 7000);
  }
  /** Combat en monde ouvert : le joueur reste où il est, les ennemis sont fournis par la région (monstres déjà présents dans le décor).
   *  field : { center, radius, foes, labels, reward(win, grade, stats) → texte, end(state) }. */
  engage(field) {
    if (this.active) return false; const p = this.player;
    this.field = field; this.center.copy(field.center); this.radius = field.radius; this.back = null; this.active = true; p.fight = true; p.crouch = false;
    this.arena.visible = false; this.el.hidden = false; document.getElementById('hud').classList.add('fighting'); this.relabel(field.labels);
    this.reset(); this.enemies = field.foes; this.refresh(); return true;
  }
  relabel(l) { this.el.classList.toggle('field', !!l); for (const [a, name] of ACTIONS) this.btn[a].firstElementChild.textContent = (l && l[a]) || name; this.el.querySelector('[data-a="again"]').hidden = !!l; this.el.querySelector('#cb-end [data-a="quit"]').textContent = l ? 'Continuer' : 'Quitter l\'arène'; this.el.querySelector('.cb-top [data-a="quit"]').textContent = l ? 'Fuir' : 'Quitter'; }
  reset() {
    this.hp = this.field && this.keepHp > 0 ? Math.min(this.maxHp, this.keepHp) : this.maxHp; this.en = this.maxEn; this.cd = {}; this.combo = 0; this.comboT = 0; this.maxCombo = 0; this.pending = []; this.busy = 0; this.iframe = 0; this.parryT = 0; this.stun = 0;
    this.stats = { time: 0, taken: 0, hits: 0, parries: 0, dodges: 0, usedAuto: this.auto }; this.state = 'fight'; this.$('cb-end').hidden = true; this.target = null;
  }
  begin() {
    const p = this.player, d = this.data; this.clear();
    p.teleport(V.set(this.center.x, 0, this.center.z + 4), 0); this.rig.yaw = 0; this.rig.pitch = 0.3;
    this.reset();
    const count = d.wins >= 3 && d.wins % 3 === 0 ? 2 : 1;
    for (let i = 0; i < count; i++) this.spawn(i, count);
    this.refresh();
  }
  spawn(i, count) {
    const lvl = this.data.level, r = this.rng, look = HumanAssets.ready ? randomLook(r, 'm') : LOOKS[1];
    const c = makeCharacter(this.scene, look, { shadows: this.shadows, detail: false });
    const hp = Math.round((70 + lvl * 22) * (count > 1 ? 0.7 : 1));
    const w = this.data.wins, type = count === 1 && w % 5 === 4 ? 'boss' : w < 1 ? 'brute' : ['brute', 'blade', 'colossus'][(w + i) % 3], F = FOES[type];
    c.root.scale.setScalar(F.scale); if (F.boss || F.heavy) this.tint(c, F.boss ? 0xff3a5a : 0xffa030);
    const e = { c, type, F, name: F.name + ' · niv. ' + lvl, hp: Math.round(hp * F.hp), max: Math.round(hp * F.hp), dmg: (8 + lvl * 1.6) * F.dmg,
      pos: new THREE.Vector3(this.center.x + (count > 1 ? (i ? 2 : -2) : 0), 0, this.center.z - 4), yaw: Math.PI, cur: 0, wait: 1.2 + i * 0.8, wind: 0, stun: 0, dead: 0, guard: 0 };
    c.root.position.copy(e.pos); c.root.rotation.y = e.yaw; this.enemies.push(e);
  }
  /** Liseré lumineux autour d'un ennemi dangereux (lecture immédiate du danger). */
  tint(c, color) { const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.55, 28), new THREE.MeshBasicMaterial({ color })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; c.root.add(ring); }
  clear() { for (const e of this.enemies) { this.scene.remove(e.c.root); e.c.dispose?.(); } this.enemies = []; this.waveFx.visible = false; this.mark.visible = false; this.$('cb-float').innerHTML = ''; }
  /** Quitte l'arène : retour à l'endroit d'où l'on venait. */
  leave() {
    if (!this.active) return; const p = this.player;
    if (this.field) { const f = this.field, st = this.state; this.enemies = []; this.mark.visible = false; this.waveFx.visible = false; this.$('cb-float').innerHTML = ''; this.active = false; this.state = 'idle'; p.fight = false; this.field = null;
      this.el.hidden = true; document.getElementById('hud').classList.remove('fighting'); f.end(st); this.onChange(); return; }
    this.clear(); this.active = false; this.state = 'idle'; p.fight = false; this.speed = 1; this.auto = false; this.semi = false;
    this.arena.visible = false; this.el.hidden = true; document.getElementById('hud').classList.remove('fighting');
    p.teleport(this.back.pos, this.back.yaw); this.rig.yaw = this.back.camYaw; this.back = null; this.onChange();
  }

  get living() { return this.enemies.filter((e) => e.hp > 0); }
  pick() { let best = null, bd = Infinity; for (const e of this.enemies) { if (e.hp <= 0) continue; const d = e.pos.distanceTo(this.player.pos); if (d < bd) { bd = d; best = e; } } return (this.target = best); }

  /** Bouton ou touche. Toute action manuelle de combat rend la main au joueur. */
  press(a) {
    if (a === 'quit') return this.leave();
    if (a === 'again') return this.field ? this.leave() : this.begin();
    if (a === 'speed') { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; return this.refresh(); }
    if (a === 'semi') { this.semi = !this.semi; if (this.semi) this.auto = false; this.hint(this.semi ? 'Mode semi-automatique : les frappes s\'enchaînent seules ; vous gardez le déplacement et les compétences.' : 'Contrôle manuel', 3500); return this.refresh(); }
    if (a === 'auto') { this.auto = !this.auto; if (this.auto) this.semi = false; if (this.auto && this.stats) this.stats.usedAuto = true; this.hint(this.auto ? 'Mode automatique : le grade maximum est Épique. Toute action reprend la main.' : 'Contrôle manuel', 3500); return this.refresh(); }
    if (this.auto) { this.auto = false; this.hint('Contrôle manuel repris', 2000); this.refresh(); }
    this.act(a);
  }
  ready(a) { return this.state === 'fight' && !(this.cd[a] > 0) && this.en >= (COST[a] || 0) && this.busy <= 0 && this.stun <= 0; }
  /** Exécute une action du joueur (manuelle ou décidée par le mode automatique). */
  act(a) {
    if (!this.ready(a)) return false; const p = this.player, c = this.character(), t = this.pick();
    this.en -= COST[a] || 0; this.cd[a] = CD[a];
    const face = () => { if (t) p.yaw = yawTo(p.pos, t.pos); };
    if (a === 'light') { face(); const fin = this.combo >= 2 && this.comboT > 0; c.gesture?.(fin ? 'Punch_Cross' : 'Punch_Jab'); this.busy = 0.3 * this.tempo; this.pending.push({ t: 0.14 * this.tempo, dmg: fin ? 15 : 8, range: 1.9 + this.far, light: true, fin }); }
    else if (a === 'heavy') { face(); c.gesture?.('Punch_Cross'); this.busy = 0.75 * this.tempo; this.pending.push({ t: 0.38 * this.tempo, dmg: 22, range: 2.1 + this.far, heavy: true }); }
    else if (a === 'dodge') { c.gesture?.('Roll'); this.busy = 0.5; this.iframe = 0.5; this.roll = 0.5; const m = this.lastMove; let dx, dz;
      if (m && Math.hypot(m.x, m.z) > 0.2) { dx = m.x; dz = m.z; } else { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); }      /* sans direction : roulade en arrière */
      const l = Math.hypot(dx, dz) || 1; this.rollDir = { x: dx / l, z: dz / l }; }
    else if (a === 'parry') { face(); c.gesture?.('Interact'); this.parryT = 0.4; this.busy = 0.3; }
    else if (a === 'wave') { c.gesture?.('Punch_Cross'); this.busy = 0.5; this.waveT = 0.6; this.waveFx.visible = true; this.waveFx.position.set(p.pos.x, 0.08, p.pos.z);
      for (const e of this.living) if (e.pos.distanceTo(p.pos) < 4) { this.hurt(e, 30, true); const d = V.subVectors(e.pos, p.pos).setY(0).normalize(); e.pos.addScaledVector(d, 1.6); } this.audio?.bump?.(); }
    else if (a === 'heal') { const v = Math.round(this.maxHp * (this.field ? this.cls?.heal || 0.35 : 0.35)); this.hp = Math.min(this.maxHp, this.hp + v); this.float(p.pos, '+' + v, 'heal'); c.gesture?.('Interact'); this.busy = 0.4; }
    return true;
  }
  hurt(e, base, stagger, k = this.dmgK) {
    const crit = this.rng() < 0.12, v = Math.round(base * k * (crit ? 1.6 : 1)); e.hp = Math.max(0, e.hp - v); this.stats.hits++;
    this.float(e.pos, (crit ? '✦ ' : '') + v, crit ? 'crit' : 'hit');
    if (e.hp <= 0) { e.dead = 0.001; e.wind = 0; } else if (stagger) { e.stun = Math.max(e.stun, 0.9); e.wind = 0; e.c.gesture?.('Hit_Chest'); }
  }
  float(pos, text, cls) {
    const d = document.createElement('span'); d.className = cls; d.textContent = text; V.copy(pos).setY(pos.y + 1.9).project(this.camera);
    d.style.left = ((V.x * 0.5 + 0.5) * 100).toFixed(1) + '%'; d.style.top = ((-V.y * 0.5 + 0.5) * 100).toFixed(1) + '%';
    this.$('cb-float').appendChild(d); setTimeout(() => d.remove(), 800);
  }

  /** Entrées du joueur pendant le combat : le saut devient une esquive ; en automatique, le déplacement est décidé ici. */
  input(real) {
    const self = this, camYaw = this.rig.yaw, s = Math.sin(camYaw), c = Math.cos(camYaw);
    if (this.auto && Math.hypot(real.move.x, real.move.y) > 0.5) { this.auto = false; this.hint('Contrôle manuel repris', 2000); this.refresh(); }
    let mx = real.move.x, my = real.move.y, run = real.run;
    if (this.state !== 'fight') { mx = my = 0; }
    else if (this.auto) { const m = this.autoMove(); mx = m.x * c - m.z * s; my = -m.x * s - m.z * c; run = m.run; }
    if (this.roll > 0) { const d = this.rollDir; mx = (d.x * c - d.z * s) * 1.0; my = -d.x * s - d.z * c; run = true; }
    else if (this.busy > 0 || this.stun > 0) { mx *= 0.15; my *= 0.15; }
    this.lastMove = { x: mx * c - my * s, z: -mx * s - my * c };
    return { move: { x: mx, y: my }, run, consumeJump() { if (real.consumeJump() && self.state === 'fight') self.press('dodge'); return false; }, consumeCrouch() { real.consumeCrouch(); return false; } };
  }
  get tempo() { return this.field ? this.cls?.tempo || 1 : 1; }
  /** Projectile visible des classes à distance (trait d'arcane, flèche). */
  shoot(a, b, color) {
    if (!this.shots) this.shots = [];
    let s = this.shots.find((o) => o.t <= 0); if (!s) { if (this.shots.length > 7) return; s = { m: new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color })), a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0 }; s.m.scale.set(0.6, 0.6, 2.4); this.scene.add(s.m); this.shots.push(s); }
    s.m.material.color.set(color); s.a.copy(a).setY(a.y + 1.25); s.b.copy(b).setY(b.y + 0.9); s.t = 1; s.m.visible = true; s.m.position.copy(s.a); s.m.lookAt(s.b);
  }
  /** Mode automatique : déplacement voulu (repère monde) et décisions d'attaque, de défense et de soin. */
  autoMove() {
    const p = this.player, t = this.pick(), out = { x: 0, z: 0, run: false }; if (!t) return out;
    const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > (t.reach || 1.45) + 0.1 + this.far * 0.8) { out.x = dx / d; out.z = dz / d; out.run = d > 4 + this.far; }
    const danger = this.enemies.find((e) => e.hp > 0 && e.wind > 0 && e.wind < 0.22 && e.pos.distanceTo(p.pos) < 2.4);
    if (danger && !this.dodged) { this.dodged = true; if (danger.heavy) this.act('dodge'); else if (this.rng() < 0.6) { if (!this.act('parry')) this.act('dodge'); } }
    if (!danger) this.dodged = false;
    if (this.hp < this.maxHp * 0.4) this.act('heal');
    if (d < 3.2 && this.ready('wave') && (this.living.length > 1 || t.hp > 45)) this.act('wave');
    else if (d < 1.9 + this.far + (t.reach ? t.reach - 1.45 : 0)) { if (t.stun > 0.3 && this.ready('heavy')) this.act('heavy'); else this.act('light'); }
    return out;
  }

  /** Mode semi-automatique : la frappe de base part seule dès qu'une cible est à portée ; déplacement, esquive, garde et compétences restent au joueur. */
  semiAct() { const p = this.player, t = this.pick(); if (!t) return; const d = Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z); if (d < 1.9 + this.far + (t.reach ? t.reach - 1.45 : 0)) this.act('light'); }

  /** dt : temps de jeu (déjà multiplié par la vitesse choisie). À appeler après player.update. */
  update(dt) {
    if (!this.active) return; const p = this.player, c = this.character();
    // limites de l'arène
    const dx = p.pos.x - this.center.x, dz = p.pos.z - this.center.z, r = Math.hypot(dx, dz); if (r > this.radius) { p.pos.x = this.center.x + dx / r * this.radius; p.pos.z = this.center.z + dz / r * this.radius; c.root.position.copy(p.pos); }
    if (this.waveFx.visible) { this.waveT -= dt; const k = 1 - Math.max(0, this.waveT) / 0.6; this.waveFx.scale.setScalar(0.5 + k * 4); this.waveFx.material.opacity = 0.9 * (1 - k); if (this.waveT <= 0) this.waveFx.visible = false; }
    for (const e of this.enemies) this.foe(e, dt);
    if (this.state !== 'fight') return this.refresh();
    this.stats.time += dt; if (this.auto) this.stats.usedAuto = true;
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.busy = Math.max(0, this.busy - dt); this.iframe = Math.max(0, this.iframe - dt); this.parryT = Math.max(0, this.parryT - dt); this.stun = Math.max(0, this.stun - dt); this.roll = Math.max(0, (this.roll || 0) - dt);
    if (this.shots) for (const s of this.shots) if (s.t > 0) { s.t -= dt * 7; s.m.position.lerpVectors(s.a, s.b, 1 - Math.max(0, s.t)); if (s.t <= 0) s.m.visible = false; }
    this.comboT = Math.max(0, this.comboT - dt); if (this.comboT <= 0) this.combo = 0;
    this.en = Math.min(this.maxEn, this.en + 14 * dt);
    if (this.semi && !this.auto) this.semiAct();
    // coups du joueur : ils portent à la fin de l'élan, sur la cible à portée et de face
    for (const h of this.pending) { h.t -= dt; if (h.t > 0) continue; h.done = true; const t = this.pick();
      if (!t || t.pos.distanceTo(p.pos) > h.range + (t.reach ? t.reach - 1.45 : 0)) { if (h.light) this.combo = 0; continue; }
      p.yaw = yawTo(p.pos, t.pos); if (this.far && this.cls.bolt) this.shoot(p.pos, t.pos, this.cls.bolt);
      if (h.light) { this.combo = h.fin ? 0 : this.combo + 1; this.comboT = 0.95; this.maxCombo = Math.max(this.maxCombo, h.fin ? 3 : this.combo); }
      this.hurt(t, h.dmg, h.heavy || h.fin); this.audio?.bump?.(); }
    this.pending = this.pending.filter((h) => !h.done);
    const t = this.pick(); this.mark.visible = !!t; if (t) this.mark.position.set(t.pos.x, 0.06, t.pos.z);
    if (!this.living.length && this.enemies.every((e) => e.dead >= 0.6)) this.finish(true);
    else if (this.hp <= 0) this.finish(false);
    this.refresh();
  }
  foe(e, dt) {
    const p = this.player, c = e.c;
    if (e.hp <= 0) { e.dead = Math.min(1, e.dead + dt * 1.6); if (c.die) { c.die(e.dead); c.root.position.copy(e.pos); } else { c.root.rotation.x = -Math.PI / 2 * Math.min(1, e.dead * 1.4); c.root.position.set(e.pos.x, 0.12 * Math.min(1, e.dead * 1.4), e.pos.z); } c.update(dt, { speed: 0, onGround: true, fight: true, noRest: true }); return; }
    let speed = 0; const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1e-3, live = this.state === 'fight';
    e.stun = Math.max(0, e.stun - dt);
    if (live && e.stun <= 0) {
      e.yaw += wrap(Math.atan2(-dx, -dz) - e.yaw) * Math.min(1, dt * 8);
      if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) this.strike(e, d); }
      else if (d > (e.reach || 1.45)) { speed = Math.min(3.1 * e.F.speed, (d - (e.reach || 1.45) + 0.25) * 3); e.pos.x += dx / d * speed * dt; e.pos.z += dz / d * speed * dt; }
      else { e.wait -= dt; if (e.wait <= 0) { e.heavy = !!e.F.heavy && this.rng() < 0.45; e.wind = e.heavy ? e.F.wind * 1.5 : e.F.wind; e.wait = e.F.wait[0] + this.rng() * e.F.wait[1];
        c.gesture?.(e.heavy || this.rng() < 0.5 ? 'Punch_Cross' : 'Punch_Jab'); if (e.heavy) this.float(e.pos, '⚠ Coup lourd', 'pain'); } }
    }
    for (const o of this.enemies) if (o !== e && o.hp > 0) { const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < 0.9 && od > 1e-3) { e.pos.x += ox / od * (0.9 - od) * 0.5; e.pos.z += oz / od * (0.9 - od) * 0.5; } }
    const ex = e.pos.x - this.center.x, ez = e.pos.z - this.center.z, er = Math.hypot(ex, ez); if (er > this.radius) { e.pos.x = this.center.x + ex / er * this.radius; e.pos.z = this.center.z + ez / er * this.radius; }
    this.field?.fix?.(e);                                          /* la région empêche l'ennemi de traverser le décor */
    e.cur += (speed - e.cur) * Math.min(1, dt * 8); c.root.position.copy(e.pos); c.root.rotation.y = e.yaw; c.update(dt, { speed: e.cur, onGround: true, fight: true });
  }
  /** Le coup d'un ennemi arrive : esquivé (invulnérabilité), paré (l'ennemi est déséquilibré) ou encaissé. */
  strike(e, d) {
    const p = this.player; this.field?.strike?.(e);              /* la région applique le coup aux partenaires à portée */
    if (d > (e.reach || 1.45) + 0.65) return;
    if (this.iframe > 0) { this.stats.dodges++; this.float(p.pos, 'Esquive', 'info'); return; }
    if (this.parryT > 0 && e.heavy) { this.float(p.pos, 'Imparable !', 'pain'); }
    else if (this.parryT > 0) { this.stats.parries++; this.float(p.pos, 'Parade !', 'info'); e.stun = 1.4; e.c.gesture?.('Hit_Chest'); this.en = Math.min(this.maxEn, this.en + 15); return; }
    if (this.parryT > 0 && !e.heavy) return;
    const v = Math.round(e.dmg * (e.heavy ? 1.8 : 1) * (0.85 + this.rng() * 0.3) * (this.field?.guard?.(e) ?? 1)); this.hp = Math.max(0, this.hp - v); this.stats.taken += v; this.combo = 0; this.stun = 0.25; this.pending = [];
    this.character().gesture?.('Hit_Chest'); this.float(p.pos, '-' + v, 'pain'); this.audio?.bump?.();
  }

  /** Grade : points de vie restants, rapidité, parades, enchaînement complet. En automatique, plafonné à Épique. */
  grade() {
    const s = this.stats, par = 25 + this.enemies.length * 20;
    const score = 45 * (this.hp / this.maxHp) + 25 * THREE.MathUtils.clamp(1.5 - s.time / par, 0, 1) + Math.min(15, (s.parries + s.dodges) * 5) + (this.maxCombo >= 3 ? 10 : 0) + (s.taken === 0 ? 10 : 0);
    let g = score >= 85 ? 3 : score >= 62 ? 2 : score >= 38 ? 1 : 0; if (s.usedAuto) g = Math.min(g, 2); return { g, score: Math.round(score) };
  }
  finish(win) {
    const d = this.data; this.state = win ? 'won' : 'lost'; this.pending = []; this.mark.visible = false; let text = '';
    if (this.field) { const { g } = this.grade(); this.keepHp = win ? this.hp : 0; this.last = { win, grade: g };
      this.$('cb-title').textContent = win ? 'Victoire' : 'Vaincu'; this.$('cb-grade').textContent = win ? 'Grade : ' + GRADES[g] + (this.stats.usedAuto ? ' (automatique : maximum Épique)' : '') : '';
      if (!win) { d.losses++; this.character().gesture?.('Hit_Chest'); }
      this.$('cb-reward').textContent = this.field.reward(win, g, this.stats); this.$('cb-end').hidden = false; this.onChange(); return; }
    if (win) {
      const { g } = this.grade(), k = [1, 1.25, 1.6, 2][g], xp = Math.round(30 * k * (1 + d.level * 0.15)), cr = Math.round(50 * k * (1 + d.level * 0.1));
      d.wins++; d.xp += xp; d.credits += cr; d.best = Math.max(d.best, g); text = `+${xp} XP · +${cr} crédits`;
      while (d.xp >= d.level * 100 && d.level < 5000) { d.xp -= d.level * 100; d.level++; text += ` · Niveau ${d.level} !`; }
      for (const it of GEAR) if (d.wins >= it.at && !d.gear.includes(it.id)) { d.gear.push(it.id); text += ` · Équipement : ${it.name} (${it.text})`; }
      this.$('cb-title').textContent = 'Victoire'; this.$('cb-grade').textContent = 'Grade : ' + GRADES[g] + (this.stats.usedAuto ? ' (automatique : maximum Épique)' : ''); this.last = { win: true, grade: g, xp, credits: cr };
    } else { d.losses++; d.xp += 5; text = '+5 XP d\'expérience. Rien n\'est perdu : retentez votre chance.'; this.$('cb-title').textContent = 'Défaite'; this.$('cb-grade').textContent = ''; this.last = { win: false };
      this.character().gesture?.('Hit_Chest'); }
    this.$('cb-reward').textContent = text; this.$('cb-end').hidden = false; this.onChange();
  }

  refresh() {
    if (!this.active) return; const t = this.target && this.target.hp > 0 ? this.target : this.living[0], d = this.data;
    this.$('cb-hp').style.width = Math.max(0, this.hp / this.maxHp * 100) + '%'; this.$('cb-en').style.width = Math.max(0, this.en / this.maxEn * 100) + '%';
    const info = `Niv. ${d.level} · ${Math.ceil(this.hp)} PV · ${d.credits} cr`; if (this._info !== info) this.$('cb-info').textContent = this._info = info;
    const fn = t ? t.name : ''; if (this._fn !== fn) this.$('cb-foe-name').textContent = this._fn = fn; this.$('cb-foe-hp').style.width = (t ? t.hp / t.max * 100 : 0) + '%';
    const cb = this.combo > 1 ? 'Combo x' + this.combo : ''; if (this._cb !== cb) this.$('cb-combo').textContent = this._cb = cb;
    this.$('cb-auto').classList.toggle('on', this.auto); this.$('cb-semi').classList.toggle('on', this.semi); const sp = 'x' + this.speed; if (this._sp !== sp) this.$('cb-speed').textContent = this._sp = sp;
    for (const a in this.btn) { const b = this.btn[a], k = CD[a] ? (this.cd[a] || 0) / CD[a] : 0; b.lastElementChild.style.height = Math.round(k * 100) + '%'; b.classList.toggle('off', this.en < (COST[a] || 0)); }
  }
}
