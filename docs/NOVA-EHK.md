# NOVA EHK — audit et plan de transformation

## Audit de l'existant (NOVA 0.9.0)

- Technique : HTML5, WebGL, Three.js r170, modules ES sans étape de compilation, application installable (PWA), hébergement GitHub Pages (statique, gratuit).
- Taille : environ 5 000 lignes réparties en 30 modules, 21 Mo de ressources (corps humains, vêtements, animations), 11 suites de tests jouées dans un vrai navigateur.
- Sauvegarde : locale à l'appareil (IndexedDB), un enregistrement libre par personnage, export et import par code.

| Système | Décision |
| --- | --- |
| Rendu, profils graphiques, ciel jour/nuit, météo | conservé tel quel |
| Contrôles tactiles, clavier, souris ; caméras 1re et 3e personne | conservés |
| Personnages (morphologie, visage, cheveux, tenues), animations | conservés ; armures et armes à ajouter |
| Combat temps réel (attaques, esquive, parade, compétences, automatique, x1/x2/x4) | conservé et généralisé au monde ouvert en 0.10.0 |
| Sauvegarde locale | conservée ; deviendra la copie hors ligne quand les comptes existeront |
| Relations avec les personnages | moteur conservé pour les futures partenaires |
| Ville cyberpunk, voiture, bar, livraisons, arène | conservés comme zone à part (« la Cité oubliée ») ; plus développés |
| Passants simulés | conservés dans la ville ; ne comptent pas comme des joueurs |

## Multijoueur gratuit : ce qui est réellement possible

GitHub Pages ne fait tourner aucun serveur. Il faut donc un service à part, gratuit :

- Choix proposé : Supabase, offre gratuite (comptes, base de données Postgres avec règles de sécurité par ligne, canaux temps réel, fonctions serveur).
  Limites de l'offre gratuite à ce jour : de l'ordre de 200 connexions temps réel simultanées, 500 Mo de base, et mise en pause du projet après une semaine sans activité.
- Conséquences : quelques dizaines de joueurs par zone, pas des milliers ; positions échangées environ 10 fois par seconde et lissées à l'affichage ;
  les actions qui comptent (butin, échanges, monnaies, progression) validées par des fonctions serveur, jamais par le navigateur seul.
- Ce qui dépasse le gratuit : un monde unique avec des milliers de joueurs, des raids de masse simulés par un serveur autoritaire permanent.
  Alternative gratuite : zones instanciées de petite taille, raids par groupes limités.
- Séparation : ce service sera propre à NOVA EHK. Aucun lien avec Ma Petite Ferme 3D ni avec son Firebase.

## Risques

- Sauvegardes : passer du local aux comptes sans rien perdre (import de la sauvegarde locale à la première connexion).
- Triche : tout ce qui est calculé dans le navigateur peut être modifié ; d'où la validation serveur avant d'ouvrir les échanges entre joueurs.
- Performances sur téléphone : nombre de joueurs et de monstres affichés à plafonner par profil graphique.
- Contenu : les modèles sont procéduraux ou issus de ressources libres ; la qualité visuelle progressera par étapes, sans achat.

## Phases

1. Fondations (0.10.0, livrée) : identité, première région, classe Guerrier, monstres, butin, quêtes.
2. Premier multijoueur réel : comptes, présence simultanée dans le Val d'Aurore, déplacements partagés, discussion. Test obligatoire avec deux comptes distincts.
3. Combats et partenaires : mode semi-automatique, premières partenaires recrutables, autres classes (Mage, Assassin, Archer, Paladin), arbres de talents.
4. Donjons et boss : premier donjon à étages, boss à phases, butin exclusif.
5. Économie et guildes : marché, troc à double validation, guildes, mercenaires, marché noir, métiers.
6. Relations et Items X : romances (suggérées, jamais graphiques, toujours consenties), bonus de couple, Items X.
7. Extension du monde : Monts de Givre, montures, raids, boss mondiaux, PvP encadré, territoires, propriétés.
