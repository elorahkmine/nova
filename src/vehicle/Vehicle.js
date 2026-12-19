import * as THREE from 'three';
import { Batch } from '../world/Batch.js';
import { glow } from '../world/Textures.js';

// Voiture : carrosserie basse extrudée, habitacle vitré avec sièges et tableau de bord,
// bandeaux lumineux, lueur sous caisse. Conduite arcade (accélération, freinage, direction
// dépendante de la vitesse) et collisions par trois cercles contre les Box3 du monde :
// le véhicule ne traverse ni immeubles, ni trottoirs, ni mobilier, ni autres voitures.
const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.34 });
const DARK = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.7 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x183048, transparent: true, opacity: 0.62, metalness: 0.6, roughness: 0.14, side: THREE.DoubleSide });
const NEON = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
let GLOW = null;
const MATS = { paint: PAINT, dark: DARK, glass: GLASS, neon: NEON };
/** Réglage « Intensité lumineuse » appliqué aux bandeaux et à la lueur sous caisse. */
/** Vue intérieure : les vitres s'éclaircissent pour que le conducteur voie la route. */
export function setCabinView(on) { GLASS.opacity = on ? 0.14 : 0.62; }
export function setVehicleGlow(g) { NEON.color.setScalar(g); if (GLOW) GLOW.color.setScalar(g); }
const R = 0.95, OFFSETS = [-1.35, 0, 1.35];
export const MAX_SPEED = 21, MAX_REVERSE = 6;

const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

function profile(points, width, bevel = 0.07) {
  const s = new THREE.Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -width / 2); g.rotateY(Math.PI / 2);          // longueur → -Z (avant), largeur → X
  return g;
}

