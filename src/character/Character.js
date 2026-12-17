import * as THREE from 'three';

// Personnage procédural articulé (hanches, torse, tête, bras et jambes à deux segments).
// Les animations sont calculées à partir de l'état du contrôleur : la phase de marche avance
// avec la distance réellement parcourue, ce qui évite l'effet de « glissade » sur le sol.
// Ce module sera remplacé en phase 3/4 par des modèles riggés sans changer son interface :
//   root (Object3D aux pieds), update(dt, state), setFirstPerson(bool).

const HIP = 0.95, SEG = 0.45;

function limb(radius, length, mat) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length - radius * 2, 4, 10), mat);
  m.position.y = -length / 2;
  m.castShadow = true;
  return m;
}

export class Character {
  constructor(scene) {
    const skin = new THREE.MeshStandardMaterial({ color: 0xc99a7c, roughness: 0.65 });
    const jacket = new THREE.MeshStandardMaterial({ color: 0x3a3f5c, roughness: 0.5, metalness: 0.1 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x3b3d4a, roughness: 0.8 });
    const boots = new THREE.MeshStandardMaterial({ color: 0x1c1c24, roughness: 0.5, metalness: 0.1 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x2a1f3a, roughness: 0.9 });
    const neon = new THREE.MeshBasicMaterial({ color: 0x3af0ff, toneMapped: false });

    this.root = new THREE.Group();
    this.hips = new THREE.Group(); this.hips.position.y = HIP;
    this.root.add(this.hips);

    // bassin + torse
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.12, 4, 10), pants);
    pelvis.rotation.z = Math.PI / 2; pelvis.castShadow = true;
    this.hips.add(pelvis);
    this.spine = new THREE.Group(); this.spine.position.y = 0.08; this.hips.add(this.spine);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.3, 4, 12), jacket);
    torso.position.y = 0.3; torso.scale.set(1.15, 1, 0.8); torso.castShadow = true;
    this.spine.add(torso);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.02), neon);
    strip.position.set(0, 0.34, 0.14); this.spine.add(strip); // liseré lumineux dans le dos

    // tête (masquée en première personne)
    this.head = new THREE.Group(); this.head.position.y = 0.66; this.spine.add(this.head);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), skin); neck.position.y = -0.07;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin); skull.scale.set(0.92, 1.1, 1); skull.position.y = 0.06;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    cap.position.set(0, 0.075, 0.012); cap.scale.set(0.95, 1.1, 1.03);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.03), neon); visor.position.set(0, 0.075, -0.105);
    for (const m of [neck, skull, cap]) m.castShadow = true;
    this.head.add(neck, skull, cap, visor);

    // membres
    const mkArm = (side) => {
      const sh = new THREE.Group(); sh.position.set(side * 0.25, 0.5, 0);
      sh.add(limb(0.055, 0.3, jacket));
      const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
      el.add(limb(0.045, 0.28, jacket));
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), skin); hand.position.y = -0.31; el.add(hand);
      this.spine.add(sh);
      return { sh, el };
    };
    const mkLeg = (side) => {
      const th = new THREE.Group(); th.position.set(side * 0.1, 0, 0);
      th.add(limb(0.08, SEG, pants));
      const kn = new THREE.Group(); kn.position.y = -SEG; th.add(kn);
      kn.add(limb(0.065, SEG, pants));
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.26), boots);
      foot.position.set(0, -SEG - 0.01, -0.06); foot.castShadow = true; kn.add(foot);
      this.hips.add(th);
      return { th, kn };
    };
    this.armL = mkArm(-1); this.armR = mkArm(1);
    this.legL = mkLeg(-1); this.legR = mkLeg(1);

    this.phase = 0;
    this.time = 0;
    scene.add(this.root);
  }

  setFirstPerson(on) { this.head.visible = !on; }

  /** state : { speed (m/s horizontal réel), onGround, crouch, vy } */
  update(dt, s) {
    this.time += dt;
    const k = Math.min(1, dt * 12); // vitesse de fondu entre poses
    const moving = s.speed > 0.15;
    const run = THREE.MathUtils.clamp((s.speed - 2.2) / 3.3, 0, 1);
    const amp = moving ? 0.45 + run * 0.45 : 0;
    if (moving && s.onGround) {
      const step = 2 * (SEG * 2) * Math.sin(amp) * (s.crouch ? 0.6 : 1) + 0.05;
      this.phase += (s.speed * dt / (2 * step)) * Math.PI * 2;
    }
    const p = this.phase, sin = Math.sin(p);
    const t = { hipY: HIP, lean: run * 0.18, thL: 0, thR: 0, knL: 0, knR: 0, shL: 0, shR: 0, elL: 0.12, elR: 0.12 };

    if (!s.onGround) {              // en l'air
      t.thL = 0.7; t.knL = -1.0; t.thR = -0.15; t.knR = -0.5;
      t.shL = -0.5; t.shR = 0.6; t.elL = 0.5; t.elR = 0.5;
    } else {
      t.thL = sin * amp; t.thR = -sin * amp;
      t.knL = -Math.max(0, -Math.sin(p - 0.9)) * (0.7 + run * 0.7) * (moving ? 1 : 0);
      t.knR = -Math.max(0, Math.sin(p - 0.9)) * (0.7 + run * 0.7) * (moving ? 1 : 0);
      t.shL = -sin * amp * 0.8; t.shR = sin * amp * 0.8;
      t.elL = t.elR = 0.12 + run * 0.9;
      t.hipY = HIP - Math.abs(Math.cos(p)) * 0.035 * amp + (moving ? 0 : Math.sin(this.time * 1.6) * 0.004);
      if (s.crouch) {               // posture accroupie, la marche s'y superpose
        t.hipY = 0.58; t.lean = 0.45;
        t.thL = 1.0 + sin * amp * 0.5; t.thR = 1.0 - sin * amp * 0.5;
        t.knL = -1.9; t.knR = -1.9; t.elL = t.elR = 0.9;
      }
    }
    const L = (o, key, v) => { o.rotation[key] += (v - o.rotation[key]) * k; };
    this.hips.position.y += (t.hipY - this.hips.position.y) * k;
    L(this.spine, 'x', -t.lean);
    L(this.legL.th, 'x', t.thL); L(this.legR.th, 'x', t.thR);
    L(this.legL.kn, 'x', t.knL); L(this.legR.kn, 'x', t.knR);
    L(this.armL.sh, 'x', t.shL); L(this.armR.sh, 'x', t.shR);
    L(this.armL.el, 'x', t.elL); L(this.armR.el, 'x', t.elR);
    this.armL.sh.rotation.z = -0.08; this.armR.sh.rotation.z = 0.08;
  }
}
