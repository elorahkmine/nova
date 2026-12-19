import * as THREE from 'three';

// Relations et interactions entre personnages adultes. Tout est consenti : chaque geste peut être accepté ou refusé par l'autre personnage,
// et un refus n'a aucune conséquence durable. Les gestes restent tendres et pudiques (salut, discussion, câlin, baiser).
// Une interaction = une « scène » courte : les deux personnages se placent, prennent la pose (mains résolues sur le corps de l'autre), puis reprennent leur vie.
export const STAGES = ['Inconnu', 'Connaissance', 'Attirance', 'Partenaire'];
const NAMES = { f: ['Mira', 'Jade', 'Nyx', 'Lena', 'Sora', 'Iris', 'Kali', 'Vega', 'Rhea', 'Ayla', 'Zoé', 'Nova', 'Esmé', 'Tara', 'Lyra', 'Inès'],
  m: ['Kai', 'Dax', 'Ren', 'Milo', 'Axel', 'Noé', 'Jin', 'Orion', 'Zed', 'Tom', 'Eliott', 'Sacha', 'Nils', 'Yuri', 'Malo', 'Evan'] };
const SCENES = { greet: 1.6, talk: 3.6, flirt: 2.6, hug: 4, kiss: 2.4, kissLong: 6.5, hugBehind: 4.5, carKiss: 3.2, carHug: 3.6, carTalk: 3 };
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
    if (r.met) o.push(['talk', 'Discuter'], ['flirt', 'Flirter']);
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
    this.scene = { kind, n, t: 0, dur: SCENES[kind] || 1.8, car, from: p.pos.clone(), fromYaw: p.yaw, d: 0.42, nYaw0: n.yaw };
    this.box.hidden = true; n.engaged = !car; n.scripted = !car;
  }
  /** Interrompt la scène en cours (le joueur bouge, la voiture démarre…). */
  cancel() { if (this.scene) this.scene.dur = Math.min(this.scene.dur, this.scene.t + FADE); }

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
    const k = ease(Math.min(1, sc.t / FADE, Math.max(0, (sc.dur - sc.t) / FADE)));
    if (!sc.car) {
      // placement : l'habitant ne bouge pas, le joueur vient à lui
      const behind = sc.kind === 'hugBehind', want = { hug: 0.36, kiss: sc.d, kissLong: sc.d, hugBehind: 0.27 }[sc.kind];
      let yawP = faceYaw(sc.from, n.pos), tx = sc.from.x, tz = sc.from.z;
      if (want) {
        const dir = behind ? { x: Math.sin(sc.nYaw0), z: Math.cos(sc.nYaw0) } : (() => { const dx = sc.from.x - n.pos.x, dz = sc.from.z - n.pos.z, l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; })();
        tx = n.pos.x + dir.x * want; tz = n.pos.z + dir.z * want; yawP = behind ? sc.nYaw0 : Math.atan2(dir.x, dir.z);
        n.yaw = behind ? sc.nYaw0 : n.yaw + wrap(Math.atan2(-dir.x, -dir.z) - n.yaw) * Math.min(1, dt * 8);
      } else n.yaw += wrap(faceYaw(n.pos, p.pos) - n.yaw) * Math.min(1, dt * 8);
      const m = ease(Math.min(1, sc.t / FADE));
      p.pos.x = sc.from.x + (tx - sc.from.x) * m; p.pos.z = sc.from.z + (tz - sc.from.z) * m; p.yaw = sc.fromYaw + wrap(yawP - sc.fromYaw) * m; p.vel.set(0, 0, 0); p.speed = 0;
      c.root.position.copy(p.pos); c.root.rotation.y = p.yaw;
      c.update(dt, { speed: 0, onGround: true, talking: sc.kind === 'talk' || sc.kind === 'flirt', noRest: !!want });
      o.root.position.copy(n.pos); o.root.rotation.y = n.yaw;
      o.update(dt, { speed: 0, onGround: true, talking: sc.kind === 'talk' || sc.kind === 'greet' || sc.kind === 'refuse', noRest: !!want });
      c.root.updateMatrixWorld(true); o.root.updateMatrixWorld(true);
      if (sc.kind === 'hug') { this.hug(c, o, k); this.hug(o, c, k); }
      else if (sc.kind === 'kiss' || sc.kind === 'kissLong') {
        this.kiss(c, o, k, true); this.kiss(o, c, k, false);
        // les visages se rejoignent quelles que soient les tailles : la distance s'ajuste sur l'écart réel entre les deux têtes
        c.root.updateMatrixWorld(true); o.root.updateMatrixWorld(true); c.bonePos('head', A); o.bonePos('head', B);
        const gap = Math.hypot(A.x - B.x, A.z - B.z); sc.d = THREE.MathUtils.clamp(sc.d + (0.2 - gap) * Math.min(1, dt * 4) * (k > 0.6 ? 1 : 0), 0.3, 0.6); sc.gap = gap;
      } else if (sc.kind === 'hugBehind') this.behind(c, o, k);
      else if (sc.kind === 'refuse') o.turn('head', AXY, Math.sin(sc.t * 7) * 0.25 * k);
    } else if (car) {
      c.root.updateMatrixWorld(true); o.root.updateMatrixWorld(true);
      this.inCar(c, o, k, sc.kind); this.inCar(o, c, k, sc.kind);
    }
    if (sc.t >= sc.dur) { n.scripted = false; this.scene = null; if (this.target) { if (sc.car && !car) this.close(); else this.draw(); } else n.engaged = false; }
  }

  /** Câlin debout : les bras entourent le dos de l'autre, la tête se pose à côté de la sienne. */
  hug(me, other, k) {
    axes(me); other.bonePos('spine_03', A);
    me.reach('l', T.copy(A).addScaledVector(F, 0.1).addScaledVector(S, 0.1).setY(A.y + 0.06), k);
    axes(me); me.reach('r', T.copy(A).addScaledVector(F, 0.1).addScaledVector(S, -0.1).setY(A.y - 0.16), k);
    me.turn('spine_02', AXX, 0.08 * k); me.turn('head', AXY, 0.45 * k); me.turn('head', AXZ, 0.12 * k);
  }
  /** Baiser : mains à la taille (qui embrasse) ou aux épaules (qui est embrassé), têtes inclinées en sens opposés, nuque adaptée à la différence de taille. */
  kiss(me, other, k, lead) {
    axes(me); other.bonePos(lead ? 'pelvis' : 'spine_03', A); const up = lead ? 0.14 : 0.1, w = lead ? 0.17 : 0.16;
    me.reach('l', T.copy(A).addScaledVector(S, w).addScaledVector(F, -0.03).setY(A.y + up), k);
    axes(me); me.reach('r', T.copy(A).addScaledVector(S, -w).addScaledVector(F, -0.03).setY(A.y + up), k);
    me.bonePos('head', B); other.bonePos('head', C); const dh = C.y - B.y;
    me.turn('spine_02', AXX, 0.09 * k); me.turn('neck_01', AXX, -Math.atan2(dh, 0.3) * 0.55 * k); me.turn('head', AXZ, 0.2 * k);
  }
  /** Câlin par derrière : les bras de celui qui enlace se croisent sur le ventre de l'autre, qui pose ses mains dessus. */
  behind(me, other, k) {
    axes(other); other.bonePos('spine_01', A);
    me.reach('l', T.copy(A).addScaledVector(F, 0.15).addScaledVector(S, -0.05).setY(A.y + 0.03), k);
    axes(other); me.reach('r', T.copy(A).addScaledVector(F, 0.15).addScaledVector(S, 0.05).setY(A.y - 0.03), k);
    axes(other); other.reach('l', T.copy(A).addScaledVector(F, 0.18).addScaledVector(S, 0.03).setY(A.y), k);
    axes(other); other.reach('r', T.copy(A).addScaledVector(F, 0.18).addScaledVector(S, -0.03).setY(A.y), k);
    me.turn('head', AXY, 0.3 * k); me.turn('head', AXZ, 0.12 * k); other.turn('head', AXZ, -0.1 * k);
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
