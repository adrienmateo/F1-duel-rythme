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

## 5. Exporter

1. **File → Export → glTF 2.0 (.glb/.gltf)**.
2. Réglages : Format **glTF Binary (.glb)** ; dans *Data*, cocher **Apply Modifiers** ; dans *Compression*, cocher **Draco** ; laisser **+Y Up** coché.
3. Enregistrer sous : `Documents\F1-duel-rythme-jeu\assets\circuits\monza-decor.glb`.
4. Objectif : moins de 8 Mo. S'il est plus lourd, baisser les ratios de l'étape 4.

## 6. Me prévenir

Dis-moi que le fichier est prêt (et sa taille). Je l'intègre : calage sur le tracé, matières, retrait de tout ce qui chevauche la piste, puis captures pour vérifier. Mention à ajouter dans le jeu : « © les contributeurs d'OpenStreetMap » (et la source du relief indiquée par Blosm).

Pour Spa et Monaco, mêmes étapes : je te donnerai les limites exactes de la zone à saisir.
