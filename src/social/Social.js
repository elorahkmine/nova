import * as THREE from 'three';

// Relations et interactions entre personnages adultes. Tout est consenti : chaque geste peut être accepté ou refusé par l'autre personnage,
// et un refus n'a aucune conséquence durable. Les gestes restent tendres et pudiques (salut, discussion, câlin, baiser).
// Une interaction = une « scène » courte : les deux personnages se placent, prennent la pose (mains résolues sur le corps de l'autre), puis reprennent leur vie.
export const STAGES = ['Inconnu', 'Connaissance', 'Attirance', 'Partenaire'];
const NAMES = { f: ['Mira', 'Jade', 'Nyx', 'Lena', 'Sora', 'Iris', 'Kali', 'Vega', 'Rhea', 'Ayla', 'Zoé', 'Nova', 'Esmé', 'Tara', 'Lyra', 'Inès'],
  m: ['Kai', 'Dax', 'Ren', 'Milo', 'Axel', 'Noé', 'Jin', 'Orion', 'Zed', 'Tom', 'Eliott', 'Sacha', 'Nils', 'Yuri', 'Malo', 'Evan'] };
const SCENES = { greet: 2, talk: 3.6, flirt: 3, hug: 4.2, kiss: 2.2, kissLong: 7, hugBehind: 4.8, carKiss: 3.2, carHug: 3.6, carTalk: 3, refuse: 1.8, dance: 8, gift: 2.4 };
// Mise en place de chaque geste à pied : distance de départ entre les racines, et réglage continu sur une mesure réelle des corps
// (m : os mesurés, gap : écart horizontal visé entre ces os). Ainsi les corps se touchent sans se traverser, quelles que soient tailles et morphologies.
const PLACE = { dance: { d: 0.85 }, gift: { d: 0.62 }, greet: { d: 1.1 }, talk: { d: 0.95 }, flirt: { d: 0.7 }, refuse: { d: 0.9 },
  hug: { d: 0.36, m: 'spine_03', gap: 0.3 }, kiss: { d: 0.42, m: 'head', gap: 0.19 }, kissLong: { d: 0.4, m: 'head', gap: 0.165 }, hugBehind: { d: 0.3, m: 'spine_03', gap: 0.2, behind: true } };
const FADE = 0.5;
const AXX = new THREE.Vector3(1, 0, 0), AXY = new THREE.Vector3(0, 1, 0), AXZ = new THREE.Vector3(0, 0, 1);
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), F = new THREE.Vector3(), S = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Quaternion();
const faceYaw = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const ease = (k) => k * k * (3 - 2 * k);
/** Axes du personnage dans le monde : F = devant lui, S = son côté gauche. */
const axes = (c) => { c.model.getWorldQuaternion(Q); F.set(0, 0, 1).applyQuaternion(Q); S.set(1, 0, 0).applyQuaternion(Q); };

export class Social {
  constructor({ npcs, player, character, hint, onChange }) {
    this.npcs = npcs; this.player = player; this.character = character; this.hint = hint; this.onChange = onChange || (() => {});
    this.data = { rel: {}, partner: null }; this.still = true; this.target = null; this.scene = null; this.rng = Math.random; this.cool = 0;
    npcs.label = (n) => this.label(n);
    npcs.npcs.forEach((n, i) => { n.id = i; n.sex = n.c.sex || (i % 2 ? 'f' : 'm'); n.name = NAMES[n.sex === 'f' ? 'f' : 'm'][(i * 7 + 3) % 16]; });
    const box = this.box = document.createElement('div'); box.id = 'social'; box.hidden = true; document.getElementById('hud').appendChild(box);
    box.addEventListener('pointerdown', (e) => { e.stopPropagation(); const b = e.target.closest('button'); if (b) { e.preventDefault(); this.act(b.dataset.id); } });
  }

  load(d) { if (d && typeof d === 'object' && d.rel && typeof d.rel === 'object') { this.data = { rel: {}, partner: Number.isInteger(d.partner) ? d.partner : null };
    for (const k in d.rel) { const r = d.rel[k]; if (r && Number.isFinite(r.a)) this.data.rel[k] = { a: Math.max(0, Math.min(100, r.a)), s: Math.max(0, Math.min(3, r.s | 0)), met: !!r.met }; } } }
  rel(n) { return this.data.rel[n.id] || (this.data.rel[n.id] = { a: 0, s: 0, met: false }); }
  get busy() { return !!this.scene; }
  /** Personnage qui accompagne le joueur (ou null). */
  get companion() { return this.npcs.npcs.find((n) => n.follow) || null; }
  label(n) { const r = this.rel(n); return r.met ? 'Parler à ' + n.name : 'Aborder'; }

