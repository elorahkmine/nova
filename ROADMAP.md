# NOVA — feuille de route

Ce document dit honnêtement ce qui existe et ce qui n'existe pas encore. Une fonctionnalité n'est marquée « en jeu »
que lorsqu'elle est jouable sur le site publié. Tout le reste est **à faire** : rien de ce qui suit n'est simulé ou caché.

Règles permanentes : personnages exclusivement adultes ; interactions intimes toujours consenties et jamais graphiques ;
activités criminelles entièrement fictives ; budget 0 € (aucun service ni contenu payant) ; les sauvegardes existantes
restent lisibles d'une version à l'autre.

## En jeu aujourd'hui (version 0.7.1)

- Quartier ouvert, cycle jour / nuit, météo, ambiance sonore.
- Déplacement à pied (vue à la troisième et à la première personne), commandes tactiles et clavier.
- Un bar, un commerce, une boutique de vêtements (cabine d'essayage) et un restaurant dans lesquels on entre ; des sièges, une voiture que l'on conduit.
- Passants qui marchent dans le quartier (sans dialogue ni mémoire).
- Créateur de personnages : morphologie, visage, teint, coiffures, maquillage, tenues, chaussures, lingerie modelée.
- Garde-robe 0.7.0-A : quatre coupes de mini-short modelées (jean, taille haute cuir, ample, cyber à liserés lumineux), lingerie seamless (trois soutiens-gorge, deux culottes),
- Correctif vestimentaire 0.7.1 : aperçu de la garde-robe sur un studio neutre (plus de zone noire devant le personnage), résille à mailles de taille constante jusqu'au pied, escarpins remodelés (pointe, cambrure, talon, deux hauteurs), soutiens-gorge et culottes sans couture à bords nets, cinq coupes de hauts en pièces modelées avec épaisseur (femme et homme), haut qui tombe par-dessus la ceinture du short, culotte non dessinée sous un pantalon opaque, jupe crayon d'un seul tenant assise et en course. Reste à faire : pantalons et leggings encore peints sur la peau (sans volume), léger relief de poitrine sous les hauts ajustés, cuisse qui touche encore l'ourlet de la jupe quand la jambe se lève.
  collants résille à mailles régulières, voile et plumetis, escarpins à talons hauts et petits talons (pied sur la pointe, appui au sol conservé).
- Plusieurs personnages, tenues enregistrées, sauvegarde locale, code de transfert, fonctionnement hors ligne.
- Logement du joueur (appartement voisin du bar) : dressing, armoires, grand miroir, lit, salon, baie vitrée, ambiance lumineuse au choix.
  On s'y change sur place : le dressing ouvre la garde-robe, le miroir ouvre la personnalisation complète.
- Confort visuel : éclairage adouci, et six réglages indépendants (halo, intensité lumineuse, exposition, reflets, ombres, qualité des textures).

## Direction artistique

Les images de référence fournies servent d'objectifs de qualité ; aucune n'est collée dans le décor. Correspondance actuelle :

| Référence | État |
|---|---|
| Chambre avec dressing ouvert, rubans lumineux, miroir, invite « Accéder au dressing » | Première version en 0.6.0 (mobilier en volumes simples, reflet réel du miroir hors profil Performance) |
| Suite de personnalisation (onglets, curseurs − / + avec pourcentage, vues face / profil) | Première version en 0.6.0 |
| Salon néon avec baie sur la ville | Partiel en 0.6.0 (coin salon du logement) |
| Boutique de mode, borne miroir d'essayage, cabines | À faire (étape 5) |
| Journal (missions, factions, collections) et Relations (contacts, niveaux, invitations) | À faire (étapes 4 et 8) |
| Boîte de nuit, salon VIP, comptoir | À faire (étape 8) |
| Chefs de factions (club, banque, brigade) | À faire (étape 8) |
| Garage et personnalisation de véhicule | À faire (étape 7) |
| Scènes à deux (balcon, ascenseur, toit) | À faire (étape 8) |

Écarts connus avec les références : les meubles sont faits de volumes simples, sans modèles détaillés ni textures photographiques ;
l'éclairage indirect est approché (pas de calcul de lumière rebondie) ; le miroir n'a pas de reflet sur le profil Performance.

## Ordre de travail

Les étapes sont traitées une par une, dans cet ordre. Une étape n'est commencée que lorsque la précédente est validée sur téléphone.

| N° | Étape | État |
|---|---|---|
| 1 | Rendu des personnages et sous-vêtements modelés | Livré en 0.5.1 — **à valider sur téléphone** |
| 2 | Curseurs de morphologie stables, silhouettes types | Livré en 0.5.1 — **à valider sur téléphone** |
| 3 | Animations, posture, pieds et chaussures | Première passe en 0.5.1 (posture au repos, semelles au sol) — marche à affiner |
| — | Confort visuel (éblouissement) et personnalisation dans le logement | Livré en 0.6.0 — **à valider sur téléphone** |
| 4 | Interactions avec les passants | À faire |
| 5 | Boutique de mode et appartement accessibles | Appartement : 0.6.0 — boutique visitable avec cabine d'essayage en 0.6.1 (pas encore d'achat) |
| 6 | Système général de bâtiments visitables | Module d'intérieurs réutilisable en 0.6.1 : 5 bâtiments sur 14 visitables — suite à ouvrir progressivement |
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

### 5. Boutique de mode et appartement
- Fait (0.6.0) : appartement dans lequel on entre, dressing et miroir utilisables, tenues enregistrées et reprises, ambiance lumineuse.
- À faire : boutique de mode dans laquelle on entre (essayage, achat), dormir, décoration personnalisable (meubles, couleurs des murs),
  rangement réel des vêtements possédés, plusieurs logements ayant chacun leur dressing.

### 6. Bâtiments visitables — non développé
- Système commun pour entrer dans n'importe quel bâtiment prévu (portes, intérieurs chargés à la demande).
- Aujourd'hui, seuls le bar et le logement du joueur possèdent un intérieur.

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
- Lingerie : huit soutiens-gorge, sept culottes, deux sous-vêtements pour la silhouette masculine, une paire de bas avec porte-jarretelles. D'autres modèles libres pourront être ajoutés.
- Les pièces « près du corps » (onglet Tenue) sont dessinées sur la peau et non modelées, sauf les mini-shorts. Leurs ourlets suivent désormais des repères anatomiques (bords nets).
- Résille : les mailles se déforment encore sur quelques centimètres à l'entrejambe (là où les deux jambes se rejoignent).
- Escarpins : léger pli à la jonction de la pointe et de la tige sur le modèle à talons hauts. Relief de poitrine encore visible sous un haut court sur les fortes poitrines.
- Cycle 0.7 : seule la phase A (stabilisation) est faite. Relations, activité bien-être, combat PvE, factions, progression : rien en jeu.
