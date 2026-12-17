# NOVA — The Living Cyberpunk Universe

RPG 3D cyberpunk en temps réel, jouable dans le navigateur (mobile d'abord). Projet indépendant.

- Version : 0.3.0 (personnages humains animés, halo lumineux, chaussée mouillée, façades en relief, transfert de sauvegarde)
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
```

Three.js (licence MIT) est embarqué dans `vendor/`.
