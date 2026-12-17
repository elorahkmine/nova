import * as THREE from 'three';
import { Batch } from '../world/Batch.js';

// Personnage procédural articulé (hanches, torse, tête, bras et jambes à deux segments).
// La phase de marche avance avec la distance réellement parcourue : pas de « glissade ».
// Interface stable (elle survivra au passage à des modèles riggés) :
//   root (Object3D aux pieds), update(dt, state), setFirstPerson(bool), stepped (pas posé cette frame).
// state : { speed, onGround, crouch, seated }.

const HIP = 0.95, SEG = 0.45;
export const LOOKS = [
  { jacket: 0x3a3f5c, pants: 0x3b3d4a, hair: 0x2a1f3a, skin: 0xc99a7c, neon: 0x3af0ff, accent: 0xff2bd6 },
  { jacket: 0x5a2a3a, pants: 0x2a2a34, hair: 0x101014, skin: 0x8a5a44, neon: 0xff2bd6, accent: 0xffb020 },
  { jacket: 0x2a4a4a, pants: 0x3a3a30, hair: 0x6a3a20, skin: 0xe0b090, neon: 0x7cff4f, accent: 0x3af0ff },
  { jacket: 0x6a6a78, pants: 0x22242c, hair: 0xd0d0e0, skin: 0xb07a5a, neon: 0xffb020, accent: 0x9a5bff },
  { jacket: 0x3a2a5a, pants: 0x40302a, hair: 0x9a2040, skin: 0xf0c8a8, neon: 0x9a5bff, accent: 0x3af0ff },
  { jacket: 0x70583a, pants: 0x2c3038, hair: 0x1a1a1a, skin: 0x6a4432, neon: 0xff4060, accent: 0x7cff4f },
];

const LIT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.08 });
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

/** Regroupe les pièces d'une articulation en deux maillages au plus (éclairé / lumineux). */
function joint(group, shadows) {
  const b = new Batch();
  const add = (key, geo, color, x = 0, y = 0, z = 0, { rx = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) =>
    b.add(key, geo, _m.clone().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, 0, rz)), new THREE.Vector3(sx, sy, sz)), color);
  return {
    box: (w, h, d, color, x, y, z, key = 'lit') => add(key, new THREE.BoxGeometry(w, h, d), color, x, y, z),
    limb: (radius, length, color) => add('lit', new THREE.CapsuleGeometry(radius, length - radius * 2, 3, 8), color, 0, -length / 2, 0),
    add,
    done: () => b.build(group, (key) => ({ material: key === 'lit' ? LIT : GLOW, cast: shadows && key === 'lit', receive: false })),
  };
}