export class Vehicle {
  constructor(scene, world, { x, z, yaw = 0, color = 0x5ad0d8, glowColor = 0xff2bd6, drivable = false, shadows = true }) {
    this.world = world; this.drivable = drivable;
    this.pos = new THREE.Vector3(x, 0, z); this.yaw = yaw; this.speed = 0; this.steer = 0; this.driver = false;
    this.group = new THREE.Group(); this.wheels = [];
    if (!GLOW) GLOW = new THREE.MeshBasicMaterial({ map: glow(), vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const b = new Batch(), I = new THREE.Matrix4();
    // carrosserie, pavillon vitré, toit
    // carrosserie en trois volumes (capot, coffre, flancs) : l'habitacle est creux, on s'y assoit vraiment et la caméra intérieure n'est plus dans la tôle
    b.add('paint', profile([[0.95, 0.3], [0.95, 0.82], [1.05, 0.82], [2.15, 0.56], [2.28, 0.3]], 1.62), I, color);          // capot
    b.add('paint', profile([[-2.2, 0.3], [-2.25, 0.74], [-1.35, 0.82], [-1.25, 0.82], [-1.25, 0.3]], 1.62), I, color);      // coffre
    for (const sd of [-1, 1]) b.add('paint', new THREE.BoxGeometry(0.1, 0.52, 2.24), M(sd * 0.82, 0.57, 0.15), color);      // portières
    b.add('glass', profile([[-1.3, 0.82], [-0.8, 1.31], [0.25, 1.33], [1.05, 0.82]], 1.5, 0.03), I);
    b.add('paint', new THREE.BoxGeometry(1.36, 0.04, 1.1), M(0, 1.35, 0.28), color);
    b.add('dark', new THREE.BoxGeometry(1.74, 0.12, 4.3), M(0, 0.26, 0), 0x16161c);                // bas de caisse
    b.add('paint', new THREE.BoxGeometry(1.5, 0.05, 0.34), M(0, 0.93, 2.12), color);              // aileron
    for (const s of [-1, 1]) b.add('dark', new THREE.BoxGeometry(0.05, 0.14, 0.05), M(s * 0.6, 0.85, 2.1), 0x16161c);
    // signature lumineuse
    b.add('neon', new THREE.BoxGeometry(1.5, 0.035, 0.05), M(0, 0.6, -2.2), glowColor);
    for (const s of [-1, 1]) { b.add('neon', new THREE.BoxGeometry(0.3, 0.06, 0.05), M(s * 0.6, 0.5, -2.26), 0xd8f6ff);
      b.add('neon', new THREE.BoxGeometry(0.03, 0.03, 2.9), M(s * 0.885, 0.42, 0), glowColor); }
    b.add('neon', new THREE.BoxGeometry(1.56, 0.05, 0.05), M(0, 0.68, 2.28), 0xff2030);
    // habitacle : plancher, sièges, tableau de bord, volant (mobile sur la voiture conduite)
    b.add('dark', new THREE.BoxGeometry(1.56, 0.04, 2.2), M(0, 0.33, 0.15), 0x1a1a22);
    for (const sd of [-1, 1]) { b.add('dark', new THREE.BoxGeometry(0.5, 0.1, 0.5), M(sd * 0.4, 0.4, 0.2), 0x7a1420);
      b.add('dark', new THREE.BoxGeometry(0.5, 0.66, 0.1), M(sd * 0.4, 0.74, 0.52, -0.2), 0x7a1420); }
    b.add('dark', new THREE.BoxGeometry(1.5, 0.3, 0.3), M(0, 0.68, -0.72), 0x1a1a22);
    b.add('neon', new THREE.BoxGeometry(0.42, 0.1, 0.02), M(-0.4, 0.8, -0.565, 0.5), 0x3af0ff);
    b.add('neon', new THREE.BoxGeometry(0.3, 0.14, 0.02), M(0.05, 0.77, -0.565, 0.5), glowColor);
    { const wb = new Batch(); wb.add('dark', new THREE.TorusGeometry(0.16, 0.02, 6, 18), I, 0x30303a); wb.add('dark', new THREE.BoxGeometry(0.3, 0.03, 0.02), I, 0x30303a);
      this.wheel = new THREE.Group(); this.wheel.position.set(-0.4, 0.8, -0.44); this.wheel.rotation.x = -0.4; const spin = new THREE.Group(); this.wheel.add(spin); this.wheelSpin = spin;
      wb.build(spin, (key) => ({ material: MATS[key], cast: false, receive: false })); this.group.add(this.wheel); }
    // roues (statiques dans le lot pour les voitures garées)
    const wheel = (target, m) => {
      target.add('dark', new THREE.CylinderGeometry(0.36, 0.36, 0.27, 18), m.clone().multiply(M(0, 0, 0, 0, 0, Math.PI / 2)), 0x101014);
      target.add('neon', new THREE.TorusGeometry(0.21, 0.022, 5, 18), m.clone().multiply(M(0, 0, 0, 0, Math.PI / 2, 0)), glowColor);
      for (let k = 0; k < 3; k++) target.add('neon', new THREE.BoxGeometry(0.3, 0.025, 0.4), m.clone().multiply(M(0, 0, 0, k * Math.PI / 3, 0, 0)).multiply(new THREE.Matrix4().makeScale(1, 1, 1)), 0x40404c);
    };
    const resolve = (key) => ({ material: MATS[key], cast: shadows && key !== 'neon' && key !== 'glass', receive: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const at = M(sx * 0.8, 0.36, sz * 1.38);
      if (!drivable) { wheel(b, at); continue; }
      const w = new THREE.Group(); w.position.set(sx * 0.8, 0.36, sz * 1.38); const wb = new Batch(); wheel(wb, I); wb.build(w, resolve);
      this.group.add(w); this.wheels.push(w);
    }
    b.build(this.group, resolve);
    // lueur sous caisse + faisceau de phares (plans additifs, aucun éclairage dynamique)
    const under = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.9), GLOW); under.rotation.x = -Math.PI / 2; under.position.y = 0.04;
    under.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(4).fill(0).flatMap(() => new THREE.Color(glowColor).multiplyScalar(0.55).toArray()), 3));
    under.geometry.attributes.uv.array.set([0.5, 1, 0.5, 1, 0.5, 0.6, 0.5, 0.6]);
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 11), GLOW); this.beam.rotation.x = -Math.PI / 2; this.beam.rotation.z = Math.PI; this.beam.position.set(0, 0.045, -7.6);
    this.beam.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(0.85), 3)); this.beam.visible = false;
    this.group.add(under, this.beam);
    scene.add(this.group);
    this.collider = world.solid(0, 0, 0, 0, 0, 0);
    this.sync(); this.park();
    if (drivable) {
      this.interactable = { type: 'vehicle', vehicle: this, pos: this.pos, radius: 3.2, label: 'Conduire', available: () => !this.driver };
      world.interactables.push(this.interactable);
    }
  }

  get forward() { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }
  sync() { this.group.position.copy(this.pos); this.group.rotation.y = this.yaw; }

  /** Recalcule la boîte de collision de la voiture à l'arrêt (enveloppe de l'emprise tournée). */
  park() {
    const f = this.forward, hx = Math.abs(f.x) * 2.3 + Math.abs(f.z) * 0.95, hz = Math.abs(f.z) * 2.3 + Math.abs(f.x) * 0.95;
    this.collider.box.min.set(this.pos.x - hx, 0, this.pos.z - hz); this.collider.box.max.set(this.pos.x + hx, 1.25, this.pos.z + hz);
    this.collider.off = false;
  }
  enter() { this.driver = true; this.collider.off = true; this.beam.visible = true; }
  /** Point libre à côté de la voiture (gauche, droite, arrière, avant), sans changer d'état. */
  exitSpot() {
    const f = this.forward, side = { x: -f.z, z: f.x };
    for (const [a, b_] of [[-1.75, 0], [1.75, 0], [0, 3.4], [0, -3.4]]) {
      const p = new THREE.Vector3(this.pos.x - side.x * a + f.x * b_, 0.2, this.pos.z - side.z * a + f.z * b_);
      if (!this.world.blocked(p)) return p;
    }
    return new THREE.Vector3(this.pos.x, 1.3, this.pos.z);          // dernier recours : sur le toit
  }
  /** Fait descendre le conducteur : renvoie l'endroit où il pose le pied. */
  exit() { this.driver = false; this.speed = 0; this.beam.visible = false; this.park(); return this.exitSpot(); }
  /** Point du véhicule (repère local : x vers la droite, z vers l'arrière) → monde. */
  local(out, lx, ly, lz) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(this.pos.x + lx * c + lz * s, ly, this.pos.z - lx * s + lz * c); }
  /** Position monde d'une assise : 0 = conducteur (à gauche), 1 = passager. */
  seat(out, place = 0) { return this.local(out, place ? 0.4 : -0.4, 0.45, 0.2); }
  /** Position monde des yeux d'un occupant (caméra intérieure). */
  eye(out, place = 0) { return this.local(out, place ? 0.4 : -0.4, 1.13, 0.1); }

  /** input : { move:{x,y} } ou null (personne au volant). Renvoie la variation de cap. */
  update(dt, input) {
    const throttle = input ? input.move.y : 0, steerIn = input ? input.move.x : 0;
    if (throttle > 0.05) this.speed += (this.speed < 0 ? 16 : 8.5 * (1 - this.speed / MAX_SPEED)) * throttle * dt;
    else if (throttle < -0.05) this.speed += (this.speed > 0.3 ? 16 : 5) * throttle * dt;
    this.speed -= this.speed * Math.min(1, (throttle === 0 ? 0.9 : 0.15) * dt) + Math.sign(this.speed) * Math.min(Math.abs(this.speed), 0.6 * dt);
    this.speed = THREE.MathUtils.clamp(this.speed, -MAX_REVERSE, MAX_SPEED);
    this.steer += (steerIn - this.steer) * Math.min(1, dt * 7);
    const grip = THREE.MathUtils.clamp(this.speed / 5, -1, 1) * (1 - Math.min(0.55, Math.abs(this.speed) / 40));
    const dyaw = -this.steer * grip * 1.55 * dt;
    this.yaw += dyaw;
    if (Math.abs(this.speed) < 0.01 && !dyaw) return 0;
    const f = this.forward, step = this.speed * dt, n = Math.max(1, Math.ceil(Math.abs(step) / 0.4));
    let hit = 0;
    for (let i = 0; i < n; i++) {
      this.pos.x += f.x * step / n; this.pos.z += f.z * step / n;
      hit = Math.max(hit, this.collide());
    }
    if (hit > 0.001) this.speed *= hit > 0.08 ? -0.15 : Math.max(0, 1 - dt * 6);
    this.impact = hit > 0.08;
    for (const w of this.wheels) w.rotation.x -= step / 0.36;
    if (this.wheelSpin) this.wheelSpin.rotation.z = -this.steer * 1.6;
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, this.steer * grip * 0.035, Math.min(1, dt * 6));
    this.group.position.copy(this.pos); this.group.rotation.y = this.yaw;
    return dyaw;
  }

  collide() {
    const f = this.forward; let worst = 0;
    for (const o of OFFSETS) {
      const px = this.pos.x + f.x * o, pz = this.pos.z + f.z * o;
      for (const c of this.world.colliders) {
        const b = c.box;
        if (c.off || c === this.collider || b.max.y < 0.1 || b.min.y > 1.3) continue;
        const qx = Math.max(b.min.x, Math.min(px, b.max.x)), qz = Math.max(b.min.z, Math.min(pz, b.max.z));
        const dx = px - qx, dz = pz - qz, d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        let nx, nz, push;
        if (d2 > 1e-10) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; push = R - d; }
        else {                                                    // centre du cercle dans l'obstacle : sortie par la face la plus proche
          const l = px - b.min.x, r = b.max.x - px, n = pz - b.min.z, s = b.max.z - pz, m = Math.min(l, r, n, s);
          nx = m === l ? -1 : m === r ? 1 : 0; nz = m === n ? -1 : m === s ? 1 : 0; push = m + R;
        }
        this.pos.x += nx * push; this.pos.z += nz * push;
        worst = Math.max(worst, push);
      }
    }
    return worst;
  }
}
