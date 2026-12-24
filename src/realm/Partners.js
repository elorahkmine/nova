import * as THREE from 'three';
import { makeCharacter, HumanAssets } from '../character/Human.js';
import { randomLook } from '../character/Wardrobe.js';
import { buildWeapon } from '../character/Gear.js';

// NOVA EHK — partenaires du héros : exclusivement des femmes adultes. Chacune a sa classe, son rôle en combat, sa progression (niveau, étoiles).
// L'équipe compte le héros et jusqu'à quatre partenaires. Recrutement : rencontre, quête, ou invocation (tickets gagnés en jeu, garantie légendaire).
export const TEAM_MAX = 4, LEVEL_MAX = 5000, PITY = 20, TICKET_PRICE = 150, STARS_MAX = 5;
export const RAR_NAME = ['', 'Rare', 'Épique', 'Légendaire'], RAR_COLOR = ['', '#4aa8ff', '#b56bff', '#ffb020'], RAR_K = [1, 1, 1.12, 1.3];
export const ROLES = {
  mage: { name: 'Mage', far: [4.5, 8], cd: 1.7, dmg: 9, heal: 0.25, healCd: 12, hp: 70, bolt: 0xd0a8ff, weapon: 'baton', text: 'Trait d\'arcane à distance. Soigne le héros de 25 % quand il passe sous la moitié de sa vie.' },
  archere: { name: 'Archère', far: [6, 10], cd: 1.1, dmg: 7, hp: 75, bolt: 0xe8d8a0, weapon: 'arc', text: 'Flèches rapides à longue portée. Reste loin de la mêlée.' },
  pretresse: { name: 'Prêtresse', far: [5, 8], cd: 2.4, dmg: 5, heal: 0.3, healCd: 7, hp: 65, bolt: 0xfff0a0, weapon: 'baton', text: 'Soigne le héros de 30 % toutes les 7 secondes dès qu\'il est blessé. Attaque faible.' },
  gardienne: { name: 'Gardienne', cd: 1.3, dmg: 8, hp: 140, guard: 0.75, weapon: 'masse', text: 'Combat au contact et protège : tant qu\'elle est debout près de l\'ennemi, le héros subit 25 % de dégâts en moins.' },
  lame: { name: 'Lame', cd: 0.7, dmg: 7, hp: 80, weapon: 'dagues', text: 'Combat au contact, frappe très vite.' },
};
export const ROSTER = [
  { id: 'lyra', name: 'Lyra', title: 'Mage errante', role: 'mage', rar: 1, how: 'talk', seed: 4321, outfit: ['female_elegant01', '#6a4ab8'], shoes: ['flats', '#30264a'], hair: '#cdb8ff', spot: [-3.6, 3.0, -2.2], story: 'Élève d\'une académie disparue, elle suit la trace des machines-mages d\'Aethel.', join: 'Une épée seule ne suffira pas contre ce qui s\'éveille. Je viens avec vous.' },
  { id: 'serena', name: 'Séréna', title: 'Gardienne du val', role: 'gardienne', rar: 1, how: 'quest', seed: 977, outfit: ['female_sport01', '#8a8e9a'], shoes: ['boots_heroine', '#3a3c44'], hair: '#7a3a20', spot: [-3.0, -6.5, 0.4], story: 'Dernière garde du hameau d\'Aurore. Elle ne suit que ceux qui ont fait leurs preuves.', join: 'Vous avez défendu nos récoltes. Mon bouclier est à vous.', wait: 'Aidez d\'abord la doyenne : chassez les gelées de la prairie. Ensuite, nous parlerons.' },
  { id: 'kaelia', name: 'Kaelia', title: 'Archère des lisières', role: 'archere', rar: 1, how: 'invoc', seed: 311, outfit: ['female_casual02', '#3a5a34'], shoes: ['boots_ankle_f', '#4a3a26'], hair: '#d8b878', story: 'Chasseuse du Bois sombre, elle n\'a jamais manqué une cible à cent pas.' },
  { id: 'mirelle', name: 'Mirelle', title: 'Prêtresse de l\'aube', role: 'pretresse', rar: 2, how: 'invoc', seed: 523, outfit: ['female_elegant01', '#e8e0c8'], shoes: ['flats', '#d8c890'], hair: '#e8e8f0', story: 'Elle porte la dernière flamme du temple d\'Élyndor et refuse de la laisser s\'éteindre.' },
  { id: 'nyx', name: 'Nyx', title: 'Lame d\'ombre', role: 'lame', rar: 2, how: 'invoc', seed: 811, outfit: ['female_sport01', '#1c1c24'], shoes: ['boots_overknee', '#101014'], hair: '#141018', story: 'Ancienne exécutrice d\'une guilde dissoute. Elle choisit désormais ses contrats.' },
  { id: 'aurelia', name: 'Aurélia', title: 'Chevalière céleste', role: 'gardienne', rar: 3, how: 'invoc', seed: 1337, outfit: ['female_sport01', '#d8c890'], shoes: ['boots_heroine', '#b08a3a'], hair: '#f0e0a0', story: 'Descendue des îles célestes, elle a juré de tenir le sceau du Nord.' },
  { id: 'vesper', name: 'Vesper', title: 'Sorcière du vide', role: 'mage', rar: 3, how: 'invoc', seed: 2029, outfit: ['female_elegant01', '#2a1440'], shoes: ['pumps_low', '#1c0f38'], hair: '#8a6ad8', story: 'Elle a regardé dans la tour noire et en est revenue. Personne ne sait à quel prix.' },
];
export const partnerDef = (id) => ROSTER.find((r) => r.id === id);
const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const SLOTS = [[0.9, 1.5], [-0.9, 1.5], [1.7, 2.7], [-1.7, 2.7]];

