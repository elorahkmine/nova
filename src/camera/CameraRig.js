import * as THREE from 'three';

// Deux caméras sur le même état (yaw / pitch) : le changement de mode ne touche ni à la
// position du joueur ni à ses actions, et la transition est un fondu de position.
const SHOULDER = 0.35, BLEND_TIME = 0.3;
const tmpV = new THREE.Vector3(), dir = new THREE.Vector3(), head = new THREE.Vector3();
const ray = new THREE.Ray(), desired = new THREE.Vector3();

export class CameraRig {
  constructor(camera, settings) {
    this.camera = camera;
    this.settings = settings;
    this.mode = 'third';      // 'third' | 'first'
    this.yaw = 0;
    this.pitch = 0.25;        // positif = regard vers le bas
    this.curDist = settings.camDistance;
    this.eye = 1.62;
    this.blend = 1;
    this.from = new THREE.Vector3();
    camera.rotation.order = 'YXZ';
  }

  get firstPerson() { return this.mode === 'first'; }

  toggle() {
    this.mode = this.firstPerson ? 'third' : 'first';
    this.from.copy(this.camera.position);
    this.blend = 0;
  }

  zoom(delta) {
    this.settings.camDistance = THREE.MathUtils.clamp(this.settings.camDistance + delta, 1.8, 7);
  }

  update(dt, player, look, colliders) {
    const s = this.settings.sensitivity;
    this.yaw -= look.dx * s;
    this.pitch += look.dy * s * (this.settings.invertY ? -1 : 1);
    const lim = this.firstPerson ? [-1.45, 1.45] : [-0.6, 1.25];
    this.pitch = THREE.MathUtils.clamp(this.pitch, lim[0], lim[1]);
    this.forward = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };

    this.eye += (player.eye - this.eye) * Math.min(1, dt * 10);
    head.set(player.pos.x, player.pos.y + this.eye, player.pos.z);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);

    if (this.firstPerson && player.eyePos) desired.copy(player.eyePos);          /* occupant d'un véhicule : la caméra est à la place de ses yeux */
    else if (this.firstPerson) {
      desired.set(head.x - sy * 0.1, head.y, head.z - cy * 0.1);
    } else {
      // direction tête -> caméra ; on raccourcit la distance si un obstacle s'interpose
      dir.set(sy * cp, sp, cy * cp);
      let d = this.settings.camDistance * (player.camScale || 1);
      ray.set(head, dir);
      for (const c of colliders) {
        if (c.off || c.box.containsPoint(head)) continue;
        const hit = ray.intersectBox(c.box, tmpV);
        if (hit) { const hd = hit.distanceTo(head) - 0.25; if (hd < d) d = hd; }
      }
      if (dir.y < 0) { const gd = (head.y - 0.25) / -dir.y; if (gd < d) d = gd; } // sol
      d = Math.max(0.35, d);
      this.curDist = d < this.curDist ? d : this.curDist + (d - this.curDist) * Math.min(1, dt * 6);
      const sh = SHOULDER * Math.min(1, this.curDist / 2);
      desired.copy(head).addScaledVector(dir, this.curDist);
      desired.x += cy * sh; desired.z -= sy * sh;
    }

    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / BLEND_TIME);
      const t = this.blend * this.blend * (3 - 2 * this.blend);
      this.camera.position.lerpVectors(this.from, desired, t);
    } else this.camera.position.copy(desired);
    this.camera.rotation.set(-this.pitch, this.yaw, 0);

    // la tête n'est masquée qu'une fois la caméra réellement dedans
    player.character.setFirstPerson(this.firstPerson && this.blend > 0.6);
  }
}
