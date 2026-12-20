# NOVA — The Living Cyberpunk Universe

RPG 3D cyberpunk en temps réel, jouable dans le navigateur (mobile d'abord). Projet indépendant.

- Version : 0.8.1 (une pose distincte par geste : saluer, discuter, flirter, câlin, embrasser, baiser romantique, câlin par derrière ; distance réglée sur les corps ; scènes à états) — 0.8.0 : (premières fonctionnalités jouables du plan d'accélération : habitacle et caméra du véhicule refaits, bras au repos ramenés le long du corps, relations entre adultes — aborder, discuter, flirter, câlin, baiser, couple, accompagner —, gestes à deux dans une voiture arrêtée, premier combat PvE dans une arène d'entraînement)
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
