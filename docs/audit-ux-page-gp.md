# Audit UX : la page d'un Grand Prix

6 décembre 2026 · branche `claude/audit-ux-page-gp-a8be64` (partie de `refonte-ux`, PR #1 non fusionnée).
Page regardée sur Qatar 2026, à 1440 px, 1100 px et 375 px, en clair et en sombre.
Page d'audit illustrée (onglets A / B) : [`conception/2026-12-06-audit-page-gp/index.html`](conception/2026-12-06-audit-page-gp/index.html) ; maquette source : `maquette.html` dans le même dossier.

**Rien n'est encore codé sur le site.** Ce document sert à reprendre la discussion.

---

## 1. Le constat

Après le titre, la page est une pile de **huit boîtes blanches de même forme** : deux en haut (classement, « La course en un coup d'œil »), cinq chapitres, une boîte « Méthode de calcul ». Rien ne guide l'œil ; la page ressemble à une liste de réglages plutôt qu'au récit d'une course.

| Aujourd'hui, ordinateur 1440 px | Aujourd'hui, téléphone 375 px |
|---|---|
| ![](conception/2026-12-06-audit-page-gp/img/gp-1440-light.png) | ![](conception/2026-12-06-audit-page-gp/img/gp-375-light-ecran1.png) |

## 2. Les problèmes, du plus important au moins important

1. **Tout a le même poids.** Huit rectangles identiques ; aucune hiérarchie après le titre. → décisions 1 et 2.
2. **Téléphone : le classement déborde.** À 375 px, les écarts sont coupés (« +31,4… ») et le badge « Meilleur rythme » sort de l'écran, en clair comme en sombre (la ligne finit 35 px après le bord, mesuré). Le premier écran ne montre que le titre et le tracé, aucun résultat sans défiler. → débordement : faisable seul ; premier écran : décision 1.
3. **Le même récit deux fois.** « T38 Antonelli prend la tête » est dans la frise du haut, puis encore comme phrase et mini-frise du chapitre 01. → décision 2.
4. **Cinq titres qui crient.** Titres de chapitre en grandes capitales grasses, presque aussi forts que le titre du GP ; des questions en capitales se lisent mal. → décision 2.
5. **Aperçus illisibles.** Texte des mini-aperçus de 6 à 7 px sur ordinateur (minimum du site : 11 px) ; sur téléphone, trois traits de couleur qui n'apprennent rien. → décision 2.
6. **Le tracé flotte.** Décor dans un coin, coupé par la boîte du classement sur ordinateur ; seul au centre, il prend près d'un quart du premier écran sur téléphone. → décision 1.
7. **Explorer rangé comme un chapitre.** Cinq lignes mais « 0/4 » : Explorer est l'outil, pas un chapitre. → décision 2.
8. **Rythme vertical heurté.** Beaucoup d'air autour du titre, puis des boîtes à 10 px d'écart ; à 1100 px, 16 px de marge seulement. → faisable seul.
9. **Progression invisible.** « 0/4 chapitres vus » petit, pâle, en bout de ligne. → décision 2.
10. **Coins en biais qui ressemblent à un défaut.** Très peu contrastés ; disparaissent avec les boîtes. → faisable seul.
11. **Chapitre ouvert : le graphique arrive tard** (paragraphe, « Comment lire », réglages, puis graphique ~400 px plus bas). → plus tard (chantier « l'UX à l'intérieur des chapitres »).
12. **« Méthode de calcul » dans une boîte** : un lien replié suffit. → faisable seul.

Relevé en passant : le chapitre « Les moments » affiche « Les tournant de la course, rejoué… » (fautes d'accord à corriger).

**Ce qui se fait de mieux** : les habillages télé posent le classement sur l'image en lignes fines, sans cadre ; les récits de course des grands médias écrivent les moments sur la frise ; les sommaires de magazine se repèrent à leurs grands numéros et filets fins. Même direction : **moins de boîtes, la donnée posée sur le fond**.

---

## 3. Décisions prises (6 décembre)

### Décision 1 · Haut de page → **piste A « posé sur le fond »** ✅
Plus de boîtes : le podium devient une « tour » de lignes fines sous le titre (comme à la télé), le tracé grandit à droite et devient l'image du GP, la frise traverse toute la largeur avec les faits écrits au-dessus, à leur tour. Téléphone : petit tracé à côté du titre, le podium remonte dans le premier écran.
Écartée : B « un seul tableau » (reste une boîte, tracé rapetissé).

| Ordinateur | Téléphone |
|---|---|
| ![](conception/2026-12-06-audit-page-gp/img/d1-A-1440-light.png) | ![](conception/2026-12-06-audit-page-gp/img/d1-A-375-light.png) |

### Décision 2 · Chapitres → **piste A « sommaire de magazine »** ✅
Lignes séparées par des filets fins, sans boîtes ; grand numéro en creux qui se remplit quand le chapitre est lu ; titre en minuscules ; phrase-clé ; aperçu agrandi et lisible. Le chapitre se déplie toujours sur place. Explorer sort de la liste : bloc d'appel à part, cadré en indigo, en fin de page. Le chapitre 01 est annoncé par ses moments écrits (fin du doublon avec la frise).
Point à soigner : une ligne paraît moins cliquable qu'une carte (flèche nette, survol visible).
Écartée : B « grandes vignettes » (cartes identiques, chapitre en panneau, contraire à la décision du 14 novembre).

| Ordinateur | Téléphone |
|---|---|
| ![](conception/2026-12-06-audit-page-gp/img/d2-A-1440-light.png) | ![](conception/2026-12-06-audit-page-gp/img/d2-A-375-light.png) |

Version sombre : `img/d2-A-1440-dark.png`, `img/d2-A-375-dark.png`.

Entrée correspondante dans [`decisions.md`](decisions.md).

---

## 4. Décisions 3, 4 et 5 (6 décembre)

### Décision 3 · Notes pour guider le visiteur → **piste B « À noter », animée** ✅
Allure B (aux couleurs du site, filet indigo, trait fin vers la donnée) avec le geste du post-it, choisi le 6 décembre : la note **arrive quand son bloc entre à l'écran, penchée, puis se colle** d'un petit « tac », se redresse et trace son trait vers la donnée, qui clignote une fois. Le × la décolle ; elle ne revient plus. Mouvement réduit si l'appareil le demande. Téléphone : entre deux blocs.
Texte **écrit par le site à partir des données du GP, avec des règles fixes**, jamais inventé ni rédigé à la main. Deux ou trois notes par GP au plus.
Écartée : A post-it jaune (jaune = VSC sur la frise, jure en sombre).
**Règles fixées le 6 décembre** (fiche `img/choix7-regles-notes.png`) : deux familles, « Surprise » (vainqueur pas parti en pole, meilleur rythme battu, arrivée à moins d'1 s, stratégie du vainqueur à contre-courant) puis « Comprendre » (neutralisation, pneus pluie) ; 2 à 3 notes par GP, une par bloc ; une notion déjà vue sur un autre GP ne revient pas ; jamais une phrase déjà à l'écran.

| Étapes de l'animation | Allure retenue |
|---|---|
| ![](conception/2026-12-06-audit-page-gp/img/d3-anim-375-light.png) | ![](conception/2026-12-06-audit-page-gp/img/d4-B-1440-light.png) |

Croquis : `apercus.html?v=notes`.

Précisions du 6 décembre : la note s'ouvre **au toucher d'un repère « ! »** qui bat à côté de la donnée (onde au toucher, légère vibration), la page s'écarte pour elle ; geste **« posée à la main »** (arrive de loin, se pose, un pouce appuie, garde une légère inclinaison). Prototype : `notes-anim.html` (geste 1).

### Décision 4 · « La course en un coup d'œil » sur téléphone → **piste C « verticale compacte »** ✅
- **A · Frise verticale au tour près** : la course descend du départ au damier, chaque fait écrit à hauteur de son tour. Se lit en défilant, rien à toucher ; plus haute (~300 px).
- **B · Frise horizontale + liste dessous** : compacte, proche de l'actuel ; il faut relier pastille et ligne, bande serrée avec beaucoup de faits.

| A · verticale | B · horizontale + liste |
|---|---|
| ![](conception/2026-12-06-audit-page-gp/img/d3-A-375-light.png) | ![](conception/2026-12-06-audit-page-gp/img/d3-B-375-light.png) |

Question du propriétaire (6 décembre) : la frise verticale « au tour près » ne risque-t-elle pas d'alourdir une page déjà très verticale ? Oui, elle prend ~340 px. Nouvelle piste :
- **C · Verticale compacte** (retenue le 6 décembre) : une ligne par fait (départ, neutralisations, faits, arrivée), sans vide, ~200 px pour 4 lignes, autant que B. Rien à relier ; on perd la durée entre deux faits, le numéro du tour situe.

Fiche de choix : `img/choix4b.png` (croquis `apercus.html?v=choix4b`).

### Décision 5 · Les aperçus de graphiques des chapitres → **piste A « vrai mini-graphique »** ✅
Remarque du propriétaire : les aperçus à droite des chapitres paraissent trop effacés, « ancien temps ». Ils doivent donner envie, comme un avant-goût du graphique.
- **A · Vrai mini-graphique** (retenue le 6 décembre) : le graphique du chapitre en petit, dans un cadre arrondi avec une légère ombre ; couleurs franches, dégradé sous la courbe, petites voitures en bout de ligne, gommes en pilules. Avant-goût fidèle du chapitre, mais plus chargé.
- **B · Chiffre-clé + petit graphique** : un grand chiffre (« 22/57 », « +1,385 s ») avec un graphique minimal à côté. Très lisible d'un coup d'œil, mais on voit moins à quoi ressemblera le graphique, et le chiffre répète la phrase-clé.
Données du croquis : vraies valeurs de Qatar 2026 (déjà utilisées), formes simplifiées.

| A · mini-graphique | B · chiffre-clé |
|---|---|
| ![](conception/2026-12-06-audit-page-gp/img/d5-A-1440-light.png) | ![](conception/2026-12-06-audit-page-gp/img/d5-B-1440-light.png) |

Téléphone : `img/d5-A-375-light.png`, `img/d5-B-375-light.png` ; sombre : `img/d5-A-375-dark.png`. Croquis : `apercus.html?v=A|B`.

### Décision 6 · Les chapitres sur téléphone → **piste A « le graphique d'abord »** ✅
Constat : environ un écran de texte et de réglages avant le graphique, beaucoup de styles de cadres et de boutons, phrase répétée. Choix : phrase-clé puis graphique en grand, commandes sur une ligne, pilotes en pastilles, « ? » qui ouvre une note « À noter », détail replié dans « Pour aller plus loin ». Écartée : B « une idée par carte ».
Fiche : `conception/2026-12-06-chapitres-mobile/img/choix6.png` ; croquis `croquis.html?v=A|B`.

### Plus tard
- L'intérieur des chapitres (graphique plus haut, pilotes épinglés, etc. : tableau « Pour plus tard » de `conception/2026-11-14-refonte-ux.md`).
- La page d'accueil changera aussi (annoncé par le propriétaire, à voir plus tard).

---

## 5. Corrections sans choix visuel (faisables seul)
- Débordement du classement à 375 px.
- Aperçus jamais sous 11 px.
- Marges à 1100 px ; écarts entre blocs.
- Coins en biais (disparaissent avec les boîtes).
- « Méthode de calcul » en simple lien replié.
- Fautes « Les tournant… rejoué » dans « Les moments ».

## 6. Ce qui ne change pas
Couleurs des pilotes et des pneus, palette indigo, police, fond à halo, mode sombre, choix des pilotes, replay, Explorer, calculs, adresses `#lieu-année/chapitre`, accueil sans résultat, aucun pourcentage, secondes au format français.

## 7. Limites
Maquettes grossières faites à la main, avec les vraies données de Qatar 2026 mais tracé, aperçus et frise simplifiés (l'aperçu « Stratégies » est indicatif). Elles montrent la composition, pas la finition. Une première version de l'aperçu du chapitre 01 contenait deux faits inventés ; corrigée avec les vrais faits (un seul moment retenu pour Qatar : la prise de tête au tour 38).

## 8. Suite prévue
1. ~~Fixer les règles des notes~~ : fait.
2. Coder 1A + 2A + 3B (repère + « posée à la main ») + 4C + 5A + 6A sur une branche, aperçu local (1440 / 1100 / 375, clair et sombre, console sans erreur) avant tout envoi.
3. Intégration selon l'ordre déjà prévu : la refonte attend la fin du nouveau jeu avant reconstruction d'`index.html` et PR.
