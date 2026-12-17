# NOVA — The Living Cyberpunk Universe

RPG 3D cyberpunk en temps réel, jouable dans le navigateur (mobile d'abord). Projet indépendant.

- Version : 0.1.0 (phase 1 : contrôleur, deux caméras, commandes tactiles, sauvegarde locale)
- Architecture et plan : [ARCHITECTURE.md](ARCHITECTURE.md)
- Spécification du combat : [docs/COMBAT-SPEC.md](docs/COMBAT-SPEC.md)

## Lancer en local

```
python3 -m http.server 8080      # puis http://localhost:8080
node tests/phase1.test.js        # tests automatisés (Playwright + Chromium)
```

Three.js (licence MIT) est embarqué dans `vendor/`.
