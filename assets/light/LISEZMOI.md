# Lumière précalculée du jeu caché

Images calculées dans Blender (Cycles) à partir du décor tel que le jeu le construit (`tools/lumiere/`) :

- `<circuit>-sol.webp` : vue de dessus du sol et de la piste ; `<circuit>-murs.webp` : atlas des murs, toits, tunnel, tribunes et stands.
- Canal rouge = soleil reçu (ombres portées, soleil de l'après-midi `LUM.sun`), canal vert = ciel visible (ombrage d'ambiance). Valeurs linéaires.
- `<circuit>.json` : calage (emprise de l'image du sol, densité et découpage de l'atlas, nombre de sommets attendus par objet).

Le décor de Monaco vient d'OpenStreetMap : © les contributeurs d'OpenStreetMap, licence ODbL 1.0 (voir `assets/circuits/LICENCE-OSM.md`).
Ces images en sont une œuvre produite (rendu), soumise à la même mention.

Si le décor change (code de construction ou données OSM), le jeu détecte que les images ne correspondent plus et garde l'éclairage
en direct : refaire la cuisson (voir `tools/lumiere/LISEZMOI.md`).
