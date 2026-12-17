// Interactions contextuelles : le monde déclare des objets utilisables (world.interactables),
// ce module choisit le plus pertinent selon la proximité et la direction du regard, et l'interface
// n'affiche qu'UN bouton d'action dont le libellé change. Aucun menu à ouvrir.
// Un interactable : { type, pos: Vector3, radius, label, available?(): bool, ...données }.
export class InteractionManager {
  constructor(world) { this.world = world; this.current = null; }

  /** pos : position du joueur ; fwd : direction du regard {x,z} ; renvoie l'objet proposé (ou null). */
  update(pos, fwd) {
    let best = null, bestScore = Infinity;
    for (const it of this.world.interactables) {
      if (it.available && !it.available()) continue;
      const dx = it.pos.x - pos.x, dz = it.pos.z - pos.z, d = Math.hypot(dx, dz);
      if (d > it.radius || Math.abs(it.pos.y - pos.y) > 2) continue;
      const facing = d < 0.4 ? 1 : (dx * fwd.x + dz * fwd.z) / d;      // 1 = droit devant
      if (facing < -0.35) continue;                                      // dans le dos : ignoré
      const score = d - facing * 0.9;
      if (score < bestScore) { bestScore = score; best = it; }
    }
    this.current = best;
    return best;
  }
}
