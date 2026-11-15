# Refonte UX : page de garde, choix du GP, sommaire des chapitres

Date : 14 novembre 2026 · Branche : `refonte-ux`

## Pourquoi

Aujourd'hui, le site ne se comprend qu'avec une explication orale. Il est partagé à des amis, à des proches et à des inconnus qui reçoivent le lien. Le but : qu'ils comprennent seuls ce que propose le site, qu'ils trouvent facilement le Grand Prix qui les intéresse et qu'ils y passent une dizaine de minutes (voir ce qui s'est passé, comparer les pilotes de leur choix).

L'action attendue du visiteur : **entrer dans le site**, puis aller vers les saisons et les Grands Prix.

## Objectifs

1. Une page de garde qui présente le site avant de choisir un GP.
2. Un choix du GP qui ne demande pas de connaître le calendrier.
3. Une page du GP plus légère à parcourir, qui guide d'un chapitre à l'autre.

## Hors sujet

- Les couleurs : la palette actuelle reste telle quelle.
- Le contenu et les graphiques des chapitres : ils restent tels quels.
- La scène animée du haut de la page de garde : un cadre réservé pour l'instant, conçue plus tard.
- La lenteur sur téléphone : chantier suivant.

## À ne surtout pas faire

- Changer la palette, la police, les couleurs des pilotes ou des pneus.
- Casser une logique existante : choix des pilotes, replay, classement au tour, Explorer, collection de pilotes, jeu caché, accueil sans spoiler, adresses `#lieu-année/chapitre`.
- Remplacer « La course » par un autre replay (piste écartée : on ne pouvait plus changer les pilotes comparés).
- Montrer un résultat avant l'ouverture d'un GP.

## Contraintes

- Site statique, sans framework ; tout est calculé dans le navigateur ; on édite `src/` puis on assemble `index.html`.
- Ne pas casser les repères du bloc « Calcul » relu par `report.mjs` et `archive.mjs`.
- Mobile : vertical = changer de sujet, horizontal = changer de vue.
- Animations : une seule courbe sans rebond ; tout est affiché d'emblée si l'utilisateur demande moins d'animations ; rien d'invisible tant qu'une animation n'a pas joué.
- Données manquantes : bloc masqué, jamais de phrase d'excuse. Aucun chiffre inventé.
- Le travail du jeu (branche `arcade-mobile-fluidite`) doit être intégré avant de reconstruire et publier `index.html` : l'`index.html` enregistré contient déjà des fonctions du jeu absentes des `src/` enregistrés.

## Approches étudiées

