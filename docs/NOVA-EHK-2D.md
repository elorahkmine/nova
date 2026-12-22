# NOVA EHK — essai 2D isométrique (ABANDONNÉ le 22 décembre 2026)

> Document d'archive. Le propriétaire a décidé le retour définitif à la 3D : qualité graphique, décors, collisions et immersion insuffisants en 2D. Rien de ce qui suit n'est le plan en vigueur.

Décision du propriétaire (décembre 2026) : la direction 3D est abandonnée. La 0.10.0 (étiquette git `v0.10.0`) reste en ligne à la racine du site et sert de point de retour. Budget : 0 €.

## 1. Architecture 2D retenue

- **Canvas 2D natif**, modules ES, aucune dépendance, aucun outil de build. Dossier `2d/` : `index.html` (interface), `game.js` (état du monde, règles, entrées, sauvegarde), `art.js` (dessin).
- **Monde en coordonnées de tuiles**, projection isométrique 2:1 (tuile 96×48) faite uniquement au moment du dessin. L'état du jeu ne dépend pas de l'affichage : un joueur distant sera une entité de plus dans la même liste. C'est ce qui garde la porte ouverte au réseau.
- **Sol mis en cache** par blocs de 8×8 tuiles ; décors et personnages triés par profondeur (`x + y`) à chaque image.
- **Graphismes** : pour l'instant dessinés par le code (vectoriel, donc nets à toute résolution et 0 octet d'assets). Le dessin passe par une seule interface (`drawHuman`, `makeProps`, `drawTile`) : remplacer par de vraies planches de sprites ne touchera pas au jeu.
- **Sauvegarde** : même base IndexedDB et même fiche que la 3D ; le 2D ajoute le champ `ehk2d` et met à jour la progression (niveau, crédits, sac, quêtes) en une seule transaction. Rien n'est effacé.

## 2. Garder Three.js ?

Possible (caméra orthographique + plans texturés), mais écarté : 700 Ko de moteur et un pipeline WebGL pour afficher des images plates, tri de transparence plus délicat, consommation plus forte sur téléphone modeste. Canvas 2D fait la même chose avec zéro dépendance. Three.js reste dans le dépôt tant que la version 3D est en ligne ; si un jour des effets lourds (milliers de particules) l'exigent, on pourra passer le rendu en WebGL 2D sans toucher à l'état du jeu.

## 3. Réutilisable / à adapter

| Réutilisé tel quel | Adapté | Abandonné pour la direction finale |
|---|---|---|
| Dépôt, site GitHub Pages, PWA | Combat (règles reprises, affichage refait) | Rendu Three.js, shaders, météo 3D |
| Sauvegardes IndexedDB (même fiche) | Quêtes, butin, équipement, sac (données identiques) | Modèles MakeHuman, garde-robe 3D |
| Méthode de test (Playwright) | Contrôles (joystick, clavier, clic) | Véhicules, intérieurs 3D |
| Contenu du Val d'Aurore (zones, monstres, doyenne) | Interface (mobile paysage) | Caméra 3D |

## 4. Migration progressive

1. **0.11 (fait)** — prototype : Val d'Aurore en isométrique, héros, Lyra, 3 monstres, combat 3 modes, x1/x2/x4, quêtes, butin, sauvegarde partagée.
2. **0.12** — héros et partenaires : 2 partenaires de plus, classes, animations par arme, tenues et équipement visibles, personnalisation des partenaires, premier donjon.
3. **0.13** — vrais sprites anime HD (assets libres vérifiés ou dessinés), deuxième région.
4. **0.14** — multijoueur réel (comptes, déplacements synchronisés, chat, groupes), validé avec deux vrais comptes.
5. **Ensuite** — guildes, commerce, boss de monde, relations, Items X ; le 2D devient l'entrée principale du site et la 3D passe en archive (après accord).

## 5. Risques

- **Qualité « anime HD »** : le dessin par code ne l'atteindra pas ; il faudra des sprites, gratuits et sous licence vérifiée, ou produits à la main. C'est le plus gros risque.
- **Vitesses x2/x4 et multijoueur** : incompatibles dans une zone partagée ; elles devront être limitées aux instances solo/groupe.
- **Performances mobiles** : non mesurées sur un vrai téléphone.
- **Triche** : sans serveur d'autorité, la progression locale est modifiable ; à traiter avec le multijoueur.
- **Deux versions en parallèle** : la même fiche de sauvegarde est écrite par la 3D et la 2D ; les écritures 2D sont atomiques et limitées à leurs champs.
