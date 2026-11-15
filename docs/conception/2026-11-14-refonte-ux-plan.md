# Refonte UX : plan de réalisation

**But :** ajouter une page de garde, un choix du GP sans calendrier (carte du monde + rangée nommée) et un sommaire de chapitres qui se déplie, sans toucher aux couleurs ni au contenu des chapitres.

**Approche :** tout se fait dans `src/` (`body.html`, `nav.js`, `nav.css`), en remplaçant les blocs existants de l'accueil et du panneau de chapitre plutôt qu'en les empilant. Les contenus des chapitres (`#moments`, `#course`, `#duels`, `#strategies`, `#explorer`) sont déplacés tels quels, comme le fait déjà `openChapter`.

**Outils :** HTML/CSS/JS sans framework, ECharts déjà en place, carte tirée de Natural Earth (domaine public).

**Conception :** [2026-11-14-refonte-ux.md](2026-11-14-refonte-ux.md)

## Contraintes générales

- Palette, police, couleurs des pilotes et des pneus : inchangées. Réutiliser les variables existantes (`--page`, `--surface`, `--ink`, `--ink-2`, `--accent`, `--purple`…), aucune nouvelle couleur.
- Contenu et logique des chapitres inchangés (choix des pilotes, replay, classement au tour, Explorer, collection, jeu caché).
- Aucun résultat visible avant l'ouverture d'un GP.
- Adresses conservées : `#<lieu>-<année>` et `#<lieu>-<année>/<chapitre>` ; `#championnat` ; `#paddock=…`.
- Ne pas toucher au bloc « Calcul » d'`app.js` (entre `/* ======================= Calcul` et `/* ======================= Rendu`).
- Animations : courbe `cubic-bezier(.22, 1, .36, 1)`, aucun rebond ; avec `prefers-reduced-motion: reduce`, état final affiché tout de suite.
- Donnée manquante : bloc masqué, aucune phrase d'excuse. Aucun chiffre inventé.
- Mobile : vertical = changer de sujet, horizontal = changer de vue ; cibles tactiles de 44 px.
- Textes : français, secondes au format `+0,374 s`, aucun pourcentage.
- Pas de Python ni de Node sur le poste : on assemble avec le script PowerShell équivalent à `build.py` **vers un fichier de test**, servi en local. `index.html` n'est réécrit qu'à la tâche 5.
- Remplacer, ne pas empiler : un bloc remplacé est supprimé (HTML, CSS, JS) dans la même tâche.

## Points de vigilance (non couverts par les maquettes)

1. Un GP sur un circuit absent de la table des coordonnées : pas de point sur la carte, mais présent dans la rangée et trouvable par la recherche.
2. Archive sans points (début de saison, ou saison passée non archivée) : encart championnat masqué, aucune erreur.
3. Changement d'année : rangée, carte, statistiques et encart se mettent à jour ; si la saison ne se charge pas, l'ancienne reste affichée (comportement actuel de `loadRaces`).
4. Ouverture directe d'une adresse `#lieu-année/chapitre` (lien partagé, rechargement) : le bon chapitre est déplié et visible.
5. Graphiques d'un chapitre déplié : redimensionnés à la bonne largeur (jamais à 0), carrousels mobiles recalés.

Chaque point a sa vérification dans la tâche concernée.

## Vérification commune à chaque tâche

1. Assembler : `& "<temp>\build.ps1" -Out "<temp>\index-test.html"` (affiche la taille en caractères).
2. Servir : `serve3.ps1 -Port 8820 -Inject inject-none.html -Index <temp>\index-test.html`, ouvrir `http://localhost:8820/`.
3. Coller dans la console le bloc de contrôles de la tâche : chaque ligne doit afficher `true`.
4. Captures à 1300 px et 375 px ; console sans erreur (hors polices Google bloquées).
5. Montrer l'aperçu au propriétaire avant la tâche suivante.

---

### Tâche 1 : page de garde et encart championnat

**Fichiers :**
- Modifier : `src/body.html:35-45` (bloc `#home`)
- Modifier : `src/nav.js:52-93` (`renderHome`), `src/nav.js:315-345` (`renderChamp`)
- Modifier : `src/nav.css` (styles `.home-*`)