  /** Gestes proposés selon la relation et la situation (à pied ou dans une voiture à l'arrêt). */
  options(n, car = false) {
    const r = this.rel(n), o = [];
    if (car) { o.push(['carTalk', 'Discuter']); if (r.s >= 2) o.push(['carKiss', 'Embrasser'], ['carHug', 'Câlin']); return o; }
    o.push(['greet', r.met ? 'Saluer' : 'Se présenter']);
    if (r.met) o.push(['talk', 'Discuter'], ['flirt', 'Flirter'], ['gift', 'Offrir un verre · 20 cr']);
    if (r.s >= 1 && r.a >= 20) o.push(['dance', 'Danser ensemble']);
    if (r.a >= 25) o.push(['follow', n.follow ? 'Rester ici' : 'Viens avec moi']);
    if (r.s >= 2) o.push(['hug', 'Câlin'], ['kiss', 'Embrasser']);
    if (r.s === 2 && r.a >= 70) o.push(['propose', 'Sortir ensemble']);
    if (r.s >= 3) o.push(['kissLong', 'Baiser romantique'], ['hugBehind', 'Câlin par derrière']);
    return o;
  }

  open(n, car = false) {
    if (this.scene) return; this.target = n; this.car = car; if (!car) n.engaged = true; this.draw();
  }
  close() { if (this.target && !this.scene) this.target.engaged = false; this.target = null; this.box.hidden = true; }
  draw() {
    const n = this.target; if (!n) { this.box.hidden = true; return; }
    const r = this.rel(n), esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    this.box.innerHTML = `<div class="so-head"><b>${r.met ? esc(n.name) : 'Inconnu·e'}</b><span>${STAGES[r.s]}</span><i><em style="width:${Math.round(r.a)}%"></em></i></div><div class="so-row">`
      + this.options(n, this.car).map(([id, l]) => `<button data-id="${id}">${esc(l)}</button>`).join('') + '<button data-id="close" class="so-x">Fermer</button></div>';
    this.box.hidden = false;
  }

  gain(n, v) { const r = this.rel(n); r.a = Math.max(0, Math.min(100, r.a + v)); if (r.s < 3) r.s = r.a >= 40 ? 2 : r.a >= 10 ? 1 : 0; this.onChange(); }
  say(t) { this.hint(t, 3200); }

  /** Lance un geste. Renvoie true s'il a été accepté. */
  act(id) {
    const n = this.target; if (!n || this.scene) return false;
    if (id === 'close') { this.close(); return false; }
    if (!this.options(n, this.car).some(([k]) => k === id)) return false;
    if (this.car && !this.still) { this.say('Arrêtez d\'abord la voiture.'); return false; }          /* jamais de geste tendre en roulant */
    const r = this.rel(n), ok = (chance) => this.rng() < chance;
    let accepted = true, text = '';
    switch (id) {
      case 'greet': text = r.met ? `${n.name} vous salue.` : `« Moi, c'est ${n.name}. »`; this.gain(n, r.met ? 2 : 8); r.met = true; break;
      case 'talk': case 'carTalk': text = `Vous discutez avec ${n.name}.`; this.gain(n, 9); break;
      case 'flirt': accepted = ok(0.45 + r.a / 150); text = accepted ? `${n.name} sourit, visiblement sous le charme.` : `${n.name} sourit poliment et change de sujet.`; this.gain(n, accepted ? 12 : -1); break;
      case 'follow': if (n.follow) { n.follow = false; text = `${n.name} reste ici.`; } else { accepted = ok(0.6 + r.a / 200); if (accepted) { for (const o of this.npcs.npcs) o.follow = false; n.follow = true; } text = accepted ? `${n.name} vous accompagne.` : `${n.name} préfère rester ici pour l'instant.`; }
        this.say(text); this.onChange(); this.close(); return accepted;
      case 'hug': case 'carHug': accepted = r.s >= 3 || ok(0.65 + (r.a - 40) / 100); text = accepted ? `Vous serrez ${n.name} dans vos bras.` : `${n.name} préfère garder un peu de distance.`; if (accepted) this.gain(n, 5); break;
      case 'kiss': case 'carKiss': accepted = r.s >= 3 || ok(0.5 + (r.a - 40) / 80); text = accepted ? `Vous embrassez ${n.name}.` : `${n.name} détourne doucement la tête : pas maintenant.`; if (accepted) this.gain(n, 6); break;
      case 'propose': accepted = ok(0.55 + (r.a - 70) / 60); if (accepted) { r.s = 3; this.data.partner = n.id; r.a = Math.max(r.a, 80); this.onChange(); } text = accepted ? `${n.name} accepte : vous êtes ensemble.` : `${n.name} a besoin d'un peu de temps.`; break;
      case 'gift': if (this.wallet && !this.wallet.pay(20)) return false; text = `${n.name} accepte le verre avec un sourire.`; this.gain(n, 10); break;
      case 'dance': accepted = r.s >= 2 || ok(0.55 + r.a / 120); text = accepted ? `${n.name} se met à danser avec vous.` : `${n.name} n'a pas envie de danser maintenant.`; if (accepted) this.gain(n, 7); break;
      case 'kissLong': text = `Un long baiser avec ${n.name}.`; this.gain(n, 4); break;
      case 'hugBehind': text = `Vous enlacez ${n.name}.`; this.gain(n, 4); break;
      default: return false;
    }
    this.say(text);
    const kind = accepted ? (id === 'propose' ? 'kiss' : id) : 'refuse';
    this.start(kind, n);
    return accepted;
  }

