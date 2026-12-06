# Journal des décisions

La plus récente en haut.

## 2026-12-06 — Accueil animé (mix Apple + Airbnb)

**Contexte :** la page d'accueil était jugée fade ; il fallait du dynamisme sans toucher aux couleurs.
**Options étudiées :** récit façon Apple, cartes façon Airbnb, mélange des deux ; côtés en halos doux, en flux d'air, les deux ou rien ; feux à chaque visite ou une fois par jour ; cinq idées en plus (barre de progression, apparitions au défilement, lien bandeau-titre, carte « En piste maintenant », pied de page).
**Décision :** mélange : arrivée façon Apple (feux plein écran une fois par jour, titre lettre par lettre, F1 sur le tracé du dernier GP) et cartes façon Airbnb (Reprendre, Prochain GP avec compte à rebours, GP récents). Carte du monde gardée sur ordinateur et reliée aux cartes. Halos doux sur les côtés. Barre du haut en pilule flottante comme le portfolio. Barre de progression, apparitions au défilement et « En piste maintenant » retenus. Bandeau aéro réservé et masqué tant que son animation n'est pas prête. Palette violette et halo inchangés. Accueil toujours sans résultat.
**Écarté :** flux d'air sur les côtés (plus chargé) ; feux à chaque visite (lassant) ; lien bandeau-titre reporté à l'arrivée du bandeau ; pied de page soigné non retenu pour l'instant.
**Trace :** artefact « Accueil · maquette animée (mix Apple + Airbnb) ».

## 2026-12-06 — Clarté des sections : panneaux (A)

**Contexte :** sur la nouvelle page d'un GP, les sections ne se détachent pas assez ; le classement et le bas de page se perdent dans le fond. Le violet n'est pas en cause.
**Options étudiées :** A, chaque section posée sur un panneau clair (contour, coins arrondis, ombre douce) ; B, sections sans boîtes ouvertes par un gros filet et un titre.
**Décision :** A, sur le podium, la frise, le sommaire des chapitres, la méthode et le pied de page. Violet et halo gardés tels quels.
**Raison :** le classement et la frise sont des données à lire ; un panneau les isole le mieux.
**Écarté :** B (contenu encore posé sur le violet, moins détaché). Piste « fond neutre sans violet » écartée : le violet n'était pas le problème.
**Trace :** `docs/conception/2026-12-07-clarte-sections/` (fiche, comparaisons, CSS d'essai de la piste A).

## 2026-12-06 — Jeu caché : refonte graphique

**Contexte :** le jeu « Bats le vainqueur » donnait l'impression d'un jeu d'arcade des années 2000 (lumière plate, arbres en boules, tribunes plaquées) ; audit complet (bugs, poids, charge).
**Décision :** plan complet en 6 étapes (fiabilité, lumière, arbres, tribunes et bâtiments, voiture, vitesse) ; même jeu réglé tout seul sur téléphone ; Monza comme circuit pilote ; lumière « après-midi clair » ; livrée rouge et blanche ; sensation de vitesse discrète.
**Écarté :** gains rapides seuls (effet années 2000 seulement à moitié corrigé) ; version téléphone simplifiée ; fin de journée dorée (piste moins lisible) ; livrée noire (se détache mal de la piste) ; vitesse intense (décor trop flou, fatigant).

## 2026-12-06 — Règles des notes « À noter »

**Contexte :** les notes sont écrites par le site à partir des données du GP ; il fallait fixer lesquelles, combien et dans quel ordre. Fiche : `docs/conception/2026-12-06-audit-page-gp/img/choix7-regles-notes.png` (`regles-notes.html`).
**Décision :**
- Deux familles. « Surprise » : S1 le vainqueur n'est pas parti en pole (« Parti {grille}e, {vainqueur} a mené {n} des {tours} tours. », repère sur le podium) ; S2 le meilleur rythme n'est pas le vainqueur (repère sur le badge) ; S3 moins d'1 s entre les deux premiers (repère sur l'écart du 2e) ; S4 le vainqueur s'arrête un nombre de fois différent de la plupart des pilotes (repère sur Stratégies). « Comprendre » : C1 neutralisation VSC / safety car / drapeau rouge, expliquée (repère sur la bande hachurée de la frise) ; C2 pneus intermédiaires ou pluie (repère sur Stratégies).
- 2 à 3 notes par GP, au plus 3 et une seule par bloc (podium, frise, chapitres).
- Priorité : « Surprise » avant « Comprendre », puis l'ordre de la liste ; une notion « Comprendre » déjà vue par le visiteur sur un autre GP ne revient pas (mémoire du navigateur).
- Règles communes : jamais une phrase déjà écrite à l'écran ; une note fermée ne revient pas ; si une donnée manque, pas de note.
**Exemple :** Qatar 2026 → S1 sur le podium, C1 sur la frise (S4 si la stratégie du vainqueur sort de la majorité).
**Écarté :** une seule famille ; ordre de la page sans mémoire.

## 2026-12-06 — Chapitres sur téléphone : le graphique d'abord

