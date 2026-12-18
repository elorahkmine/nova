# NOVA — The Living Cyberpunk Universe

RPG 3D cyberpunk en temps réel, jouable dans le navigateur (mobile d'abord). Projet indépendant.

- Version : 0.7.0-A (phase A du cycle 0.7 — stabilisation du personnage et de la garde-robe : moteur de couches central, quatre coupes de mini-short, lingerie seamless, résille régulière, escarpins à talons). Les phases B à E (vie quotidienne, combat PvE, progression, monde vivant) ne sont pas commencées.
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
