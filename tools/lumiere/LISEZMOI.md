# Refaire la cuisson de la lumière (Monaco)

1. `python3 build.py`
2. Export du décor tel que le jeu le construit (Chromium sans écran, Playwright) :
   `python3 tools/lumiere/export.py monaco /tmp/lum` → `/tmp/lum/monaco.json` + `monaco.bin` (positions du monde, UV de lumière).
3. Cuisson (module Blender pour Python : `pip install bpy`, testé avec bpy 5.3 / Python 3.13, Cycles sur processeur) :
   `python3 tools/lumiere/bake.py /tmp/lum monaco assets/light 4096 32`
   (taille de l'image du sol, échantillons ; compter environ une heure sur 4 cœurs). `ATLAS=1024` pour un essai rapide.
4. Vérifier dans le jeu : la console affiche « Lumière précalculée : … objets ». Comparaison sans : ajouter `?nolum` à l'adresse.
5. Captures et mesures : `python3 tools/lumiere/capture.py /tmp/cap monaco pc` (ou `iphone`, option `nolum`, `arcgpu=high`…).

Principe : canal R = soleil reçu, G = ciel visible. Les matières du décor gardent le soleil et le ciel en direct et les multiplient
par ces valeurs ; le décor ne projette plus d'ombre en direct (seule la voiture). Les UV de lumière des objets « murs » sont
recalculés par le jeu à l'identique (`arcLumAtlas`) : seules les images et le calage sont téléchargés.

Le décor doit être construit à l'identique sur ordinateur et sur téléphone (sinon la lumière est ignorée sur téléphone) :
`python3 tools/lumiere/export.py monaco /tmp/lumi iphone`, puis comparer avec l'export ordinateur (mêmes sommets pour les objets « sol » et « murs »).