**Interfaces :**
- Produit : `champStandings(d) -> { drv: Array<{code,name,team,color,pts,wins}>, tms: Array<{team,color,pts}> }` (extrait de `renderChamp`, réutilisé par l'encart et par `renderChamp`).
- Produit : `renderGarde()` appelée en tête de `renderHome()`.
- Produit : `gardeIntro()` : feux puis compteurs, une seule fois par chargement de page (drapeau `NAV.introDone`).

- [ ] **Étape 1 : écrire les contrôles**

```js
// console, accueil ouvert
[!!document.querySelector("#home .garde-scene"),
 document.querySelector("#home h1").textContent.includes("tour par tour"),
 document.querySelectorAll("#garde-lights i").length === 5,
 document.querySelector("#garde-stats [data-to]").dataset.to === String(RACES.length),
 !/vainqueur|P1/i.test(document.querySelector("#home .garde").textContent),
 document.getElementById("garde-champ").hidden === !CHAMP?.races.length]
```

- [ ] **Étape 2 : vérifier qu'ils échouent** (assemblage actuel : `false` sur les lignes 1 à 4).

- [ ] **Étape 3 : HTML** — en tête de `.home-in` : `.garde-scene` (cadre réservé, avec la barre du site : Grands Prix, Championnat, Ma collection), `.garde` avec `#garde-lights` (5 `<i>`), le titre `<h1>La F1,<br>tour par tour</h1>`, la phrase « Revis chaque Grand Prix par ses données et compare les pilotes de ton choix. », le bouton « Voir les Grands Prix » (ancre vers `#home-gps`), `#garde-stats`, puis `#garde-champ`. Le titre « Choisis ton Grand Prix » devient le titre de la section suivante (`#home-gps`).

- [ ] **Étape 4 : `renderGarde()`** — statistique retenue : `RACES.length` avec le libellé « Grands Prix à revivre en <année> » ; les deux autres statistiques ne sont pas affichées tant qu'elles ne sont pas validées. Encart : `champData(année)` ; masqué si `races.length === 0` ; podium = 3 premiers de `champStandings` ; flou tant que `champSeen()` est faux ; bouton « Révéler » / « Masquer » qui appelle `champSet`. Même mémoire que la page Championnat (`f1duel:champ`).

- [ ] **Étape 5 : `gardeIntro()`** — feux allumés un par un (200 ms d'écart), éteints ensemble, puis compteur de 0 à la valeur en 1,1 s ; titre et texte visibles pendant toute l'animation ; rien ne bouge si `prefers-reduced-motion`.

- [ ] **Étape 6 : CSS** — reprendre les classes et variables existantes de l'accueil ; coupe en biais du cadre (`clip-path`) ; sur téléphone, titre, phrase et bouton visibles sans défiler.

- [ ] **Étape 7 : vérifier** — contrôles de l'étape 1 à `true` ; point de vigilance 2 : choisir une année sans points archivés, l'encart disparaît sans erreur ; captures 1300 px / 375 px.

### Tâche 2 : choix du GP — rangée nommée, recherche, GP choisi

**Fichiers :**
- Modifier : `src/body.html:42-45` (`#home-feat`, `#home-list` remplacés)
- Modifier : `src/nav.js:52-93` (`renderHome`)
- Modifier : `src/nav.css` (supprimer `.hf*`, `.hr*`, `.home-list`, `.home-side` devenus inutiles)

**Interfaces :**
- Consomme : `gpName(r)`, `villeFr(r)`, `outlineOf(r)`, `outlineSvg(...)`, `navGP(sk)`, `SEASON`, `RACES`.
- Produit : `pickGP(sk)` (met à jour la rangée, la carte de la tâche 3 et le bloc du GP choisi), `findGP(q) -> race | null` (recherche sans accents ni majuscules sur `gpName(r)` + `villeFr(r)`, parmi les GP courus).
- Produit : `gpHook(r) -> string` accroche sans résultat, tirée de l'archive déjà chargée (tours, pluie ou pneus pluie, incidents) ; chaîne vide si rien n'est disponible.

- [ ] **Étape 1 : écrire les contrôles**

```js
const row = document.querySelectorAll("#home-row .gp");
[row.length === (SEASON.length ? SEASON.filter(r => r.year === +$("#year").value).length : RACES.length),
 findGP("monaco")?.location === "Monte Carlo",
 findGP("SAO PAULO") === findGP("são paulo"),
 (pickGP(RACES[0].session_key), document.querySelector("#home-pick b").textContent === gpName(RACES[0])),
 !!document.querySelector("#home-season .hs-dots")]
```

- [ ] **Étape 2 : vérifier qu'ils échouent.**

- [ ] **Étape 3 : HTML et `renderHome`** — section `#home-gps` : titre, barre de saison actuelle conservée (`#home-season`, `seasonPeek`), outils (champ de recherche, boutons « Premier » / « Dernier »), `#home-row` (un bouton par GP : mois, tracé, nom ; GP à venir grisés et non cliquables ; dernier GP marqué), `#home-pick` (GP choisi : manche, date, ville, nom, `gpHook`, bouton « Voir le GP » qui appelle `navGP`). Au chargement, le GP choisi est le dernier couru.

- [ ] **Étape 4 : supprimer** l'ancien `#home-feat` / `#home-list`, leur JS et leur CSS.

- [ ] **Étape 5 : vérifier** — contrôles à `true` ; point de vigilance 3 : passer de 2026 à 2025 puis revenir, la rangée et le GP choisi suivent ; recherche « monaco », « Sao Paulo », « mexico » ; aucun résultat dans le bloc du GP choisi ; captures.

### Tâche 3 : carte du monde (ordinateur)

**Fichiers :**
- Créer : `assets/monde.svg` (continents, projection plate, viewBox `0 0 1000 420`)
- Modifier : `src/nav.js` (table `COORDS`, `renderMap`), `src/body.html` (`#home-map` dans `#home-gps`), `src/nav.css`

**Interfaces :**
- Consomme : `pickGP(sk)` (tâche 2).
- Produit : `COORDS` : `{ [location]: [lat, lon] }` pour tous les `location` des archives 2023-2026 : Austin, Baku, Barcelona, Budapest, Imola, Jeddah, Kuala Lumpur, Las Vegas, Lusail, Madrid, Marina Bay, Melbourne, Mexico City, Miami, Miami Gardens, Monaco, Monte Carlo, Montréal, Monza, Sakhir, Shanghai, Silverstone, Spa-Francorchamps, Spielberg, Suzuka, São Paulo, Yas Island, Zandvoort.
- Produit : `renderMap(all)` ; projection `X = (lon + 180) / 360 * 1000`, `Y = (80 - lat) / 140 * 420`.

- [ ] **Étape 1 : préparer le dessin** — avec l'accord du propriétaire, télécharger `ne_110m_land.geojson` (Natural Earth, domaine public, dépôt `nvkelso/natural-earth-vector`, environ 140 Ko) dans le dossier temporaire ; le convertir en un seul `<path>` avec la projection ci-dessus, coordonnées arrondies à l'entier ; enregistrer `assets/monde.svg` (cible : moins de 60 Ko). Le fichier source n'entre pas dans le dépôt.

- [ ] **Étape 2 : écrire les contrôles**

```js
const dots = document.querySelectorAll("#home-map .dot");
const known = (SEASON.length ? SEASON : RACES).filter(r => r.year === +$("#year").value && COORDS[r.location]);
[dots.length === known.length,
 (dots[0].dispatchEvent(new MouseEvent("click", {bubbles: true})), !!document.querySelector("#home-pick")),
 getComputedStyle(document.getElementById("home-map")).display === (matchMedia("(max-width: 760px)").matches ? "none" : "block"),
 performance.getEntriesByName(location.origin + location.pathname.replace(/[^/]*$/, "") + "assets/monde.svg").length === 1]
```

- [ ] **Étape 3 : `renderMap(all)`** — fond `assets/monde.svg` chargé une fois (`<image>` ou `fetch` mis en cache) ; un point par GP dont le lieu est dans `COORDS` ; points reliés dans l'ordre de la saison (trait fin pointillé) ; états couru / dernier GP / à venir avec les couleurs existantes ; survol : étiquette « R<n> · <pays> · <date> » ; clic sur un GP couru : `pickGP` ; boutons « Monde » / « Europe » (zoom animé de la `viewBox` en 0,7 s, rayon des points constant à l'écran). Masquée sous 760 px.

- [ ] **Étape 4 : vérifier** — contrôles à `true` ; point de vigilance 1 : retirer temporairement « Madrid » de `COORDS` en console, relancer `renderMap` : pas de point, Madrid reste dans la rangée et la recherche ; zoom Europe : points séparés et cliquables ; captures 1300 px (monde + Europe) et 375 px (carte absente).

### Tâche 4 : page du GP — sommaire qui se déplie

**Fichiers :**
- Modifier : `src/nav.js:176-225` (`renderChapterCards`, `openChapter`, `putBack`, `closeChapter`, `chapBack`), `src/nav.js:249-252` et `266-271` (gestionnaires du panneau)
- Modifier : `src/body.html:70` (`#mchaps`) et `256-261` (supprimer le panneau `#mchap`)
- Modifier : `src/nav.css` (supprimer `.mchap*`, styles des lignes)

**Interfaces :**
- Consomme : `CHAPTERS`, `chapPreview(id)`, les lectures `read-*`, `draw(id)`, `charts`, `placeIndicators()`, `placeCursor()`, `stopReplay()`.
- Produit : `openChapter(id)` (même nom, même rôle pour le routeur) : déplace la section dans le corps de sa ligne, replie la précédente, marque le chapitre vu, fait défiler jusqu'à la ligne ; `closeChapter()` replie et remet la section à sa place.
- Produit : `NAV.seen` : `Map<session_key, Set<chapitre>>` en mémoire ; compteur sur les 4 chapitres hors Explorer.

- [ ] **Étape 1 : écrire les contrôles**

```js
// sur #<gp>/course
[document.querySelectorAll("#mchaps .ch-row").length === 5,
 document.querySelector("#mchaps .ch-row.open")?.dataset.ch === "course",
 document.querySelector("#mchaps .ch-row.open #course") !== null,
 !document.getElementById("mchap"),
 Object.values(charts).filter(c => c.inst && document.querySelector(".ch-row.open")?.contains(c.el)).every(c => c.el.clientWidth > 100),
 document.getElementById("ch-seen").textContent.startsWith("1/4")]
```

- [ ] **Étape 2 : vérifier qu'ils échouent.**

- [ ] **Étape 3 : `renderChapterCards`** — une ligne par chapitre : bouton d'en-tête (`aria-expanded`, `aria-controls`) avec numéro, titre, phrase-clé déjà calculée, mini-aperçu `chapPreview` ; corps replié (`grid-template-rows: 0fr → 1fr`, 0,45 s) ; compteur `#ch-seen` « n/4 chapitres vus » + barrettes ; en bas du corps : « Chapitre suivant : <nom> », et pour Stratégies « Comparer les pilotes de ton choix » (ouvre Explorer). Clic sur un en-tête : `navGo("#<gp>/<chapitre>")` ; clic sur l'en-tête ouvert : `navGo("#<gp>")`.

- [ ] **Étape 4 : `openChapter` / `closeChapter`** — même déplacement de section qu'aujourd'hui, vers le corps de la ligne au lieu du panneau ; après l'ouverture (380 ms), redimensionner les graphiques et recaler les carrousels comme aujourd'hui (`openChapter`, lignes 213-216) ; `stopReplay()` à la fermeture.

- [ ] **Étape 5 : supprimer** le panneau `#mchap` (HTML, CSS, Échap, clic à côté, glisser depuis le bord) ; le bouton retour du navigateur suit les adresses comme avant.

- [ ] **Étape 6 : vérifier** — contrôles à `true` ; point de vigilance 4 : recharger directement `#sao-paulo-2026/duels`, la ligne Duels est ouverte et visible ; point 5 : ouvrir « La course », le graphique occupe toute la largeur, le replay et le choix des pilotes marchent, sur téléphone le carrousel glisse ; navigation au clavier (Tab, Entrée) ; bouton retour du navigateur ; captures.

### Tâche 5 : intégration, reconstruction, livraison

**Fichiers :**
- Modifier : `index.html` (assemblé), `CLAUDE.md` (sections « Fichiers clés » et « Contenu du site » mises à jour)

- [ ] **Étape 1 : décision du propriétaire** — ordre d'intégration avec la branche du jeu `arcade-mobile-fluidite` (commitée et fusionnée d'abord, ou fusionnée dans `refonte-ux`). Rien n'est fait sans sa réponse.
- [ ] **Étape 2 : intégrer** selon sa décision, résoudre les conflits éventuels dans `src/nav.css` / `src/nav.js`.
- [ ] **Étape 3 : assembler `index.html`** avec le script PowerShell (sortie par défaut) ; vérifier que les fonctions du jeu (trophées, tracé avec altitude) sont présentes : `findstr /c:"pk-trophies" index.html` trouve une ligne.
- [ ] **Étape 4 : vérification complète** — les contrôles des tâches 1 à 4 ; parcours accueil → GP → chaque chapitre → Explorer → retour ; Mexique 2026 : « BEA › HIR » dans Les duels ; `#championnat` ; collection de pilotes ; jeu caché (5 clics sur la petite F1) ; mode sombre ; animations réduites ; captures 1440 / 1100 / 375 px.
- [ ] **Étape 5 : aperçu au propriétaire**, puis, sur son accord, commit groupé (messages en français, sans mention d'outil d'IA ni ligne de co-auteur) et PR en trois rubriques : Fonctionnel (avant / après), Attendu visé, Tests validés en local.
- [ ] **Étape 6 : après fusion** (sur son accord) — vérifier le site en ligne sur ordinateur et téléphone ; en cas de casse, revenir d'abord à la version précédente.
