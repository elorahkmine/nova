# NOVA — Spécification du système de combat (phase 7)

Reçue du propriétaire du projet le 17/12/2026. Elle complète la section 9 du cahier des charges.
Statut : **planifiée, rien n'est encore développé**. Le combat sera un module `src/combat/` branché sur les interfaces existantes (PlayerController, CameraRig, InputManager, EventBus), sans réécriture.

## Référence de conception
Structure RPG/MMO dans l'esprit de *The Lost Goddess* : on reprend uniquement les **mécaniques générales** (classes, barre d'actions, ciblage, temps de recharge, ressources, effets). Aucun graphisme, personnage, animation, nom de compétence ou code de ce jeu n'est repris ; tout est transposé à l'univers cyberpunk de NOVA.

## Système hybride
- **Mode RPG tactique** : verrouillage et changement rapide de cible, attaque automatique à portée, compétences depuis la barre d'actions, ressources, cooldowns, effets (buffs, debuffs, étourdissement, ralentissement, protection, dégâts sur la durée).
- **Mode combat direct** : attaques légères et lourdes, combos, esquives, blocage/parade selon l'équipement, compétences au bon moment, réactions aux impacts.
- Les deux fonctionnent ensemble : compétences utilisables en se déplaçant, en visant et en esquivant.

## Archétypes (non enfermants, mélangeables via compétences, implants, équipement)
Combattant, Soldat, Assassin, Technicien de combat, Hacker, Spécialiste cybernétique, Tireur d'élite, Médecin de combat. Chacun : compétences propres, forces et faiblesses, ressource ou jauge, passifs, améliorations, spécialisations.

## Barre d'actions et interface
Emplacements configurables : attaque principale, secondaire, défense, compétences spéciales, objets, ultime. Cooldowns, coûts et indisponibilités lisibles. Tactile : gros boutons, positions personnalisables, paysage, jamais d'écran surchargé ; interface plus complète sur PC et tablette.

## Ciblage et IA
Verrouillage, changement de cible, vie et effets de la cible, indication de portée, détection, agressivité (menace). Ennemis qui se mettent à couvert, tirent à distance, contournent, battent en retraite.

## Identité cyberpunk
Armes à feu, de mêlée technologiques et énergétiques, drones, grenades, gadgets, boucliers, implants (vitesse, perception, résistance, précision, puissance, piratage, récupération), piratage en combat, camouflage optique.

## Progression
Expérience, niveaux, points et arbre de talents, passifs, équipements à caractéristiques, raretés, modifications d'armes, synergies. Équilibrage : aucune combinaison systématiquement dominante.

## Adversaires et contenus
Gangs, mercenaires, forces de sécurité, robots et drones, soldats augmentés, créatures extraterrestres, boss à phases. Progressivement : duels, groupes, infiltration, embuscades, arènes, donjons, boss, événements dynamiques. PvP et multijoueur plus tard (architecture prête, sans retarder la version jouable).

## Caméras
Fonctionnel en 1re et 3e personne ; changer de caméra ne réinitialise ni le combat, ni la cible, ni une compétence en cours (déjà garanti par CameraRig : l'état de jeu ne dépend pas du mode).

## Prototype à livrer en premier (critères de validation de la phase 7)
1. Une arme de mêlée et une arme à distance.
2. Un système de ciblage.
3. Une barre de compétences.
4. Trois compétences différentes.
5. Une ressource de combat.
6. Des cooldowns fonctionnels.
7. Des ennemis avec IA simple.
8. Une esquive et une attaque directe.
9. Un ennemi élite ou mini-boss.
10. Une interface tactile testée sur Android.

## Architecture prévue
- `combat/CombatManager` : règles pures (dégâts, effets, cooldowns, ressources), sans dépendance au rendu, donc testables et réutilisables côté serveur pour le multijoueur.
- `combat/Targeting`, `combat/ActionBar`, `combat/skills/*.js` (une compétence = un fichier de données et d'effets, ajout sans toucher au moteur), `npc/EnemyAI`.
- Rapports de test : distinguer « testé en jeu », « vérifié dans le code », « pas encore testé ».