  start(kind, n) {
    if (!this.character().reach || !n.c.reach) return;                /* modèle de secours : pas de squelette à poser */
    const p = this.player, car = /^car/.test(kind) || (kind === 'refuse' && this.car);
    this.scene = { kind, n, t: 0, dur: SCENES[kind] || 1.8, car, from: p.pos.clone(), fromYaw: p.yaw, d: (PLACE[kind] || PLACE.talk).d, nYaw0: n.yaw, state: 'enter', relT: 0 };
    this.box.hidden = true; n.engaged = !car; n.scripted = !car;
  }
  /** Interrompt la scène en cours (le joueur bouge, la voiture démarre…). */
  cancel() { const sc = this.scene; if (sc && sc.state !== 'release') { sc.state = 'release'; sc.relT = sc.t; } }

  /** À appeler après la mise à jour du joueur et des habitants. `car` : véhicule occupé (ou null). */
  update(dt, car) {
    this.cool = Math.max(0, this.cool - dt);
    const p = this.player, c = this.character();
    if (this.target && !this.scene) {                                 // on s'éloigne : la conversation se termine d'elle-même
      const n = this.target; if (!this.car && Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z) > 3.6) this.close();
      if (this.car && !car) this.close();
    }
    const sc = this.scene; if (!sc) return;
    const n = sc.n, o = n.c; sc.t += dt;
    // états : approche (0 → 1) → tenue → séparation (1 → 0) → fin. Une seule scène à la fois ; aucune autre ne peut démarrer avant la fin.
    if (sc.state === 'enter' && sc.t >= FADE + 0.2) sc.state = 'hold';
    if (sc.state !== 'release' && sc.t >= sc.dur - FADE) { sc.state = 'release'; sc.relT = sc.t; }
    const k = sc.state === 'release' ? ease(Math.max(0, 1 - (sc.t - sc.relT) / FADE)) : ease(Math.min(1, sc.t / (FADE + 0.2)));
    if (!sc.car) {
      // placement : l'habitant ne bouge pas, le joueur vient à lui ; la distance se règle ensuite sur l'écart mesuré entre les corps
      const pl = PLACE[sc.kind] || PLACE.talk, behind = !!pl.behind;
      const dir = behind ? { x: Math.sin(sc.nYaw0), z: Math.cos(sc.nYaw0) } : (() => { const dx = sc.from.x - n.pos.x, dz = sc.from.z - n.pos.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; })();
      const want = pl.m ? sc.d : Math.min(pl.d, Math.hypot(sc.from.x - n.pos.x, sc.from.z - n.pos.z));
      const tx = n.pos.x + dir.x * want, tz = n.pos.z + dir.z * want, yawP = behind ? sc.nYaw0 : Math.atan2(dir.x, dir.z);
      n.yaw = behind ? sc.nYaw0 : n.yaw + wrap(Math.atan2(-dir.x, -dir.z) - n.yaw) * Math.min(1, dt * 8);
      const m = ease(Math.min(1, sc.t / 0.7)), out = sc.state === 'release' ? ease(Math.min(1, (sc.t - sc.relT) / FADE)) : 0;
      const bx = tx + (sc.from.x - tx) * out * (pl.m ? 0.35 : 0), bz = tz + (sc.from.z - tz) * out * (pl.m ? 0.35 : 0);      /* en se quittant, on recule d'un pas : pas de saut de position */
      p.pos.x = sc.from.x + (bx - sc.from.x) * m; p.pos.z = sc.from.z + (bz - sc.from.z) * m; p.yaw = sc.fromYaw + wrap(yawP - sc.fromYaw) * m; p.vel.set(0, 0, 0); p.speed = 0;
      const talkC = sc.kind === 'talk', talkO = sc.kind === 'talk' || sc.kind === 'greet' || sc.kind === 'refuse';
      c.root.position.copy(p.pos); c.root.rotation.y = p.yaw; c.update(dt, { speed: 0, onGround: true, talking: talkC, noRest: true, dance: sc.kind === 'dance' });
      o.root.position.copy(n.pos); o.root.rotation.y = n.yaw; o.update(dt, { speed: 0, onGround: true, talking: talkO, noRest: true, dance: sc.kind === 'dance' });
      c.root.updateMatrixWorld(true); o.root.updateMatrixWorld(true);
      const pose = this['pose_' + sc.kind]; if (pose) pose.call(this, c, o, k, sc);
      if (pl.m && sc.t > 0.72) {                                  /* une fois l'approche terminée seulement */                                       // réglage de la distance sur les corps réellement posés
        c.root.updateMatrixWorld(true); o.root.updateMatrixWorld(true); c.bonePos(pl.m, A); o.bonePos(pl.m, B);
        const gap = Math.hypot(A.x - B.x, A.z - B.z); sc.gap = gap; if (sc.state !== 'release') sc.d = THREE.MathUtils.clamp(sc.d + (pl.gap - gap) * Math.min(0.6, dt * 12), 0.16, 0.75);
      }
    } else if (car) {
      c.root.updateMatrixWorld(true); o.root.updateMatrixWorld(true);
      this.inCar(c, o, k, sc.kind); this.inCar(o, c, k, sc.kind);
    }
    if (sc.state === 'release' && sc.t - sc.relT >= FADE) { n.scripted = false; this.scene = null; if (this.target) { if (sc.car && !car) this.close(); else this.draw(); } else n.engaged = false; }
  }

  // --- une pose par geste : aucune n'est partagée entre deux boutons ---
  /** Saluer : l'habitant lève la main et l'agite ; le joueur répond d'un petit signe. */
  pose_greet(c, o, k, sc) { this.wave(o, k, sc.t, 1); this.wave(c, k * 0.8, sc.t + 0.4, 0.6); }
  wave(me, k, t, big) {
    axes(me); me.bonePos('upperarm_r', A); const w = Math.sin(t * 9) * 0.07 * big;
    me.reach('r', T.copy(A).addScaledVector(S, -0.16 - w).addScaledVector(F, 0.12).setY(A.y + 0.2 + 0.08 * big), k); me.turn('hand_r', AXZ, Math.sin(t * 9) * 0.35 * k); me.turn('head', AXZ, 0.08 * k);
  }
  /** Discuter : face à face, à distance de conversation ; mains qui accompagnent la parole chez l'un, écoute attentive (tête inclinée) chez l'autre. */
  pose_talk(c, o, k, sc) {
    const sp = Math.sin(sc.t * 1.3) > 0;                                     // la parole passe de l'un à l'autre
    this.gesture(sp ? c : o, k, sc.t); (sp ? o : c).turn('head', AXZ, 0.12 * k); (sp ? o : c).turn('head', AXX, 0.06 * k);
  }
  gesture(me, k, t) { axes(me); me.bonePos('spine_02', A); me.reach('l', T.copy(A).addScaledVector(F, 0.3).addScaledVector(S, 0.16 + Math.sin(t * 3) * 0.04).setY(A.y + 0.02 + Math.sin(t * 4.2) * 0.05), k * 0.8); }
  /** Flirter : le joueur se penche, main sur la hanche ; l'autre sourit de côté et passe la main dans ses cheveux. */
  pose_flirt(c, o, k, sc) {
    axes(c); c.bonePos('pelvis', A); c.reach('l', T.copy(A).addScaledVector(S, 0.2).addScaledVector(F, -0.02).setY(A.y + 0.08), k); c.turn('spine_02', AXX, 0.08 * k); c.turn('head', AXZ, -0.1 * k);
    axes(o); o.bonePos('head', A); o.reach('r', T.copy(A).addScaledVector(S, -0.11).addScaledVector(F, -0.02).setY(A.y + 0.04 + Math.sin(sc.t * 2) * 0.015), k);
    o.turn('spine_01', AXY, 0.18 * k); o.turn('head', AXZ, 0.16 * k); o.turn('head', AXY, -0.15 * k); o.turn('head', AXX, 0.08 * k);
  }
  /** Offrir : le joueur tend la main, l'autre vient la prendre au milieu. */
  pose_gift(c, o, k, sc) { c.bonePos('spine_02', A); o.bonePos('spine_02', B); T.addVectors(A, B).multiplyScalar(0.5); T.y -= 0.12; c.reach('r', T, k, 0.6); o.reach('r', T, k * Math.min(1, sc.t / 1.2), 0.6); }
  /** Danser ensemble : chacun suit l'animation de danse, face à face ; les têtes se cherchent. */
  pose_dance(c, o, k, sc) { c.turn('head', AXZ, Math.sin(sc.t * 2) * 0.1 * k); o.turn('head', AXZ, -Math.sin(sc.t * 2) * 0.1 * k); }
  /** Refus : l'autre recule légèrement la tête et la secoue, une main levée devant lui. */
  pose_refuse(c, o, k, sc) {
    axes(o); o.bonePos('spine_03', A); o.reach('r', T.copy(A).addScaledVector(F, 0.3).addScaledVector(S, -0.08).setY(A.y + 0.05), k * 0.8);
    o.turn('spine_02', AXX, -0.06 * k); o.turn('head', AXY, Math.sin(sc.t * 7) * 0.25 * k);
  }
  /** Câlin de face : poitrines au contact ; chacun passe un bras haut sur l'épaule et un bras bas autour de la taille (les bras ne se croisent pas), tête posée sur le côté, léger balancement. */
  pose_hug(c, o, k, sc) {
    const sway = Math.sin(sc.t * 1.6) * 0.04 * k;
    for (const [me, other] of [[c, o], [o, c]]) {
      axes(me); other.bonePos('spine_03', A); other.bonePos('spine_01', C);
      me.reach('l', T.copy(A).addScaledVector(F, 0.13).addScaledVector(S, 0.08).setY(A.y + 0.1), k, 0.75);
      axes(me); me.reach('r', T.copy(C).addScaledVector(F, 0.14).addScaledVector(S, -0.1).setY(C.y + 0.02), k, 0.75);
      me.turn('spine_01', AXY, sway); me.turn('spine_02', AXX, 0.1 * k); me.turn('spine_03', AXZ, 0.1 * k);      /* le buste s'efface d'un côté : les têtes se posent joue contre joue, sans se traverser */ me.turn('head', AXY, 0.55 * k); me.turn('head', AXZ, 0.15 * k); me.turn('head', AXX, 0.12 * k);
    }
  }
  /** Embrasser : baiser court et tendre. Mains sur les bras de l'autre, on se penche, les lèvres se touchent un instant, puis on revient. */
  pose_kiss(c, o, k, sc) {
    const peck = k * (sc.state === 'hold' ? Math.min(1, 0.6 + 0.4 * Math.sin(Math.min(1, (sc.t - FADE) / 0.9) * Math.PI)) : 0.6);
    for (const [me, other, lead] of [[c, o, true], [o, c, false]]) {
      axes(me); other.bonePos(lead ? 'upperarm_r' : 'upperarm_l', A); me.reach('l', T.copy(A).addScaledVector(F, -0.02).setY(A.y - 0.12), k * 0.9, 0.7);
      axes(me); other.bonePos(lead ? 'upperarm_l' : 'upperarm_r', A); me.reach('r', T.copy(A).addScaledVector(F, -0.02).setY(A.y - 0.12), k * 0.9, 0.7);
      this.lean(me, other, peck, 0.1, lead ? 0.12 : -0.08);
    }
  }
  /** Baiser romantique : plus long et plus enveloppant. Celui qui embrasse tient la nuque et le bas du dos, l'autre passe les bras autour de son cou ; têtes très inclinées, lent balancement. */
  pose_kissLong(c, o, k, sc) {
    const sw = Math.sin(sc.t * 0.9) * 0.06 * k;
    axes(c); o.bonePos('neck_01', A); c.reach('r', T.copy(A).addScaledVector(F, 0.07).addScaledVector(S, -0.05).setY(A.y + 0.03), k, 0.75);
    axes(c); o.bonePos('spine_01', A); c.reach('l', T.copy(A).addScaledVector(F, 0.12).addScaledVector(S, 0.05).setY(A.y - 0.02), k, 0.75);
    axes(o); c.bonePos('neck_01', A); o.reach('l', T.copy(A).addScaledVector(F, 0.1).addScaledVector(S, 0.06).setY(A.y), k, 0.75); axes(o); o.reach('r', T.copy(A).addScaledVector(F, 0.1).addScaledVector(S, -0.06).setY(A.y - 0.02), k, 0.75);
    this.lean(c, o, k, 0.14, 0.36 + sw); this.lean(o, c, k, 0.05, -0.3 - sw);
    c.turn('spine_01', AXY, sw); o.turn('spine_01', AXY, -sw); o.turn('spine_03', AXX, -0.06 * k);      /* l'autre se cambre légèrement vers l'arrière */
  }
  /** Inclinaison du haut du corps et de la tête vers l'autre, nuque adaptée à la différence de taille ; tilt : inclinaison latérale de la tête (sens opposés pour les deux). */
  lean(me, other, k, bend, tilt) {
    me.bonePos('head', B); other.bonePos('head', C); const dh = C.y - B.y;
    me.turn('spine_02', AXX, bend * k); me.turn('neck_01', AXX, -Math.atan2(dh, 0.3) * 0.6 * k); me.turn('head', AXZ, tilt * k);
  }
  /** Câlin par derrière : les bras de celui qui enlace se croisent sur le ventre de l'autre, qui pose ses mains dessus et appuie sa tête en arrière. */
  pose_hugBehind(c, o, k, sc) {
    axes(o); o.bonePos('spine_01', A);
    c.reach('l', T.copy(A).addScaledVector(F, 0.15).addScaledVector(S, -0.05).setY(A.y + 0.03), k);
    axes(o); c.reach('r', T.copy(A).addScaledVector(F, 0.15).addScaledVector(S, 0.05).setY(A.y - 0.03), k);
    axes(o); o.reach('l', T.copy(A).addScaledVector(F, 0.18).addScaledVector(S, 0.03).setY(A.y), k);
    axes(o); o.reach('r', T.copy(A).addScaledVector(F, 0.18).addScaledVector(S, -0.03).setY(A.y), k);
    c.turn('spine_02', AXX, 0.08 * k); c.turn('head', AXY, 0.35 * k); c.turn('head', AXZ, 0.14 * k); o.turn('head', AXZ, -0.12 * k); o.turn('head', AXX, -0.1 * k);
    o.turn('spine_01', AXY, Math.sin(sc.t * 1.1) * 0.05 * k);
  }
  /** Dans une voiture à l'arrêt : chacun se penche vers l'autre par-dessus la console centrale, la main la plus proche posée sur son épaule. */
  inCar(me, other, k, kind) {
    axes(me); me.bonePos('pelvis', B); other.bonePos('pelvis', C); const side = Math.sign(C.sub(B).dot(S)) || 1;     /* +1 : l'autre est à ma gauche */
    if (kind === 'carTalk' || kind === 'refuse') { me.turn('head', AXY, side * 0.7 * k); return; }
    const lean = kind === 'carHug' ? 0.44 : 0.5;
    me.turn('spine_01', AXZ, -side * lean * k); me.turn('spine_03', AXY, side * 0.3 * k); me.turn('head', AXY, side * 0.75 * k); me.turn('head', AXZ, side * 0.12 * k);
    other.bonePos('spine_03', A); axes(me);
    me.reach(side > 0 ? 'l' : 'r', T.copy(A).addScaledVector(S, -side * 0.12).setY(A.y + 0.12), k);
    if (kind === 'carHug') { axes(me); me.reach(side > 0 ? 'r' : 'l', T.copy(A).addScaledVector(F, 0.14).setY(A.y - 0.04), k); }
  }
}
