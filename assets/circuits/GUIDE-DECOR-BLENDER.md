# Préparer le décor réel d'un circuit avec Blender + Blosm

But : obtenir, sans dépenser de crédits, les alentours réels d'un circuit (bâtiments, forêt, eau, relief) en un seul fichier 3D léger, que j'intègre ensuite au jeu. Compter 30 à 45 minutes la première fois.

## 1. Installer les outils (gratuits)

1. **Blender** : télécharger la dernière version sur [blender.org](https://www.blender.org/download/) et l'installer.
2. **Blosm** (module qui importe OpenStreetMap et le relief) : le télécharger depuis [la page de l'auteur](https://prochitecture.gumroad.com/l/blender-osm). La version de base suffit (vérifie sur la page qu'elle est bien gratuite ou à prix libre : on peut alors saisir 0).
3. Dans Blender : **Edit → Preferences → Add-ons → Install…**, choisir le fichier `.zip` de Blosm, puis cocher la case du module.
4. Dans les réglages du module (même écran, flèche à côté de Blosm), choisir un **dossier de données** (par exemple `Documents\blosm-data`).

## 2. Choisir la zone (Monza)

1. Dans la vue 3D, appuyer sur **N** pour ouvrir le panneau latéral, onglet **Blosm**.
2. Saisir **exactement** ces limites (elles centrent la zone sur le point qu'utilise le jeu, ce qui rend le calage automatique) :
   - Sud (min lat) : `45.6009` · Nord (max lat) : `45.6369`
   - Ouest (min lon) : `9.2551` · Est (max lon) : `9.3071`

## 3. Importer

Faire deux imports, dans cet ordre :

1. **Terrain** : choisir « terrain » dans la liste, puis **Import**. Le relief réel apparaît.
2. **OpenStreetMap** : choisir « OpenStreetMap », cocher **buildings** (bâtiments), **forests** (forêts), **water** (eau), et décocher **highways** (routes) et **railways**, puis **Import**. Option conseillée : « Import as single object » si elle est proposée.
   - Ne pas utiliser l'import « Google 3D Tiles » : ses conditions interdisent de stocker ces données dans un jeu.

## 4. Alléger

1. Sélectionner l'objet du terrain, ajouter le modificateur **Decimate** (clé à molette → Add Modifier → Decimate), ratio `0.25`.
2. Faire de même sur les bâtiments s'ils sont très nombreux, ratio `0.5`.
3. Supprimer ce qui gêne (par exemple un plan ou une forêt posés sur la piste) : sélectionner, touche **X**.

## 4 bis. Soigner les abords du circuit (facultatif, mais c'est là que se joue le réalisme)

Le jeu pose lui-même au bord exact de la piste les rails, vibreurs, murs de pneus et panneaux de freinage. Dans Blender, on s'occupe de ce qui est un peu plus loin :

1. **Tribunes** : OpenStreetMap les importe souvent comme bâtiments (`building=grandstand`). Si l'une manque, ajouter un simple bloc (**Shift+A → Mesh → Cube**), l'étirer à la bonne taille et le poser à sa place en s'aidant d'une vue satellite.
2. **Lisière de forêt** : vérifier que les forêts s'arrêtent à environ 15 m de la piste (supprimer les arbres trop proches avec **X**).
3. **Relief au bord de la piste** : si le terrain passe au-dessus de la piste par endroits, le creuser avec l'outil **Sculpt** (pinceau *Flatten*), ou me le signaler : le jeu recolle aussi le sol sous la piste.

## 4 ter. Cuire la lumière (le gros gain visuel, sans rien coûter au téléphone)

« Cuire » la lumière, c'est calculer une fois pour toutes les ombres douces et l'éclairage du soleil dans les textures, au lieu de les calculer à chaque image dans le jeu.

1. En haut à droite, moteur de rendu : **Cycles**.
2. Ajouter un soleil : **Shift+A → Light → Sun**, force `3`, incliné comme en début d'après-midi.
3. Pour chaque objet (terrain, bâtiments) : onglet *Object Data* → *UV Maps* → **+** (nouvelle carte UV), puis en mode édition **U → Smart UV Project**.
4. Créer une image de **2048 × 2048** (éditeur d'images → *New*), la relier à l'objet dans l'éditeur de matériaux (nœud *Image Texture* sélectionné, non branché).
5. Onglet *Render* → *Bake* : type **Combined**, cliquer **Bake**. Enregistrer l'image (*Image → Save As*).
6. Brancher cette image comme couleur du matériau (*Base Color*), puis exporter (étape 5).

C'est la partie la plus technique : si elle bloque, exporte sans cette étape, j'ajusterai l'éclairage côté jeu.

## 5. Exporter

1. **File → Export → glTF 2.0 (.glb/.gltf)**.
2. Réglages : Format **glTF Binary (.glb)** ; dans *Data*, cocher **Apply Modifiers** ; dans *Compression*, cocher **Draco** ; laisser **+Y Up** coché.
3. Enregistrer sous : `Documents\F1-duel-rythme-jeu\assets\circuits\monza-decor.glb`.
4. Objectif : moins de 8 Mo. S'il est plus lourd, baisser les ratios de l'étape 4.

## 6. Me prévenir

Dis-moi que le fichier est prêt (et sa taille). Je l'intègre : calage sur le tracé, matières, retrait de tout ce qui chevauche la piste, puis captures pour vérifier. Mention à ajouter dans le jeu : « © les contributeurs d'OpenStreetMap » (et la source du relief indiquée par Blosm).

Pour Spa et Monaco, mêmes étapes : je te donnerai les limites exactes de la zone à saisir.
