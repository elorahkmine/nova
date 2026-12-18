import * as THREE from 'three';

// Contrôleur du joueur : déplacement relatif à la caméra, course, saut, accroupissement,
// gravité et collisions contre les Box3 du monde (cylindre vertical contre boîtes).
export const WALK = 2.3, RUN = 5.6, CROUCH = 1.3, JUMP = 7, GRAVITY = 20;
const RADIUS = 0.35, STEP = 0.4, FOOT = 0.18;

function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

const SEAT_FEET = 0.3, SEAT_OUT = 0.66;   // assis, les pieds sont 30 cm devant le centre de l'assise ; debout, 66 cm
export class PlayerController {
  constructor(world, character) {
    this.world = world;
    this.character = character;
    this.pos = world.spawn.clone();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.onGround = true;
    this.crouch = false;
    this.speed = 0;        // vitesse horizontale réelle (après collisions)
    this.seat = null;      // siège occupé (interactable de type 'seat')
    this.landed = false;   // vrai la frame où l'on retombe au sol (son)
  }

  get height() { return this.crouch ? 1.15 : 1.75; }
  get eye() { return this.seat ? 0.8 : (this.crouch ? 1.0 : 1.62); }
  get seated() { return !!this.seat; }

  /** S'asseoir : les pieds se posent devant l'assise (l'animation recule le bassin jusqu'au siège) ; l'approche est fondue, sans saut de position. */
  sit(seat) {
    const near = Math.hypot(this.pos.x - seat.pos.x, this.pos.z - seat.pos.z) < 3;
    this.seatFrom = near ? { x: this.pos.x, z: this.pos.z, yaw: this.yaw } : null; this.seatIn = near ? 0 : 1;
    this.leaving = 0; this.leaveT = 0; this.seat = seat; this.crouch = false; this.vel.set(0, 0, 0);
    // hauteur de l'assise au-dessus du sol, mesurée là où le personnage se tiendra debout
    this.pos.set(seat.pos.x - Math.sin(seat.yaw) * SEAT_OUT, seat.pos.y - 0.25, seat.pos.z - Math.cos(seat.yaw) * SEAT_OUT);
    const h = seat.pos.y - this.groundHeight(); this.seatH = h > 0.25 && h < 1.3 ? h : 0.43;
    this.yaw = seat.yaw; this.onGround = true; this.speed = 0; this.seatAt();
  }
  /** Position de la racine (les pieds) pendant l'assise : devant le siège, un peu plus loin à mesure que le personnage se relève. */
  seatAt() {
    const s = this.seat, ease = (k) => k * k * (3 - 2 * k), out = this.leaving > 0 && this.leaveT > 0 ? ease(1 - this.leaving / this.leaveT) : 0;
    const d = SEAT_FEET + (SEAT_OUT - SEAT_FEET) * out; let x = s.pos.x - Math.sin(s.yaw) * d, z = s.pos.z - Math.cos(s.yaw) * d, yaw = s.yaw;
    if (this.seatIn < 1 && this.seatFrom) {
      const k = ease(this.seatIn), f = this.seatFrom; let dy = (f.yaw - yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
      x = f.x + (x - f.x) * k; z = f.z + (z - f.z) * k; yaw += dy * (1 - k);
    }
    this.pos.set(x, s.pos.y, z); this.yaw = yaw;
  }
  /** Se lever avec l'animation (si le personnage en a une) : le personnage finit debout devant le siège, au sol. */
  rise() { if (!this.seat || this.leaving > 0) return; if (this.character.standUp) this.leaving = this.leaveT = this.character.standUp(); else this.stand(); }
  stand() {
    if (!this.seat) { this.leaving = 0; return; }
    const s = this.seat; this.leaving = 0; this.seatIn = 1;
    this.pos.set(s.pos.x - Math.sin(s.yaw) * SEAT_OUT, s.pos.y - (this.seatH || 0.43), s.pos.z - Math.cos(s.yaw) * SEAT_OUT); this.yaw = s.yaw;
    this.seat = null; this.vel.set(0, 0, 0); this.onGround = true; this.collide();
  }

  teleport(p, yaw = 0) { this.seat = null; this.pos.copy(p); this.vel.set(0, 0, 0); this.yaw = yaw; }

  update(dt, input, camYaw, firstPerson) {
    this.landed = false;
    if (this.seat) {                 // assis : on se relève en bougeant ou en sautant
      const up = input.consumeJump() || Math.hypot(input.move.x, input.move.y) > 0.6; input.consumeCrouch();
      if (this.leaving > 0) { this.leaving -= dt; if (this.leaving <= 0) this.stand(); }
      else if (up) this.rise();
      if (this.seat) { if (this.seatIn < 1) this.seatIn = Math.min(1, this.seatIn + dt / 0.45); this.seatAt(); this.character.root.position.copy(this.pos); this.character.root.rotation.y = this.yaw; this.character.update(dt, this); return; }
    }
    // direction voulue dans le repère de la caméra (avant = -Z à yaw 0)
    const sx = Math.sin(camYaw), cx = Math.cos(camYaw);
    let wx = input.move.x * cx - input.move.y * sx;
    let wz = -input.move.x * sx - input.move.y * cx;
    const mag = Math.min(1, Math.hypot(wx, wz));
    if (mag > 1e-3) { const n = Math.hypot(wx, wz); wx = wx / n * mag; wz = wz / n * mag; }

    if (input.consumeCrouch()) this.crouch = !this.crouch;
    const max = this.crouch ? CROUCH : (input.run ? RUN : WALK);
    const accel = this.onGround ? 14 : 3;
    const k = Math.min(1, accel * dt);
    this.vel.x += (wx * max - this.vel.x) * k;
    this.vel.z += (wz * max - this.vel.z) * k;

    if (input.consumeJump() && this.onGround) {
      this.vel.y = JUMP; this.onGround = false; this.crouch = false;
    }
    this.vel.y -= GRAVITY * dt;

    // déplacement par petits pas pour ne traverser aucun obstacle fin
    const startX = this.pos.x, startZ = this.pos.z;
    const dist = Math.hypot(this.vel.x, this.vel.z) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.2));
    for (let i = 0; i < n; i++) {
      this.pos.x += this.vel.x * dt / n;
      this.pos.z += this.vel.z * dt / n;
      this.collide();
    }
    const headBefore = this.pos.y + this.height;
    this.pos.y += this.vel.y * dt;
    if (this.vel.y > 0) this.ceiling(headBefore);
    const ground = this.groundHeight();
    if (this.pos.y <= ground) {
      if (!this.onGround && this.vel.y < -3) this.landed = true;
      this.pos.y = ground; this.vel.y = 0; this.onGround = true;
    } else if (this.onGround && this.vel.y <= 0 && this.pos.y - ground <= STEP) {
      this.pos.y = ground; this.vel.y = 0;       // descente de marche sans décoller
    } else this.onGround = false;

