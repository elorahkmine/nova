# NOVA EHK

MMORPG 3D en cours de construction (fantasy, dark fantasy et science-fiction), jouable dans le navigateur, mobile d'abord. Projet indépendant.
NOVA EHK est bâti sur la plateforme de NOVA : même dépôt, même moteur, mêmes sauvegardes. L'ancienne ville cyberpunk reste jouable (« la Cité oubliée », par le portail).

- **Direction : MMORPG 3D.** L'essai 2D isométrique (0.11.0, dossier [`2d/`](2d/), branche `archive-2d-0.11.0`) est abandonné et conservé comme archive ; voir [docs/NOVA-EHK-2D.md](docs/NOVA-EHK-2D.md). La base 3D de référence est la 0.10.0 (branche `archive-v0.10.0`).
- Version : 0.13.0 — écran d'accueil (Nouvelle partie, Continuer, Choisir son personnage, Paramètres, Options graphiques, Compte), création du héros en 3D (visage, coiffure, yeux, morphologie, teint, vêtements, armure, cape, coiffe), cinq classes de départ (Guerrier, Mage, Assassin, Archer, Paladin), introduction, tutoriel, habitants du hameau, thème musical. L'ancienne ville cyberpunk n'est plus un lieu du jeu : son code reste dans le dépôt (accès technique `?zone=cite` pour les anciens tests), aucun portail n'y mène. Test : `tests/phase15.test.js`.
- Version précédente : 0.12.0 — collisions complètes du Val d'Aurore (testées obstacle par obstacle), interface de MMORPG (plaque vie/mana/XP, équipe, minimap, carte, sac, quêtes, journal, menu), Lyra première partenaire de combat, modes manuel / semi-automatique / automatique en x1, x2, x4, ciel et météo propres au val, brume, lucioles d'arcane, îles célestes, tour du Nord.
- Version précédente : 0.10.0 — première région, le Val d'Aurore : hameau, classe Guerrier, monstres dans le décor, combat en monde ouvert (manuel, automatique, x1/x2/x4), butin à raretés, équipement, quêtes.
- Plan de transformation en MMORPG : [docs/NOVA-EHK.md](docs/NOVA-EHK.md)

- Version précédente : 0.9.0 (activités : livraisons en voiture rémunérées, bar — commander un verre, piste de danse —, crédits affichés ; passants : offrir un verre, danser ensemble ; combat : trois types d'ennemis et un boss, coup lourd à esquiver ; caméra du véhicule vérifiée sous tous les angles) — 0.8.1 : une pose par geste romantique
- Ce qui existe et ce qui reste à faire : [ROADMAP.md](ROADMAP.md)
- Architecture et plan : [ARCHITECTURE.md](ARCHITECTURE.md)
- Spécification du combat : [docs/COMBAT-SPEC.md](docs/COMBAT-SPEC.md)

## Jouer

https://elorahkmine.github.io/nova/

## Publier

Le site est servi par GitHub Pages depuis la branche `gh-pages`. Publier = pousser `main` vers `gh-pages` :

```
git push origin main:gh-pages
NOVA_URL=https://elorahkmine.github.io/nova/ node tests/phase1.test.js   # vérifie le site publié
```

## Lancer en local

```
python3 -m http.server 8080      # puis http://localhost:8080
node tests/phase1.test.js        # contrôleur, caméras, tactile, sauvegarde
node tests/phase2.test.js        # quartier, jour/nuit, bar, sièges, voiture, audio, compatibilité des sauvegardes
node tests/phase3.test.js        # garde-robe, apparence, tenues, plusieurs personnages
node tests/phase4.test.js        # créateur de personnages (morphologie, visage, tenues modelées)
node tests/phase5.test.js        # lingerie modelée, silhouettes types, bornes adultes, anciennes sauvegardes
node tests/phase6.test.js        # confort visuel (halo, exposition, reflets), logement, dressing, miroir
```

Three.js (licence MIT) est embarqué dans `vendor/`.
