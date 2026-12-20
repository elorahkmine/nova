import * as THREE from 'three';

// Activités du monde : économie commune (crédits gagnés au combat ou par les livraisons), bar (commander un verre, piste de danse),
// et livraisons en voiture (aller déposer un colis à une adresse du quartier avant la fin du temps imparti).
const V = new THREE.Vector3();
const free = (world, x, z, r = 2.5) => { for (let i = 0; i < 40; i++) { const a = i * 2.4, d = (i / 40) * r; V.set(x + Math.cos(a) * d, 0.15, z + Math.sin(a) * d); if (!world.blocked(V)) return V.clone(); } return new THREE.Vector3(x, 0.15, z); };

export class Activities {
  constructor({ scene, world, player, character, combat, social, hint, audio, onChange }) {
    Object.assign(this, { scene, world, player, character, combat, social, hint, audio, onChange: onChange || (() => {}) });
    this.data = { deliveries: 0, drinks: 0, dances: 0, earned: 0 }; this.dancing = false; this.job = null;
    this.hud = document.createElement('div'); this.hud.id = 'wallet'; document.getElementById('topbar').prepend(this.hud);
    this.task = document.createElement('div'); this.task.id = 'task'; this.task.hidden = true; document.getElementById('hud').appendChild(this.task);
    const bar = world.bar, keeper = bar?.npcSpots?.[0];
    if (keeper) {                                                     // comptoir : on commande face au barman
      const f = { x: -Math.sin(keeper.yaw), z: -Math.cos(keeper.yaw) }, p = keeper.pos.clone().addScaledVector(V.set(f.x, 0, f.z), 1.2);
      world.interactables.push({ type: 'drink', pos: p, radius: 1.6, get label() { return 'Commander un verre · 15 cr'; } });
      // piste de danse : un espace libre au milieu du bar, marqué au sol
      const c = bar.center; let spot = null;
      for (const [dx, dz] of [[0, 3], [0, -3], [-2, 3], [2, 3], [-2, 0], [2, 0], [0, 0]]) { V.set(c.x + dx, c.y + 0.05, c.z + dz); if (!world.blocked(V)) { spot = V.clone(); break; } }
      if (spot) { const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.25, 40), new THREE.MeshBasicMaterial({ color: 0xff2bd6 })); ring.rotation.x = -Math.PI / 2; ring.position.set(spot.x, c.y + 0.02, spot.z); scene.add(ring);
        this.floor = spot; world.interactables.push({ type: 'dance', pos: spot, radius: 1.4, label: 'Danser', available: () => !this.dancing }); }
    }
    // borne de livraison, près de la voiture du joueur
    const k = this.kiosk = free(world, 16.8, 6.4);
    const post = new THREE.Group(); post.position.copy(k);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a1c28, metalness: 0.6, roughness: 0.4 })); m.position.y = 0.65;
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshBasicMaterial({ color: 0xffb020, side: THREE.DoubleSide })); sc.position.set(0, 0.95, 0.16); post.add(m, sc); scene.add(post);
    world.solid(k.x - 0.25, 0, k.z - 0.15, k.x + 0.25, 1.45, k.z + 0.15).extra = true;
    world.interactables.push({ type: 'delivery', pos: k, radius: 2, get label() { return this.owner.job ? 'Abandonner la livraison' : 'Livraisons · gagner des crédits'; }, owner: this });
    // repère de destination : colonne lumineuse visible de loin
    const g = this.marker = new THREE.Group(); g.visible = false; scene.add(g);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })); col.position.y = 20;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.5, 40), new THREE.MeshBasicMaterial({ color: 0xffb020 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(col, ring);
    this.refresh();
  }

  load(d) { if (d && typeof d === 'object') for (const k in this.data) if (Number.isFinite(d[k])) this.data[k] = Math.max(0, Math.floor(d[k])); }
  get credits() { return this.combat.data.credits; }
  pay(v) { if (this.credits < v) { this.hint(`Il vous faut ${v} crédits (vous en avez ${this.credits}). Gagnez-en à l'arène ou en livraison.`, 3500); return false; } this.combat.data.credits -= v; this.refresh(); this.onChange(); return true; }
  earn(v) { this.combat.data.credits += v; this.data.earned += v; this.refresh(); this.onChange(); }
  refresh() { const t = this.credits + ' cr'; if (this._t !== t) this.hud.textContent = this._t = t; }

  /** Action du bouton contextuel. Renvoie true si l'objet appartient à ce module. */
  use(it) {
    const c = this.character();
    if (it.type === 'drink') { if (!this.pay(15)) return true; this.data.drinks++; c.gesture?.('Interact'); this.audio?.click();
      const comp = this.social.companion; if (comp && comp.pos.distanceTo(this.player.pos) < 4) { this.social.gain(comp, 3); this.hint(`Vous trinquez avec ${comp.name}.`, 3000); } else this.hint('Le barman vous sert un verre néon.', 3000); this.onChange(); return true; }
    if (it.type === 'dance') { this.startDance(); return true; }
    if (it.type === 'delivery') { if (this.job) this.endJob(false, 'Livraison abandonnée.'); else this.startJob(); return true; }
    return false;
  }

  startDance() {
    const ch = this.character(); if (ch.once) ch.once = null;      /* un geste en cours (verre…) ne bloque pas la danse */
    this.dancing = true; this.danceT = 0; this.data.dances++; this.player.vel.set(0, 0, 0);
    const comp = this.social.companion; if (comp && comp.pos.distanceTo(this.player.pos) < 8) { comp.dance = true; this.social.gain(comp, 4); }
    this.hint('Vous dansez. Bougez pour arrêter.', 3000); this.onChange();
  }
  stopDance() { this.dancing = false; for (const n of this.social.npcs.npcs) n.dance = false; }

  startJob() {
    const p = this.player.pos, spots = [];
    for (const loop of this.world.sidewalkLoops) for (const [x, z] of loop) { const d = Math.hypot(x - p.x, z - p.z); if (d > 55 && d < 170) spots.push([x, z, d]); }
    if (!spots.length) { this.hint('Aucune livraison disponible.', 2500); return; }
    const [x, z, d] = spots[(this.data.deliveries * 7 + 3) % spots.length];
    this.job = { x, z, d, time: Math.round(d / 5 + 45), reward: Math.round(30 + d * 0.6) };
    this.marker.position.set(x, 0, z); this.marker.visible = true; this.task.hidden = false;
    this.hint(`Colis à livrer : suivez la colonne orange. ${this.job.reward} cr à la clé.`, 4500); this.audio?.click();
  }
  endJob(ok, text) {
    if (ok) { const bonus = Math.round(this.job.time > 0 ? this.job.reward * 0.25 * Math.min(1, this.job.time / 30) : 0); this.earn(this.job.reward + bonus); this.data.deliveries++; text = `Livré ! +${this.job.reward + bonus} cr${bonus ? ' (bonus de rapidité)' : ''}`; }
    this.hint(text, 4000); this.job = null; this.marker.visible = false; this.task.hidden = true; this.onChange();
  }

  /** dt : temps réel ; driving : véhicule conduit (ou null). Renvoie true si la danse occupe le joueur. */
  update(dt, input, driving) {
    if (this.job) {
      const j = this.job, p = driving ? driving.pos : this.player.pos, d = Math.hypot(j.x - p.x, j.z - p.z); j.time -= dt;
      this.marker.children[0].material.opacity = 0.14 + 0.06 * Math.sin(performance.now() / 300);
      const t = `📦 ${Math.round(d)} m · ${Math.max(0, Math.ceil(j.time))} s${driving ? '' : ' · en voiture, c\'est plus rapide'}`; if (this._task !== t) this.task.textContent = this._task = t;
      if (d < 4.5 && (!driving || Math.abs(driving.speed) < 3)) this.endJob(true);
      else if (j.time <= 0) this.endJob(false, 'Trop tard : le client a annulé la livraison.');
    }
    if (!this.dancing) return false;
    this.danceT += dt;
    if (Math.hypot(input.move.x, input.move.y) > 0.5 || input.consumeJump() || driving) { this.stopDance(); return false; }
    const c = this.character(); c.root.position.copy(this.player.pos); c.root.rotation.y = this.player.yaw; c.update(dt, { speed: 0, onGround: true, dance: true });
    return true;
  }
}