    this.speed = dt > 0 ? Math.hypot(this.pos.x - startX, this.pos.z - startZ) / dt : 0;

    // orientation du corps
    if (firstPerson) this.yaw = camYaw;
    else if (mag > 0.1) this.yaw = angleLerp(this.yaw, Math.atan2(-wx, -wz), Math.min(1, dt * 12));

    this.character.root.position.copy(this.pos);
    this.character.root.rotation.y = this.yaw;
    this.character.update(dt, this);
  }

  /** Plafonds : on ne traverse pas par le bas un volume situé au-dessus de la tête. */
  ceiling(headBefore) {
    const p = this.pos, head = p.y + this.height;
    for (const c of this.world.colliders) {
      const b = c.box;
      if (c.off || b.min.y < headBefore - 0.01 || b.min.y > head) continue;
      if (p.x < b.min.x - RADIUS || p.x > b.max.x + RADIUS || p.z < b.min.z - RADIUS || p.z > b.max.z + RADIUS) continue;
      p.y = b.min.y - this.height; this.vel.y = 0; return;
    }
  }

  collide() {
    const p = this.pos, h = this.height;
    for (const c of this.world.colliders) {
      const b = c.box;
      if (c.off) continue;
      if (p.y + h <= b.min.y || p.y >= b.max.y - STEP) continue;   // au-dessus, ou marche franchissable
      const qx = Math.max(b.min.x, Math.min(p.x, b.max.x));
      const qz = Math.max(b.min.z, Math.min(p.z, b.max.z));
      const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= RADIUS * RADIUS) continue;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2), push = RADIUS - d;
        p.x += dx / d * push; p.z += dz / d * push;
      } else {
        // centre à l'intérieur : sortie par la face la plus proche
        const l = p.x - b.min.x, r = b.max.x - p.x, n = p.z - b.min.z, f = b.max.z - p.z;
        const m = Math.min(l, r, n, f);
        if (m === l) p.x = b.min.x - RADIUS; else if (m === r) p.x = b.max.x + RADIUS;
        else if (m === n) p.z = b.min.z - RADIUS; else p.z = b.max.z + RADIUS;
      }
    }
  }

  groundHeight() {
    const p = this.pos; let g = 0;
    for (const c of this.world.colliders) {
      const b = c.box;
      if (c.off || b.max.y > p.y + STEP || b.max.y <= g) continue;
      if (p.x < b.min.x - FOOT || p.x > b.max.x + FOOT || p.z < b.min.z - FOOT || p.z > b.max.z + FOOT) continue;
      g = b.max.y;
    }
    return g;
  }
}