export class Party {
  constructor(realm) {
    this.r = realm; this.live = {}; this.rng = Math.random; this.data = { own: {}, team: [], tickets: 1, pity: 0, pulls: 0 };
    this.boltGeo = new THREE.SphereGeometry(0.16, 10, 8); this.boltMats = {}; this.tune = { pos: [0, 0.08, 0.03], rot: [0, 0, 0] }; this.healT = 0;
    const ring = this.healFx = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: 0x7affb0, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; realm.scene.add(ring);
    // celles que l'on rencontre au hameau y attendent, visibles, tant qu'elles ne sont pas dans l'équipe
    for (const d of ROSTER) if (d.spot) { const L = this.make(d), [x, z, yaw] = d.spot; L.pos.set(realm.C.x + x, 0, realm.C.z + z); L.yaw = yaw; L.home = L.pos.clone(); L.homeYaw = yaw; L.c.root.position.copy(L.pos); L.c.root.rotation.y = yaw;
      L.col = realm.solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1.8);
      realm.world.interactables.push({ type: 'realm', kind: 'partner', who: d.id, pos: new THREE.Vector3(realm.C.x + x - Math.sin(yaw) * 0.9, 0.2, realm.C.z + z - Math.cos(yaw) * 0.9), radius: 2.3, label: `${d.name} · ${d.title.toLowerCase()}`, available: () => !this.data.own[d.id] }); }
  }
  make(d) {
    if (this.live[d.id]) return this.live[d.id]; const R = this.r, role = ROLES[d.role];
    const look = HumanAssets.ready ? randomLook(lcg(d.seed), 'f') : undefined; if (look) { look.outfit = { id: d.outfit[0], color: d.outfit[1] }; look.footwear = { id: d.shoes[0], color: d.shoes[1] }; look.hairColor = d.hair; look.height = Math.max(look.height, 0.98); }
    const c = makeCharacter(R.scene, look, { shadows: R.shadows, detail: false }), w = buildWeapon(role.weapon); if (R.shadows) w.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return (this.live[d.id] = { d, role, c, w, pos: new THREE.Vector3(), yaw: 0, cur: 0, hp: role.hp, max: role.hp, cd: 1.2, healCd: 0, ko: 0, bolts: [], heals: 0, shots: 0 });
  }
  // ---------- données ----------
  load(p, legacyLyra, heroLevel) {
    const D = this.data, n = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.floor(+v))) : def);
    if (p && typeof p === 'object') { D.tickets = n(p.tickets, 0, 9999, 1); D.pity = n(p.pity, 0, PITY, 0); D.pulls = n(p.pulls, 0, 1e6, 0);
      if (p.own && typeof p.own === 'object') for (const d of ROSTER) { const o = p.own[d.id]; if (o && typeof o === 'object') D.own[d.id] = { lvl: n(o.lvl, 1, LEVEL_MAX, 1), xp: n(o.xp, 0, 1e9, 0), stars: n(o.stars, 0, STARS_MAX, 0) }; }
      if (Array.isArray(p.team)) D.team = [...new Set(p.team)].filter((id) => D.own[id]).slice(0, TEAM_MAX); }
    if (legacyLyra && !D.own.lyra) { D.own.lyra = { lvl: Math.max(1, heroLevel || 1), xp: 0, stars: 0 }; if (!D.team.includes('lyra') && D.team.length < TEAM_MAX) D.team.push('lyra'); }      /* sauvegardes 0.12 et 0.13 */
    for (const id in D.own) this.place(id, true);
  }
  has(id) { return !!this.data.own[id]; }
  get active() { return this.data.team.map((id) => this.live[id]).filter(Boolean); }
  statK(id) { const o = this.data.own[id], d = partnerDef(id); return RAR_K[d.rar] * (1 + 0.1 * (o?.stars || 0)); }
  maxHp(id) { const o = this.data.own[id], d = partnerDef(id); return Math.round((ROLES[d.role].hp + (o?.lvl || 1) * 10) * this.statK(id)); }
  /** Met la partenaire à sa place : dans l'équipe (près du héros), ou hors du monde si elle est en réserve. */
  place(id, snap) {
    const d = partnerDef(id), inTeam = this.data.team.includes(id); if (!inTeam && !this.live[id]) return; const L = this.make(d), p = this.r.player;
    if (L.col) L.col.off = true; L.c.root.visible = inTeam; L.max = this.maxHp(id); L.hp = Math.min(L.max, snap ? L.max : L.hp || L.max); L.ko = 0; L.c.root.rotation.x = 0;
    if (inTeam && snap) { const i = this.data.team.indexOf(id), [s, b] = SLOTS[i] || SLOTS[0]; L.pos.set(p.pos.x + Math.sin(p.yaw) * b + Math.cos(p.yaw) * s, 0, p.pos.z + Math.cos(p.yaw) * b - Math.sin(p.yaw) * s); if (this.r.inside) this.r.push(L.pos, 0.35); }
    if (!inTeam) { for (const b of L.bolts) this.r.scene.remove(b.m); L.bolts = []; L.w.removeFromParent(); }
  }
  recruit(id, quiet) {
    const d = partnerDef(id), D = this.data; if (!d || D.own[id]) return false;
    D.own[id] = { lvl: Math.max(1, Math.min(LEVEL_MAX, this.r.combat.data.level)), xp: 0, stars: 0 }; if (D.team.length < TEAM_MAX) D.team.push(id);
    const L = this.make(d); if (d.spot && L.home) { L.pos.copy(L.home); L.c.root.visible = true; } this.place(id, !d.spot); if (id === 'lyra') this.r.data.lyra = true;
    if (!quiet) { L.c.gesture?.('Idle_Talking_Loop'); this.r.hint(`${d.name} : « ${d.join || 'Je vous suivrai.'} » — ${d.name}, ${ROLES[d.role].name.toLowerCase()}, rejoint ${D.team.includes(id) ? 'votre équipe' : 'votre réserve (équipe complète)'}.`, 8000); }
    this.r.refresh(); return true;
  }
  /** Parler à une partenaire du hameau : elle rejoint l'équipe si sa condition est remplie. */
  talk(id) {
    const d = partnerDef(id), L = this.live[id]; if (!d || this.data.own[id]) return;
    if (d.how === 'quest' && this.r.data.quest.i < 1) { L?.c.gesture?.('Idle_Talking_Loop'); return this.r.hint(`${d.name} : « ${d.wait} »`, 7000); }
    this.recruit(id, false); this.r.onChange();
  }
  toggle(id) {
    const D = this.data, i = D.team.indexOf(id); if (!D.own[id]) return 'Cette partenaire n\'est pas encore recrutée.'; if (this.r.combat.active) return 'Impossible pendant un combat.';
    if (i >= 0) D.team.splice(i, 1); else if (D.team.length >= TEAM_MAX) return `L'équipe est complète (${TEAM_MAX} partenaires).`; else D.team.push(id);
    this.place(id, true); for (const t of D.team) this.place(t, false); this.r.refresh(); this.r.onChange(); return '';
  }
  // ---------- invocation : tickets gagnés en jeu, garantie légendaire ----------
  addTickets(n) { this.data.tickets = Math.min(9999, this.data.tickets + n); }
  buyTicket() { const c = this.r.combat.data; if (c.credits < TICKET_PRICE) return `Il faut ${TICKET_PRICE} crédits.`; c.credits -= TICKET_PRICE; this.addTickets(1); this.r.onChange(); return `Ticket acheté (−${TICKET_PRICE} crédits).`; }
  summon() {
    const D = this.data; if (D.tickets < 1) return { text: 'Aucun ticket d\'invocation. Les quêtes, les boss et les niveaux en donnent.' };
    D.tickets--; D.pulls++; D.pity++; const r = this.rng(), rar = D.pity >= PITY || r < 0.05 ? 3 : r < 0.3 ? 2 : 1; if (rar === 3) D.pity = 0;
    const pool = ROSTER.filter((d) => d.how === 'invoc' && d.rar === rar), d = pool[Math.floor(this.rng() * pool.length)], o = D.own[d.id]; let text;
    if (!o) { this.recruit(d.id, true); text = `${RAR_NAME[rar]} — ${d.name}, ${d.title.toLowerCase()}, répond à l'appel${D.team.includes(d.id) ? ' et rejoint l\'équipe' : ' (en réserve)'}.`; }
    else if (o.stars < STARS_MAX) { o.stars++; this.place(d.id, false); text = `${RAR_NAME[rar]} — ${d.name} (déjà recrutée) gagne une étoile : ${o.stars}/${STARS_MAX}, +10 % de statistiques.`; }
    else { this.r.combat.data.credits += 100; text = `${RAR_NAME[rar]} — ${d.name} est déjà au maximum d'étoiles : +100 crédits.`; }
    this.r.refresh(); this.r.onChange(); return { text, id: d.id, rar };
  }
  // ---------- combat ----------
  /** Un ennemi frappe : chaque partenaire à portée encaisse (le coup lourd balaie large). À terre, elle se relève à la fin du combat. */
  hit(e) {
    for (const L of this.active) { if (L.hp <= 0) continue; const d = Math.hypot(e.pos.x - L.pos.x, e.pos.z - L.pos.z); if (d > (e.reach || 1.45) + (e.heavy ? 2.6 : 0.65)) continue;
      const v = Math.round(e.dmg * (e.heavy ? 1.5 : 0.9) * (L.role.guard ? 0.6 : 1)); L.hp = Math.max(0, L.hp - v); this.r.combat.float(L.pos, '-' + v, 'pain'); L.c.gesture?.('Hit_Chest');
      if (L.hp <= 0) { L.ko = 1; this.r.hint(`${L.d.name} est à terre. Elle se relèvera à la fin du combat.`, 4000); } }
  }
  /** Protection des gardiennes : part des dégâts que le héros subit réellement. */
  guard(e) { let k = 1; for (const L of this.active) if (L.role.guard && L.hp > 0 && Math.hypot(e.pos.x - L.pos.x, e.pos.z - L.pos.z) < 4) k = Math.min(k, L.d.rar === 3 ? L.role.guard - 0.1 : L.role.guard); return k; }
  endFight() { for (const L of this.active) { L.ko = 0; L.c.root.rotation.x = 0; L.hp = Math.max(L.hp, L.max * 0.3); for (const b of L.bolts) this.r.scene.remove(b.m); L.bolts = []; } }
  /** Expérience d'une victoire : chaque partenaire de l'équipe progresse à son rythme. */
  gainXp(v) { let up = ''; for (const id of this.data.team) { const o = this.data.own[id]; if (!o || o.lvl >= LEVEL_MAX) continue; o.xp += v; let n = 0; while (o.xp >= o.lvl * 100 && o.lvl < LEVEL_MAX) { o.xp -= o.lvl * 100; o.lvl++; n++; } if (o.lvl >= LEVEL_MAX) o.xp = 0; if (n) { up += ` · ${partnerDef(id).name} niv. ${o.lvl}`; const L = this.live[id]; if (L) L.max = this.maxHp(id); } } return up; }
  update(dt, t) {
    const R = this.r, p = R.player, c = R.combat, fight = c.active && c.field && c.state === 'fight'; if (c.active) dt *= c.speed;
    this.active.forEach((L, slot) => this.step(L, slot, dt, t, fight));
    if (this.healFx.visible) { this.healT -= dt; const k = 1 - Math.max(0, this.healT) / 0.7; this.healFx.position.set(p.pos.x, 0.1, p.pos.z); this.healFx.scale.setScalar(0.6 + k * 2.2); this.healFx.material.opacity = 0.9 * (1 - k); if (this.healT <= 0) this.healFx.visible = false; }
  }
  step(L, slot, dt, t, fight) {
    const R = this.r, p = R.player, c = R.combat, role = L.role, o = this.data.own[L.d.id], k = (1 + ((o?.lvl || 1) - 1) * 0.08) * 0.9 * this.statK(L.d.id);
    let speed = 0, gx = null, gz = null, face = null; const hb = L.c.bones?.hand_r; if (hb) R.hold(L.w, hb, this.tune); if (L.w.userData.orb) L.w.userData.orb.rotation.y = t * 2;
    if (L.ko) { L.c.root.rotation.x += (-Math.PI / 2 - L.c.root.rotation.x) * Math.min(1, dt * 6); }
    else if (fight) { const e = c.target && c.target.hp > 0 ? c.target : c.living[0];
      if (e) { const dx = e.pos.x - L.pos.x, dz = e.pos.z - L.pos.z, d = Math.hypot(dx, dz) || 1e-3, reach = (e.reach || 1.45) + 0.15; face = Math.atan2(-dx, -dz); L.cd -= dt;
        if (role.far) { if (d > role.far[1]) { gx = dx / d; gz = dz / d; speed = 4.2; } else if (d < role.far[0]) { gx = -dx / d; gz = -dz / d; speed = 3.4; }
          if (L.cd <= 0 && d < role.far[1] + 3) { L.cd = role.cd; L.shots++; L.c.gesture?.('Interact'); const mat = this.boltMats[role.bolt] || (this.boltMats[role.bolt] = new THREE.MeshBasicMaterial({ color: role.bolt })), m = new THREE.Mesh(this.boltGeo, mat); m.position.set(L.pos.x, 1.5, L.pos.z); R.scene.add(m); L.bolts.push({ m, e }); } }
        else { if (d > reach) { gx = dx / d; gz = dz / d; speed = Math.min(5, (d - reach + 0.3) * 4); } if (L.cd <= 0 && d < reach + 0.5) { L.cd = role.cd; L.shots++; L.c.gesture?.('Punch_Jab'); c.hurt(e, role.dmg, false, k); } } }
      if (role.heal) { L.healCd -= dt; if (c.hp > 0 && c.hp < c.maxHp * (role.healCd < 10 ? 0.8 : 0.5) && L.healCd <= 0) { const v = Math.round(c.maxHp * role.heal); c.hp = Math.min(c.maxHp, c.hp + v); L.healCd = role.healCd; L.heals++; c.float(p.pos, '+' + v + ' ' + L.d.name, 'heal'); L.c.gesture?.('Interact'); this.healT = 0.7; this.healFx.visible = true; } } }
    else { const [s, b] = SLOTS[slot] || SLOTS[0], bx = p.pos.x + Math.sin(p.yaw) * b + Math.cos(p.yaw) * s, bz = p.pos.z + Math.cos(p.yaw) * b - Math.sin(p.yaw) * s, dx = bx - L.pos.x, dz = bz - L.pos.z, d = Math.hypot(dx, dz);
      if (d > 30 || Math.abs(p.pos.y) > 3) { if (Math.abs(p.pos.y) < 3) { L.pos.set(bx, 0, bz); R.push(L.pos, 0.35); } } else if (d > 0.9) { gx = dx / d; gz = dz / d; speed = Math.min(6, d * 2.4); face = Math.atan2(-dx, -dz); }
      if (!c.active && L.hp < L.max) L.hp = Math.min(L.max, L.hp + L.max * 0.05 * dt); }
    if (gx !== null) { const n = Math.max(1, Math.ceil(speed * dt / 0.2)); for (let i = 0; i < n; i++) { L.pos.x += gx * speed * dt / n; L.pos.z += gz * speed * dt / n; R.push(L.pos, 0.35); } }
    const px = L.pos.x - p.pos.x, pz = L.pos.z - p.pos.z, pd = Math.hypot(px, pz); if (pd < 0.7 && pd > 1e-3) { L.pos.x += px / pd * (0.7 - pd); L.pos.z += pz / pd * (0.7 - pd); }
    for (const O of this.active) { if (O === L) continue; const ox = L.pos.x - O.pos.x, oz = L.pos.z - O.pos.z, od = Math.hypot(ox, oz); if (od < 0.6 && od > 1e-3) { L.pos.x += ox / od * (0.6 - od) * 0.5; L.pos.z += oz / od * (0.6 - od) * 0.5; } }
    if (face !== null) { let da = face - L.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); L.yaw += da * Math.min(1, dt * 10); }
    L.cur += ((gx !== null ? speed : 0) - L.cur) * Math.min(1, dt * 8); L.c.root.position.copy(L.pos); L.c.root.rotation.y = L.yaw; L.c.update(dt, { speed: L.cur, onGround: true, fight });
    for (const b of L.bolts) { const e = b.e; if (!c.active || e.hp <= 0) { b.done = true; continue; } V2.set(e.pos.x, (e.type === 'golem' ? 2 : 0.8), e.pos.z).sub(b.m.position); const d = V2.length(), st = 18 * dt;
      if (d <= st + 0.3) { b.done = true; c.hurt(e, role.dmg, false, k); } else { b.m.position.addScaledVector(V2, st / d); b.m.scale.setScalar(0.8 + 0.3 * Math.sin(t * 30)); } }
    if (L.bolts.some((b) => b.done)) { for (const b of L.bolts) if (b.done) R.scene.remove(b.m); L.bolts = L.bolts.filter((b) => !b.done); }
  }
  /** Celles qui attendent au hameau restent animées. */
  idle(dt) { for (const id in this.live) { const L = this.live[id]; if (!this.data.own[id] && L.home) L.c.update(dt, { speed: 0, onGround: true }); } }
}