export class Character {
  /** detail = false : version allégée pour les passants (moins de pièces lumineuses). */
  constructor(scene, look = LOOKS[0], { scale = 1, bulk = 1, shadows = true, detail = true } = {}) {
    const ARMOR = 0x555a6c, BOOTS = 0x1c1c24;
    this.root = new THREE.Group(); this.root.scale.setScalar(scale);
    this.hips = new THREE.Group(); this.hips.position.y = HIP; this.root.add(this.hips);
    this.spine = new THREE.Group(); this.spine.position.y = 0.08; this.hips.add(this.spine);
    this.head = new THREE.Group(); this.head.position.y = 0.66; this.spine.add(this.head);

    // bassin et ceinture
    let j = joint(this.hips, shadows);
    j.add('lit', new THREE.CapsuleGeometry(0.15, 0.12, 3, 8), look.pants, 0, 0, 0, { rz: Math.PI / 2 });
    j.box(0.36 * bulk, 0.06, 0.24, ARMOR, 0, 0.12, 0); j.box(0.07, 0.16, 0.12, ARMOR, 0.2 * bulk, -0.02, 0);
    if (detail) j.box(0.08, 0.07, 0.03, look.neon, 0, 0.12, -0.125, 'glow');
    j.done();
    // torse, col, liserés
    j = joint(this.spine, shadows);
    j.add('lit', new THREE.CapsuleGeometry(0.17, 0.3, 4, 10), look.jacket, 0, 0.3, 0, { sx: 1.15 * bulk, sz: 0.8 });
    j.add('lit', new THREE.TorusGeometry(0.085, 0.035, 5, 12), look.jacket, 0, 0.585, 0.01, { rx: Math.PI / 2 });
    j.box(0.035, 0.34, 0.02, look.neon, 0, 0.34, 0.142, 'glow');
    if (detail) { j.box(0.02, 0.3, 0.02, look.accent, -0.07, 0.36, -0.142, 'glow'); j.box(0.02, 0.3, 0.02, look.accent, 0.07, 0.36, -0.142, 'glow'); j.box(0.16, 0.02, 0.02, look.neon, 0, 0.6, 0.085, 'glow'); }
    j.done();
    // tête (masquée en première personne)
    j = joint(this.head, shadows);
    j.add('lit', new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), look.skin, 0, -0.07, 0);
    j.add('lit', new THREE.SphereGeometry(0.115, 14, 10), look.skin, 0, 0.06, 0, { sx: 0.92, sy: 1.1 });
    j.add('lit', new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), look.hair, 0, 0.075, 0.012, { sx: 0.95, sy: 1.1, sz: 1.03 });
    j.box(0.16, 0.022, 0.03, look.neon, 0, 0.075, -0.105, 'glow');
    if (detail) j.box(0.02, 0.05, 0.03, look.accent, 0.105, 0.05, 0, 'glow');
    j.done();

    const mkArm = (side) => {
      const sh = new THREE.Group(); sh.position.set(side * 0.25 * bulk, 0.5, 0);
      let a = joint(sh, shadows);
      a.limb(0.055 * bulk, 0.3, look.jacket);
      a.add('lit', new THREE.SphereGeometry(0.085, 8, 6), ARMOR, 0, 0.01, 0, { sy: 0.7 });
      if (detail) a.box(0.015, 0.22, 0.015, look.accent, side * 0.058 * bulk, -0.15, 0, 'glow');
      a.done();
      const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
      a = joint(el, shadows);
      a.limb(0.045 * bulk, 0.28, look.jacket);
      a.add('lit', new THREE.SphereGeometry(0.05, 8, 6), BOOTS, 0, -0.31, 0);
      if (detail) a.box(0.1, 0.03, 0.1, look.neon, 0, -0.24, 0, 'glow');
      a.done();
      this.spine.add(sh);
      return { sh, el };
    };
    const mkLeg = (side) => {
      const th = new THREE.Group(); th.position.set(side * 0.1, 0, 0);
      let a = joint(th, shadows);
      a.limb(0.08 * bulk, SEG, look.pants); a.box(0.05, 0.12, 0.1, ARMOR, side * 0.08, -0.2, 0);
      a.done();
      const kn = new THREE.Group(); kn.position.y = -SEG; th.add(kn);
      a = joint(kn, shadows);
      a.limb(0.065 * bulk, SEG, look.pants);
      a.box(0.13, 0.11, 0.07, ARMOR, 0, -0.03, -0.06);                                   // genouillère
      a.box(0.11, 0.22, 0.03, ARMOR, 0, -0.24, -0.065);                                  // protège-tibia
      a.box(0.11, 0.09, 0.27, BOOTS, 0, -SEG - 0.005, -0.06); a.box(0.12, 0.14, 0.14, BOOTS, 0, -SEG + 0.07, 0.01);
      if (detail) a.box(0.02, 0.16, 0.012, look.neon, 0, -0.24, -0.083, 'glow');
      a.done();
      this.hips.add(th);
      return { th, kn };
    };
    this.armL = mkArm(-1); this.armR = mkArm(1);
    this.legL = mkLeg(-1); this.legR = mkLeg(1);

    this.phase = 0; this.time = Math.random() * 10; this.stepped = false;
    scene.add(this.root);
  }

  setFirstPerson(on) { this.head.visible = !on; }

  update(dt, s) {
    this.time += dt; this.stepped = false;
    const k = Math.min(1, dt * 12);                 // vitesse de fondu entre poses
    const moving = s.speed > 0.15 && !s.seated;
    const run = THREE.MathUtils.clamp((s.speed - 2.2) / 3.3, 0, 1);
    const amp = moving ? 0.45 + run * 0.45 : 0;
    if (moving && s.onGround) {
      const step = 2 * (SEG * 2) * Math.sin(amp) * (s.crouch ? 0.6 : 1) + 0.05;
      const before = Math.floor(this.phase / Math.PI);
      this.phase += (s.speed * dt / (2 * step)) * Math.PI * 2;
      this.stepped = Math.floor(this.phase / Math.PI) !== before;
    }
    const p = this.phase, sin = Math.sin(p), breath = Math.sin(this.time * 1.6);
    const t = { hipY: HIP, lean: run * 0.18, thL: 0, thR: 0, knL: 0, knR: 0, shL: 0, shR: 0, elL: 0.12, elR: 0.12 };

    if (s.seated) {                                 // assis : cuisses à l'horizontale, bassin sur l'assise
      t.hipY = 0.13; t.lean = -0.08 + breath * 0.01;
      t.thL = 1.5; t.thR = 1.5; t.knL = -1.5; t.knR = -1.5;
      t.shL = 0.45; t.shR = 0.45; t.elL = 0.75; t.elR = 0.75;
      if (s.driving) { t.shL = 1.05; t.shR = 1.05; t.elL = 0.35; t.elR = 0.35; t.thL = 1.35; t.thR = 1.35; t.knL = -1.0; t.knR = -1.0; }
    } else if (!s.onGround) {                       // en l'air
      t.thL = 0.7; t.knL = -1.0; t.thR = -0.15; t.knR = -0.5;
      t.shL = -0.5; t.shR = 0.6; t.elL = 0.5; t.elR = 0.5;
    } else {
      t.thL = sin * amp; t.thR = -sin * amp;
      t.knL = -Math.max(0, -Math.sin(p - 0.9)) * (0.7 + run * 0.7) * (moving ? 1 : 0);
      t.knR = -Math.max(0, Math.sin(p - 0.9)) * (0.7 + run * 0.7) * (moving ? 1 : 0);
      t.shL = -sin * amp * 0.8; t.shR = sin * amp * 0.8;
      t.elL = t.elR = 0.12 + run * 0.9;
      t.hipY = HIP - Math.abs(Math.cos(p)) * 0.035 * amp + (moving ? 0 : breath * 0.004);
      if (s.talking && !moving) { t.shR = 0.5 + Math.sin(this.time * 2.3) * 0.25; t.elR = 1.2 + Math.sin(this.time * 3.1) * 0.3; }
      if (s.crouch) {                               // posture accroupie, la marche s'y superpose
        t.hipY = 0.58; t.lean = 0.45;
        t.thL = 1.0 + sin * amp * 0.5; t.thR = 1.0 - sin * amp * 0.5;
        t.knL = -1.9; t.knR = -1.9; t.elL = t.elR = 0.9;
      }
    }
    const L = (o, key, v) => { o.rotation[key] += (v - o.rotation[key]) * k; };
    this.hips.position.y += (t.hipY - this.hips.position.y) * k;
    L(this.spine, 'x', -t.lean);
    this.head.rotation.y += ((s.headYaw || 0) - this.head.rotation.y) * Math.min(1, dt * 5);
    L(this.legL.th, 'x', t.thL); L(this.legR.th, 'x', t.thR);
    L(this.legL.kn, 'x', t.knL); L(this.legR.kn, 'x', t.knR);
    L(this.armL.sh, 'x', t.shL); L(this.armR.sh, 'x', t.shR);
    L(this.armL.el, 'x', t.elL); L(this.armR.el, 'x', t.elR);
    this.armL.sh.rotation.z = -0.08; this.armR.sh.rotation.z = 0.08;
  }
}
