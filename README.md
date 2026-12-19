# NOVA — The Living Cyberpunk Universe

RPG 3D cyberpunk en temps réel, jouable dans le navigateur (mobile d'abord). Projet indépendant.

- Version : 0.7.1 (correctif du moteur vestimentaire après 0.7.0-A : aperçu de la garde-robe sur un studio neutre, résille à mailles constantes, escarpins remodelés, lingerie sans couture à bonnets lisses et bords nets, hauts en vraies pièces modelées, haut par-dessus le short, pantalon sans marque de culotte, jupe d'un seul tenant). Version précédente : 0.7.0-A, conservée comme point de retour (commit `c182fe5`).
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
