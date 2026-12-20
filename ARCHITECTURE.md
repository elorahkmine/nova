# NOVA — Architecture et plan de développement

Version actuelle : **0.2.0**. Ce document est la référence technique ; il est mis à jour à chaque phase.
Spécification détaillée du combat (phase 7) : [docs/COMBAT-SPEC.md](docs/COMBAT-SPEC.md).

## 1. Principes

- **Aucune étape de build** : modules ES natifs + Three.js embarqué (`vendor/`). La racine du dépôt est le site ; n'importe quel hébergeur statique le sert tel quel.
- **Un module = une responsabilité**, une interface publique réduite. Les modules ne se connaissent pas entre eux : `main.js` les assemble, `EventBus` transporte les événements.
- **Logique séparée du rendu** : contrôleur, collisions, sauvegardes (et plus tard événements, combat, relations) ne dépendent pas du moteur 3D pour leurs règles.
- **Jamais de réécriture** : chaque phase ajoute des modules ou étend les interfaces existantes ; les tests des phases précédentes doivent continuer à passer.

## 2. Structure des dossiers

```
(racine du dépôt)
  index.html            page d'entrée, HUD, import map
  style.css             interface (mobile paysage d'abord, zones de sécurité)
  manifest.webmanifest  PWA (plein écran, paysage)
  sw.js                 service worker (réseau d'abord, cache hors ligne)
  vendor/               three.module.min.js (r170, MIT)
  src/
    main.js             assemblage + boucle
    core/               Settings (profils graphiques), EventBus, Loop
    render/             Renderer (WebGL, scène, caméra, redimensionnement)
    world/              World (quartier, colliders), Weather (pluie GPU)
    character/          Character (corps articulé + animation procédurale)
    player/             PlayerController (déplacement, saut, collisions)
    camera/             CameraRig (1re / 3e personne, obstacles, transition)
    input/              InputManager (clavier, souris, tactile)
    ui/                 UIManager (chargement, HUD, paramètres)
    save/               SaveManager (IndexedDB par personnage)
  tests/                tests automatisés en navigateur réel (Playwright)
  docs/                 spécifications détaillées par système
```

Modules prévus (créés dans leur phase) : `creator/` CharacterCreator, `animation/`, `interaction/` InteractionManager, `vehicle/`, `combat/`, `events/` EventManager + DecisionEngine, `quest/`, `relationship/`, `inventory/`, `economy/`, `cloud/` CloudSync, `audio/`, `npc/`.

## 3. Contraintes WebGL mobile retenues

| Contrainte | Réponse dans le code |
|---|---|
| GPU limité, écrans très denses | `pixelRatio` plafonné par profil (1 / 1,5 / 2) |
| Coût des lumières dynamiques | nombre de lumières ponctuelles plafonné par profil ; néons en matériaux émissifs non éclairés |
| Coût des ombres | désactivées en Performance ; une seule lumière à ombres, zone qui suit le joueur |
| Appels de dessin | matériaux et textures partagés ; instanciation + fusion par pâté prévues en phase 2 |
| Mémoire texture | textures générées par canvas (quelques Ko) ; atlas et KTX2 à l'arrivée d'assets réels |
| CPU faible | pluie animée dans le vertex shader ; collisions boîtes simples ; pas de temps borné |
| Perte de contexte WebGL | rendu suspendu puis repris, pas de plantage |
| Onglet en arrière-plan | entrées remises à zéro, sauvegarde immédiate |
| Tactile | Pointer Events multi-doigts, `touch-action: none`, zones de sécurité `env(safe-area-inset-*)` |
| Performances variables | profil « Automatique » : estimation matérielle puis mesure FPS réelle et descente d'un cran |