| Sujet | Options | Retenu | Raison |
|---|---|---|---|
| Premier écran | Page de garde avec scène + présentation ; ou entrée directe sur un GP | Page de garde | Le site doit se présenter seul, sans spoiler |
| Liste des GP | Grille de toute la saison ; cartes qui défilent ; carte du monde ; rangée nommée + recherche | Carte du monde sur ordinateur, rangée nommée + recherche partout (seule sur téléphone) | On reconnaît un pays ou un tracé sans connaître les dates ; la carte est trop serrée au doigt |
| Page du GP | Onglets de chapitres ; long fil continu ; sommaire qui se déplie ; fil d'aperçus | Sommaire qui se déplie | Garde l'UX allégée actuelle (on ouvre ce qu'on veut) tout en se lisant comme un fil |
| Couleurs | Palettes Abricot, Prune, Indigo, blocs foncés, blanc + rouge, violet clair | Palette actuelle | L'ancienne direction artistique est jugée réussie ; seule l'UX change |
| Source de la carte | Dessin figé dans la page ; données chargées à la visite | Dessin figé | Léger, sans dépendance au moment de la visite (choix proposé, non contesté) |

## Ce qui est décidé

### 1. Page de garde (nouvelle, avant la liste des GP)

- En haut : un grand cadre réservé à la future scène, avec la barre du site (Grands Prix, Championnat, Ma collection).
- En dessous, à gauche : les 5 feux qui s'allument puis s'éteignent (moins de 2 s, texte lisible pendant), le titre « La F1, tour par tour », une phrase « Revis chaque Grand Prix par ses données et compare les pilotes de ton choix. », le bouton « Voir les Grands Prix ».
- À droite : des statistiques réelles qui comptent jusqu'à leur valeur une seule fois. Retenu : nombre de GP à revivre dans la saison. À trancher : temps de lecture moyen d'une course (à mesurer), tours chronométrés (à calculer depuis l'archive).
- Encart championnat : podium masqué par défaut (flou + « Révéler »), même logique que `#championnat` aujourd'hui ; masqué tant que l'archive n'a pas de points.
- Aucun résultat de course visible.

### 2. Choix du GP

- Années en onglets.
- Ordinateur : carte du monde (continents de Natural Earth, domaine public, dessin intégré à la page), un point par GP relié dans l'ordre de la saison ; couru, dernier GP, à venir ; nom et date au survol ; clic = le GP s'affiche ; bouton de zoom sur l'Europe.
- Partout : rangée de tous les GP de la saison (mois, tracé, nom du pays), recherche par pays ou ville, boutons « Premier » et « Dernier ». Téléphone : la carte est masquée, la rangée reste.
- Le GP choisi s'affiche en grand avec son accroche sans résultat (ex. « 71 tours · pneus pluie sortis · 14 incidents examinés ») et « Voir le GP ».
- La barre coulissante de GP actuelle est conservée.

### 3. Page du GP

- Haut de page actuel conservé.
- Les chapitres (Les moments, La course, Les duels, Stratégies, puis Explorer) en lignes repliées : numéro, titre, phrase-clé tirée des données, mini-aperçu.
- Un seul chapitre ouvert à la fois, déplié sur place, avec son contenu actuel inchangé.
- Compteur « n/4 chapitres vus » avec barrettes ; coche sur un chapitre lu ; en bas de chaque chapitre, « Chapitre suivant : … », et à la fin « Comparer les pilotes de ton choix » (jamais de cul-de-sac).
- Le chapitre ouvert reste dans l'adresse (`#lieu-année/chapitre`).

### 4. Correction déjà faite

- Remplaçant arrivé sans écurie dans les données (ex. Hirakawa chez Haas au Mexique 2026) : rattaché à la seule écurie qui n'a qu'une voiture en course, avec sa couleur ; si c'est ambigu, rien n'est deviné. Vérifié : « Haas F1 Team, BEA › HIR +0,349 s ».

## Laissé au développeur

- Le découpage du code entre `nav.js`, `app.js` et `mobile.js`, en suivant l'existant.
- Les phrases-clés des chapitres : reprises des lectures déjà calculées (`read-*`, faits de `moments.js`).
- La mesure du « temps de lecture moyen » si cette statistique est retenue.

## Pour plus tard : l'UX à l'intérieur des chapitres

Pistes déjà explorées en maquette, à reprendre dans un second temps, toujours sans changer les couleurs ni casser la logique existante. Chacune repassera par une maquette et une validation.

| Piste | Où | Statut |
|---|---|---|
| Pilote suivi épinglé : les pilotes choisis restent sélectionnés d'un chapitre à l'autre, rappel discret à l'écran | Tous les graphiques | Aimée |
| Glisser sur un graphique pour lire un tour précis (« Tour 35 · NOR P1 · VER P3 ») | La course, Explorer | Aimée |
| Noms au bout des lignes et moments clés écrits sur la courbe, pilotes non suivis en gris | La course | Aimée en maquette (style « habillage télé » : chiffres en grand, police étroite) |
| Courbes qui se dessinent à leur apparition, blocs qui apparaissent au défilement, onglet actif qui coulisse | Partout | Peu remarqués en maquette, à juger dans la vraie page |
| Duels, stratégies et régularité plus lisibles (barres biseautées, écart en gros chiffres, relais de pneus en blocs, régularité en « code-barres ») | Les duels, Stratégies, Explorer | À retravailler aux couleurs actuelles (la régularité garde vert / orange / rouge) |
| Course rejouée sur le tracé (voitures, classement qui bouge, barre de lecture) | La course | Écartée sous cette forme ; à reprendre seulement en complément du chapitre actuel et avec le choix des pilotes |
| Passage animé de la carte du GP vers sa page | Choix du GP → page du GP | Idée |
| Cartes de duel façon cartes à collectionner, affiche du GP à partager | Duels, fin de visite | Idée |
| Scène animée de la page de garde (soufflerie ou arrêt aux stands, couleur à définir) | Page de garde | À concevoir |
| Lenteur sur téléphone | Partout | Chantier suivant |

## Ordre de réalisation

Chaque étape est montrée en aperçu local (ordinateur 1300 px, téléphone 375 px, console sans erreur) avant la suivante :

1. Page de garde et encart championnat.
2. Choix du GP : rangée nommée + recherche, puis carte du monde.
3. Page du GP : sommaire qui se déplie, chapitres vus, « Chapitre suivant ».
4. Intégration du travail du jeu, reconstruction d'`index.html`, vérification complète, puis commit groupé et PR.