**Contexte :** sur téléphone, un chapitre ouvert montre environ un écran de texte et de réglages avant le graphique (titre, phrase, onglets, paragraphe, « Comment lire », replay, pilotes, encore des onglets), avec beaucoup de styles de boutons et de cadres, et la même phrase deux fois. Captures et croquis : `docs/conception/2026-12-06-chapitres-mobile/`.
**Options étudiées :** A le graphique d'abord ; B une idée par carte (suite de cartes phrase + petit graphique).
**Décision :** A : titre court, une phrase-clé, puis le graphique tout de suite et en grand ; vues en sélecteur simple au-dessus ; commandes sur une ligne sous le graphique (lecture, curseur, tour) ; pilotes en pastilles ; « Comment lire » devient un bouton « ? » qui ouvre une note « À noter » ; le détail reste dans « Pour aller plus loin », replié ; un seul style de bouton ; « Chapitre suivant » en bas.
**Raison :** moins de texte et de cadres, tout reste disponible, cohérent avec les notes.
**Écarté :** une idée par carte (graphique complet relégué en fin de chapitre, règles en plus à écrire).

## 2026-12-06 — Notes « À noter » : elles s'ouvrent au toucher d'un repère

**Contexte :** comment déclencher les notes (décision 3B).
**Options étudiées :** A note qui arrive toute seule quand son bloc entre à l'écran ; B repère « ! » indigo qui bat à côté de la donnée, la note s'ouvre quand on le touche.
**Décision :** B : on touche le repère et « paf », la note se pose (petite onde au toucher, légère vibration si le téléphone le permet). Elle doit faire beaucoup plus « vraie vie », comme un post-it qu'on pose sur l'écran et qui s'y intègre (la page s'écarte pour lui faire place).
**Geste retenu :** « posée à la main » : la note part du repère, grande comme si elle était près de l'œil, descend sur l'écran, se pose (l'ombre se resserre), un pouce appuie, elle garde une légère inclinaison et un coin relevé. Prototype : `docs/conception/2026-12-06-audit-page-gp/notes-anim.html` (geste 1).
**Écarté aussi :** « collée par le haut » (la bande colle, le bas retombe).
**Écarté :** note qui arrive toute seule (bouge sans qu'on le demande).

## 2026-12-06 — Frise sur téléphone : verticale compacte

**Contexte :** décision 4 de l'audit. La frise verticale « au tour près » (~340 px) alourdissait une page déjà très verticale.
**Options étudiées :** A verticale au tour près ; B horizontale + liste ; C verticale compacte.
**Décision :** C : une ligne par fait (départ, neutralisations, faits, arrivée), les unes sous les autres, sans vide, numéro du tour en face ; ~200 px pour 4 lignes. L'ordinateur garde la frise horizontale sur toute la largeur (décision 1A).
**Raison :** même hauteur que B, rien à relier entre pastille et ligne.
**Écarté :** A (trop haute, grands vides) ; B (pastilles à relier, bande serrée).

## 2026-12-06 — Aperçus des chapitres : vrai mini-graphique

**Contexte :** décision 5 de l'audit. Les aperçus à droite des chapitres paraissaient trop effacés, « ancien temps ».
**Options étudiées :** A vrai mini-graphique ; B chiffre-clé + petit graphique.
**Décision :** A : le graphique du chapitre en petit, dans un cadre arrondi à ombre légère, couleurs franches, dégradé sous les courbes, petites voitures en bout de ligne, gommes en pilules. Valeurs tirées des données du GP.
**Raison :** un vrai avant-goût du chapitre.
**Écarté :** chiffre-clé (répète la phrase du chapitre, montre moins le graphique).

## 2026-12-06 — Notes au visiteur : « À noter » aux couleurs du site, qui se colle sur l'écran

**Contexte :** décision 3 de l'audit de la page d'un GP (`docs/audit-ux-page-gp.md`). Il faut guider le visiteur sans texte écrit à la main.
**Options étudiées :** A post-it jaune penché ; B note « À noter » droite, aux couleurs du site.
**Décision :** B pour l'allure, avec le geste du post-it : la note arrive quand son bloc entre à l'écran, penchée, puis se colle d'un petit « tac », se redresse, trace un trait fin vers la donnée (qui clignote une fois) ; un × la décolle et elle ne revient plus. Mouvement réduit si l'appareil le demande. Sur téléphone, elle se place entre deux blocs. Le texte est toujours écrit par le site à partir des données du GP, avec des règles fixes, jamais inventé ni rédigé à la main.
**Raison :** le post-it attire l'œil, mais le style « À noter » est plus joli et lisible en clair comme en sombre ; le jaune est déjà la couleur du VSC.
**Écarté :** post-it jaune (confusion avec le VSC, jure en sombre).
**À préciser :** les règles qui choisissent les notes (lesquelles, combien, dans quel ordre).
**Nouveau point ouvert (décision 5) :** les aperçus de graphiques des chapitres paraissent trop effacés, « ancien temps » : à rendre plus beaux (croquis A mini-graphique / B chiffre-clé).

## 2026-12-06 — Page du GP sans boîtes : haut « posé sur le fond », chapitres en sommaire

**Contexte :** après la refonte, la page d'un GP restait une pile de huit boîtes blanches de même forme ; rien ne guidait l'œil après le titre (audit : `docs/conception/2026-12-06-audit-page-gp/`).
**Options étudiées :** haut de page posé sur le fond ou réuni en un seul tableau ; chapitres en sommaire de magazine ou en grandes vignettes.
**Décision :** haut posé sur le fond (podium en lignes fines comme à la télé, tracé agrandi, frise sur toute la largeur avec les faits écrits au-dessus) ; chapitres en sommaire (filets fins, grand numéro qui se remplit une fois lu, aperçus lisibles, dépliage sur place gardé) ; Explorer sort de la liste en bloc à part ; chapitre 01 annoncé par ses moments écrits (fin du doublon avec la frise).
**Écarté :** un seul tableau (reste une boîte, tracé rapetissé) ; grandes vignettes (cartes identiques, et le chapitre s'ouvrirait en panneau).
**À discuter :** notes de type « post-it » pour guider le visiteur ; la frise sur téléphone.

## 2026-12-01 — Mode sombre « nuit indigo », classement épuré, « La course en bref » retirée

**Contexte :** le mode sombre gardait l'ancienne palette rouge ; le classement en barrettes coupées en biais paraissait inachevé ; le bloc « La course en bref » doublait d'autres informations.
**Options étudiées :** sombre « nuit indigo » (fond violet très sombre, halo marqué) ou « ardoise indigo » (fond gris-bleu, halo discret).
**Décision :** nuit indigo ; classement à bords droits avec séparateurs fins ; bloc « La course en bref » supprimé ; pastilles de la frise côte à côte quand elles tombent au même tour.
**Écarté :** ardoise indigo (identité moins marquée).

## 2026-11-15 — Habillage « télé » calme, palette indigo, fond à halo

**Contexte :** après la refonte de l'expérience, le site devait gagner en caractère sans perdre en lisibilité.
**Options étudiées :** couleurs actuelles seules ; habillage télé aux couleurs actuelles ; habillage télé en indigo ; fond uni, fond à halo, fond à trame de points.
**Décision :** habillage télé calme (police étroite et grasse pour les titres et les intitulés, titre du GP à 52 px, coupes en biais et filets discrets, classement en barrettes), palette indigo, fond à halo indigo.
**Raison :** plus d'identité sportive tout en restant lisible ; le halo garde l'ambiance de l'ancien site.
**Écarté :** police plus grande (titre à 80 px, jugée trop lourde) ; trame de points (trop discrète au goût du propriétaire).

## 2026-11-14 — Remplaçant sans écurie dans les données

**Contexte :** au Mexique 2026, le remplaçant de Haas (Hirakawa) arrive sans écurie ni couleur ; il s'affichait en gris et Bearman n'avait pas de duel.
**Décision :** garder le nom fourni par les données et rattacher le pilote à la seule écurie qui n'a qu'une voiture en course ; ne rien deviner si c'est ambigu.
**Écarté :** liste de pilotes écrite à la main (devient fausse à chaque changement de pilote).

## 2026-11-14 — Page du GP : sommaire qui se déplie

**Contexte :** la page doit se lire comme un fil tout en restant légère.
**Options étudiées :** onglets de chapitres, long fil continu, sommaire qui se déplie, fil d'aperçus.
**Décision :** sommaire qui se déplie, un chapitre ouvert à la fois, « n/4 chapitres vus » et « Chapitre suivant ».
**Raison :** garde l'expérience allégée actuelle, où l'on ouvre ce qu'on veut.
**Écarté :** remplacer « La course » par un replay sur le tracé (on ne pouvait plus choisir les pilotes comparés).

## 2026-11-14 — Choix du GP sans connaître le calendrier

**Contexte :** les visiteurs ne connaissent pas l'ordre des courses ; faire défiler toute la saison pour trouver un GP est pénible.
**Options étudiées :** grille de la saison, cartes qui défilent, carte du monde, rangée nommée avec recherche.
**Décision :** carte du monde sur ordinateur ; rangée nommée (mois, tracé, pays) avec recherche et « Premier / Dernier » partout, seule sur téléphone.
**Raison :** on reconnaît un pays ou un tracé ; la carte est trop serrée au doigt.

## 2026-11-14 — Couleurs : on garde la palette actuelle

**Contexte :** refonte de l'expérience de visite.
**Options étudiées :** plusieurs palettes (crème, prune, indigo), grands blocs foncés, variantes claires.
**Décision :** palette, police et couleurs des pilotes et des pneus actuelles, inchangées.
**Raison :** la direction artistique actuelle est jugée réussie ; seule l'expérience change.
**Écarté :** grands aplats foncés (trop éloignés de l'esprit du site).

## 2026-11-14 — Une page de garde avant les Grands Prix

**Contexte :** sans explication orale, on ne comprend pas ce que propose le site.
**Décision :** page de garde : scène (à concevoir), « La F1, tour par tour », une phrase, le bouton « Voir les Grands Prix », des statistiques réelles et un encart championnat masqué par défaut. Aucun résultat avant d'ouvrir un GP.
**Écarté :** liste de questions générique en guise d'introduction (impersonnelle).
