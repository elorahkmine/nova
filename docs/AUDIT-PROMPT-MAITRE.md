# NOVA EHK — audit du dépôt face au prompt maître (version 0.14.0)

État réel du jeu, exigence par exigence. « Fait » signifie : jouable et couvert par un test automatique du dépôt (`tests/`).
Aucune ligne ne s'appuie sur un essai sur téléphone réel : il n'y en a pas eu.

## Personnages

| Exigence | État | Détail |
|---|---|---|
| Héros masculin personnalisable en 3D, rotation, aperçu immédiat | Fait | Visage (6 modèles), sourcils, coiffure, couleurs, yeux, teint, morphologie, taille, musculature, vêtements, armure, cape, coiffe |
| Cicatrices, tatouages, voix, animations au choix | Manque | Aucun réglage |
| Plusieurs personnages par compte | Fait (local) | 6 emplacements sur l'appareil ; pas de compte en ligne |
| Un seul personnage par classe | Fait (0.14) | Les classes déjà prises sont grisées à la création |
| Classes Guerrier, Mage, Assassin, Archer, Paladin, Polyvalent | Fait | Statistiques, portée, cadence, soin, arme, projectile propres |
| Compétences, animations et style de combat propres à chaque classe | Partiel | Les six classes partagent les mêmes six actions ; seuls noms, chiffres et portée changent |
| Classes secrètes, légendaires, évolutions rares | Manque | |

## Partenaires

| Exigence | État | Détail |
|---|---|---|
| Partenaires féminines adultes, personnalité, classe, histoire, progression | Fait (0.14) | 7 partenaires, 5 rôles, niveau et étoiles individuels |
| Équipement propre à chaque partenaire | Manque | |
| Recrutement par rencontre, quête, invocation | Fait (0.14) | Lyra (rencontre), Séréna (quête), 5 à l'invocation |
| Histoires personnelles, rencontres rares, découvertes secrètes | Manque | Un texte d'histoire par partenaire, pas de quête personnelle |
| Invocation gratuite, tickets, garantie légendaire | Fait (0.14) | Tickets gagnés en jeu, garantie à la 20e invocation, aucun achat réel |

## Équipe et combat

| Exigence | État | Détail |
|---|---|---|
| Équipe de cinq (héros + quatre partenaires) | Fait (0.14) | Équipe et réserve gérées dans l'onglet Équipe |
| Les partenaires combattent réellement | Fait (0.14) | Attaque à distance ou au contact, soin, protection ; elles peuvent tomber |
| Modes manuel, semi-automatique, automatique ; x1, x2, x4 | Fait | |
| Ordres tactiques, contrôle direct d'une partenaire, changement de personnage | Manque | |
| Combos | Partiel | Enchaînement de trois coups du héros |
| Compétences ultimes | Manque | |

## Progression

| Exigence | État | Détail |
|---|---|---|
| Niveau maximum 5 000 | Fait (0.14) | Héros et partenaires |
| XP, niveaux, statistiques | Fait | |
| Talents, spécialisations, évolutions, éveils | Manque | Les étoiles des partenaires sont la seule évolution |
| Défaite : petite pénalité | Fait (0.14) | 5 % de l'XP en cours et des crédits ; jamais de perte de niveau ni d'objet |
| Secours par d'autres joueurs | Manque | Dépend du multijoueur |

## Équipement

| Exigence | État | Détail |
|---|---|---|
| Armes, armures, bijoux ; raretés | Partiel | 3 emplacements ; commun, rare, épique, légendaire. Pas de mythique |
| Amélioration, fusion, enchantement, évolution | Manque | |
| Apparence indépendante des statistiques | Fait | L'apparence vient de la création, pas des objets équipés |
| Objets « X – Forcer le destin » | Manque | |

## Monde

| Exigence | État | Détail |
|---|---|---|
| Monde immense, plusieurs régions, villes, capitales | Manque | Une seule région : le Val d'Aurore (hameau, prairie, bois, ruines) |
| Pas de verrou par niveau, monstres à niveau fixe | Fait | Dans la région existante |
| Boss | Partiel | Un boss (golem des ruines) |
| Donjons à étages, donjons infinis, raids, boss mondiaux, monstres qui évoluent | Manque | |

## Multijoueur, guildes, économie

| Exigence | État | Détail |
|---|---|---|
| Vrais joueurs, comptes, sauvegarde en ligne, chat, groupes, guildes, commerce, PvP | Manque | Aucun serveur. Les écrans le disent ; rien n'est simulé |
| Sauvegarde persistante | Fait (local) | Sur l'appareil uniquement (IndexedDB) |
| Sécurité contre la triche | Manque | Impossible sans serveur : tout est dans le navigateur du joueur |
| Marché, enchères, métiers, boutiques | Manque | Seule la revente d'objets existe |

Le multijoueur exige un serveur et une base de données. Aucune infrastructure n'a été créée : décision à prendre par la propriétaire du projet
(un service gratuit existe, mais ses limites et ses conditions doivent être validées avant tout engagement).

## Activités, PNJ, relations

| Exigence | État | Détail |
|---|---|---|
| Maisons, récolte, artisanat, pêche, chasse, cuisine, montures | Manque dans le val | Des systèmes anciens (logement, véhicules, activités) existent dans le code de l'ancienne ville, non reliés au nouveau monde |
| PNJ avec routines, métiers, mémoire | Partiel | 4 habitants fixes avec dialogues ; pas de routine |
| Relations, romance, mariage | Manque dans le val | Un système de relations existe dans l'ancien code, à transposer |
| Quartiers et clubs adultes (suggéré, non graphique) | Manque dans le val | Idem : l'ancien bar existe dans le code archivé |

## Direction artistique, interface, histoire

| Exigence | État | Détail |
|---|---|---|
| Jour/nuit, météo, ambiance sonore, effets | Fait | Musique synthétisée |
| Bâtiments accessibles, intérieurs | Manque dans le val | Les maisons du hameau sont fermées |
| Graphismes ambitieux | Partiel | Style simple à facettes ; vêtements peints sur le corps |
| Interface paysage, vie, mana, mini-carte, sac, quêtes, carte, équipe, social, paramètres, marges d'encoche | Fait | |
| Histoire principale avec choix | Partiel | 3 quêtes linéaires, une introduction |

## Ordre de développement retenu

1. Partenaires et équipe de cinq (fait en 0.14.0).
2. Profondeur du combat : compétences propres à chaque classe, ultimes, ordres à l'équipe.
3. Équipement : rareté mythique, amélioration, objets X.
4. Deuxième région, donjon à étages, boss supplémentaires.
5. Transposition dans le nouveau monde des systèmes anciens (maisons, relations, activités, montures).
6. Multijoueur : après décision sur le serveur.
