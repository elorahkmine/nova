# NOVA — feuille de route

Ce document dit honnêtement ce qui existe et ce qui n'existe pas encore. Une fonctionnalité n'est marquée « en jeu »
que lorsqu'elle est jouable sur le site publié. Tout le reste est **à faire** : rien de ce qui suit n'est simulé ou caché.

Règles permanentes : personnages exclusivement adultes ; interactions intimes toujours consenties et jamais graphiques ;
activités criminelles entièrement fictives ; budget 0 € (aucun service ni contenu payant) ; les sauvegardes existantes
restent lisibles d'une version à l'autre.

## En jeu aujourd'hui (version 0.5.1)

- Quartier ouvert, cycle jour / nuit, météo, ambiance sonore.
- Déplacement à pied (vue à la troisième et à la première personne), commandes tactiles et clavier.
- Un bar dans lequel on entre, des sièges, une voiture que l'on conduit.
- Passants qui marchent dans le quartier (sans dialogue ni mémoire).
- Créateur de personnages : morphologie, visage, teint, coiffures, maquillage, tenues, chaussures, lingerie modelée.
- Plusieurs personnages, tenues enregistrées, sauvegarde locale, code de transfert, fonctionnement hors ligne.

## Ordre de travail

Les étapes sont traitées une par une, dans cet ordre. Une étape n'est commencée que lorsque la précédente est validée sur téléphone.

| N° | Étape | État |
|---|---|---|
| 1 | Rendu des personnages et sous-vêtements modelés | Livré en 0.5.1 — **à valider sur téléphone** |
| 2 | Curseurs de morphologie stables, silhouettes types | Livré en 0.5.1 — **à valider sur téléphone** |
| 3 | Animations, posture, pieds et chaussures | Première passe en 0.5.1 (posture au repos, semelles au sol) — marche à affiner |
| 4 | Interactions avec les passants | À faire |
| 5 | Boutique de mode et appartement accessibles | À faire |
| 6 | Système général de bâtiments visitables | À faire |
| 7 | Véhicules et circulation | À faire |
| 8 | Relations, clubs, organisations | À faire |

## Détail de ce qui reste à faire

### 3. Animations et chaussures (suite)
- Démarche : transitions arrêt / marche / course, appui des pieds sans glissement.
- Talons hauts : aucune chaussure à talon n'est disponible pour l'instant (pose du pied à créer).
- Animations propres aux silhouettes (démarche féminine / masculine).

### 4. Interactions avec les passants — non développé
- S'approcher d'un passant et engager la conversation.
- Dialogue à choix, selon la personnalité du passant.
- Faire connaissance, proposer une activité, créer une relation.
- Mémoire des rencontres ; retrouver une personne dans la ville.

### 5. Boutique de mode et appartement — non développé
- Boutique de mode dans laquelle on entre : essayage et achat de vêtements.
- Appartement du joueur : y entrer, s'y changer, y dormir, y ranger ses tenues.

### 6. Bâtiments visitables — non développé
- Système commun pour entrer dans n'importe quel bâtiment prévu (portes, intérieurs chargés à la demande).
- Aujourd'hui, seul le bar possède un intérieur.

### 7. Véhicules et circulation — non développé
- Véhicules autonomes qui circulent dans les rues.
- Interagir avec les véhicules (monter comme passager, taxi).
- Achat et personnalisation de véhicules.
- Aujourd'hui : une seule voiture, conduite par le joueur, aucune circulation.

### 8. Relations, clubs, organisations — non développé
- Système relationnel complet (amitié, romance, rivalité), évolution dans le temps.
- Interactions adultes consenties, suggérées et jamais montrées explicitement.
- Boîtes de nuit et clubs VIP.
- Organisations criminelles, mafia, banques et corruption — entièrement fictives.
- Progression au sein d'un gang.
- Collection de personnages rencontrés.
- Économie (argent, métiers, achats).

### Combat — non développé
- Spécification écrite (`docs/COMBAT-SPEC.md`), aucun code de combat en jeu.

## Limites connues du créateur de personnages
- Le maillage de corps est celui de MakeHuman : les visages restent moins détaillés qu'un jeu à gros budget.
- Lingerie : cinq soutiens-gorge, cinq culottes, deux sous-vêtements pour la silhouette masculine, une paire de bas avec porte-jarretelles. D'autres modèles libres pourront être ajoutés.
- Les pièces « près du corps » (onglet Tenue) sont dessinées sur la peau et non modelées.
