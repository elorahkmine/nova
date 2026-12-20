import * as THREE from 'three';
import { Character, LOOKS } from '../character/Character.js';
import { makeCharacter, HumanAssets } from '../character/Human.js';
import { randomLook } from '../character/Wardrobe.js';

// Habitants. Trois niveaux de simulation selon la distance au joueur :
//   proche  (< 45 m)  : déplacement + animation complète à chaque frame
//   moyen   (< 95 m)  : déplacement + animation une frame sur trois
//   lointain          : déplacement seul, personnage masqué
// Comportements : promenade sur les trottoirs avec pauses, arrêt et regard vers le joueur
// s'il leur barre la route, discussions à deux, clients et barman du bar.
const NEAR = 45, MID = 95;

export class NpcManager {
  constructor(scene, world, profile) {
    this.world = world; this.npcs = []; this.frame = 0;
    const r = seeded(4242), shadows = profile.shadows;
    const make = (i) => makeCharacter(scene, HumanAssets.ready ? randomLook(r, i % 2 ? 'f' : 'm') : LOOKS[i % LOOKS.length], { scale: 1, bulk: 0.9 + r() * 0.25, shadows, detail: false });
    // promeneurs
    for (let i = 0; i < profile.npcs; i++) {
      const loop = world.sidewalkLoops[(i * 4 + 1) % world.sidewalkLoops.length], seg = Math.floor(r() * 4), dir = r() < 0.5 ? 1 : -1;
      const a = loop[seg], b = loop[(seg + dir + 4) % 4], t = r();
      this.npcs.push({ kind: 'walk', c: make(i + 1), loop, seg: (seg + dir + 4) % 4, dir, speed: 1.15 + r() * 0.5, pause: 0,
        pos: new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 0.15, a[1] + (b[1] - a[1]) * t), yaw: 0, cur: 0, r });
    }
    // discussions sur la place
    for (const [x, z] of [[-6, 6], [9, -9]]) for (const s of [-1, 1])
      this.npcs.push({ kind: 'talk', c: make(Math.floor(r() * 6)), pos: new THREE.Vector3(x + s * 0.55, 0.15, z), yaw: s > 0 ? Math.PI / 2 : -Math.PI / 2, cur: 0, phase: r() * 6 });
    // barman et clients assis
    for (const spot of [...(world.bar?.npcSpots || []), ...(world.venues || []).flatMap((v) => v.npcSpots)])   // barman, clients, puis vendeurs et clients des commerces ouverts
      this.npcs.push({ kind: spot.type, c: make(Math.floor(r() * 6)), pos: spot.pos.clone(), yaw: spot.yaw, cur: 0 });
    for (const n of this.npcs) { n.c.root.position.copy(n.pos); n.c.root.rotation.y = n.yaw; }
    // chaque promeneur ou personne en discussion peut être abordé : un seul bouton contextuel, le reste se passe dans le module social
    this.label = (n) => 'Aborder';
    for (const n of this.npcs) if (n.kind === 'walk' || n.kind === 'talk') { const self = this;
      world.interactables.push({ type: 'npc', npc: n, pos: n.pos, radius: 2.1, get label() { return self.label(n); }, available: () => !n.ride && !n.scripted && n.c.root.visible }); }
  }

  update(dt, playerPos, t) {
    this.frame++;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i], dx = playerPos.x - n.pos.x, dz = playerPos.z - n.pos.z, dist = Math.hypot(dx, dz);
      let speed = 0, headYaw = 0, talking = false;
      if (n.scripted) { n.c.root.visible = true; continue; }          // une scène à deux pilote ce personnage
      if (n.ride) {                                                   // passager : assis à côté du conducteur
        n.ride.seat(n.pos, 1); n.yaw = n.ride.yaw; n.cur = 0; const root = n.c.root; root.visible = true; root.position.copy(n.pos); root.rotation.y = n.yaw;
        n.c.update(dt, { speed: 0, onGround: true, seated: true, driving: true, passenger: true }); continue;
      }
      if (n.follow) {                                                 // accompagne le joueur : marche vers lui, s'arrête à ses côtés
        if (dist > 14) { n.pos.set(playerPos.x - dx / dist * 1.6, playerPos.y, playerPos.z - dz / dist * 1.6); }
        else if (dist > 1.5) { speed = Math.min(dist > 4 ? 5 : 2.3, (dist - 1.3) * 3); n.pos.x += dx / dist * speed * dt; n.pos.z += dz / dist * speed * dt; n.yaw += wrap(Math.atan2(-dx, -dz) - n.yaw) * Math.min(1, dt * 8); }
        else headYaw = THREE.MathUtils.clamp(wrap(Math.atan2(-dx, -dz) - n.yaw), -1, 1);
        n.pos.y = playerPos.y; n.cur += (speed - n.cur) * Math.min(1, dt * 6);
      } else if (n.engaged) { n.yaw += wrap(Math.atan2(-dx, -dz) - n.yaw) * Math.min(1, dt * 6); n.cur += (0 - n.cur) * Math.min(1, dt * 8); if (n.kind === 'walk') n.pos.y = 0.15; }
      else
      if (n.kind === 'walk') {
        n.pos.y = 0.15; const target = n.loop[n.seg], tx = target[0] - n.pos.x, tz = target[1] - n.pos.z, td = Math.hypot(tx, tz);
        const wantYaw = Math.atan2(-tx, -tz);
        const ahead = dist < 1.5 && (dx * tx + dz * tz) / (dist * td + 1e-6) > 0.3;       // le joueur barre la route
        if (n.pause > 0) n.pause -= dt;
        else if (ahead) headYaw = wrap(Math.atan2(-dx, -dz) - n.yaw) * 0.8;
        else {
          speed = n.speed;
          if (td < speed * dt + 0.05) { n.seg = (n.seg + n.dir + 4) % 4; if (n.r() < 0.3) n.pause = 2 + n.r() * 5; }
          else { n.pos.x += tx / td * speed * dt; n.pos.z += tz / td * speed * dt; }
          n.yaw += wrap(wantYaw - n.yaw) * Math.min(1, dt * 6);
        }
        n.cur += (speed - n.cur) * Math.min(1, dt * 6);
      } else if (n.kind === 'talk') { talking = Math.sin(t * 0.5 + n.phase) > 0; headYaw = Math.sin(t * 0.7 + n.phase) * 0.2; }
      else if (dist < 4) headYaw = THREE.MathUtils.clamp(wrap(Math.atan2(-dx, -dz) - n.yaw), -1, 1);
      // niveaux de détail
      const root = n.c.root;
      if (dist > MID) { root.visible = false; continue; }
      root.visible = true;
      root.position.copy(n.pos); root.rotation.y = n.yaw;
      if (dist < NEAR || (this.frame + i) % 3 === 0)
        n.c.update(dist < NEAR ? dt : dt * 3, { speed: n.cur, onGround: true, seated: n.kind === 'sit', talking: talking && !n.engaged && !n.follow, headYaw, dance: n.dance && n.cur < 0.2 });
    }
  }

  /** Positions des passants proches (pour l'audio ou de futurs systèmes). */
  get count() { return this.npcs.length; }
}

function wrap(a) { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; }
function seeded(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