Chargement progressif par zones (streaming de quartiers, intérieurs chargés à l'entrée) : phases 2 et 5.

## 4. Hébergement

NOVA possède son propre dépôt (`elorahkmine/nova`), son propre site et son propre déploiement. Il ne partage aucune infrastructure avec un autre projet.

| Solution gratuite | Atouts | Limites | Décision |
|---|---|---|---|
| **GitHub Pages** | HTTPS, URL permanente, déploiement par simple push | site statique seulement, dépôt public | **retenu pour le jeu** |
| Cloudflare Pages / Netlify | CDN, prévisualisations | compte supplémentaire | solution de repli |

Le site est la racine du dépôt (chemins relatifs partout, aucun build). Le backend cloud de la phase 11 sera un projet neuf, dédié à NOVA.

## 5. Sauvegardes

- **Local (phase 1, en place)** : IndexedDB `nova` → store `characters`, une entrée par personnage :
  `{ id, schema, updatedAt (ISO 8601), position{x,y,z}, yaw, camYaw, cameraMode }`. Sauvegarde toutes les 5 s, à la mise en arrière-plan et à la fermeture. Une écriture est refusée si l'entrée stockée est plus récente que celle chargée (autre onglet).
- **Réglages** : `localStorage["nova.settings"]` (par appareil, non synchronisés).
- **Cloud (phase 11)** : backend gratuit (Supabase ou Firebase, à trancher en phase 11), authentification, un document par personnage + historique des N dernières versions. Résolution de conflit par `updatedAt` + numéro de révision ; en cas de divergence, on demande au joueur, jamais d'écrasement silencieux. Le jeu reste jouable hors ligne sur les données locales.
- **Multijoueur futur** : chaque personnage a déjà un identifiant et un état sérialisable indépendant du rendu.

## 6. Phases et critères de validation

| Phase | Contenu | Validé quand |
|---|---|---|
| 1 | Fondations, contrôleur, 2 caméras, tactile, sauvegarde locale, PWA | tests `phase1.test.js` verts + essai sur téléphone réel via l'URL publique |
| 2 | Premier quartier détaillé (identité, rues, mobilier, streaming) | 30 FPS stables sur téléphone milieu de gamme, profil Équilibré |
| 3 | Créateur de personnage, plusieurs personnages, tenues | création, sauvegarde et changement de personnage sans perte |
| 4 | Animations squelettiques, interactions contextuelles | s'asseoir, saisir, ouvrir une porte sans menu |
| 5 | Bâtiments visitables, intérieurs, vitres | entrée/sortie sans écran de chargement bloquant |
| 6 | Véhicules (conduite, collisions, sièges) | aucun véhicule ne traverse un obstacle |
| 7 | Combat hybride (voir COMBAT-SPEC) et progression | prototype en 10 points jouable au tactile |
| 8 | PNJ, cycle jour/nuit, météo, simulation par niveaux | population visible sans chute de FPS |
| 9 | Relations et narration mature (adultes consentants, fondu narratif, rien d'explicite) | arcs relationnels persistants |
| 10 | Monde étendu : nature, désert, espace | voyage entre zones intégré |
| 11 | Comptes et sauvegarde cloud | conflit de sauvegarde géré sans perte |
| 12 | Optimisation, publication finale, préparation multijoueur | audit performances + PWA installable |

## 7. Lancer et tester

```
python3 -m http.server 8080      # puis http://localhost:8080
node tests/phase1.test.js        # tests (Playwright + Chromium)
```

## Ajouts de la version 0.2.0

| Module | Rôle |
|---|---|
| `src/world/Batch.js` | Fusion de toute la géométrie fixe par matériau (≈150 appels de dessin pour le quartier entier). |
| `src/world/Textures.js` | Textures procédurales (façades + carte émissive des fenêtres, vitrines, enseignes, asphalte mouillé, panneaux). |
| `src/world/World.js` | Quartier 3×3 îlots : 4 familles d'immeubles, place centrale, mobilier, enseignes, reflets, limites. Déclare `colliders`, `interactables`, `sidewalkLoops`. |
| `src/world/Interior.js` | Intérieur du SYNTH//BAR (porte automatique, comptoir, canapés, sièges utilisables). |
| `src/world/Sky.js` | Horloge du monde → ciel, soleil/lune, brouillard, exposition, éclairage nocturne. |
| `src/interaction/InteractionManager.js` | Choisit l'objet utilisable le plus pertinent ; un seul bouton d'action contextuel. |
| `src/npc/NpcManager.js` | Passants (boucles de trottoir, pauses, évitement du joueur), habitants du bar, simulation par niveaux de distance. |
| `src/vehicle/Vehicle.js` | Voiture : conduite arcade, collisions par 3 cercles, monter / descendre. |
| `src/audio/AudioManager.js` | Son entièrement synthétisé (pluie, ville, pas, porte, moteur, musique du bar), 4 volumes. |

Sauvegarde : schéma 1 inchangé ; champs ajoutés facultatifs (`clock`, `vehicle`). Une sauvegarde 0.1.0 est reprise telle quelle
(si l'ancienne position tombe dans un nouveau mur, retour au point de départ).

Le combat (docs/COMBAT-SPEC.md) arrivera dans `src/combat/` et s'appuiera sur `interactables`, `colliders` et le bouton d'action existants.

## Ajouts de la version 0.3.0

| Élément | Rôle |
|---|---|
| `src/character/Human.js` | Personnages humains (corps, coiffure, animations) ; même interface que `Character.js`, qui reste le modèle de secours. `makeCharacter()` choisit. Tenue = zones déduites du squelette, colorées par le « look ». |
| `assets/human/` | Corps homme/femme (version détaillée pour le joueur, allégée pour les passants), coiffures, 22 animations. Licence CC0 (Quaternius), textes de licence joints. |
| `vendor/addons/` | Modules officiels three.js r170 : chargeur glTF, post-traitement (halo lumineux). |
| `Textures.js` | Chaussée mouillée (flaques issues d'un relief), `relief()` : normales et brillance des façades. |
| `SaveManager.js` | `exportCode` / `importCode` : transfert de sauvegarde par code texte. |

## Ajouts de la version 0.4.0

| Élément | Rôle |
|---|---|
| `src/character/Wardrobe.js` | Données pures : emplacements (haut, bas, collants, chaussures, gants), coupes, matières, palettes, format du « look », `normalizeLook()` (compatibilité des anciennes sauvegardes), tenues aléatoires des passants. |
| `Human.js` | Vêtements rendus par zones du corps (poids du squelette) : coupe = zones couvertes, matière = brillance / motif (résille, dentelle, fibre lumineuse). `applyLook()` change tout à chaud ; seul le changement de silhouette recrée le corps. Le modèle garde toujours ses sous-vêtements de base. |
| `src/ui/WardrobeUI.js` | Écran Personnage & garde-robe (aperçu 3D tournant, vues corps / visage, tenues enregistrées, liste des personnages). Ne connaît pas le rendu : passe par une petite API fournie par `main.js`. |
| `SaveManager.js` | `list`, `create`, `remove` : un enregistrement par personnage ; le personnage actif est mémorisé dans `localStorage["nova.slot"]`. Champs ajoutés au schéma 1 (facultatifs) : `name`, `look`, `outfits`. |

## Ajouts de la version 0.5.0 — créateur de personnages

Le corps de la version 0.4 (Quaternius) n'avait aucune forme de morphologie ni os de visage : il a été remplacé par le
maillage de base de MakeHuman (domaine public CC0), prévu pour cela. Les animations Quaternius sont conservées.

| Élément | Rôle |
|---|---|
| `src/character/Morphs.js` | Données pures : 101 curseurs (39 pour le corps, 62 pour le visage) et les formes MakeHuman qu'ils pilotent. |
| `src/character/Human.js` | Déplace les sommets au moment où un look est appliqué (pas de calcul par image), recalcule les articulations, pose les pièces modelées, retire du corps les triangles cachés par la tenue. |
| `src/character/Wardrobe.js` | Format du look (version 3) et conversion des looks plus anciens (carrure → corpulence, anciennes coiffures). |
| `assets/mh/human.bin` | Corps des deux sexes, 200 formes, squelette de 53 os, poids. |
| `assets/mh/pieces.bin`, `assets/mh/tex/` | 10 coiffures, 8 sourcils, cils, 12 tenues, 6 paires de chaussures, 6 peaux. Chaque sommet d'une pièce est attaché à trois sommets du corps : la pièce suit toute morphologie. |
| `assets/mh/anims.bin` | Les 22 animations, recalculées pour le nouveau squelette ; la hauteur du bassin s'adapte à la longueur des jambes. |
| `tools/` | Outils hors ligne qui fabriquent ces fichiers à partir des sources MakeHuman (`build-human`, `build-pieces`, `build-anims`). Sources et licences : `assets/mh/LICENCE.txt`. |

Sous toute tenue le corps porte des sous-vêtements dessinés par le matériau de peau : aucune combinaison ne peut produire de nudité explicite.
Tests : `node tests/phase4.test.js`.

## Ajouts de la version 0.5.1 — lingerie modelée et morphologie bornée

Retour de test sur téléphone : sous-vêtements peints rejetés, curseurs pouvant donner des corps incohérents, posture raide.

| Élément | Rôle |
|---|---|
| `tools/build-pieces.mjs` | Ajoute la lingerie, les bas et des bottes venus des packs communautaires MakeHuman (licence lue dans chaque fichier : CC0 ou CC BY uniquement, crédits écrits dans `assets/mh/CREDITS.txt`). Calcule, pour chaque pièce, la peau réellement recouverte (rayons le long des normales, sur les deux corps de base) : sous une tenue elle est retirée, sous la lingerie elle est repérée pour être « repliée ». Fond les détails anatomiques des peaux dans la peau voisine. |
| `src/character/Wardrobe.js` | Look version 4 : `bra`, `panty`, `hose` (modèle, couleur, matière). Les looks 0.5.0 (`under`) sont convertis en gardant couleur et matière. `HEIGHT` et `ADULT_HEIGHT` bornent la taille. |
| `src/character/Morphs.js` | `GAIN` : amplitude réelle de chaque curseur du corps (depuis la 0.6.0 la course est affichée de 0 à 100 %, neutre à 50 % pour les curseurs bilatéraux). `BODY_PRESETS` : silhouettes types par sexe. |
| `src/character/Human.js` | Emplacements `bra`, `panty`, `hose`, `belt` ; une pièce de lingerie n'est pas dessinée quand un vêtement la recouvre. Sous la lingerie la peau est rentrée de 7 mm (et retirée au cœur des pièces opaques) : elle ne traverse pas. Taille finale ramenée dans une plage adulte. Semelles posées au sol (`lift`), posture au repos corrigée (`POSE`). Les sous-vêtements peints de la 0.5.0 ne servent plus que de filet de sécurité si une pièce manque. |
| `src/ui/WardrobeUI.js` | Onglet « Lingerie » (ensembles coordonnés, modèle, matière, couleur, bas, aperçu sans la tenue) ; silhouettes types dans l'onglet « Corps ». |
| `ROADMAP.md` | Ce qui existe, ce qui reste à faire, dans l'ordre de travail convenu. |

Tests : `node tests/phase5.test.js`.

## Ajouts de la version 0.6.0 — confort visuel et logement du joueur

Retour de test sur téléphone : reflets et halos trop agressifs, y compris dans l'écran de personnalisation ; la personnalisation
ne doit plus se faire uniquement depuis un menu ouvert dans la rue.

Audit de l'éclairage : l'éblouissement venait de l'addition d'une exposition élevée la nuit (1,25), d'un halo au seuil bas
(tout ce qui dépassait 0,58 rayonnait, donc aussi les murs clairs et la peau), de vitres et carrosseries presque miroir
(rugosité 0,05, métal 0,9) et d'une carte d'environnement à pleine intensité.

| Élément | Rôle |
|---|---|
| `src/core/Settings.js` | Réglages `bloom`, `glow`, `exposure`, `reflections` (appliqués à chaud), `shadowQ`, `texQ` (appliqués au rechargement ; `texQ` règle la netteté du filtrage, pas la résolution). `effective()` : profil + réglages indépendants. Préréglages `FX_DEFAULTS` et `FX_COMFORT`. |
| `src/render/Renderer.js` | Halo : force divisée par deux et réglable (coupé à 0), seuil lié à l'éclat des néons, réduit en intérieur (`soft`). `calm` : vestiaire ouvert, halo et reflets réduits pour juger les couleurs. |
| `src/world/Sky.js` | Exposition par heure abaissée (1,0 la nuit) et multipliée par le réglage ; intensité des reflets d'environnement réglable. |
| `src/world/World.js` | `setGlow()` : un seul facteur pour néons, enseignes, fenêtres, lampadaires et lampes d'intérieur. Matériaux moins brillants (vitres, trottoirs, chaussée, cuir, métal). Matériau `plaster` pour les murs intérieurs. |
| `src/world/Home.js` | Appartement au rez-de-chaussée du lot voisin du bar. Le tirage aléatoire du quartier est conservé (`keepDraw`) : aucun autre bâtiment ne change. Objets utilisables `dressing`, `mirror`, `mood`. Miroir : `Reflector` de Three.js (licence MIT, `vendor/addons/objects/`), rendu une image sur deux, seulement quand le joueur est dans la pièce et jamais sur le profil Performance. Les lampes de l'appartement sont éteintes quand le joueur est à plus de 32 m. |
| `src/main.js` | Les objets `dressing` et `mirror` ouvrent le vestiaire sur place (`show.place`) : le joueur se place au point d'essayage devant le meuble, la caméra se met côté pièce, la position d'origine et le contrôle reviennent à la fermeture. L'ambiance lumineuse est enregistrée dans la sauvegarde (`home.mood`). |
| `src/ui/WardrobeUI.js`, `style.css` | Aperçu plus large que le panneau, boutons − / + autour de chaque curseur, valeur en %, vues Face / Profil / Dos. |

Tests : `node tests/phase6.test.js`.

## Ajouts de la version 0.6.1 — passe de correction

Une passe de stabilisation, sans refonte : chaque défaut a été reproduit en jeu, mesuré, puis corrigé à sa cause.

| Défaut constaté | Cause technique | Correction |
|---|---|---|
| Pieds et semelles 3 à 4 cm sous le sol | La hauteur du personnage était calculée sur la pose de repos (`lift`), pas sur la pose réellement animée | `Human.update` relève à chaque image la semelle la plus basse de la pose jouée (`soles`, points bas du pied ou de la chaussure liés aux os) et pose le personnage dessus |
| Bords de chaussures déchirés, rayures sur le cou-de-pied | Un triangle du corps disparaît dès qu'un de ses sommets est masqué : le rang de bordure ouvrait un trou. Masque de neutralisation de la peau lu sur 3 canaux au lieu d'un | `tools/build-pieces.mjs` : le rang de bordure est conservé et rentré sous la chaussure ; masque lu sur un seul canal |
| Posture voûtée après s'être relevé, chute depuis un tabouret, pieds sous le plancher une fois assis | `gesture()` remettait `current` à zéro : l'animation en boucle précédente restait à plein poids et se mélangeait. Assise posée sans tenir compte du sol | `play()` fond depuis l'animation réellement en cours et éteint toute autre ; `PlayerController.sit/seatAt/rise/stand` : approche, assise, lever, puis debout devant le siège ; contrainte des semelles au sol |
| Mains dans les hanches et les cuisses | Bras animés pour une silhouette moyenne | `Human.reshape` mesure le gabarit du tronc par tranche de hauteur (`girth`) ; `update` écarte chaque bras de ce qu'il faut (`armOut`), morphologie par morphologie |
| Porte du logement coulissante | — | `Home.js` : vantail unique sur charnières, huisserie, poignée, rotation à 90°, collision fermée / ouverte, attente si le joueur est dans le débattement |
| Miroir pixellisé, absent en profil Performance | Cible de rendu carrée étirée, sans lissage, rafraîchie une image sur trois | `Reflector` au format du miroir, lissé (4 échantillons) quand l'appareil le permet, à chaque image près du miroir ; définition réduite mais propre en Performance |
| Lingerie qui disparaît sous un vêtement, mailles sous la culotte | L'ordre des couches était un simple ordre d'affichage | `Wardrobe.LAYERS` : sous-vêtements, collants, body, bas, hauts, chaussures. La lingerie reste portée : sous un vêtement opaque elle n'est plus que relief, sous un vêtement ajouré ses mailles passent par-dessus (`uOver`) |
| Bords de lingerie traversés par la peau | La peau n'était rentrée que sous le cœur des pièces | Le repli (`tuck`) va jusqu'au rang de bordure et sous les bandes étroites |
| Mini-short = culotte peinte plus large | Zone peinte sur la peau | Pièce modelée générée par l'outil (`makeShort`) : deux jambes, ceinture, ourlets, épaisseur ; elle suit la morphologie comme les autres pièces ; denim, cuir ou tissu |

### Bâtiments

Audit (relevé en jeu, `world.lots`) : 14 bâtiments dans le quartier jouable, plus la ceinture de tours lointaines (décor). Avant la 0.6.1,
2 étaient visitables (bar, logement) ; les 12 autres n'ont que des vitrines peintes, sans porte ni interaction, et un volume de collision plein.

`src/world/Venues.js` est un intérieur réutilisable : gros œuvre commun (salle creusée dans le rez-de-chaussée, vitrine, porte coulissante
automatique, sol, plafond, collisions) écrit dans le repère de la façade, donc posable sur n'importe quelle face d'un terrain ; aménagement
selon l'activité (`market`, `boutique`, `noodles`). Une seule lampe sert tous ces intérieurs (elle suit le joueur) : coût constant.
Ouvrir un bâtiment de plus = une ligne dans `VENUES`. Le tirage aléatoire du quartier est conservé (`keepDraw`).

| Bâtiment | État |
|---|---|
| SYNTH//BAR, logement du joueur | Visitables (0.3.0, 0.6.0) |
| DATA BAZAAR (commerce), CHROME ATELIER (boutique, cabine d'essayage), KAIJU NOODLES (restaurant) | Visitables depuis la 0.6.1 |
| 9 autres immeubles (tours, résidences, ateliers) | Décoratifs — à ouvrir : club, hôtel, clinique, garage, arcade |

Tests : `node tests/phase7.test.js`.

## Ajouts de la version 0.7.0-A — stabilisation du personnage et de la garde-robe (phase A)

| Fichier | Rôle |
|---|---|
| `src/character/Wardrobe.js` | Chaque coupe porte sa géométrie (`h` : ourlets en repères anatomiques, `a` : fin de manche, `n` : encolure ; `cutShape()`). `layers()` donne l'ordre des couches peintes ; `dress()` est la logique centrale de superposition : soutien-gorge lisse sous un haut opaque, culotte masquée sous un short modelé, bas masqués sous un pantalon. Aucune exception ailleurs dans le code. |
| `src/character/Human.js` | `garmentAttributes()` calcule une fois par silhouette deux attributs de sommet : `nvG` (hauteur anatomique, position le long du bras, encolure) et `nvL` (trame des mailles autour de l'axe réel de chaque jambe). Le shader de peau dessine jusqu'à six couches (`uLay*`) à bords lissés. Les pièces portées sous des collants lisent la même trame à leur position de repos (`legAt`). Talons : `p.heel` incline le pied, l'appui au sol existant règle la hauteur. |
| `tools/build-pieces.mjs` | Pièces générées depuis le corps (CC0) : `makeShort()` paramétré (4 coupes), `cutSurface()` + `writePiece()` (découpe d'une surface suivant un champ, lissage en membrane), `makeLingerie()`, `makePumps()`. |

Reconstruction des pièces : `node tools/build-pieces.mjs <makehuman> <mpfb/data> <packs>` (sources CC0, voir `assets/mh/CREDITS.txt`).

Tests : `node tests/phase8.test.js`.

## Ajouts de la version 0.7.1 — correctif du moteur vestimentaire

- **Aperçu de la garde-robe** (`src/main.js`) : tant que la garde-robe est ouverte, le décor est masqué image par image et le personnage est présenté sur un studio neutre, avec son propre éclairage ; le décor revient à la fermeture.
- **Pièces moulées sur un corps « sans pointe »** (`tools/build-pieces.mjs`, `noApex`) : soutiens-gorge sans couture et hauts sont taillés sur une copie du corps où la pointe de la poitrine est remplacée par une membrane tendue ; les sommets concernés sont rattachés à un triangle fixe du pourtour pour rester lisses sous toutes les morphologies.
- **Coupes géométriques** : encolures, emmanchures, dos et échancrures sont des lignes lisses (arrondis `smin`, `fillet`, `scoop`), jamais des seuils sur les poids des os (qui donnaient des bords en dents de scie). L'aine des culottes suit les poids du bassin lissés sur le maillage.
- **Lissage le long de la normale** : le lissage des pièces générées ne fait plus glisser les sommets sur la peau.
- **Hauts modelés** (`top_*`, `top_*_m`) : emplacement `top` de `Human`, choisi par `Wardrobe.dress()` ; sous un haut modelé, ni coupe peinte ni soutien-gorge ne sont dessinés. Une matière ajourée garde la coupe peinte et la lingerie visible.
- **Haut par-dessus le short** (`Human.fit`) : le short est ajusté avant le haut ; le bas du haut est alors écarté du corps de l'épaisseur de la ceinture.
- **Pantalon opaque** (`Wardrobe.dress`) : la culotte, entièrement cachée, n'est pas dessinée (aucune marque sous le tissu) ; sous un collant, elle reste portée.
- **Jupe** (`SKIRTS` dans l'outil) : au milieu, le tissu suit les deux jambes à parts égales (un seul pan, sans déchirure) et la peau des cuisses est retirée jusqu'à l'ourlet.
- **Résille** : mailles de taille constante (coordonnées `nvL` à quatre composantes), y compris sur le pied.
- **Tests** : `tests/phase9.test.js` (aperçu, résille, escarpins, hauts, bonnets, couches et jonctions, changements rapides, marche, portrait) sur les trois profils graphiques.


## Ajouts de la version 0.8.0 — premières fonctionnalités jouables

- **Pose après animation** (`Human`) : `turn(os, axe, angle)` (axe dans le repère du personnage), `turnWorld`, `bonePos`, `reach(côté, cible, dosage)` (bras à deux os : coude par la loi des cosinus, puis épaule).
  Toutes les retouches passent par `keep()`, qui rend à l'os sa valeur animée à l'image suivante. Le repos des bras, les câlins, les baisers et les gestes en voiture utilisent ces mêmes outils.
- **Véhicule** (`Vehicle`) : `seat(out, place)`, `eye(out, place)`, `local()`, `setCabinView()` ; la caméra lit `player.eyePos` quand il existe (`CameraRig`).
- **Relations** (`src/social/Social.js`) : une relation par habitant `{ a: 0..100, s: 0..3, met }`, enregistrée sous `social` dans la sauvegarde (avec `partner` et `follow`). Une interaction est une « scène » courte
  qui place les deux personnages et pose leurs bras. `NpcManager` connaît trois états pilotés de l'extérieur : `engaged` (s'arrête et regarde le joueur), `follow`, `ride` (passager), `scripted` (scène en cours).
- **Combat** (`src/combat/Combat.js`) : arène à l'écart (x = 600, z = 600), `combat.input(input)` filtre les entrées (saut = esquive, déplacement automatique), `combat.update(dt × vitesse)`.
  Progression enregistrée sous `combat` : `{ xp, level, credits, wins, losses, gear[], best }`. Les anciennes sauvegardes, sans ces champs, se chargent avec les valeurs de départ.
- **Tests** : `tests/phase10.test.js` (36 contrôles en jeu).

## Ajouts de la version 0.9.0

- `src/world/Activities.js` : crédits communs (`combat.data.credits`), comptoir du bar (`drink`), piste de danse (`dance`), livraisons (`delivery`). Enregistré sous `activities` : `{ deliveries, drinks, dances, earned }`.
- `Human.update` : état `dance` (animation Dance_Loop). `NpcManager` : drapeau `dance` d'un habitant.
- `Combat` : table `FOES` (types d'ennemis, boss), coup lourd imparable.
- Tests : `tests/phase11.test.js`.
