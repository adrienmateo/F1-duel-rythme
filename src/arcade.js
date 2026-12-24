/* ======================= Jeu caché « Bats le vainqueur » ======================= */
// Un tour du vrai circuit du GP affiché, en 3D, contre le fantôme du vainqueur (son meilleur tour en course).
// Déclencheur : 5 clics rapides sur la petite F1 du haut de page (un feu de départ par clic), ou le code Konami.
// Three.js n'est chargé qu'au lancement. Gagner débloque la figurine secrète « Pilote Arcade » (paddock.js).
// Le même fichier sert au prototype autonome : arcOpen({ trace, ghostLap, ghostName, ghostColor, circuit, recKey }).
const ARC = { open: false, three: null, keysKey: "f1duel:arcade:keys", setKey: "f1duel:arcade:set", perfKey: "f1duel:arcade:perf" };
const ARC_ACTIONS = [["up", "Accélérer"], ["down", "Freiner"], ["left", "Tourner à gauche"], ["right", "Tourner à droite"], ["drs", "DRS (dans les zones)"], ["ers", "Boost électrique (maintenir)"], ["view", "Changer de vue"]];
const ARC_DEFAULT_KEYS = { up: ["ArrowUp", "z", "w"], down: ["ArrowDown", "s"], left: ["ArrowLeft", "q", "a"], right: ["ArrowRight", "d"], drs: ["Shift", "x"], ers: [" ", "e"], view: ["c"] };
const arcKeyName = (k) => ({ ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", " ": "Espace" })[k] || (k.length === 1 ? k.toUpperCase() : k);
function arcLoadKeys() { const d = JSON.parse(JSON.stringify(ARC_DEFAULT_KEYS)); try { const v = JSON.parse(localStorage.getItem(ARC.keysKey)); if (v && ["up", "down", "left", "right", "view"].every((a) => Array.isArray(v[a]))) {
  // Ancienne sauvegarde sans DRS ni boost : on ajoute leurs touches par défaut, sauf celles déjà prises par une autre action
  const used = new Set(Object.values(v).flat().filter((k) => typeof k === "string").map((k) => k.toLowerCase()));
  ARC_ACTIONS.forEach(([a]) => { if (!Array.isArray(v[a])) v[a] = d[a].filter((k) => !used.has(k.toLowerCase())); }); return v; } } catch {} return d; }
function arcLoadSet() { const d = { sens: 1, mode: "boutons", inv: false, lvl: 1, gfx: null, son: true, line: 2 }; try { const v = JSON.parse(localStorage.getItem(ARC.setKey)); if (v) return { sens: +v.sens || 1, mode: v.mode === "inclinaison" ? "inclinaison" : "boutons", inv: !!v.inv, lvl: [0, 1, 2].includes(+v.lvl) ? +v.lvl : 1, gfx: ["standard", "ultra"].includes(v.gfx) ? v.gfx : null, son: v.son !== false, line: [0, 1, 2].includes(+v.line) ? +v.line : 2 }; } catch {} return d; }
// Carte graphique : son nom suffit à repérer les PC qui vont ramer (lu une fois, moins d'une milliseconde).
// « soft » = rendu sans carte graphique (accélération coupée dans le navigateur) ; « low » = carte intégrée au processeur (PC de bureau, portables légers).
function arcGpu() {
  if (ARC.gpu) return ARC.gpu; let name = "", tier = "high";
  try { const c = document.createElement("canvas"), gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) tier = "soft"; else { const ext = gl.getExtension("WEBGL_debug_renderer_info"); name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || "");
      gl.getExtension("WEBGL_lose_context")?.loseContext(); } } catch {}
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(name)) tier = "soft";
  else if (tier === "high" && (/intel|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|mali|adreno|powervr/i.test(name) || (navigator.hardwareConcurrency || 8) <= 4)) tier = "low";
  { const f = /[?&]arcgpu=(high|low|soft)/.exec(location.search); if (f) tier = f[1]; }   // mode test : forcer le niveau de la carte graphique (mesures)
  return (ARC.gpu = { name, tier });
}
// Mémoire par PC : niveau de réglage automatique atteint la dernière fois (0 normal, 1 sans effets, 2 sans ombres ni herbe, 3 netteté réduite)
function arcPerfLoad() { try { const v = JSON.parse(localStorage.getItem(ARC.perfKey)); if (v && v.gpu === arcGpu().name) return Math.max(0, Math.min(3, +v.lvl || 0)); } catch {} return 0; }
function arcPerfSave(lvl) { try { localStorage.setItem(ARC.perfKey, JSON.stringify({ gpu: arcGpu().name, lvl })); } catch {} }
function arcPerfClear() { try { localStorage.removeItem(ARC.perfKey); } catch {} }
// Niveaux, calés sur un pilote automatique à trajectoire parfaite : Rookie = vainqueur un peu ralenti,
// Pilote = son vrai meilleur tour, Champion = plus rapide que lui (le pilote automatique fait à peine jeu égal)
const ARC_LVLS = [["Rookie", 1.02], ["Pilote", 0.985], ["Champion", 0.95]];
// Three.js récent (0.170, nov. 2024), chargé en module à la demande ; ses modules d'effets viennent de la même adresse et partagent la bibliothèque.
// La gestion automatique des couleurs est coupée : le code convertit lui-même les couleurs en linéaire là où il le faut (comme avec l'ancienne r128).
const ARC_V = "0.170.0", ARC_CDN = `https://cdn.jsdelivr.net/npm/three@${ARC_V}`;
function arcThree() {
  if (ARC.T) return Promise.resolve(ARC.T);
  if (ARC.three) return ARC.three;
  ARC.three = import(`${ARC_CDN}/+esm`).then((m) => { const T = Object.assign({}, m); T.ColorManagement.enabled = false; ARC.T = T; return T; }).catch((e) => { ARC.three = null; throw e; });
  return ARC.three;
}

/* --- La F1 : corps lissé par sections, ailerons profilés, pneus arrondis --- */
function arcCar(THREE, main, accent, ghost, number) {
  const car = new THREE.Group();
  const ph = (color, shin = 70, spec = 0x555555) => ghost ? new THREE.MeshBasicMaterial({ color: main, transparent: true, opacity: .33, depthWrite: false }) : new THREE.MeshPhongMaterial({ color, shininess: shin, specular: spec });
  const M = { body: ph(main, 90, 0x777777), acc: ph(accent, 80), carbon: ph(0x17191e, 30, 0x333333), dark: ph(0x0c0d10, 10, 0x111111), tyre: ph(0x1a1b1e, 6, 0x111111), rim: ph(0x3a3d44, 90, 0x888888), wall: ph(0xf2c200, 20), helm: ph(0xf4f4f4, 100, 0x999999), visor: ph(0x0e1320, 120, 0xaaaaaa) };
  const put = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, parent = car) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = !ghost; parent.add(m); return m; };
  // Section arrondie (super-ellipse) : z, largeur, hauteur, bas
  function loft(secs, seg = 20, ex = 3.2, cx = 0) {
    const pos = [], idx = [];
    secs.forEach(([z, w, h, y]) => { for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(cx + (w / 2) * Math.sign(c) * Math.abs(c) ** (2 / ex), y + h / 2 + (h / 2) * Math.sign(s) * Math.abs(s) ** (2 / ex), z); } });
    for (let r = 0; r < secs.length - 1; r++) for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + (k + 1) % seg, c = a + seg, d = b + seg; idx.push(a, c, b, b, c, d); }
    const cap = (r, flip) => { const ci = pos.length / 3, [z, , h, y] = secs[r]; pos.push(cx, y + h / 2, z); for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + (k + 1) % seg; flip ? idx.push(ci, b, a) : idx.push(ci, a, b); } };
    cap(0, false); cap(secs.length - 1, true);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // Profil d'aile extrudé sur la largeur
  function wing(chord, thick, span) {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(chord * .15, thick, chord * .6, thick * .9, chord, thick * .15); s.lineTo(chord, 0); s.bezierCurveTo(chord * .6, thick * .25, chord * .15, -thick * .15, 0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: span, bevelEnabled: false, steps: 1 }); g.translate(0, 0, -span / 2); g.rotateY(Math.PI / 2); return g; // corde vers -z, envergure sur x
  }
  function plate(pts, t) { const s = new THREE.Shape(); pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); g.rotateY(-Math.PI / 2); return g; } // points (z, y) : z reste z
  const rod = (a, b, r, mat) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 5), mat); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); car.add(m); return m; };

  // Silhouette « 2026 » : voiture plus courte (empattement 3,34 m) et plus étroite, nez raccourci, pneus avant plus fins,
  // plus d'aileron de poutre, et ailerons mobiles avant et arrière (ouverts en ligne droite, fermés en virage et au freinage)
  // Monocoque, nez et capot moteur en un seul corps lissé
  put(loft([[2.5, .1, .07, .2], [2.36, .17, .12, .19], [2.05, .26, .19, .18], [1.6, .38, .27, .16], [1.1, .5, .36, .13], [.55, .66, .46, .1], [.05, .76, .52, .08], [-.45, .8, .56, .08], [-.95, .76, .6, .08], [-1.45, .58, .5, .1], [-1.95, .36, .36, .13], [-2.35, .2, .22, .17], [-2.5, .1, .12, .2]], 22, 3), M.body);
  // Prise d'air au-dessus du pilote, puis l'aileron de requin
  put(loft([[-.3, .3, .26, .56], [-.6, .3, .3, .58], [-1.1, .16, .22, .6], [-1.6, .06, .1, .58]], 16, 3), M.body);
  put(loft([[-.29, .2, .16, .6], [-.31, .2, .16, .6]], 16, 3), M.dark);
  put(plate([[-1.2, .78], [-2.3, .72], [-2.3, .5], [-1.2, .62]], .02), M.acc);
  put(new THREE.BoxGeometry(.12, .05, .14), M.acc, 0, .9, -.48);                                    // caméra de bord
  // Pontons, avec entrée d'air noire et filet de couleur
  [-1, 1].forEach((s) => {
    put(loft([[.5, .27, .32, .13], [.2, .36, .4, .1], [-.4, .38, .38, .1], [-1.0, .28, .28, .1], [-1.45, .16, .17, .11], [-1.75, .08, .1, .12]], 16, 3.5, s * .48), M.body);
    put(loft([[.56, .24, .26, .17], [.54, .24, .26, .17]], 12, 3.5, s * .5), M.dark);
    put(new THREE.BoxGeometry(.02, .07, 1.3), M.acc, s * .715, .36, -.35);
  });
  // Fond plat et diffuseur
  // (pas d'ombre portée : vu de derrière, sa grande ombre rectangulaire donnait l'impression de rouler sur un carré)
  // Le fond s'arrête devant les roues arrière : il dépassait de 40 cm derrière elles et, vu de la caméra, faisait une barre grise sous la voiture
  { const s = new THREE.Shape([[-.3, 1.1], [.3, 1.1], [.52, .7], [.7, .2], [.72, -1.3], [.55, -1.7], [-.55, -1.7], [-.72, -1.3], [-.7, .2], [-.52, .7]].map(([x, z]) => new THREE.Vector2(x, z)));
    const g = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false }); g.rotateX(Math.PI / 2); put(g, M.carbon, 0, .08, 0).castShadow = false; }
  // (diffuseur retiré : sa rampe plate dépassait derrière la boîte de vitesses et faisait une plaque vue de la caméra)
  // Cockpit, pilote et halo
  put(loft([[.35, .44, .08, .6], [-.5, .5, .08, .6]], 16, 4), M.dark);
  put(new THREE.SphereGeometry(.15, 18, 14), M.helm, 0, .77, -.28);
  put(new THREE.SphereGeometry(.151, 18, 8, 0, Math.PI * 2, Math.PI * .38, Math.PI * .2), M.visor, 0, .77, -.28, -.25);
  put(new THREE.TorusGeometry(.152, .012, 6, 20), M.acc, 0, .79, -.28, Math.PI / 2);
  { const c = new THREE.CatmullRomCurve3([[-.33, .62, -.62], [-.31, .8, -.3], [-.18, .87, .05], [0, .88, .14], [.18, .87, .05], [.31, .8, -.3], [.33, .62, -.62]].map((p) => new THREE.Vector3(...p)));
    put(new THREE.TubeGeometry(c, 30, .028, 7, false), M.carbon); rod([0, .87, .14], [0, .62, .36], .022, M.carbon); }
  // Rétroviseurs sur bras
  [-1, 1].forEach((s) => { put(loft([[.06, .16, .07, .66], [-.04, .16, .07, .66]], 12, 3, s * .5), M.body); rod([s * .3, .62, .02], [s * .44, .69, .01], .01, M.carbon); });
  // Aileron avant : 3 éléments profilés, dérives, plaque du numéro sur le nez
  // Aileron avant 2026 : plus étroit (1,7 m) ; les deux éléments du haut forment le volet mobile (pivot sur leur bord d'attaque)
  put(wing(.34, .045, 1.7), M.carbon, 0, .11, 2.66, .05);
  const fFlap = new THREE.Group(); fFlap.position.set(0, .15, 2.5); car.add(fFlap);
  put(wing(.25, .04, 1.62), M.carbon, 0, 0, 0, 0, 0, 0, fFlap); put(wing(.19, .035, 1.56), M.acc, 0, .06, -.15, .18, 0, 0, fFlap); fFlap.rotation.x = .2;
  [-1, 1].forEach((s) => put(plate([[2.72, .05], [2.24, .05], [2.2, .34], [2.4, .4], [2.72, .3]], .025), M.carbon, s * .87));
  rod([.12, .22, 2.2], [.16, .14, 2.35], .02, M.carbon); rod([-.12, .22, 2.2], [-.16, .14, 2.35], .02, M.carbon);
  if (number && !ghost) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.font = "bold 46px Archivo, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(number), 64, 34);
    const t = new THREE.CanvasTexture(c), m = new THREE.Mesh(new THREE.PlaneGeometry(.22, .11), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    m.position.set(0, .375, 1.65); m.rotation.x = -Math.PI / 2 + .2; car.add(m);
  }
  // Aileron arrière : plan principal, volet, dérives, aileron de poutre, mât central
  // Aileron arrière 2026 : plan principal fixe, volet mobile (pivot sur son bord d'attaque), plus d'aileron de poutre en dessous
  put(wing(.36, .05, .96), M.carbon, 0, .9, -2.32, .1);
  const rFlap = new THREE.Group(); rFlap.position.set(0, 1.0, -2.62); car.add(rFlap);
  put(wing(.26, .04, .96), M.body, 0, 0, 0, 0, 0, 0, rFlap); put(new THREE.BoxGeometry(.94, .012, .02), M.acc, 0, .02, -.25, 0, 0, 0, rFlap); rFlap.rotation.x = .45;
  [-1, 1].forEach((s) => put(plate([[-2.25, .55], [-2.85, .55], [-2.9, 1.08], [-2.75, 1.16], [-2.25, 1.1]], .025), M.body, s * .49));
  rod([0, .5, -2.35], [0, .95, -2.45], .03, M.carbon);
  car.userData.aero = { front: fFlap, rear: rFlap, open: 0 };
  // Arrière : boîte de vitesses et structure anti-choc, feu de pluie, échappement, diffuseur à ailettes, ailettes de frein
  put(loft([[-1.9, .3, .26, .16], [-2.3, .22, .2, .2], [-2.62, .14, .14, .26]], 14, 3), M.carbon);
  { const lamp = new THREE.Mesh(new THREE.BoxGeometry(.15, .055, .03), ghost ? ph(0) : new THREE.MeshBasicMaterial({ color: 0x4a0b0b })); lamp.position.set(0, .33, -2.64); car.add(lamp); car.userData.lamp = lamp; }
  put(new THREE.CylinderGeometry(.045, .055, .22, 12, 1, true), M.rim, 0, .56, -2.36, Math.PI / 2);
  put(new THREE.CylinderGeometry(.035, .035, .02, 12), M.dark, 0, .56, -2.47, Math.PI / 2);
  [-1, 1].forEach((s) => { put(new THREE.BoxGeometry(.05, .3, .42), M.carbon, s * .51, .38, -1.82); put(plate([[-2.38, .62], [-2.9, .62], [-2.9, .66], [-2.38, .66]], .03), M.carbon, s * .51); });
  // Roues : pneu arrondi, flanc jaune (medium), cache-jante de 18 pouces, triangles de suspension
  const wheels = [];
  const tyreGeo = (r, w) => { const pts = []; const h = w / 2; [[r * .66, -h], [r * .9, -h], [r * .97, -h * .9], [r, -h * .6], [r, h * .6], [r * .97, h * .9], [r * .9, h], [r * .66, h]].forEach(([a, b]) => pts.push(new THREE.Vector2(a, b))); const g = new THREE.LatheGeometry(pts, 28); g.rotateZ(Math.PI / 2); return g; };
  [[.78, 1.52, .36, .28], [.76, -1.82, .36, .4]].forEach(([x, z, r, w], fi) => [-1, 1].forEach((s) => {
    const wg = new THREE.Group(); wg.position.set(s * x, r, z); car.add(wg);
    const spin = new THREE.Group(); wg.add(spin);
    put(tyreGeo(r, w), M.tyre, 0, 0, 0, 0, 0, 0, spin);
    put(new THREE.CylinderGeometry(r * .66, r * .66, w * .92, 20), M.rim, 0, 0, 0, 0, 0, Math.PI / 2, spin);
    put(new THREE.TorusGeometry(r * .8, .014, 4, 28), M.wall, s * (w / 2 + .003), 0, 0, 0, Math.PI / 2, 0, spin);
    put(new THREE.CylinderGeometry(r * .62, r * .62, .02, 20), M.carbon, s * (w / 2 - .02), 0, 0, 0, 0, Math.PI / 2, spin);
    put(new THREE.BoxGeometry(.02, r * 1.1, .05), M.rim, s * (w / 2 - .005), 0, 0, 0, 0, 0, spin);
    wheels.push({ g: wg, spin, front: fi === 0 });
    const inX = .28, hubX = s * (x - w / 2);
    rod([s * inX, .2, z + .2], [hubX, .24, z], .014, M.carbon); rod([s * inX, .2, z - .2], [hubX, .24, z], .014, M.carbon);
    rod([s * inX, .42, z + .15], [hubX, .46, z], .014, M.carbon); rod([s * inX, .42, z - .15], [hubX, .46, z], .014, M.carbon);
  }));
  car.userData.wheels = wheels;
  return car;
}

/* --- Écran de chargement : barre d'avancement pendant le téléchargement et la construction du circuit.
   La construction est découpée en étapes qui rendent la main au navigateur : la page ne reste plus figée plusieurs secondes. --- */
function arcLoader(name) {
  let el = document.getElementById("arc-load");
  if (!el) { el = document.createElement("div"); el.id = "arc-load"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    el.innerHTML = `<div class="al-card"><p class="al-sub">DUEL DE RYTHME · ARCADE</p><h2 class="al-name"></h2><div class="al-bar"><i></i></div><p class="al-step">Chargement…</p></div>`; document.body.appendChild(el); }
  if (name) el.querySelector(".al-name").textContent = String(name).toUpperCase();
  const bar = el.querySelector(".al-bar i"), txt = el.querySelector(".al-step");
  return {
    // Avance la barre puis laisse le navigateur afficher l'image avant l'étape suivante
    step: (pct, label) => { bar.style.width = `${Math.round(pct)}%`; if (label) txt.textContent = label; return new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0))); },
    done: () => { el.classList.add("out"); setTimeout(() => el.remove(), 320); },
  };
}

/* --- Arbres et autres objets répétés : un paquet d'instances par carré de 300 m. Chaque paquet a sa propre sphère englobante,
   donc ceux qui sont hors du champ de la caméra (ou de la zone d'ombre) ne sont plus dessinés. Avant : un seul paquet par type
   d'arbre, toujours dessiné en entier, ombres comprises. --- */
function arcInstBatch(THREE, scene, geo, mat, { cell = 300, shadow = false } = {}) {
  const cells = new Map();
  return {
    add(m4, col) { const x = m4.elements[12], z = m4.elements[14], k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`; let c = cells.get(k); if (!c) cells.set(k, (c = { m: [], c: [] })); c.m.push(m4.clone()); c.c.push(col ? col.clone() : null); },
    done() { for (const c of cells.values()) { const im = new THREE.InstancedMesh(geo, mat, c.m.length); c.m.forEach((mm, i) => { im.setMatrixAt(i, mm); if (c.c[i]) im.setColorAt(i, c.c[i]); });
        im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } return cells.size; },
  };
}

/* --- Arbres modélisés dans Blender (assets/models/arbres.glb : deux feuillus et un sapin, ~500 et ~220 faces) : tronc et branches,
   feuillage en cartes détourées (feuillage.webp), normales du feuillage tournées vers l'extérieur de la couronne pour un éclairage doux.
   Au-delà de 260 m, chaque arbre devient deux plans croisés portant son image précalculée par Blender (arbres_loin.webp) : même
   silhouette, vingt fois moins de faces, sans ombre portée. En cas d'échec de chargement, on garde les anciens arbres. --- */
const ARC_TREE_IMP = { feuillu_a: [0, 12.2, -0.32], feuillu_b: [1, 11.49, -0.31], sapin_a: [2, 16.88, -1.0] };   // case de l'atlas, taille du rendu (m), bas
async function arcTreeAssets(THREE, touch) {
  if (!THREE.GLTFLoader || window.ARC_NOTREES) return null;
  try {
    const tl = new THREE.TextureLoader(), tex = (f) => new Promise((ok, ko) => tl.load(f, ok, undefined, ko));
    const [gl, leafT, farT] = await Promise.all([new THREE.GLTFLoader().loadAsync("assets/models/arbres.glb"), tex("assets/models/feuillage.webp"), tex("assets/models/arbres_loin.webp")]);
    [leafT, farT].forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; });
    leafT.flipY = false;   // UV au format glTF
    const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const leaf = new THREE.MeshStandardMaterial({ map: leafT, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
    const far = new THREE.MeshBasicMaterial({ map: farT, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(0.78, 0.8, 0.76) });
    const kinds = {};
    gl.scene.traverse((o) => { if (!o.isMesh) return; const name = (o.parent && o.parent.name && !o.parent.isScene ? o.parent.name : o.name).replace(/_\d+$/, "");
      const k = kinds[name] || (kinds[name] = {}); o.updateWorldMatrix(true, false); const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      // Couleurs de sommets : Blender exporte un premier jeu tout blanc (COLOR_0) ; l'ombrage préparé est dans le second (COLOR_1)
      if (g.attributes.color_1) { g.setAttribute("color", g.attributes.color_1); g.deleteAttribute("color_1"); }
      if (/leaf/i.test(o.material.name)) k.leaf = g; else k.bark = g; });
    Object.entries(ARC_TREE_IMP).forEach(([n, [cell, size, z0]]) => { if (!kinds[n]) return;
      const g1 = new THREE.PlaneGeometry(size, size), uv = g1.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (cell + uv.getX(i)) / 3);
      g1.translate(0, size / 2 + z0, 0); const g2 = g1.clone().rotateY(Math.PI / 2); kinds[n].far = arcMergeGeo(THREE, [g1, g2]); });
    if (!kinds.feuillu_a || !kinds.sapin_a || !kinds.feuillu_a.leaf) return null;
    return { kinds, bark, leaf, far, near: touch ? 180 : 260 };
  } catch (e) { console.warn("Arbres 3D indisponibles, anciens arbres gardés", e); return null; }
}
// Teinte légère par arbre (le feuillage garde ses couleurs, à ±10 % près)
function arcTint(c, rnd = Math.random) { return c.setRGB(0.86 + rnd() * 0.2, 0.9 + rnd() * 0.16, 0.82 + rnd() * 0.16); }
function arcMergeGeo(THREE, list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g)), n = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry(); ["position", "normal", "uv"].forEach((k) => { const sz = k === "uv" ? 2 : 3, a = new Float32Array(n * sz); let o = 0; parts.forEach((g) => { if (g.attributes[k]) a.set(g.attributes[k].array, o * sz); o += g.attributes.position.count; }); out.setAttribute(k, new THREE.BufferAttribute(a, sz)); });
  return out;
}
// Plantation par carrés de 300 m ; chaque carré a sa version proche (modèle, ombres) et sa version lointaine (images), échangées selon la distance
function arcTreeBatch(THREE, scene, A, { cell = 300, aoList = null } = {}) {
  const cells = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const list = [], far = {};
  return {
    add(kind, x, y, z, s, yaw, col) { const k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`; let c = cells.get(k); if (!c) cells.set(k, (c = { x: 0, z: 0, n: 0, items: {} }));
      (c.items[kind] || (c.items[kind] = [])).push([x, y, z, s, yaw, col ? col.clone() : null]); c.x += x; c.z += z; c.n++; if (aoList) aoList.push([x, z, kind === "sapin_a" ? 4.5 * s : 6 * s, 0.35]); },
    done() {
      for (const c of cells.values()) { c.x /= c.n; c.z /= c.n; c.nearG = new THREE.Group(); c.farG = new THREE.Group();
        for (const [kind, its] of Object.entries(c.items)) { const K = A.kinds[kind]; if (!K) continue;
          const mk = (geo, mat, grp, shadow) => { if (!geo) return; const im = new THREE.InstancedMesh(geo, mat, its.length);
            its.forEach(([x, y, z, s, yaw, col], i) => { q.setFromAxisAngle(up, yaw); m4.compose(v.set(x, y, z), q, sc.set(s, s, s)); im.setMatrixAt(i, m4); if (col) im.setColorAt(i, col); });
            im.castShadow = shadow; im.receiveShadow = !!shadow; im.computeBoundingSphere(); grp.add(im); };
          mk(K.bark, A.bark, c.nearG, true); mk(K.leaf, A.leaf, c.nearG, true);
          // Arbres lointains : un seul objet par espèce pour tout le circuit (avant : un par carré de 300 m, une quarantaine d'objets dessinés à part)
          if (K.far) { const F = far[kind] || (far[kind] = { geo: K.far, n: 0, parts: [] }), mm = new Float32Array(its.length * 16), cc = new Float32Array(its.length * 3).fill(1);
            its.forEach(([x, y, z, s, yaw, col], i) => { q.setFromAxisAngle(up, yaw); m4.compose(v.set(x, y, z), q, sc.set(s, s, s)); m4.toArray(mm, i * 16); if (col) col.toArray(cc, i * 3); });
            const part = { mm, cc, n: its.length }; F.parts.push(part); (c.far || (c.far = [])).push(part); F.n += its.length; } }
        scene.add(c.nearG); list.push(c); }
      for (const F of Object.values(far)) { F.im = new THREE.InstancedMesh(F.geo, A.far, F.n); F.im.setColorAt(0, new THREE.Color(1, 1, 1)); F.im.castShadow = false; F.im.receiveShadow = false; scene.add(F.im); }
      this.update(new THREE.Vector3(1e9, 0, 1e9)); return list.length;
    },
    // Appelé régulièrement avec la position de la caméra ; les arbres lointains ne sont recopiés que si un carré change d'état
    update(p) { const r2 = A.near * A.near; let changed = false;
      for (const c of list) { const near = (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < r2 + 300 * 150; if (c.near !== near) { c.near = near; changed = true; } c.nearG.visible = near; }
      if (!changed) return;
      for (const F of Object.values(far)) { const M = F.im.instanceMatrix.array, C = F.im.instanceColor.array; let n = 0;
        for (const c of list) if (!c.near && c.far) for (const part of c.far) if (F.parts.includes(part)) { M.set(part.mm, n * 16); C.set(part.cc, n * 3); n += part.n; }
        F.im.count = n; F.im.instanceMatrix.needsUpdate = true; F.im.instanceColor.needsUpdate = true; F.im.computeBoundingSphere(); } },
  };
}

/* --- Tribunes en volume, sur l'emprise réelle (OpenStreetMap) : gradins (marche en béton, rangée de sièges colorés), public assis
   (assets/tex/public.png, groupes de quatre spectateurs), mur arrière, toit en auvent qui déborde vers la piste. Le côté tourné vers la
   piste est trouvé automatiquement. Tout est réuni en quatre objets pour l'ensemble des tribunes. --- */
function arcStands(THREE, scene, list, near, rnd, lc) {
  const G = { step: [[], []], seat: [[], []], wall: [[], []], roof: [[], []], crowd: [[], [], []] };   // positions, couleurs (ou UV pour le public)
  const seatCols = ["#c8102e", "#1f4fa3", "#e9ecf1", "#2f8a7c", "#f2c200"].map(lc), conc = lc("#b9bcc2"), concD = lc("#8d9097"), roofC = lc("#e6e9ee"), under = lc("#4a4f58");
  const quad = (arr, a, b, c, d, col) => { arr[0].push(...a, ...b, ...c, ...a, ...c, ...d); if (col) for (let k = 0; k < 6; k++) arr[1].push(col.r, col.g, col.b); };
  for (const { pts, base, h } of list) {
    // Rectangle englobant aligné sur le plus long côté
    let best = 0, dx = 1, dz = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; dx = (b[0] - a[0]) / l; dz = (b[1] - a[1]) / l; } }
    const px = -dz, pz = dx; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; pts.forEach(([x, z]) => { const u = x * dx + z * dz, v = x * px + z * pz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
    const W = u1 - u0, D = v1 - v0; if (W < 6 || D < 4) continue;
    const at = (u, v, y) => [u * dx + v * px, y, u * dz + v * pz], um = (u0 + u1) / 2;
    // Côté piste : celui dont le milieu est le plus proche de la piste ; on monte en s'éloignant
    const nA = at(um, v0, 0), nB = at(um, v1, 0), fv = near(nA[0], nA[2]) < near(nB[0], nB[2]) ? v0 : v1, sg = fv === v0 ? 1 : -1;
    const g0 = base + 1.5, rows = Math.max(4, Math.min(28, Math.floor(D / 0.85))), rd = D / rows, rise = Math.max(0.32, Math.min(0.5, (h - 3) / rows)), y0 = g0 + 1.2;
    const blk = Math.max(6, W / Math.max(1, Math.round(W / 9)));   // blocs de sièges d'environ 9 m, couleurs alternées
    for (let r = 0; r < rows; r++) {
      const va = fv + sg * r * rd, vb = va + sg * rd, y = y0 + r * rise;
      quad(G.step, at(u0, va, y), at(u1, va, y), at(u1, vb, y), at(u0, vb, y), r % 2 ? conc : concD);                         // marche
      for (let u = u0; u < u1 - 0.01; u += blk) { const ue = Math.min(u1, u + blk), c = seatCols[(Math.floor((u - u0) / blk) + (r > rows / 2 ? 1 : 0)) % seatCols.length];
        quad(G.seat, at(u, va + sg * rd * 0.55, y), at(ue, va + sg * rd * 0.55, y), at(ue, va + sg * rd * 0.55, y + 0.42), at(u, va + sg * rd * 0.55, y + 0.42), c);   // dossiers
        quad(G.step, at(u, vb, y), at(ue, vb, y), at(ue, vb, y + rise), at(u, vb, y + rise), concD); }                               // contremarche
      // Public : groupes de 4 (2,2 m), environ trois places sur quatre occupées
      for (let u = u0 + 0.3; u + 2.2 < u1; u += 2.2) { if (rnd() > 0.78) continue; const cell = Math.floor(rnd() * 16), cu = (cell % 4) / 4, cv = 1 - (Math.floor(cell / 4) + 1) / 4, vv = va + sg * rd * 0.45;
        G.crowd[0].push(...at(u, vv, y), ...at(u + 2.2, vv, y), ...at(u + 2.2, vv, y + 1.1), ...at(u, vv, y), ...at(u + 2.2, vv, y + 1.1), ...at(u, vv, y + 1.1));
        G.crowd[1].push(cu, cv, cu + 0.25, cv, cu + 0.25, cv + 0.25, cu, cv, cu + 0.25, cv + 0.25, cu, cv + 0.25); } }
    const yt = y0 + rows * rise, vb = fv + sg * D;
    quad(G.wall, at(u0, vb, g0 - 0.5), at(u1, vb, g0 - 0.5), at(u1, vb, yt + 4), at(u0, vb, yt + 4), concD);                        // mur arrière
    quad(G.wall, at(u0, fv, g0 - 0.5), at(u1, fv, g0 - 0.5), at(u1, fv, y0), at(u0, fv, y0), conc);                                   // muret avant
    [u0, u1].forEach((u) => quad(G.wall, at(u, fv, g0 - 0.5), at(u, vb, g0 - 0.5), at(u, vb, yt + 4), at(u, fv, y0 + 0.5), concD));    // flancs
    const fr = fv - sg * 2.5;                                                                                                          // auvent qui déborde de 2,5 m
    quad(G.roof, at(u0 - 1, vb, yt + 4.2), at(u1 + 1, vb, yt + 4.2), at(u1 + 1, fr, yt + 3.2), at(u0 - 1, fr, yt + 3.2), roofC);
    quad(G.roof, at(u0 - 1, fr, yt + 3.0), at(u1 + 1, fr, yt + 3.0), at(u1 + 1, vb, yt + 4.0), at(u0 - 1, vb, yt + 4.0), under);
    for (let u = u0; u <= u1 + 0.1; u += Math.max(8, W / Math.round(W / 12))) { const a = at(u, fv - sg * 0.2, g0), b = at(u, fv - sg * 0.2, yt + 3.1);          // poteaux de l'auvent
      quad(G.wall, a, [a[0] + dx * 0.3, a[1], a[2] + dz * 0.3], [b[0] + dx * 0.3, b[1], b[2] + dz * 0.3], b, under); }
  }
  const mk = (p, c, mat, uv) => { if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); else g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = !uv; m.receiveShadow = true; scene.add(m); };
  const flat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, ...o });
  mk(...G.step, flat()); mk(...G.seat, flat({ roughness: 0.6 })); mk(...G.wall, flat()); mk(...G.roof, flat({ roughness: 0.5, metalness: 0.2 }));
  const ct = new THREE.TextureLoader().load("assets/tex/public.png"); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 4;
  mk(G.crowd[0], null, new THREE.MeshStandardMaterial({ map: ct, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), G.crowd[1]);
  console.info(`Tribunes en gradins : ${list.length}`);
}

/* --- F1 modélisée dans Blender (assets/models/f1.glb) : mêmes dimensions que la voiture dessinée en code, carrosserie lissée,
   jantes à 10 branches, ailerons profilés, halo, ombrage d'ambiance précalculé dans les couleurs de sommets. Les matières sont
   recréées ici (mêmes couleurs que arcCar, donc mêmes réglages de vernis plus bas) ; roues et volets restent mobiles. --- */
async function arcCarModel(THREE) {
  if (!THREE.GLTFLoader || window.ARC_OLDCAR) return null;
  try { return (await new THREE.GLTFLoader().loadAsync("assets/models/f1.glb")).scene; } catch (e) { console.warn("F1 3D indisponible, voiture dessinée en code gardée", e); return null; }
}
function arcCarFromModel(THREE, model, main, accent, ghost) {
  const car = new THREE.Group(), src = model.clone(true), byName = {};
  const hex = { paint: main, accent, carbon: 0x17191e, dark: 0x0c0d10, tyre: 0x1a1b1e, rim: 0x3a3d44, wall: 0xf2c200, helmet: 0xf4f4f4, visor: 0x0e1320 }, mats = {};
  const matFor = (n) => mats[n] || (mats[n] = ghost ? new THREE.MeshBasicMaterial({ color: main, transparent: true, opacity: .33, depthWrite: false })
    : new THREE.MeshPhongMaterial({ color: hex[n] ?? 0x888888, vertexColors: true }));
  src.traverse((o) => { byName[o.name] = o; if (o.isMesh) { const n = (o.material.name || "").replace(/\.\d+$/, ""); o.material = matFor(n); o.castShadow = !ghost && o.name !== "floor"; } });
  src.children.slice().forEach((c) => car.add(c));
  const wheels = [];
  ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"].forEach((n) => { const w = byName[n]; if (!w) return; const g = new THREE.Group(); g.position.copy(w.position); w.position.set(0, 0, 0); car.remove(w); g.add(w); car.add(g); wheels.push({ g, spin: w, front: n[6] === "f" }); });
  car.userData.wheels = wheels;
  const fr = byName.flap_front, rr = byName.flap_rear; if (fr) fr.rotation.x = .2; if (rr) rr.rotation.x = .45;
  car.userData.aero = fr && rr ? { front: fr, rear: rr, open: 0 } : null;
  // Pièces fixes réunies par matière (avant : une quarantaine de pièces dessinées une à une, deux fois avec l'ombre) ; roues et volets mobiles à part
  if (!window.ARC_NOMERGE) { const keepSet = new Set([fr, rr, ...wheels.map((w) => w.g)].filter(Boolean)), groups = new Map(), drop = [];
    car.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(car.matrixWorld).invert();
    car.children.forEach((c) => { if (keepSet.has(c)) return; c.traverse((o) => { if (!o.isMesh || Array.isArray(o.material)) return; const k = o.material.uuid + (o.castShadow ? "s" : ""); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); }); });
    for (const list of groups.values()) { if (list.length < 2) continue;
      const parts = list.map((o) => { let g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); if (g.index) g = g.toNonIndexed(); return g; });
      const n = parts.reduce((t, g) => t + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3).fill(1); let off = 0;
      parts.forEach((g) => { const c = g.attributes.position.count; pos.set(g.attributes.position.array, off * 3); if (g.attributes.normal) nor.set(g.attributes.normal.array, off * 3);
        const ca = g.attributes.color; if (ca) for (let i = 0; i < c; i++) { col[(off + i) * 3] = ca.getX(i); col[(off + i) * 3 + 1] = ca.getY(i); col[(off + i) * 3 + 2] = ca.getZ(i); } off += c; g.dispose(); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; m.name = list[0].name; drop.push(...list); car.add(m); }
    drop.forEach((o) => o.parent && o.parent.remove(o)); }
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(.15, .055, .03), ghost ? matFor("paint") : new THREE.MeshBasicMaterial({ color: 0x4a0b0b })); lamp.position.set(0, .33, -2.64); car.add(lamp); car.userData.lamp = lamp;
  return car;
}

/* --- Graphisme 2.0 : casser la répétition des textures de sol. Deux bruits à grande échelle, calculés sur la position réelle
   (aucune couture) : l'un fait varier la teinte par zones de 100 à 300 m, l'autre mélange la texture avec elle-même à une autre
   échelle. Résultat : plus de motif qui se répète au loin, comme sur un vrai terrain. Coût : deux lectures de texture en plus. --- */
let ARC_MACRO = null;
function arcMacroTex(THREE) {
  if (ARC_MACRO) return ARC_MACRO;
  // Bruit fractal raccordable (grilles de valeurs aléatoires qui se répètent exactement sur 256 pixels)
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), im = x.createImageData(256, 256); let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const oct = [4, 8, 16, 32, 64].map((P) => { const g = Float32Array.from({ length: P * P }, r); return { P, g }; }), sm = (t) => t * t * (3 - 2 * t);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let v = 0, a = 1, w = 0;
    for (const { P, g } of oct) { const fx = i / 256 * P, fy = j / 256 * P, x0 = Math.floor(fx), y0 = Math.floor(fy), u = sm(fx - x0), q = sm(fy - y0), G = (a2, b2) => g[((b2 % P) * P) + (a2 % P)];
      v += a * (G(x0, y0) * (1 - u) * (1 - q) + G(x0 + 1, y0) * u * (1 - q) + G(x0, y0 + 1) * (1 - u) * q + G(x0 + 1, y0 + 1) * u * q); w += a; a *= .55; }
    const gq = Math.max(0, Math.min(255, (v / w - 0.5) * 2.4 * 128 + 128)), k = (j * 256 + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = gq; im.data[k + 3] = 255; }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return (ARC_MACRO = t);
}
function arcMacro(THREE, mat, { amp = 0.2, mix2 = 0.45, scale = 1 } = {}) {
  if (!mat || mat.userData.macro) return mat; mat.userData.macro = true; const uM = { value: arcMacroTex(THREE) }, prevOBC = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) { if (prevOBC) prevOBC.call(this, sh, r); sh.uniforms.uMacro = uM;
    sh.vertexShader = "varying vec3 vWpM;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWpM = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = "uniform sampler2D uMacro; varying vec3 vWpM;\n" + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      float mA = texture2D(uMacro, vWpM.xz * ${(0.0035 * scale).toFixed(5)}).r, mB = texture2D(uMacro, vWpM.xz * ${(0.021 * scale).toFixed(5)} + vec2(.37, .71)).r;
      #ifdef USE_MAP
        vec3 t2 = diffuse * texture2D(map, vMapUv * .29 + vec2(.31, .17)).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, t2, smoothstep(.35, .65, mB) * ${mix2.toFixed(2)});
      #endif
      diffuseColor.rgb *= mix(${(1 - amp).toFixed(2)}, ${(1 + amp * 0.6).toFixed(2)}, mA);`); };
  mat.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "macro" + amp + mix2 + scale; }; mat.needsUpdate = true; return mat;
}

/* --- Voiture : les pièces fixes qui partagent une matière sont fusionnées en un seul objet (de ~110 objets à ~20 par voiture).
   Les roues, les ailerons mobiles et le feu arrière restent à part (ils bougent ou changent de couleur). --- */
function arcMergeCar(THREE, car) {
  const groups = new Map(), drop = [];
  car.children.forEach((o) => { if (!o.isMesh || o === car.userData.lamp || Array.isArray(o.material)) return; const k = o.material.uuid + (o.castShadow ? "s" : "");
    if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const parts = list.map((o) => { o.updateMatrix(); let g = o.geometry.clone().applyMatrix4(o.matrix); if (g.index) g = g.toNonIndexed(); return g; });
    const n = parts.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0; parts.forEach((g) => { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += c; g.dispose(); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; car.add(m); list.forEach((x) => { drop.push(x); x.geometry.dispose(); });
  }
  drop.forEach((x) => car.remove(x));
  return car;
}

function arcTrimLoop(t) {
  const tr = t.slice(), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // Fin du tracé qui repasse sur ses premiers points : on la coupe juste avant le point le plus proche du départ
  let cut = -1, bd = Infinity;
  for (let j = Math.floor(tr.length * 0.75); j < tr.length; j++) { for (let k = 0; k < 6; k++) { const dd = d(tr[j], tr[k]); if (dd < bd) { bd = dd; cut = j - k; } } }
  if (cut > tr.length * 0.75 && bd < 400) tr.length = cut;
  // Doublons et points trop serrés (moins de 1 m) qui font hoqueter la spline
  return tr.filter((p, i) => i === 0 || d(p, tr[i - 1]) > 10);
}

/* --- Graphismes réalistes : modules Three.js chargés à la demande (même version que la bibliothèque) --- */
const ARC_EX_STD = [["objects/Sky.js", ["Sky"]], ["postprocessing/EffectComposer.js", ["EffectComposer"]], ["postprocessing/RenderPass.js", ["RenderPass"]], ["postprocessing/ShaderPass.js", ["ShaderPass"]], ["postprocessing/UnrealBloomPass.js", ["UnrealBloomPass"]], ["postprocessing/OutputPass.js", ["OutputPass"]], ["loaders/GLTFLoader.js", ["GLTFLoader"]]];
const ARC_EX_ULTRA = [["postprocessing/GTAOPass.js", ["GTAOPass"]], ["loaders/EXRLoader.js", ["EXRLoader"]], ["loaders/RGBELoader.js", ["RGBELoader"]], ["objects/Lensflare.js", ["Lensflare", "LensflareElement"]]];
// Un échec n'empêche pas de jouer : le rendu reste simple
async function arcExtras(ultra) {
  const T = await arcThree();
  const load = async (list) => { const mods = await Promise.all(list.map(([f]) => import(`${ARC_CDN}/examples/jsm/${f}/+esm`))); mods.forEach((m, k) => list[k][1].forEach((n) => (T[n] = m[n]))); };
  try { await load(ARC_EX_STD); } catch { return 0; }
  if (!ultra) return 1;
  try { await load(ARC_EX_ULTRA.concat(typeof ARC_UX_MODS !== "undefined" ? ARC_UX_MODS : [])); return 2; } catch { return 1; }
}
// Bruit de gradient 2D (déterministe) pour le relief des montagnes
function arcNoise(seed) {
  const p = new Uint8Array(512); let s = seed >>> 0 || 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const b = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } for (let i = 0; i < 512; i++) p[i] = b[i & 255];
  const g = (h, x, y) => { const a = (h & 7) * Math.PI / 4; return Math.cos(a) * x + Math.sin(a) * y; }, f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => { const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y); const u = f(x), v = f(y);
    const a = p[X] + Y, b2 = p[X + 1] + Y; const l1 = g(p[a], x, y) + u * (g(p[b2], x - 1, y) - g(p[a], x, y)), l2 = g(p[a + 1], x, y - 1) + u * (g(p[b2 + 1], x - 1, y - 1) - g(p[a + 1], x, y - 1)); return l1 + v * (l2 - l1); };
}
// Montagnes autour du circuit : crêtes (bruit « ridged »), vallées, couleurs selon l'altitude et la pente (prairie, forêt, roche, neige)
function arcMountains(THREE, { cx, cz, R0, base, seed, seg = 200, size = 11000, hole = null, low = null }) {
  const n = arcNoise(seed), ridge = (x, z) => { let a = 0, amp = 1, fr = 1 / 900, w = 0; for (let o = 0; o < 6; o++) { const v = 1 - Math.abs(n(x * fr, z * fr)); a += v * v * amp * (o ? a * .9 + .3 : 1); w += amp; amp *= .5; fr *= 2.05; } return a / w; };
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz);
  const pa = g.attributes.position, col = new Float32Array(pa.count * 3), hs = new Float32Array(pa.count);
  let top = 0;
  for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), z = pa.getZ(k), d = Math.hypot(x - cx, z - cz), m = Math.max(0, Math.min(1, (d - R0) / 1100)), mm = m * m * (3 - 2 * m);
    const h = mm * (60 + 520 * ridge(x, z) * (0.55 + 0.45 * Math.min(1, (d - R0) / 2600))) + 18 * mm * n(x / 260, z / 260); hs[k] = h; top = Math.max(top, h); const inHole = hole && x > hole[0] && x < hole[1] && z > hole[2] && z < hole[3]; pa.setY(k, inHole ? low : d < R0 - 20 ? base - 1.5 : base - 1.5 + h); }
  g.computeVertexNormals();
  const nr = g.attributes.normal, C = (h) => new THREE.Color(h).convertSRGBToLinear(), meadow = C(0x6f8f4a), forest = C(0x34502c), rock = C(0x7d766c), dark = C(0x5a564f), snow = C(0xeef1f4), c = new THREE.Color();
  for (let k = 0; k < pa.count; k++) { const h = hs[k], slope = 1 - nr.getY(k), t = h / (top || 1);
    c.copy(meadow).lerp(forest, Math.min(1, t * 3)); if (slope > .28 || t > .45) c.lerp(slope > .45 ? dark : rock, Math.min(1, Math.max((slope - .22) * 3, (t - .4) * 3)));
    if (t > .72 && slope < .5) c.lerp(snow, Math.min(1, (t - .72) * 5)); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

/* --- Effets légers : fumée de freinage, étincelles, traces de pneus ---
   Réserves de taille fixe, réutilisées en boucle : aucune création d'objet pendant la course. */
function arcFx(THREE, scene, touch) {
  const VS = "attribute float aA; attribute float aS; uniform float uH; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * uH / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }";
  const pool = (n, frag, blending, fade, grav, grow, drag) => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), a = new Float32Array(n), s = new Float32Array(n);
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aA", new THREE.BufferAttribute(a, 1)); g.setAttribute("aS", new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { uH: { value: 500 } }, vertexShader: VS, fragmentShader: frag, transparent: true, depthWrite: false, blending });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
    return { n, pos, a, s, g, m, pts, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), head: 0, alive: 0, fade, grav, grow, drag };
  };
  const FR = (rgb) => `varying float vA; void main(){ vec2 c = gl_PointCoord - .5; float d = dot(c, c); if (d > .25) discard; gl_FragColor = vec4(${rgb}, vA * (1.0 - d * 4.0)); }`;
  const smoke = pool(touch ? 90 : 160, FR("vec3(.6, .6, .62)"), THREE.NormalBlending, 0.4, -0.6, 2.4, 1.6);
  const spark = pool(touch ? 60 : 120, FR("vec3(1.0, .55 + vA * .35, .18)"), THREE.AdditiveBlending, 1, 9.81, -0.1, 0.8);
  const emit = (P, x, y, z, vx, vy, vz, life, size) => { const i = P.head, k = i * 3; P.head = (i + 1) % P.n;
    P.pos[k] = x; P.pos[k + 1] = y; P.pos[k + 2] = z; P.vel[k] = vx; P.vel[k + 1] = vy; P.vel[k + 2] = vz; P.life[i] = P.max[i] = life; P.s[i] = size; P.a[i] = P.fade; P.alive = P.n; };
  const run = (P, dt) => { if (!P.alive) return; let n = 0;
    for (let i = 0; i < P.n; i++) { if (P.life[i] <= 0) { P.s[i] = 0; P.a[i] = 0; continue; } n++; const k = i * 3, f = Math.max(0, 1 - P.drag * dt);
      P.life[i] -= dt; P.vel[k + 1] -= P.grav * dt; P.vel[k] *= f; P.vel[k + 1] *= f; P.vel[k + 2] *= f;
      P.pos[k] += P.vel[k] * dt; P.pos[k + 1] += P.vel[k + 1] * dt; P.pos[k + 2] += P.vel[k + 2] * dt; P.s[i] = Math.max(0, P.s[i] + P.grow * dt); P.a[i] = P.fade * Math.max(0, P.life[i] / P.max[i]); }
    P.alive = n; const at = P.g.attributes; at.position.needsUpdate = at.aA.needsUpdate = at.aS.needsUpdate = true; };
  // Traces de pneus : un ruban par roue arrière, en anneau (les plus anciennes s'effacent d'elles-mêmes)
  const SEG = touch ? 240 : 480, tp = new Float32Array(SEG * 12 * 3), tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.BufferAttribute(tp, 3)); tg.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const tm = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0x15161a, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  tm.frustumCulled = false; tm.renderOrder = 1; scene.add(tm);
  const lastW = [new Float32Array(6), new Float32Array(6)], hasW = [false, false]; let th = 0;
  const put = (o, x, y, z) => { tp[o] = x; tp[o + 1] = y; tp[o + 2] = z; };
  return {
    meshes: [smoke.pts, spark.pts, tm],
    smoke: (x, y, z, vx, vz) => emit(smoke, x, y, z, vx, 0.6 + Math.random() * 0.6, vz, 0.9 + Math.random() * 0.5, 0.7 + Math.random() * 0.4),
    spark: (x, y, z, vx, vy, vz) => emit(spark, x, y, z, vx, vy, vz, 0.25 + Math.random() * 0.25, 0.09 + Math.random() * 0.06),
    track(w, on, x, y, z, lx, lz) {
      if (!on) { hasW[w] = false; return; }
      const L = lastW[w];
      // Plus de 3 m depuis le dernier point (saut, nouveau départ) : on coupe la trace au lieu de tirer une bande jusque-là
      const d2 = hasW[w] ? (x - L[0]) ** 2 + (z - L[2]) ** 2 : 0; if (d2 > 9) hasW[w] = false;
      if (hasW[w]) { if (d2 < 0.36) return;
        const o = (th * 2 + w) * 18; put(o, L[0] + L[3], L[1], L[2] + L[5]); put(o + 3, L[0] - L[3], L[1], L[2] - L[5]); put(o + 6, x + lx, y, z + lz);
        put(o + 9, L[0] - L[3], L[1], L[2] - L[5]); put(o + 12, x - lx, y, z - lz); put(o + 15, x + lx, y, z + lz);
        if (w === 1) th = (th + 1) % SEG; tg.attributes.position.needsUpdate = true; }
      L[0] = x; L[1] = y; L[2] = z; L[3] = lx; L[4] = 0; L[5] = lz; hasW[w] = true;
    },
    clear() { tp.fill(0); tg.attributes.position.needsUpdate = true; hasW[0] = hasW[1] = false; [smoke, spark].forEach((P) => { P.life.fill(0); P.alive = P.n; }); },
    update(dt, h) { smoke.m.uniforms.uH.value = spark.m.uniforms.uH.value = h; run(smoke, dt); run(spark, dt); },
  };
}

/* --- Le jeu --- */
async function arcOpen(cfg) {
  if (ARC.open || ARC.loading) return;
  ARC.loading = true; const ld = arcLoader(cfg.circuit); ld.step(12, "Chargement du moteur 3D…");
  let THREE;
  try { THREE = await arcThree(); } catch { ARC.loading = false; ld.done(); (window.toast || console.warn)("Le jeu n'a pas pu se charger. Vérifie ta connexion."); return; }
  // Graphismes : Ultra par défaut sur ordinateur, Standard sur téléphone (réglable dans « Commandes », au prochain lancement).
  // Réglage automatique : carte graphique faible, ou PC qui a déjà ramé (mémoire par PC) → Standard d'office, et on part du niveau retenu.
  const GPU = arcGpu(), PERF0 = Math.max(arcPerfLoad(), GPU.tier === "soft" ? 3 : 0);
  const GFX = arcLoadSet().gfx || (matchMedia("(pointer: coarse)").matches || GPU.tier !== "high" || PERF0 >= 1 ? "standard" : "ultra"), EXL = await arcExtras(GFX === "ultra");
  // Mode léger (PC standard en Standard) : matières simples (lumière calculée par sommet, pas par pixel), ombres nettes en 1024, pas d'effets
  // d'image ni de relief photo sur le sol. Le téléphone garde son propre réglage.
  const LIGHT = !matchMedia("(pointer: coarse)").matches && GFX === "standard" && (GPU.tier !== "high" || PERF0 >= 1);
  ARC.open = true; ARC.loading = false; window.ARC_ON = true;
  await ld.step(25, "Construction de la piste…");
  if (!document.querySelector("link[data-arc-font]")) { const f = document.createElement("link"); f.rel = "stylesheet"; f.href = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap"; f.dataset.arcFont = "1"; document.head.appendChild(f); }
  const touch = matchMedia("(pointer: coarse)").matches;
  const root = document.createElement("div"); root.id = "arc"; if (touch) root.classList.add("touch");
  root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Jeu : bats le vainqueur");
  const fmt = (s) => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(3).padStart(6, "0").replace(".", ",")}`; };
  const fmtD = (d) => `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(2).replace(".", ",")} s`;
  const esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let best = null; try { best = +localStorage.getItem(cfg.recKey) || null; } catch {}
  root.innerHTML = `<canvas class="arc-gl" aria-label="Circuit en 3D"></canvas>
  <div class="a-speedfx" aria-hidden="true"></div>
  <div class="a-strip" aria-hidden="true"></div>
  <div class="a-pads" data-k="pads"></div>
  <div class="a-hud a-time"><small>TOUR</small><b data-k="lap">0:00,000</b><div class="a-secs" data-k="secs" aria-label="Secteurs"><i>S1</i><i>S2</i><i>S3</i></div></div>
  <div class="a-hud a-delta" hidden><small>ÉCART AU FANTÔME</small><b data-k="delta">+0,00 s</b></div>
  <div class="a-hud a-speed"><div><small>KM/H</small><b class="spd" data-k="spd">0</b></div><div><small>RAPPORT</small><b data-k="gear">N</b></div></div>
  <button class="a-pause" data-a="pause" aria-label="Pause"><svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg></button>
  <canvas class="a-map" width="340" height="240" aria-hidden="true"></canvas>
  <div class="a-g2tag" data-k="g2tag" hidden></div>
  <div class="a-hud a-keys" data-k="keys"></div>
  <div class="a-crash" hidden><b>ACCIDENT</b><span>Retour en piste…</span></div>
  <div class="a-lights" hidden><i></i><i></i><i></i><i></i><i></i></div>
  <div class="a-screen" data-s="start"><div class="a-card">
    <p class="a-sub">DUEL DE RYTHME · ARCADE</p><h2 class="a-logo">BATS LE<br>VAINQUEUR</h2>
    <div class="a-tiles"><div class="a-tile"><small>CIRCUIT</small><b>${esc2(cfg.circuit.toUpperCase())}</b><span>vrai tracé, ${(cfg.len / 1000).toFixed(1).replace(".", ",")} km<em data-k="elev"></em></span></div>
      <div class="a-tile"><small>FANTÔME</small><b style="color:${cfg.ghostColor}">${esc2(cfg.ghostName.toUpperCase())}</b><span>son meilleur tour : ${fmt(cfg.ghostLap)}</span></div>
      <div class="a-tile"><small>TON RECORD</small><b data-k="rec">${best ? fmt(best) : "—"}</b><span>gardé dans ce navigateur</span></div></div>
    <div class="a-lvls" data-k="lvls" role="radiogroup" aria-label="Niveau"></div>
    <div class="a-opps" data-k="opps" role="radiogroup" aria-label="Adversaire"></div>
    <p class="a-sub" data-k="help"></p>
    ${cfg.osm ? '<p class="a-hint">Bâtiments, port et tunnel : © les contributeurs d\'OpenStreetMap</p>' : cfg.osmTrack ? '<p class="a-hint">Tracé et décor : © les contributeurs d\'OpenStreetMap · trajectoire et télémétrie : OpenF1</p>' : ""}
    <p class="a-tip" data-k="tip" hidden>Astuce : les panneaux 3, 2, 1 au bord de la piste annoncent les gros freinages. Freine avant le virage, réaccélère à la sortie.</p>
    <div class="a-row"><button class="a-btn" data-a="go">DÉPART</button><button class="a-btn ghost" data-a="board">Classement</button><button class="a-btn ghost" data-a="set">Commandes</button>${cfg.onPick ? '<button class="a-btn ghost" data-a="pick">Changer de circuit</button>' : ""}<button class="a-btn ghost" data-a="quit">Retour au GP</button></div>
  </div></div>
  <div class="a-screen" data-s="set" hidden><div class="a-set">
    <h3>COMMANDES</h3>
    <div data-k="acts"></div>
    <div class="a-sens"><label for="arc-sens">Direction</label><input id="arc-sens" type="range" min="0.6" max="1.5" step="0.05"><span data-k="sensv"></span></div>
    <div class="a-mode" data-k="modes">
      <h3>SUR TÉLÉPHONE</h3>
      <label class="a-opt"><input type="radio" name="arc-mode" value="boutons" id="arc-m-b"><span><b>Boutons</b> Flèches à gauche pour tourner, gaz et frein à droite.</span></label>
      <label class="a-opt"><input type="radio" name="arc-mode" value="inclinaison" id="arc-m-i"><span><b>Inclinaison</b> Tourne le téléphone comme un volant. Frein à gauche, gaz à droite.</span></label>
      <label class="a-opt small"><input type="checkbox" id="arc-inv"><span>Inverser le sens de l'inclinaison</span></label>
    </div>
    <div class="a-gfx"><h3>GRAPHISMES</h3>
      <label class="a-opt"><input type="radio" name="arc-gfx" value="ultra" id="arc-g-u"><span><b>Ultra</b> Ombrage d'ambiance, herbe en brins, reflets d'un vrai panorama sur la voiture. Pour ordinateur.</span></label>
      <label class="a-opt"><input type="radio" name="arc-gfx" value="standard" id="arc-g-s"><span><b>Standard</b> Plus fluide, conseillé sur téléphone.</span></label>
      <p class="a-hint" data-k="gfxauto" hidden>Réglé automatiquement pour cet ordinateur (plus fluide). Choisir à la main remet ce réglage à zéro.</p>
      <p class="a-hint">S'applique au prochain lancement du jeu.</p></div>
    <div class="a-gfx"><h3>SON</h3>
      <label class="a-opt"><input type="radio" name="arc-son" value="1" id="arc-s1"><span><b>Allumé</b> Moteur V6 turbo hybride : régime, rapports, turbo, rétrogradations au freinage.</span></label>
      <label class="a-opt"><input type="radio" name="arc-son" value="0" id="arc-s0"><span><b>Coupé</b> Jeu silencieux.</span></label>
      <p class="a-hint">Sur iPhone, le son reste muet si le téléphone est en mode silencieux.</p></div>
    <div class="a-gfx"><h3>TRAJECTOIRE IDÉALE</h3>
      <label class="a-opt"><input type="radio" name="arc-line" value="2" id="arc-l2"><span><b>Complète</b> Des flèches te guident vers la ligne du vainqueur : vertes à fond, jaunes quand il levait le pied, rouges où il freinait.</span></label>
      <label class="a-opt"><input type="radio" name="arc-line" value="1" id="arc-l1"><span><b>Freinages seulement</b> Seules les zones où il faut freiner sont tracées.</span></label>
      <label class="a-opt"><input type="radio" name="arc-line" value="0" id="arc-l0"><span><b>Aucune</b> Tu trouves ta ligne tout seul.</span></label></div>
    <p class="a-note">Clavier : clique sur « + » puis appuie sur la touche voulue. Clique sur une touche pour la retirer. Autres touches : R pour rejouer, Échap pour la pause. Manette acceptée.</p>
    <p class="a-hint">Frein maintenu à l'arrêt : marche arrière.</p>
    <div class="a-row"><button class="a-btn" data-a="setok">OK</button><button class="a-btn ghost" data-a="setreset">Touches par défaut</button></div>
  </div></div>
  <div class="a-screen" data-s="board" hidden><div class="a-card"><div class="a-board" data-k="board2"></div><div class="a-row"><button class="a-btn" data-a="boardback">RETOUR</button></div></div></div>
  <div class="a-screen" data-s="pause" hidden><div class="a-card"><h2 class="a-logo">PAUSE</h2><div class="a-row"><button class="a-btn" data-a="resume">REPRENDRE</button><button class="a-btn ghost" data-a="restart">Recommencer</button><button class="a-btn ghost" data-a="set">Commandes</button>${cfg.onPick ? '<button class="a-btn ghost" data-a="pick">Changer de circuit</button>' : ""}<button class="a-btn ghost" data-a="quit">Retour au GP</button></div></div></div>
  <div class="a-screen" data-s="end" hidden><div class="a-card">
    <h2 class="a-big" data-k="etitle"></h2>
    <div class="a-tiles"><div class="a-tile"><small>TON TOUR</small><b data-k="eyou"></b></div><div class="a-tile"><small data-k="eglab">${esc2(cfg.ghostName.toUpperCase())} (FANTÔME)</small><b data-k="eghost"></b></div></div>
    <div class="a-diff" data-k="ediff"></div>
    <p class="a-hint" data-k="eg2" hidden></p>
    <div class="a-esecs" data-k="esecs" hidden></div>
    <div class="a-board" data-k="board"></div>
    <div class="a-unlock" data-k="unlock" hidden></div>
    <div class="a-row"><button class="a-btn" data-a="restart">REJOUER</button><button class="a-btn ghost" data-a="menu">Changer de niveau</button>${cfg.onPick ? '<button class="a-btn ghost" data-a="pick">Changer de circuit</button>' : ""}<button class="a-btn ghost" data-a="quit">Retour au GP</button></div>
  </div></div>
  <div class="a-rotate"><div><p>TOURNE TON<br>TÉLÉPHONE</p><span>Le jeu se joue à l'horizontale.</span></div></div>`;
  document.body.appendChild(root);
  const q = (k) => root.querySelector(`[data-k="${k}"]`), scr = (s) => root.querySelector(`[data-s="${s}"]`);
  const show = (s) => root.querySelectorAll(".a-screen").forEach((e) => (e.hidden = e.dataset.s !== s));
  let keys = arcLoadKeys(), set = arcLoadSet();
  const son = arcSon(); son.setOn(set.son);
  const keyHelp = () => { q("keys").innerHTML = `<span>${keys.up.map(arcKeyName).join(" ")} ACCÉLÉRER · ${keys.down.map(arcKeyName).join(" ")} FREINER</span><span>${keys.left.map(arcKeyName).join(" ")} / ${keys.right.map(arcKeyName).join(" ")} TOURNER · ${keys.view.map(arcKeyName).join(" ")} VUE</span><span>${(keys.drs || []).map(arcKeyName).join(" ")} DRS (ZONES) · ${(keys.ers || []).map(arcKeyName).join(" ")} BOOST</span><span>FREIN MAINTENU À L'ARRÊT = MARCHE ARRIÈRE · R REJOUER</span>`;
    q("help").textContent = touch ? (set.mode === "inclinaison" ? "TOURNE LE TÉLÉPHONE POUR TOURNER · FREIN À GAUCHE, GAZ À DROITE · FREIN MAINTENU = MARCHE ARRIÈRE" : "FLÈCHES À GAUCHE POUR TOURNER · GAZ ET FREIN À DROITE · FREIN MAINTENU = MARCHE ARRIÈRE") : `${keys.up.map(arcKeyName).join(" ")} ACCÉLÉRER · ${keys.down.map(arcKeyName).join(" ")} FREINER · ${keys.left.map(arcKeyName).join(" ")} ${keys.right.map(arcKeyName).join(" ")} TOURNER · ${keys.view.map(arcKeyName).join(" ")} VUE`; };
  keyHelp();
  // Poste de pilotage (arcade-pilote.js) : manette, volant à écran en cockpit, bandeau compact, secteurs façon télévision
  // Vues : 0 = derrière, 2 = T-cam (au-dessus de l'arceau), 1 = cockpit ; C (ou Y sur la manette) les fait défiler dans cet ordre
  const nextView = () => (view = [2, 0, 1][view] ?? 0);
  let pilD = null;
  const pil = typeof arcPilot === "function" ? arcPilot({ root, touch, nextView, pause: () => pause(), resume: () => resume(), start: () => { tiltOn(); start(); },
    canStart: () => scr("set").hidden && !root.querySelector(".a-reveal"),
    // Raccords de la conduite (DRS, boost) : utilisés seulement s'ils existent
    hook: (n) => { try { return n === "arcDrsToggle" ? (typeof arcDrsToggle === "function" ? arcDrsToggle : null) : n === "arcErsOn" ? (typeof arcErsOn === "function" ? arcErsOn : null) : null; } catch { return null; } },
    get state() { return state; }, get view() { return view; }, get car() { return car; }, get gb() { return gb; }, get steerS() { return steerS; }, get delta() { return pilD; } }) : null;

  /* Piste : spline fermée rééchantillonnée tous les 3 m */
  // Le tour enregistré dépasse souvent un peu la ligne : on coupe ce qui revient sur le début du tracé,
  // sinon la courbe refermée fait un aller-retour au départ (voiture et fantôme dans le mauvais sens)
  const tr = arcTrimLoop(cfg.trace);
  // Identité de chaque circuit vitrine : Monza = parc de feuillus, Spa = forêt de sapins dense, Monaco = rues étroites entre murs et immeubles
  const CID = cfg.circuitId || "", MON = CID === "monaco", LUMP = arcLumLoad(THREE, CID);   // lumière précalculée (Monaco), chargée pendant la construction
  let tunSet = null;   // points de piste dans le tunnel (Monaco), pour les effets Ultra
  const TH = { monza: { trees: 1300, pine: 0.15, cell: 30 }, spa: { trees: 1700, pine: 0.85, cell: 25 }, monaco: { trees: 0, pine: 0, cell: 40 } }[CID] || { trees: 700, pine: 0.55, cell: 40 };
  // Décor réel fourni (forêt OSM) : on ne sème plus d'arbres au hasard le long de la piste, la vraie forêt les remplace
  const ODEC_DATA = !MON && cfg.osmTrack && Array.isArray(cfg.osmTrack.bs) ? cfg.osmTrack : null;
  if (ODEC_DATA && (ODEC_DATA.forest || []).length) TH.trees = 0;
  let OSMFIT = null;
  const W = MON ? 10.5 : 12.5, raw = tr.map(([x, y]) => [x / 10, -y / 10]);
  const cx = raw.reduce((s, p) => s + p[0], 0) / raw.length, cz = raw.reduce((s, p) => s + p[1], 0) / raw.length;
  // Piste recollée sur l'axe réel du circuit (OpenStreetMap) quand il est fourni : le tracé GPS d'OpenF1, trop peu dense (un point tous
  // les 12 à 18 m), arrondissait les virages serrés. On densifie le GPS, on cale la carte dessus, puis chaque point est ramené sur la vraie voie.
  // Le chemin GPS d'origine est gardé : c'est la vraie trajectoire du vainqueur (écart à l'axe calculé plus bas).
  let ctl = raw.map(([x, z]) => new THREE.Vector3(x - cx, 0, z - cz)), GPS = null;
  if (cfg.osmTrack) {
    const c0 = new THREE.CatmullRomCurve3(ctl, true, "centripetal"); c0.arcLengthDivisions = 8000; c0.updateArcLengths();
    const dense = c0.getSpacedPoints(Math.round(c0.getLength() / 3)).slice(0, -1), fit = arcOsmFit(cfg.osmTrack, dense.map((p) => [p.x, p.z]));
    if (fit && fit.err < 6) {
      const segs = []; cfg.osmTrack.race.forEach((w) => { for (let k = 2; k + 1 < w.length; k += 2) segs.push([fit.tf(w[k - 2], w[k - 1]), fit.tf(w[k], w[k + 1])]); });
      const snap = (x, z) => { let best = 225, bx = x, bz = z; for (const [a, b] of segs) { const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2)), qx = a[0] + vx * t, qz = a[1] + vz * t, d = (qx - x) ** 2 + (qz - z) ** 2; if (d < best) { best = d; bx = qx; bz = qz; } } return [bx, bz]; };
      // Recollage prudent : seulement si la rue est à moins de 6 m (mélange progressif entre 3 et 6 m), pour ne jamais être « aimanté » par une
      // autre rue proche ; puis, partout où le tracé recollé tourne nettement plus sec que le vrai tracé GPS, on garde le GPS (±5 points)
      let sn = dense.map((p) => { const q = snap(p.x, p.z), d = Math.hypot(q[0] - p.x, q[1] - p.z), w = d < 3 ? 1 : d > 6 ? 0 : 1 - (d - 3) / 3; return [p.x + (q[0] - p.x) * w, p.z + (q[1] - p.z) * w]; });
      { const n = sn.length, hd = (A, i) => { const a = A[(i - 2 + n) % n], b = A[i], c = A[(i + 2) % n], h1 = Math.atan2(b[0] - a[0], b[1] - a[1]), h2 = Math.atan2(c[0] - b[0], c[1] - b[1]); let d = h2 - h1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
        const G0 = dense.map((p) => [p.x, p.z]), wG = new Float32Array(n);
        for (let i = 0; i < n; i++) if (hd(sn, i) > hd(G0, i) + 0.3) for (let k = -8; k <= 8; k++) { const j = (i + k + n) % n; wG[j] = Math.max(wG[j], Math.min(1, (9 - Math.abs(k)) / 4)); }
        let nb2 = 0; for (let i = 0; i < n; i++) if (wG[i] > 0) { nb2++; sn[i] = [sn[i][0] + (G0[i][0] - sn[i][0]) * wG[i], sn[i][1] + (G0[i][1] - sn[i][1]) * wG[i]]; }   // transition progressive vers le GPS
        if (nb2) console.info(`${cfg.circuit} : ${nb2} points du recollage ramenés vers le vrai tracé (virage trop sec)`); }
      // Petit lissage (raccords entre tronçons OSM), sans arrondir les virages
      for (let pass = 0; pass < 2; pass++) { const c = sn.map((p) => p.slice()), n = c.length; sn = c.map((p, i) => [(c[(i - 1 + n) % n][0] + 2 * p[0] + c[(i + 1) % n][0]) / 4, (c[(i - 1 + n) % n][1] + 2 * p[1] + c[(i + 1) % n][1]) / 4]); }
      GPS = dense.map((p) => [p.x, p.z]); ctl = sn.filter((_, i) => i % 2 === 0).map(([x, z]) => new THREE.Vector3(x, 0, z)); OSMFIT = fit;
      console.info(`${cfg.circuit} : piste recollée sur l'axe OpenStreetMap (calage à ${fit.err.toFixed(1).replace(".", ",")} m)`);
    }
  }
  const curve = new THREE.CatmullRomCurve3(ctl, true, "centripetal");
  // Abscisse curviligne fine : sinon la conversion distance → point est grossière et le fantôme avance par à-coups
  curve.arcLengthDivisions = 8000; curve.updateArcLengths();
  const LEN = curve.getLength(), N = Math.round(LEN / 3);
  const P = curve.getSpacedPoints(N).slice(0, N);
  const T = P.map((p, i) => P[(i + 1) % N].clone().sub(P[(i - 1 + N) % N]).normalize());
  const L = T.map((t) => new THREE.Vector3(-t.z, 0, t.x));
  let K = T.map((t, i) => { const a = T[(i - 2 + N) % N], b = T[(i + 2) % N]; return (a.x * b.z - a.z * b.x) / 12; });
  for (let pass = 0; pass < 3; pass++) K = K.map((_, i) => (K[(i - 2 + N) % N] + K[(i - 1 + N) % N] + K[i] + K[(i + 1) % N] + K[(i + 2) % N]) / 5);
  const S = P.map((_, i) => i * LEN / N), DS = LEN / N;
  // Relief : altitude OpenF1 (z) quand le tracé la contient, lissée (le GPS est bruité) ; sinon piste plate
  const H = new Float32Array(N);
  if (tr.length && tr.every((p) => p.length >= 3 && Number.isFinite(p[2]))) {
    const cum = [0]; for (let j = 1; j <= raw.length; j++) cum.push(cum[j - 1] + Math.hypot(raw[j % raw.length][0] - raw[j - 1][0], raw[j % raw.length][1] - raw[j - 1][1]));
    const tot = cum[raw.length]; let j = 0;
    for (let i = 0; i < N; i++) { const d = (i / N) * tot; while (j < raw.length - 1 && cum[j + 1] < d) j++; const u = (d - cum[j]) / ((cum[j + 1] - cum[j]) || 1); H[i] = (tr[j][2] + (tr[(j + 1) % tr.length][2] - tr[j][2]) * u) / 10; }
    for (let pass = 0; pass < 4; pass++) { const c = H.slice(); for (let i = 0; i < N; i++) { let a = 0; for (let k = -8; k <= 8; k++) a += c[(i + k + N) % N]; H[i] = a / 17; } }
    const lo = Math.min(...H); for (let i = 0; i < N; i++) H[i] -= lo;
    const hi = Math.max(...H); if (hi > 250 || hi < 0.5) H.fill(0);   // valeur aberrante : on reste à plat
  }
  const ELEV = Math.max(...H);
  const hS = (s) => { const f = (((s / DS) % N) + N) % N, i = Math.floor(f) % N, u = f - Math.floor(f); return H[i] + (H[(i + 1) % N] - H[i]) * u; };
  const grade = (i) => (H[(i + 1) % N] - H[(i - 1 + N) % N]) / (2 * DS);
  // Mer (Monaco) : la vraie ligne de côte OSM, calée comme la piste. Un point est « en mer » s'il est du côté large du segment de côte le plus
  // proche (côté opposé au circuit) ; le terrain y est creusé et une surface d'eau est posée à hauteur de la mer (un peu sous le point le plus bas de la piste).
  let SEA = null, SEA_C = null; const SEA_Y = Math.min(...H) - 1.2;
  if (MON && OSMFIT && Array.isArray(cfg.osm?.coast) && cfg.osm.coast.length) {
    const u = cfg.osm.unit || 0.1, segs = [];
    cfg.osm.coast.forEach((w) => { let pr = null; for (let k = 0; k + 1 < w.length; k += 2) { const p = OSMFIT.tf(w[k], w[k + 1]); if (pr) segs.push([pr, p]); pr = p; } });
    const cx0 = P.reduce((s, p) => s + p.x, 0) / N, cz0 = P.reduce((s, p) => s + p.z, 0) / N;
    // Centre de la surface d'eau : à 4,5 km au large de la côte moyenne (la surface fait 9 km de côté et ne déborde pas dans les terres)
    if (segs.length) { let mx = 0, mz = 0; segs.forEach(([a]) => { mx += a[0] / segs.length; mz += a[1] / segs.length; }); const dx = mx - cx0, dz = mz - cz0, dl = Math.hypot(dx, dz) || 1; SEA_C = [mx + (dx / dl) * 4500, mz + (dz / dl) * 4500]; }
    if (segs.length > 3) SEA = (x, z) => { let best = Infinity, bs = null, bq = null;
      for (const sg of segs) { const [a, b] = sg, vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2)), qx = a[0] + vx * t, qz = a[1] + vz * t, d = (qx - x) ** 2 + (qz - z) ** 2; if (d < best) { best = d; bs = sg; bq = [qx, qz]; } }
      if (!bs || best > 2500 * 2500) return false;
      const [a, b] = bs; let nx = -(b[1] - a[1]), nz = b[0] - a[0]; if (nx * (bq[0] - cx0) + nz * (bq[1] - cz0) < 0) { nx = -nx; nz = -nz; }   // normale tournée vers le large
      return (x - bq[0]) * nx + (z - bq[1]) * nz > 0; };
  }

  await ld.step(35, "Relief et décor…");
  /* Rendu */
  const canvas = root.querySelector(".arc-gl");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: GPU.tier === "high", powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : GPU.tier === "high" ? 2 : 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = LIGHT ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xb9cde6, 350, 1700);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 4000);
  const hemi = new THREE.HemisphereLight(0xdbe8ff, 0x46603a, 0.8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.0); sun.position.set(-120, 220, 80); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 500 }); scene.add(sun, sun.target);
  let skyOld = null;
  { const g = new THREE.SphereGeometry(3000, 24, 12), col = [], c1 = new THREE.Color(0x2f6fd1), c2 = new THREE.Color(0xcfe0f2);
    for (let i = 0; i < g.attributes.position.count; i++) { const y = g.attributes.position.getY(i) / 3000; const c = c2.clone().lerp(c1, Math.max(0, Math.min(1, y * 2.2))); col.push(c.r, c.g, c.b); }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); skyOld = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })); scene.add(skyOld); }
  const canvasTex = (w, h, draw, rep) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; };
  const noise = (c, w, h, base, amp, n) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const v = (Math.random() - .5) * amp; c.fillStyle = `rgba(${v > 0 ? "255,255,255" : "0,0,0"},${Math.abs(v)})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };
  const asphalt = canvasTex(256, 256, (c, w, h) => { noise(c, w, h, "#45484e", .22, 9000); c.fillStyle = "rgba(20,20,22,.25)"; c.fillRect(w * .42, 0, w * .16, h); });
  const grass = canvasTex(256, 256, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#4f8f3a" : "#5a9c42"; c.fillRect(0, i * h / 8, w, h / 8); } for (let i = 0; i < 7000; i++) { c.fillStyle = `rgba(${Math.random() > .5 ? "30,70,20" : "140,190,90"},${Math.random() * .25})`; c.fillRect(Math.random() * w, Math.random() * h, 1, 2); } }, [120, 120]);
  const gravel = canvasTex(128, 128, (c, w, h) => noise(c, w, h, "#cdb98f", .35, 5000));
  // Sol de ville (Monaco) : dalles claires, joints et grain
  const pavement = canvasTex(256, 256, (c, w, h) => { noise(c, w, h, "#9a958c", .18, 7000); c.strokeStyle = "rgba(60,58,54,.35)"; c.lineWidth = 2; for (let k = 0; k <= w; k += 32) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, h); c.stroke(); c.beginPath(); c.moveTo(0, k); c.lineTo(w, k); c.stroke(); } }, [160, 160]);
  const crowd = canvasTex(128, 64, (c, w, h) => { c.fillStyle = "#3a3f4a"; c.fillRect(0, 0, w, h); const cols = ["#8a3b3b", "#c9ccd2", "#3d5f94", "#a8902e", "#2f8a7c", "#9a5a2a"]; for (let i = 0; i < 500; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  // Terrain : collé sous la piste (un peu plus bas), puis il rejoint en douceur une moyenne des hauteurs, avec de légères ondulations au loin
  const SMP = []; for (let i = 0; i < N; i += 6) SMP.push([P[i].x, P[i].z, H[i]]);
  let TERR = null, TG = null; const AO_PTS = [], PARK_TINT = [];   // terrain, et objets qui assombrissent le sol autour d'eux (arbres, bâtiments) : lumière douce précalculée
  const FAR = SMP.filter((_, k) => k % 3 === 0), SG = new Map(), sgk = (x, z) => `${Math.floor(x / 60)},${Math.floor(z / 60)}`;
  SMP.forEach((p) => { const k = sgk(p[0], p[1]); if (!SG.has(k)) SG.set(k, []); SG.get(k).push(p); });
  const H0 = H.reduce((a, b) => a + b, 0) / N;
  function groundH(x, z) {
    let dmin = Infinity, hn = 0, hmin = Infinity; const x0 = Math.floor(x / 60), z0 = Math.floor(z / 60);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of SG.get(`${x0 + a},${z0 + b}`) || []) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < dmin) { dmin = d; hn = p[2]; } if (d < 45 && p[2] < hmin) hmin = p[2]; }
    if (dmin < 45) return hmin - 0.3;
    if (SEA && dmin > 30 && SEA(x, z)) return SEA_Y - 6;   // fond de la mer, sous la surface d'eau
    let sw = 0, sh = 0; for (const p of FAR) { const w = 1 / ((p[0] - x) ** 2 + (p[1] - z) ** 2 + 400); sw += w; sh += w * p[2]; }
    const t = dmin === Infinity ? 1 : Math.min(1, (dmin - 45) / 150), far = sh / sw;
    const wave = (Math.sin(x * 0.004) + Math.sin(z * 0.0053 + 1.3) + Math.sin((x + z) * 0.0031 + 2)) * (5 + ELEV * 0.08) * (dmin === Infinity ? 1 : Math.max(0, Math.min(1, (dmin - 120) / 300)));
    return (dmin === Infinity ? far : (hn - 0.3) * (1 - t) + far * t) + wave;
  }
  { const bx = new THREE.Box3().setFromPoints(P), M0 = 700, cell = touch && !ARC_LUM[CID] ? 26 : 20;   // lumière précalculée : même grille que la cuisson (hauteur des bâtiments)
    const wx = bx.max.x - bx.min.x + 2 * M0, wz = bx.max.z - bx.min.z + 2 * M0, nx = Math.ceil(wx / cell), nz = Math.ceil(wz / cell);
    const g = new THREE.PlaneGeometry(wx, wz, nx, nz); g.rotateX(-Math.PI / 2); g.translate((bx.min.x + bx.max.x) / 2, 0, (bx.min.z + bx.max.z) / 2);
    const pa = g.attributes.position, ua = g.attributes.uv;
    for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), z = pa.getZ(k), e = Math.min(x - (bx.min.x - M0), (bx.max.x + M0) - x, z - (bx.min.z - M0), (bx.max.z + M0) - z), te = Math.max(0, Math.min(1, e / 150));
      pa.setY(k, groundH(x, z) * te + (H0 - 1) * (1 - te)); ua.setXY(k, x / 50, z / 50); }
    // Grille gardée pour poser parcs et bassins exactement sur la surface du terrain affichée (et pas sur groundH, plus fin que la grille)
    TG = { x0: pa.getX(0), z0: pa.getZ(0), dx: (pa.getX(nx) - pa.getX(0)) / nx, dz: (pa.getZ((nx + 1) * nz) - pa.getZ(0)) / nz, nx, nz, h: Float32Array.from({ length: pa.count }, (_, k) => pa.getY(k)) };
    g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: MON ? pavement : grass })); m.receiveShadow = true; m.userData.lum = "plan"; m.userData.lumRole = "terrain"; scene.add(m); TERR = m;
    grass.repeat.set(1, 1);
    // (plus de grand plan plat à la hauteur moyenne : il recouvrait les parties basses de la piste, comme le fond de l'Eau Rouge à Spa)
  }
  // Hauteur de la surface du terrain telle qu'affichée (interpolée dans la grille) ; groundH hors de la grille
  function terrH(x, z) {
    if (!TG) return groundH(x, z); const fx = (x - TG.x0) / TG.dx, fz = (z - TG.z0) / TG.dz;
    if (fx < 0 || fz < 0 || fx >= TG.nx || fz >= TG.nz) return groundH(x, z);
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, r = TG.nx + 1, h = TG.h, k = iz * r + ix;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + r] * (1 - u) + h[k + r + 1] * u) * v;
  }
  function strip(o1, o2, y, mat, filter, vScale = 8) {
    const pos = [], uv = [], idx = []; let open = false;
    for (let k = 0; k <= N; k++) {
      const i = k % N, ok = filter ? filter(i) : true;
      const a = P[i].clone().addScaledVector(L[i], typeof o1 === "function" ? o1(i) : o1), b = P[i].clone().addScaledVector(L[i], typeof o2 === "function" ? o2(i) : o2);
      if (ok) { const n = pos.length / 3, yy = y + H[i]; pos.push(a.x, yy, a.z, b.x, yy, b.z); uv.push(0, S[i] / vScale, 1, S[i] / vScale); if (open) idx.push(n - 2, n, n - 1, n - 1, n, n + 1); open = true; } else open = false;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; if (y < 1) { m.userData.lum = "plan"; m.userData.lumRole = "strip"; } scene.add(m); return m;
  }
  const sideOf = (i) => Math.sign(K[i]) || 1, hard = (i) => Math.abs(K[i]) > 0.012;
  const runoffMat = new THREE.MeshLambertMaterial({ color: 0x5d6168 }); strip(-W / 2 - 3.5, W / 2 + 3.5, 0.0, runoffMat).userData.runoff = true;
  const asphaltMat = strip(-W / 2, W / 2, 0.02, new THREE.MeshLambertMaterial({ map: asphalt }));
  strip(W / 2 - 0.55, W / 2 - 0.3, 0.04, new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }));
  strip(-W / 2 + 0.3, -W / 2 + 0.55, 0.04, new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }));
  const kerbMat = new THREE.MeshLambertMaterial({ map: canvasTex(4, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#f4f4f4" : "#d81f1f"; c.fillRect(0, i * h / 8, w, h / 8); } }) });
  strip((i) => sideOf(i) * (W / 2), (i) => sideOf(i) * (W / 2 + 1.4), 0.06, kerbMat, hard, 12);
  strip((i) => -sideOf(i) * (W / 2), (i) => -sideOf(i) * (W / 2 + 1.4), 0.06, kerbMat.clone(), (i) => Math.abs(K[i]) > 0.02, 12);
  strip((i) => -sideOf(i) * (W / 2 + 3.5), (i) => -sideOf(i) * (W / 2 + 26), 0.01, new THREE.MeshLambertMaterial({ map: gravel }), (i) => !MON && Math.abs(K[i]) > 0.008, 6);
  // Rails : décalage lissé, jamais sur la piste (épingles, croisements)
  const G = new Map(), gk = (x, z) => `${Math.floor(x / 25)},${Math.floor(z / 25)}`;
  P.forEach((p, i) => { const k = gk(p.x, p.z); if (!G.has(k)) G.set(k, []); G.get(k).push(i); });
  const clear = (i, off) => { const qv = P[i].clone().addScaledVector(L[i], off), x0 = Math.floor(qv.x / 25), z0 = Math.floor(qv.z / 25);
    // Seuil réduit pour les murs posés tout près de la piste (Monaco), sinon chaque mur se jugerait « sur la piste »
    const lim = Math.min(W / 2 + 4, Math.abs(off) - 0.3);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of G.get(`${x0 + a},${z0 + b}`) || []) if (P[j].distanceTo(qv) < lim) return false; return true; };
  const smooth = (f) => { const a = P.map((_, i) => f(i)), r = 10; return a.map((_, i) => { let s = 0; for (let k = -r; k <= r; k++) s += a[(i + k + N) % N]; return s / (2 * r + 1); }); };
  const RO = MON ? P.map(() => W / 2 + 1.6) : smooth((i) => W / 2 + (Math.abs(K[i]) > 0.008 && sideOf(i) < 0 ? 28 : 9)), LO = MON ? P.map(() => -W / 2 - 1.6) : smooth((i) => -W / 2 - (Math.abs(K[i]) > 0.008 && sideOf(i) > 0 ? 28 : 9));
  function wall(off, h, mat, o = {}) {
    const y0 = o.y0 ?? -0.4, rep = o.rep || 4, pos = [], uv = [], idx = []; let open = false;
    for (let k = 0; k <= N; k++) { const i = k % N, ok = (!o.filter || o.filter(i)) && (o.noClear || clear(i, off[i])), a = P[i].clone().addScaledVector(L[i], off[i]);
      if (ok) { const n = pos.length / 3; if (open && Math.hypot(a.x - pos[n * 3 - 6], a.z - pos[n * 3 - 4]) > 6) open = false; pos.push(a.x, H[i] + y0, a.z, a.x, H[i] + h, a.z); uv.push(k * DS / rep, 0, k * DS / rep, 1); if (open) idx.push(n - 2, n, n - 1, n - 1, n, n + 1); open = true; } else open = false; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat); m.castShadow = !o.noShadow; scene.add(m); return m;   // visible des deux côtés (avant : le mur droit du tunnel, vu de dos, disparaissait)
  }
  // Ligne des stands : sur la ligne droite de départ, côté opposé aux tribunes (si elle est bien droite)
  const PIT = []; for (let k = -36; k <= 24; k++) PIT.push((k + N) % N);
  const inPit = new Set(PIT.every((i) => Math.abs(K[i]) < 0.004 && clear(i, W / 2 + 24)) ? PIT : []);
  const notPit = (i) => !inPit.has(i);
  const armco = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(64, 32, (c, w, h) => { c.fillStyle = "#c3c8d0"; c.fillRect(0, 0, w, h); c.fillStyle = "#9097a2"; c.fillRect(0, h * .2, w, 3); c.fillRect(0, h * .55, w, 3); c.fillStyle = "#5b616b"; c.fillRect(0, 0, 4, h); }) });
  wall(RO, 1.0, armco, { filter: notPit }); wall(LO, 1.0, armco);
  // Barrières Tecpro (blocs bleus et blancs, bande rouge en haut) devant le rail, à l'extérieur des virages appuyés ; pas à Monaco (murs)
  if (!MON) { const tecpro = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(64, 32, (c, w, h) => { c.fillStyle = "#1f4fa3"; c.fillRect(0, 0, w / 2, h); c.fillStyle = "#eef0f3"; c.fillRect(w / 2, 0, w / 2, h); c.fillStyle = "#c8102e"; c.fillRect(0, 0, w, h * 0.16); c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(w / 2 - 1, 0, 2, h); c.fillRect(w - 1, 0, 1, h); }) });
    const outR = (i) => Math.abs(K[i]) > 0.008 && -sideOf(i) > 0, outL = (i) => Math.abs(K[i]) > 0.008 && -sideOf(i) < 0;
    wall(RO.map((v) => v - 0.6), 1.25, tecpro, { filter: (i) => outR(i) && notPit(i), y0: -0.2, rep: 3 }); wall(LO.map((v) => v + 0.6), 1.25, tecpro, { filter: outL, y0: -0.2, rep: 3 }); }
  // Grillage de protection au-dessus des rails
  const fence = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, alphaTest: 0.35, map: canvasTex(64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = "rgba(205,210,220,.95)"; c.lineWidth = 2; for (let k = -w; k < w * 2; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); c.beginPath(); c.moveTo(k + h, 0); c.lineTo(k, h); c.stroke(); } c.fillStyle = "#6b717c"; c.fillRect(0, 0, 3, h); c.fillRect(0, 0, w, 3); }) });
  wall(RO, 4.2, fence, { y0: 1.0, rep: 2.5, filter: notPit, noShadow: true }); wall(LO, 4.2, fence, { y0: 1.0, rep: 2.5, noShadow: true });
  { const chk = canvasTex(64, 8, (c) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? "#111" : "#f4f4f4"; c.fillRect(x * 4, y * 4, 4, 4); } });
    const g = new THREE.PlaneGeometry(W, 1.6); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: chk })); m.position.copy(P[0]).y = H[0] + 0.08; m.rotation.y = Math.atan2(T[0].x, T[0].z); scene.add(m);
    const gantry = new THREE.Group(), steel = new THREE.MeshLambertMaterial({ color: 0x30343c }), post = new THREE.BoxGeometry(0.5, 7, 0.5);
    [-1, 1].forEach((s) => { const p = new THREE.Mesh(post, steel); p.position.set(s * (W / 2 + 2), 3.5, 0); p.castShadow = true; gantry.add(p); });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W + 4.5, 1.2, 0.8), steel); beam.position.y = 6.8; gantry.add(beam);
    gantry.position.copy(P[3]).y = H[3]; gantry.rotation.y = Math.atan2(T[3].x, T[3].z); scene.add(gantry); }
  { const mat = new THREE.MeshLambertMaterial({ map: crowd }), roof = new THREE.MeshLambertMaterial({ color: 0xe9ecf1 }), struct = new THREE.MeshLambertMaterial({ color: 0x8a9099 });
    for (let k = -60; k <= 60 && !(ODEC_DATA && OSMFIT); k += 20) {   // tribunes génériques, sauf si les vraies tribunes OSM sont posées
      const i = (k + N) % N, base = P[i].clone().addScaledVector(L[i], -(W / 2 + 26));
      if (!clear(i, -(W / 2 + 26)) || !clear(i, -(W / 2 + 40))) continue;
      const gs = new THREE.Group();
      for (let r = 0; r < 6; r++) { const st = new THREE.Mesh(new THREE.BoxGeometry(56, 1.2, 2.2), mat); st.position.set(0, 0.6 + r * 1.2, -r * 2.2); gs.add(st); }
      const back = new THREE.Mesh(new THREE.BoxGeometry(56, 9, 0.6), struct); back.position.set(0, 4.5, -13.5); gs.add(back);
      const rf = new THREE.Mesh(new THREE.BoxGeometry(58, 0.4, 16), roof); rf.position.set(0, 10.5, -6.5); rf.rotation.x = 0.08; gs.add(rf);
      gs.position.copy(base).y = H[i] - 0.3; gs.lookAt(P[i].x, H[i] - 0.3, P[i].z); gs.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(gs);
    } }
  await ld.step(45, "Arbres et montagnes…");
  const TREES = EXL >= 1 ? await arcTreeAssets(THREE, touch) : null, treeLods = [];
  let cloudsGrp = null;
  { const cell = TH.cell, grid = new Set(); P.forEach((p) => grid.add(`${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`));
    const near = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (grid.has(`${Math.floor(x / cell) + a},${Math.floor(z / cell) + b}`)) return true; return false; };
    const box = new THREE.Box3().setFromPoints(P), n = Math.max(1, Math.round(TH.trees * (touch ? 0.6 : 1)));
    // Arbres : sapins (deux étages) et feuillus (boule irrégulière), teintes variées
    const pine1 = arcInstBatch(THREE, scene, new THREE.ConeGeometry(3.6, 7, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), { shadow: true }), pine2 = arcInstBatch(THREE, scene, new THREE.ConeGeometry(2.5, 6, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), { shadow: true });
    const leafy = arcInstBatch(THREE, scene, new THREE.IcosahedronGeometry(3.3, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), { shadow: true });
    const trunks = arcInstBatch(THREE, scene, new THREE.CylinderGeometry(0.35, 0.5, 3.4, 6), new THREE.MeshLambertMaterial({ color: 0x5b4330 }));
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), s = new THREE.Vector3(), cc = new THREE.Color(); let c = 0, np = 0, nl = 0, tries = 0;
    const TB = TREES && TH.trees ? arcTreeBatch(THREE, scene, TREES, { aoList: AO_PTS }) : null; if (TB) treeLods.push(TB);
    while (c < n && TH.trees && tries < 30000) { tries++;
      // Trois arbres sur quatre en bande le long de la piste (entre 20 et 110 m du bord) : une vraie forêt qui borde le circuit, pas des arbres éparpillés
      let x, z; if (Math.random() < 0.75) { const i = Math.floor(Math.random() * N), off = (Math.random() < 0.5 ? -1 : 1) * (W / 2 + 20 + Math.random() * 90); x = P[i].x + L[i].x * off; z = P[i].z + L[i].z * off; }
      else { x = box.min.x - 250 + Math.random() * (box.max.x - box.min.x + 500); z = box.min.z - 250 + Math.random() * (box.max.z - box.min.z + 500); }
      if (near(x, z)) continue; const k = 0.7 + Math.random() * 0.8, gy = terrH(x, z); qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6);
      if (TB) { const pn = Math.random() < TH.pine; TB.add(pn ? "sapin_a" : Math.random() < 0.5 ? "feuillu_a" : "feuillu_b", x, gy, z, pn ? k * 0.9 : k, Math.random() * 6.3, arcTint(cc)); c++; continue; }
      m.compose(new THREE.Vector3(x, gy + 1.6, z), qq, new THREE.Vector3(k, k, k)); trunks.add(m);
      if (Math.random() < TH.pine) { s.set(k, k * (0.9 + Math.random() * .4), k); cc.setHSL(.33 + Math.random() * .05, .45, .16 + Math.random() * .08);
        m.compose(new THREE.Vector3(x, gy + 3 + 3.5 * s.y, z), qq, s); pine1.add(m, cc); m.compose(new THREE.Vector3(x, gy + 3 + 7.6 * s.y, z), qq, s); pine2.add(m, cc); np++; }
      else { s.set(k * (0.9 + Math.random() * .4), k * (0.8 + Math.random() * .4), k * (0.9 + Math.random() * .4)); m.compose(new THREE.Vector3(x, gy + 3.4 + 3 * s.y, z), qq, s); cc.setHSL(.22 + Math.random() * .1, .45 + Math.random() * .15, .2 + Math.random() * .1); leafy.add(m, cc); nl++; }
      c++; }
    [trunks, pine1, pine2, leafy].forEach((b) => b.done()); if (TB) TB.done();
    // Montagnes : vrai relief bruité autour du circuit (fini les pyramides), même relief à chaque partie sur un circuit donné
    { const bx = new THREE.Box3().setFromPoints(P), R0 = Math.hypot(bx.max.x - bx.min.x, bx.max.z - bx.min.z) / 2 + 750;
      const MTN = arcMountains(THREE, { cx: (bx.min.x + bx.max.x) / 2, cz: (bx.min.z + bx.max.z) / 2, R0, base: H0, hole: [bx.min.x - 600, bx.max.x + 600, bx.min.z - 600, bx.max.z + 600], low: -20, seed: Math.round(LEN * 7) % 100000 + 1, seg: touch ? 140 : 220 }); scene.add(MTN);
      // Graphisme 2.0 : vrai paysage photo à l'horizon (panorama Poly Haven CC0 « Ludwikowice Farmland » : collines et campagne ; seulement à Monza, plat : à Spa, avec le relief, la bande coupait les collines en deux), sur un grand
      // cylindre au-delà de tout ; les montagnes calculées sont alors abaissées en collines douces au premier plan, la photo prend le relais au loin.
      if (EXL >= 1 && CID === "monza") { const hzF = "monza", R = 6200, deg = Math.PI / 180, hTop = R * Math.tan(20 * deg), hBot = R * Math.tan(5 * deg);   // bande étirée en hauteur : collines plus présentes
        new THREE.TextureLoader().load(`assets/tex/horizon_${hzF}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1;
          const g = new THREE.CylinderGeometry(R, R, hTop + hBot, 160, 1, true), m = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false, color: new THREE.Color(0.95, 0.97, 1) });
          const cyl = new THREE.Mesh(g, m); cyl.position.set((bx.min.x + bx.max.x) / 2, H0 + (hTop - hBot) / 2, (bx.min.z + bx.max.z) / 2); cyl.rotation.y = (LEN % 360) * deg; cyl.renderOrder = -2; scene.add(cyl);
          MTN.scale.y = 0.3; MTN.position.y = H0 * 0.7; }, undefined, () => {}); } }
    // Nuages
    // Nuages : de grands voiles doux (images de nuage dessinées en code, bruit fractal) au lieu des boules à facettes.
    // Toujours tournés vers la caméra, très loin, sans brume : légers à dessiner (une quarantaine d'images transparentes).
    const cloudTex = (seed) => canvasTex(256, 128, (c, w, h) => { let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); c.clearRect(0, 0, w, h);
      for (let k = 0; k < 70; k++) { const x = w * (0.18 + 0.64 * r()), y = h * (0.42 + 0.3 * (r() - 0.5) * (1 - Math.abs(x / w - 0.5) * 1.4)), rad = 14 + r() * 34 * (1 - Math.abs(x / w - 0.5)), g = c.createRadialGradient(x, y, 0, x, y, rad);
        const sh = Math.min(255, 228 + Math.round(30 * (1 - (y / h)))); g.addColorStop(0, `rgba(${sh},${sh},${Math.min(255, sh + 4)},.42)`); g.addColorStop(1, `rgba(${sh},${sh},${Math.min(255, sh + 4)},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); } });
    const cTex = [cloudTex(3), cloudTex(17), cloudTex(91)].map((t) => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; });
    const cMats = cTex.map((t) => new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, color: 0xffffff }));
    cloudsGrp = new THREE.Group(); scene.add(cloudsGrp);
    for (let k = 0; k < (touch || LIGHT ? 22 : 40); k++) { const a = Math.random() * Math.PI * 2, r = 900 + Math.random() * 2600, sp = new THREE.Sprite(cMats[k % 3]), sz = 500 + Math.random() * 700;
      sp.scale.set(sz, sz * 0.5, 1); sp.position.set(Math.cos(a) * r, H0 + 420 + Math.random() * 380, Math.sin(a) * r); sp.renderOrder = -1; cloudsGrp.add(sp); } }
  /* Monaco réel : décor d'OpenStreetMap (© contributeurs OpenStreetMap, licence ODbL) calé sur le tracé du jeu.
     Le circuit OSM est aligné sur le tracé OpenF1 par recherche de l'angle (au degré, puis affinée), du sens et du décalage
     qui collent le mieux ; si le calage est mauvais (> 12 m en moyenne), on garde le décor généré. */
  // Monaco : calage propre au décor ; Monza : même calage que la piste recollée sur l'axe OSM (décor fourni dans le même fichier)
  const OSM = MON && cfg.osm ? osmAlign(cfg.osm) : ODEC_DATA && OSMFIT ? osmFromFit(OSMFIT) : null;
  function osmFromFit(fit) {
    const cell = 10, G3 = new Map(); P.forEach((p) => { const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`; if (!G3.has(k)) G3.set(k, []); G3.get(k).push(p); });
    const near = (x, z) => { let best = 900; const gx = Math.floor(x / cell), gz = Math.floor(z / cell); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const p of G3.get(`${gx + a},${gz + b}`) || []) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d; } return Math.sqrt(best); };
    const pc = [0, 0]; P.forEach((p) => { pc[0] += p.x / N; pc[1] += p.z / N; });
    return { tf: fit.tf, near, pc, err: fit.err };
  }
  function osmAlign(osm) {
    const u = osm.unit || 0.1, R = []; (osm.race || []).forEach((w) => { for (let k = 0; k + 1 < w.length; k += 2) R.push([w[k] * u, w[k + 1] * u]); });
    if (R.length < 30) return null;
    const cell = 10, G2 = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    P.forEach((p) => { const k = key(p.x, p.z); if (!G2.has(k)) G2.set(k, []); G2.get(k).push(p); });
    const near = (x, z) => { let best = 900; const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const p of G2.get(`${gx + a},${gz + b}`) || []) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d; } return Math.sqrt(best); };
    const step = Math.max(1, Math.floor(R.length / 250)), sub = R.filter((_, k) => k % step === 0);
    const pc = [0, 0]; P.forEach((p) => { pc[0] += p.x / N; pc[1] += p.z / N; });
    const rc = [0, 0]; sub.forEach((p) => { rc[0] += p[0] / sub.length; rc[1] += p[1] / sub.length; });
    const err = (f, th, tx, tz, k = 1) => { const c = Math.cos(th) * k, s = Math.sin(th) * k;
      const ds = sub.map(([e, n]) => { const ex = e - rc[0], ny = (n - rc[1]) * f; return near(c * ex - s * ny + tx, s * ex + c * ny + tz); }).sort((a, b) => a - b);
      const m = Math.floor(ds.length * 0.8); let t = 0; for (let k = 0; k < m; k++) t += ds[k]; return t / m; };
    // 1) Recherche grossière de l'angle (tous les 2°) pour chaque sens, on garde les 3 meilleurs départs de chaque sens
    const starts = [];
    for (const f of [1, -1]) { const c2 = []; for (let d = 0; d < 360; d += 2) { const th = (d * Math.PI) / 180; c2.push({ e: err(f, th, pc[0], pc[1]), f, th, tx: pc[0], tz: pc[1] }); } c2.sort((a, b) => a.e - b.e); starts.push(...c2.slice(0, 3)); }
    // 2) Affinage par appariement au plus proche (ICP) : rotation et décalage optimaux recalculés 40 fois sur les 75 % de paires les plus proches
    const nearP = (x, z) => { let best = Infinity, bp = null; const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      for (let r = 2; r <= 8 && !bp; r += 3) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const p of G2.get(`${gx + a},${gz + b}`) || []) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bp = p; } } return bp; };
    let best = { e: 1e9 };
    for (const s0 of starts) { let { f, th, tx, tz } = s0, k = 1;
      for (let it = 0; it < 40; it++) { const c = Math.cos(th) * k, s = Math.sin(th) * k, pr = [];
        for (const [e, n] of sub) { const ex = e - rc[0], ny = (n - rc[1]) * f, x = c * ex - s * ny + tx, z = s * ex + c * ny + tz, p = nearP(x, z); if (p) pr.push([ex, ny, p.x, p.z, (p.x - x) ** 2 + (p.z - z) ** 2]); }
        pr.sort((a, b) => a[4] - b[4]); const kp = pr.slice(0, Math.max(10, Math.floor(pr.length * 0.75)));
        let sx = 0, sy = 0, dx = 0, dz = 0; kp.forEach((q) => { sx += q[0] / kp.length; sy += q[1] / kp.length; dx += q[2] / kp.length; dz += q[3] / kp.length; });
        let num = 0, den = 0, aa = 0; kp.forEach((q) => { const ax = q[0] - sx, ay = q[1] - sy, bx = q[2] - dx, bz = q[3] - dz; num += ax * bz - ay * bx; den += ax * bx + ay * bz; aa += ax * ax + ay * ay; });
        th = Math.atan2(num, den); k = Math.min(1.05, Math.max(0.95, Math.hypot(num, den) / (aa || 1))); const c3 = Math.cos(th) * k, s3 = Math.sin(th) * k; tx = dx - (c3 * sx - s3 * sy); tz = dz - (s3 * sx + c3 * sy); }
      const e = err(f, th, tx, tz, k); if (e < best.e) best = { e, f, th, tx, tz, k }; }
    console.info(`Monaco : carte OpenStreetMap calée à ${best.e.toFixed(1).replace(".", ",")} m en moyenne du tracé (échelle ${best.k.toFixed(3)})`);
    if (best.e > 12) return null;
    const c = Math.cos(best.th) * best.k, s = Math.sin(best.th) * best.k;
    return { err: best.e, near, pc, tf: (e, n) => { const ex = e * u - rc[0], ny = (n * u - rc[1]) * best.f; return [c * ex - s * ny + best.tx, s * ex + c * ny + best.tz]; } };
  }
  await ld.step(58, "Bâtiments et forêts réels…");
  if (OSM) {
    const o = cfg.osm || ODEC_DATA, lc = (h) => new THREE.Color(h).convertSRGBToLinear(), poly = (a) => { const pts = []; for (let k = 0; k + 1 < a.length; k += 2) pts.push(OSM.tf(a[k], a[k + 1])); if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.5) pts.pop(); return pts; };
    // Bâtiments : murs extrudés à leur vraie hauteur, façades à fenêtres (un étage = 3,2 m), teintes de Monaco, toits plats
    // Teintes : façades pastel à Monaco ; béton, enduit clair et brique en Lombardie (Monza) ; tribunes en gris béton avec toit clair
    const pal = (MON ? ["#e8c99a", "#e3a989", "#f1e2c6", "#d9b26f", "#c97f63", "#efd9a8", "#e6e1d6", "#f0b9a0", "#cfc6b4", "#f4efe6"] : ["#d9d6cf", "#c9c5bc", "#e6e2da", "#b8b4ab", "#d8c3a5", "#c99a7a", "#ece8df"]).map(lc), roofs = ["#9b6a52", "#8f9399", "#b07a5a", "#c9c4ba"].map(lc), standC = lc("#9aa0a8"), standR = lc("#e9ecf1");
    // Gradins : rangée de sièges sombre, marche claire, spectateurs en points de couleur
    const seats = canvasTex(128, 64, (c, w, h) => { c.fillStyle = "#c9ccd2"; c.fillRect(0, 0, w, h); c.fillStyle = "#3b414c"; c.fillRect(0, 0, w, h * 0.62);
      const cols = ["#c8102e", "#f2f2f2", "#1f4fa3", "#f2c200", "#2f8a7c", "#ff8000", "#14161b", "#9a5a2a"];
      for (let i = 0; i < 70; i++) { c.fillStyle = cols[i % cols.length]; const x = Math.random() * (w - 4); c.fillRect(x, h * 0.12 + Math.random() * h * 0.3, 4, 7); } });
    const white = lc("#ffffff"), sp = [], su = [], sc = [];
    // Façades modélisées et éclairées dans Blender (assets/tex/facade_*.jpg : embrasures, encadrements, volets, balcons, reflet du ciel
    // dans les vitres) ; murs clairs, teintés par immeuble. Quatre styles selon le lieu et la hauteur.
    const FAC = {}, facStyle = (h) => MON ? (h > 28 ? (rnd() < 0.6 ? "moderne" : "monaco") : rnd() < 0.85 ? "monaco" : "lombard") : h > 22 ? "moderne" : rnd() < 0.65 ? "lombard" : "industriel";
    const facTex = (name) => { const t = new THREE.TextureLoader().load(`assets/tex/facade_${name}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const wp = [], wu = [], wc = [], rp = [], rcol = [], standList = []; let nb = 0, seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const blist = o.bs ? o.bs.map((a) => [a[0], a[1], a.slice(2)]) : (o.b || []).map((a) => [a[0], 0, a.slice(1)]);
    for (const [h, isStand, ring] of blist) {
      const pts = poly(ring); if (pts.length < 3) continue;
      let cx = 0, cz = 0; pts.forEach((p) => { cx += p[0] / pts.length; cz += p[1] / pts.length; });
      if (Math.hypot(cx - OSM.pc[0], cz - OSM.pc[1]) > 1100) continue;
      let dmin = 1e9; for (const p of pts) dmin = Math.min(dmin, OSM.near(p[0], p[1])); if (dmin < W / 2 + 1.4) continue;   // empiète sur la piste (petit décalage de carte) : écarté
      // Pied posé au point le plus bas du terrain sous l'immeuble (avant : au centre, d'où des murs coupés ou en l'air en pente), toit au-dessus du point le plus haut
      let gMin = 1e9, gMax = -1e9; for (const p of pts) { const g = terrH(p[0], p[1]); gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); } { const g = terrH(cx, cz); gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); }
      const base = gMin - 1.5, top = Math.max(gMin + h, gMax + 2.5), col = isStand ? standC : pal[Math.floor(rnd() * pal.length)], rf = isStand ? standR : roofs[Math.floor(rnd() * roofs.length)];
      // Les tribunes reçoivent une texture de gradins avec du public (une rangée tous les 0,9 m) au lieu des fenêtres
      { let rr = 0; pts.forEach((p) => (rr = Math.max(rr, Math.hypot(p[0] - cx, p[1] - cz)))); AO_PTS.push([cx, cz, rr + 7, 0.5]); }
      if (isStand) { standList.push({ pts, base, h }); nb++; continue; }   // tribunes : vrais gradins, construits plus bas
      const fs = isStand ? null : facStyle(h), F = fs ? FAC[fs] || (FAC[fs] = { p: [], u: [], c: [] }) : null;
      const [P_, U_, C_, pu, pv] = isStand ? [sp, su, sc, 3, 0.9] : [F.p, F.u, F.c, 3.6, 3.2], cc = isStand ? white : col;
      // Étages calés sur le sol (le mur commence 1,5 m sous terre) ; petit acrotère au-dessus du toit, couleur du mur un peu assombrie
      const v0 = isStand ? 0 : -1.5 / pv, par = isStand ? 0 : 0.7, pc = cc.clone().multiplyScalar(0.82);
      for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.3) continue;
        // Lumière douce précalculée : le pied des murs est assombri (lumière du ciel masquée par le sol et la rue), dégradé sur 4 m
        const uu = len / pu, vv = (top - base) / pv + v0, y1 = Math.min(top, base + 5.5), vm = (y1 - base) / pv + v0, dk = isStand ? 1 : 0.55;
        P_.push(a[0], base, a[1], b[0], base, b[1], b[0], y1, b[1], a[0], base, a[1], b[0], y1, b[1], a[0], y1, a[1]); U_.push(0, v0, uu, v0, uu, vm, 0, v0, uu, vm, 0, vm);
        [dk, dk, 1, dk, 1, 1].forEach((f) => C_.push(cc.r * f, cc.g * f, cc.b * f));
        if (top > y1 + 0.01) { P_.push(a[0], y1, a[1], b[0], y1, b[1], b[0], top, b[1], a[0], y1, a[1], b[0], top, b[1], a[0], top, a[1]); U_.push(0, vm, uu, vm, uu, vv, 0, vm, uu, vv, 0, vv); for (let r = 0; r < 6; r++) C_.push(cc.r, cc.g, cc.b); }
        if (par) { rp.push(a[0], top, a[1], b[0], top, b[1], b[0], top + par, b[1], a[0], top, a[1], b[0], top + par, b[1], a[0], top + par, a[1]); for (let r = 0; r < 6; r++) rcol.push(pc.r, pc.g, pc.b); } }
      THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []).forEach((t) => t.forEach((ix) => { rp.push(pts[ix][0], top, pts[ix][1]); rcol.push(rf.r, rf.g, rf.b); }));
      // Équipements de toit (climatisation, cages d'ascenseur) sur les grands toits : petits blocs gris, comme sur les vrais immeubles
      { let area = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; } area = Math.abs(area) / 2;
        const ins = (x, z) => { let r = false; for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) { const [xa, za] = pts[a], [xb, zb] = pts[b]; if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) r = !r; } return r; };
        const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
        for (let n = area > 220 ? Math.min(4, Math.round(area / 350)) : 0, tries = 0; n > 0 && tries < 20; tries++) {
          const x = bx0 + rnd() * (bx1 - bx0), z = bz0 + rnd() * (bz1 - bz0), sx = 1 + rnd() * 1.6, sz = 1 + rnd() * 1.6, hy = 1 + rnd() * 1.6;
          if (!ins(x - sx, z - sz) || !ins(x + sx, z + sz) || !ins(x - sx, z + sz) || !ins(x + sx, z - sz)) continue;
          const g = 0.55 + rnd() * 0.2, y1 = top + hy, Q = (A, B, C, D) => { rp.push(...A, ...B, ...C, ...A, ...C, ...D); for (let r = 0; r < 6; r++) rcol.push(g, g, g * 1.03); };
          const c = [[x - sx, z - sz], [x + sx, z - sz], [x + sx, z + sz], [x - sx, z + sz]];
          Q([c[0][0], y1, c[0][1]], [c[1][0], y1, c[1][1]], [c[2][0], y1, c[2][1]], [c[3][0], y1, c[3][1]]);
          for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; Q([a[0], top, a[1]], [b[0], top, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]); }
          n--; } }
      nb++; }
    const mk = (pos, colr, uvs, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3)); if (uvs) g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    if (nb) { Object.entries(FAC).forEach(([name, F]) => F.p.length && mk(F.p, F.c, F.u, new THREE.MeshStandardMaterial({ map: facTex(name), vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }))); mk(rp, rcol, null, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })).userData.lumRoof = true;
      if (sp.length) mk(sp, sc, su, new THREE.MeshStandardMaterial({ map: seats, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); }
    if (standList.length) arcStands(THREE, scene, standList, OSM.near, rnd, lc);
    // Eau (port Hercule, bassins) et parcs, posés à plat juste au-dessus du sol
    // Toutes les zones d'une même matière sont réunies en un seul objet (avant : un objet par parc ou bassin, plus de 300 à Monza)
    const flatAcc = new Map(), flat = (pts, y, mat) => { if (!flatAcc.has(mat)) flatAcc.set(mat, []); const pos = flatAcc.get(mat); THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []).forEach((t) => t.forEach((ix) => pos.push(pts[ix][0], y, pts[ix][1]))); };
    // Zone drapée sur le relief : triangles redécoupés jusqu'à 12 m de côté, chaque sommet posé sur le sol (avant : plan à la hauteur moyenne, qui flottait en l'air ou s'enterrait en pente)
    const drape = (pts, dy, mat) => { if (!flatAcc.has(mat)) flatAcc.set(mat, []); const pos = flatAcc.get(mat);
      const put = (a) => pos.push(a[0], terrH(a[0], a[1]) + dy, a[1]);
      // Coupe en deux par le plus long côté (les zones longues et fines ne se démultiplient pas)
      const tri = (a, b, c, d) => { const lab = Math.hypot(a[0] - b[0], a[1] - b[1]), lbc = Math.hypot(b[0] - c[0], b[1] - c[1]), lca = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (Math.max(lab, lbc, lca) <= 12 || d > 16) { put(a); put(b); put(c); return; }
        if (lab >= lbc && lab >= lca) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; tri(a, m, c, d + 1); tri(m, b, c, d + 1); }
        else if (lbc >= lca) { const m = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]; tri(a, b, m, d + 1); tri(a, m, c, d + 1); }
        else { const m = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2]; tri(a, b, m, d + 1); tri(m, b, c, d + 1); } };
      THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []).forEach((t) => tri(pts[t[0]], pts[t[1]], pts[t[2]], 0)); };
    const flatDone = () => flatAcc.forEach((pos, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.lum = "plan"; scene.add(m); });
    const waterM = new THREE.MeshStandardMaterial({ color: lc("#1f5f7c"), roughness: 0.12, metalness: 0.25, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    // Une zone qui contient un morceau de piste (le parc de Monza englobe tout le circuit) n'est pas posée : elle recouvrirait l'asphalte
    const hasTrack = (pts) => { for (let i = 0; i < N; i += 15) { const x = P[i].x, z = P[i].z; let ins = false; for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) { const [xa, za] = pts[a], [xb, zb] = pts[b]; if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) ins = !ins; } if (ins) return true; } return false; };
    (o.water || []).forEach((a) => { const pts = poly(a); if (pts.length < 3 || hasTrack(pts)) return; const gs = pts.map((p) => terrH(p[0], p[1])), g0 = Math.min(...gs);
      if (Math.max(...gs) - g0 > 3) return;   // bassin sur un terrain en pente (relief mal connu) : une eau plate flotterait, on l'écarte
      flat(pts, Math.max(SEA_Y + 0.05, g0 + 0.15), waterM); });
    // La mer : surface d'eau côté large, à hauteur de la mer ; visible là où le terrain a été creusé
    if (SEA && SEA_C) { const g = new THREE.PlaneGeometry(9000, 9000); g.rotateX(-Math.PI / 2); const sea = new THREE.Mesh(g, waterM); sea.position.set(SEA_C[0], SEA_Y, SEA_C[1]); sea.receiveShadow = true; sea.userData.lum = "plan"; scene.add(sea); console.info("Monaco : mer posée le long de la vraie côte"); }
    const parkM = new THREE.MeshStandardMaterial({ color: lc("#5e8f45"), roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }), parkPolys = [];
    (o.park || []).forEach((a) => { const pts = poly(a); if (pts.length >= 3 && !hasTrack(pts)) { parkPolys.push(pts);
      // Grand parc ou prairie (plus de 0,6 ha, hors ville) : on teinte le terrain lui-même, rien ne peut flotter ni s'enfoncer ; petit parc : surface drapée sur le relief
      let ar = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; }
      if (!MON && Math.abs(ar) / 2 > 6000) { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); PARK_TINT.push([pts, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]); }
      else drape(pts, 0.12, parkM); } });
    flatDone();
    // Arbres dans les parcs (pins parasols et feuillus en boule)
    { const inside = (pts, x, z) => { let ins = false; for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) { const [xa, za] = pts[a], [xb, zb] = pts[b]; if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) ins = !ins; } return ins; };
      const nT = touch ? 260 : 520, tr2 = arcInstBatch(THREE, scene, new THREE.IcosahedronGeometry(2.8, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), { shadow: true });
      const PB = TREES ? arcTreeBatch(THREE, scene, TREES, { aoList: AO_PTS }) : null; if (PB) treeLods.push(PB);
      const tk = arcInstBatch(THREE, scene, new THREE.CylinderGeometry(0.25, 0.35, 3, 6), new THREE.MeshStandardMaterial({ color: lc("#6a5040"), roughness: 1 })), m4 = new THREE.Matrix4(), cl = new THREE.Color(); let n = 0;
      for (let tries = 0; n < nT && tries < nT * 30 && parkPolys.length; tries++) { const pp = parkPolys[Math.floor(rnd() * parkPolys.length)], xs = pp.map((p) => p[0]), zs = pp.map((p) => p[1]);
        const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + rnd() * (Math.max(...zs) - Math.min(...zs)); if (!inside(pp, x, z) || OSM.near(x, z) < W / 2 + 4) continue;
        const gy = terrH(x, z), k = 0.7 + rnd() * 0.6;
        if (PB) { PB.add(rnd() < 0.5 ? "feuillu_a" : "feuillu_b", x, gy, z, k * 0.85, rnd() * 6.3, arcTint(cl, rnd)); n++; continue; }
        cl.setHSL(0.24 + rnd() * 0.08, 0.45, 0.22 + rnd() * 0.1); m4.makeScale(k, k * 0.8, k).setPosition(x, gy + 4 * k, z); tr2.add(m4, cl); m4.makeScale(k, k, k).setPosition(x, gy + 1.5 * k, z); tk.add(m4); n++; }
      tr2.done(); tk.done(); if (PB) PB.done(); }
    // Vraie forêt (zones boisées OSM, parc de Monza) : arbres plantés dans ces zones, à moins de 250 m de la piste (là où on les voit),
    // jamais à moins de 12 m du bord ; surtout des feuillus à Monza, surtout des résineux à Spa (Ardennes)
    if ((o.forest || []).length) {
      const inside = (pts, x, z) => { let ins = false; for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) { const [xa, za] = pts[a], [xb, zb] = pts[b]; if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) ins = !ins; } return ins; };
      const standBoxes = standList.map(({ pts }) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return [Math.min(...xs) - 4, Math.max(...xs) + 4, Math.min(...zs) - 4, Math.max(...zs) + 4, pts]; });
      const cellF = 50, GF = new Set(); P.forEach((p) => GF.add(`${Math.floor(p.x / cellF)},${Math.floor(p.z / cellF)}`));
      const close = (x, z) => { const gx = Math.floor(x / cellF), gz = Math.floor(z / cellF); for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) if (GF.has(`${gx + a},${gz + b}`)) return true; return false; };
      const polys = o.forest.map(poly).filter((p) => p.length >= 3).map((pts) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return { pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; })
        .filter((f) => close((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2) || close(f.x0, f.z0) || close(f.x1, f.z1));
      const area = polys.map((f) => (f.x1 - f.x0) * (f.z1 - f.z0)), tot = area.reduce((a, b) => a + b, 0) || 1, nF = TREES ? (touch ? 2200 : 5500) : touch ? 1400 : 3200;   // forêt plus dense avec les arbres 3D (les lointains ne coûtent presque rien)
      const leafG = new THREE.IcosahedronGeometry(3.4, 1), pineG = new THREE.ConeGeometry(3, 9, 7), trunkG = new THREE.CylinderGeometry(0.3, 0.45, 4, 6);
      const leaf = arcInstBatch(THREE, scene, leafG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), { shadow: true }), pine = arcInstBatch(THREE, scene, pineG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), { shadow: true });
      const trunk = arcInstBatch(THREE, scene, trunkG, new THREE.MeshStandardMaterial({ color: lc("#5b4330"), roughness: 1 })), m4 = new THREE.Matrix4(), cl = new THREE.Color(); let nl = 0, np = 0, nt = 0;
      const FB = TREES ? arcTreeBatch(THREE, scene, TREES, { aoList: AO_PTS }) : null; if (FB) treeLods.push(FB);
      for (let tries = 0; nt < nF && tries < nF * 12 && polys.length; tries++) {
        let r = rnd() * tot, k = 0; while (k < polys.length - 1 && r > area[k]) { r -= area[k]; k++; }
        const f = polys[k], x = f.x0 + rnd() * (f.x1 - f.x0), z = f.z0 + rnd() * (f.z1 - f.z0);
        if (!inside(f.pts, x, z) || OSM.near(x, z) < W / 2 + 12 || !close(x, z) || standBoxes.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && inside(b[4], x, z))) continue;   // jamais dans une tribune
        const gy = terrH(x, z), s = 0.75 + rnd() * 0.7;
        if (FB) { const pn = rnd() >= (CID === "spa" ? 0.3 : 0.82); FB.add(pn ? "sapin_a" : rnd() < 0.5 ? "feuillu_a" : "feuillu_b", x, gy, z, pn ? s * 0.95 : s * 1.05, rnd() * 6.3, arcTint(cl, rnd)); nt++; continue; }
        m4.makeScale(s, s, s).setPosition(x, gy + 2 * s, z); trunk.add(m4); nt++;
        if (rnd() < (CID === "spa" ? 0.3 : 0.82)) { m4.makeScale(s * (0.9 + rnd() * 0.3), s * (0.85 + rnd() * 0.3), s * (0.9 + rnd() * 0.3)).setPosition(x, gy + 6.2 * s, z); cl.setHSL(0.22 + rnd() * 0.08, 0.42 + rnd() * 0.15, 0.2 + rnd() * 0.09); leaf.add(m4, cl); nl++; }
        else { m4.makeScale(s, s, s).setPosition(x, gy + 7.5 * s, z); cl.setHSL(0.33 + rnd() * 0.04, 0.45, 0.15 + rnd() * 0.06); pine.add(m4, cl); np++; } }
      leaf.done(); pine.done(); trunk.done(); if (FB) FB.done();
      console.info(`${cfg.circuit} : ${nt} arbres dans les vraies zones boisées OpenStreetMap`);
    }
    // Tunnel : sur la portion du tracé marquée « tunnel » dans OSM, plafond à 6 m, murs pleins, lampes, immeuble au-dessus
    // Un point de piste est « en tunnel » s'il est à moins de 7 m d'un tronçon de rue en tunnel ; on ne garde que les suites d'au moins 60 m
    // (les tunnels routiers qui passent sous le circuit en le croisant ne doivent pas mettre un plafond sur la piste)
    const segs = []; (o.tunnel || []).forEach((a) => { const pts = poly(a); for (let k = 1; k < pts.length; k++) segs.push([pts[k - 1], pts[k]]); });
    const dSeg = (x, z, [a, b]) => { const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2)); return Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z); };
    const inTun = P.map((p) => segs.some((sg) => dSeg(p.x, p.z, sg) < 7)), TUN = new Set();
    for (let i = 0; i < N; i++) { if (!inTun[i] || inTun[(i - 1 + N) % N]) continue; let j = i; while (inTun[j % N] && j - i < N) j++; if (j - i >= 20) for (let k = i; k < j; k++) TUN.add(k % N); tunSet = TUN; }
    if (TUN.size > 10) { const inT = (i) => TUN.has(i), conc = new THREE.MeshLambertMaterial({ color: 0x8d8a84 });
      // Plafond un peu éclairé par les lampes (avant : noir, avec une bande blanche continue qui ressemblait à une fente sur le ciel)
      const ceil = new THREE.MeshLambertMaterial({ color: 0x8a857c, emissive: 0x24211c }), roof = strip(-W / 2 - 2.7, W / 2 + 2.7, 6.2, ceil, inT); roof.castShadow = true;
      // murs toujours posés (avant : coupés par endroits là où le tracé ondule, d'où des trous sur le ciel)
      wall(P.map(() => W / 2 + 2.2), 6.3, conc, { filter: inT, y0: -0.4, noClear: true }).userData.lumTunnel = true; wall(P.map(() => -W / 2 - 2.2), 6.3, conc, { filter: inT, y0: -0.4, noClear: true }).userData.lumTunnel = true;
      // Lampes en deux rangées au plafond, une tous les 6 m environ (comme dans le vrai tunnel)
      { const step = Math.max(1, Math.round(6 / DS)), ids = [...TUN].filter((i) => i % step === 0), lg = new THREE.BoxGeometry(0.45, 0.1, 1.6);
        const lm = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: 0xffe7b8 }), ids.length * 2), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1); let n = 0;
        ids.forEach((i) => [-1, 1].forEach((sd) => { const p = P[i].clone().addScaledVector(L[i], sd * (W / 2 - 1.2)); p.y = H[i] + 6.12; q.setFromAxisAngle(up, Math.atan2(T[i].x, T[i].z)); m4.compose(p, q, one); lm.setMatrixAt(n++, m4); }));
        lm.instanceMatrix.needsUpdate = true; scene.add(lm); }
      // Vu de dehors : le tunnel passe sous un immeuble (l'hôtel du vrai circuit), plus une simple dalle qui flottait comme un pont
      { const ft = facTex("monaco"); ft.repeat.set(1, 2.2); const fm = new THREE.MeshStandardMaterial({ map: ft, color: lc("#efe2c8"), emissive: lc("#5e574a"), roughness: 0.85, side: THREE.DoubleSide }), TOP = 13;
        wall(P.map(() => W / 2 + 2.7), TOP, fm, { filter: inT, y0: 5.9, rep: 3.6, noClear: true }); wall(P.map(() => -W / 2 - 2.7), TOP, fm, { filter: inT, y0: 5.9, rep: 3.6, noClear: true });
        strip(-W / 2 - 2.7, W / 2 + 2.7, TOP, new THREE.MeshLambertMaterial({ color: 0x9a948a }), inT).castShadow = true;
        // Faces au-dessus des deux entrées
        const cap = [], cuv = [], e = W / 2 + 2.7; for (let i = 0; i < N; i++) { if (!inT(i)) continue; const a = !inT((i - 1 + N) % N), b = !inT((i + 1) % N); if (!a && !b) continue;
          const l = P[i].clone().addScaledVector(L[i], -e), r = P[i].clone().addScaledVector(L[i], e), y0 = H[i] + 6.2, y1 = H[i] + TOP;
          cap.push(l.x, y0, l.z, r.x, y0, r.z, r.x, y1, r.z, l.x, y0, l.z, r.x, y1, r.z, l.x, y1, l.z); const uu = (2 * e) / 3.6, vv = (TOP - 6.2) / 3.2; cuv.push(0, 0, uu, 0, uu, vv, 0, 0, uu, vv, 0, vv); }
        if (cap.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(cap, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(cuv, 2)); g.computeVertexNormals(); const ct = facTex("monaco"), m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: ct, color: 0xf0e4cc, emissive: 0x8a8272, side: THREE.DoubleSide })); m.castShadow = true; scene.add(m); } } }
    console.info(`${cfg.circuit} : ${nb} bâtiments OpenStreetMap, tunnel sur ${Math.round(TUN.size * DS)} m`);
  }
  // Monaco sans données OSM : immeubles aux façades colorées des deux côtés, juste derrière les murs (jamais sur une autre portion de piste)
  if (MON && !OSM) {
    const facade = (base) => canvasTex(128, 256, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h);
      for (let y = 12; y < h - 10; y += 24) for (let x = 8; x < w - 10; x += 20) { c.fillStyle = "rgba(38,46,58,.78)"; c.fillRect(x, y, 11, 15); c.fillStyle = "rgba(255,255,255,.6)"; c.fillRect(x - 2, y + 15, 15, 2); }
      c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(0, h - 22, w, 22); });
    const mats = ["#e8c99a", "#e3a989", "#f1e2c6", "#d9b26f", "#c97f63", "#efd9a8", "#d8d2c4", "#f0b9a0"].map((cl) => new THREE.MeshLambertMaterial({ map: facade(cl) })), roofM = new THREE.MeshLambertMaterial({ color: 0x9b6a52 }), geo = new THREE.BoxGeometry(1, 1, 1);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i += 7) for (const s of [-1, 1]) {
      const wd = 16 + rnd() * 12, dp = 12 + rnd() * 8, ht = 12 + rnd() * (rnd() < 0.2 ? 45 : 18), off = s * (W / 2 + 1.6 + 2.5 + dp / 2);
      if (!clear(i, off) || !clear(i, off + s * dp / 2) || !clear(i, s * (W / 2 + 4.6))) continue;
      const mf = mats[Math.floor(rnd() * mats.length)], b = new THREE.Mesh(geo, [mf, mf, roofM, roofM, mf, mf]), p = P[i].clone().addScaledVector(L[i], off);
      b.scale.set(dp, ht, wd); b.position.set(p.x, H[i] + ht / 2 - 0.3, p.z); b.rotation.y = Math.atan2(T[i].x, T[i].z); b.castShadow = b.receiveShadow = true; scene.add(b); }
  }
  // Stands : voie, muret et garages
  if (inPit.size) {
    const pf = PIT.filter((i) => inPit.has(i)), pitSet = (i) => inPit.has(i);
    strip(W / 2 + 3.5, W / 2 + 15, 0.015, new THREE.MeshLambertMaterial({ color: 0x55585e }), pitSet);
    strip(W / 2 + 14.6, W / 2 + 14.9, 0.03, new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), pitSet);
    const conc = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(64, 16, (c, w, h) => { c.fillStyle = "#d9dbe0"; c.fillRect(0, 0, w, h); c.fillStyle = "#c8102e"; c.fillRect(0, h - 4, w / 2, 4); c.fillStyle = "#f4f4f4"; c.fillRect(w / 2, h - 4, w / 2, 4); }) });
    const pw = P.map(() => W / 2 + 3.7); wall(pw, 1.1, conc, { filter: pitSet, y0: -0.2, rep: 6 }); wall(pw, 3.6, fence, { filter: pitSet, y0: 1.1, rep: 2.5, noShadow: true });
    // Façade des stands modélisée dans Blender (garage ouvert et éclairé, outils, pneus, loges vitrées) : une travée de 6 m, répétée
    const front = new THREE.TextureLoader().load("assets/tex/stand_garage.jpg"); front.wrapS = THREE.RepeatWrapping; front.repeat.set(5, 1); front.colorSpace = THREE.SRGBColorSpace; front.anisotropy = 8;
    const side = new THREE.MeshLambertMaterial({ color: 0xc9ccd2 }), roofM = new THREE.MeshLambertMaterial({ color: 0x8a9099 });
    for (let k = 0; k < pf.length; k += 10) { const i = pf[k], gg = new THREE.Group(), base = P[i].clone().addScaledVector(L[i], W / 2 + 24);
      const box = new THREE.Mesh(new THREE.BoxGeometry(30, 9, 14), [side, side, roofM, roofM, new THREE.MeshStandardMaterial({ map: front, roughness: 0.6 }), side]); box.position.y = 4.5; gg.add(box);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(30.4, 0.5, 3), roofM); lip.position.set(0, 9.2, 8); gg.add(lip);
      gg.position.copy(base).y = H[i] - 0.3; gg.lookAt(P[i].x, H[i] - 0.3, P[i].z); gg.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(gg); }
  }
  // Panneaux publicitaires le long des lignes droites, d'un côté puis de l'autre
  { const straight = smooth((i) => (Math.abs(K[i]) < 0.003 ? 1 : 0)), offH = P.map((_, i) => (Math.floor(i / 70) % 2 ? 1 : -1) * (W / 2 + 7.2));
    const ads = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(512, 64, (c, w, h) => { const t = [["#c8102e", "DUEL DE RYTHME"], ["#14161b", "BATS LE VAINQUEUR"], ["#1f4fa3", "ARCADE GP"]];
      t.forEach(([bg, tx], k) => { c.fillStyle = bg; c.fillRect(k * w / 3, 0, w / 3, h); c.fillStyle = "#fff"; c.font = "bold 22px Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(tx, k * w / 3 + w / 6, h / 2 + 1); }); }) });
    wall(offH, 1.1, ads, { y0: 0, rep: 24, filter: (i) => !MON && straight[i] > 0.97 && i % 70 < 45 && notPit(i) && i > 8 && i < N - 14 }); }
  // Murs de pneus à l'extérieur des gros virages, devant le rail
  { const pos = []; for (let i = 0; i < N; i++) { if (MON || Math.abs(K[i]) <= 0.008) continue; const s = -sideOf(i), off = s > 0 ? RO[i] - 1 : LO[i] + 1; if (!clear(i, off)) continue;
      for (let a = 0; a < 2; a++) for (let r = 0; r < 2; r++) { const p = P[i].clone().lerp(P[(i + 1) % N], a / 2).addScaledVector(L[i], off - s * r * 0.7); pos.push([p.x, H[i] + 0.45, p.z]); } }
    const tyres = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.9, 10), new THREE.MeshLambertMaterial({ color: 0x1b1c20 }), Math.max(1, pos.length)), mm = new THREE.Matrix4();
    pos.forEach((p, k) => { mm.makeTranslation(p[0], p[1], p[2]); tyres.setMatrixAt(k, mm); }); tyres.count = pos.length; tyres.castShadow = true; scene.add(tyres); }

  // Lumière précalculée (arcade-lumiere.js) : liste du décor fixe, avant les voitures et les effets
  const LUM_LIST = arcLumSnap(scene);
  if (/[?&]lumexport/.test(location.search)) window.ARC_LUM_DUMP = arcLumExport(THREE, LUM_LIST, { track: P });
  await ld.step(72, "Voitures et trajectoire…");
  const CARM = EXL >= 1 ? await arcCarModel(THREE) : null;
  const player = CARM ? arcCarFromModel(THREE, CARM, 0xd8231f, 0xf4f4f4, false) : arcMergeCar(THREE, arcCar(THREE, 0xd8231f, 0xf4f4f4, false, 1)); scene.add(player);
  const ghost = CARM ? arcCarFromModel(THREE, CARM, new THREE.Color(cfg.ghostColor).getHex(), 0, true) : arcMergeCar(THREE, arcCar(THREE, cfg.ghostColor, cfg.ghostColor, true)); scene.add(ghost);
  // Fantôme d'un joueur (record en ligne ou mon record) : clone du fantôme du vainqueur, autre couleur ; visible pendant la préparation des programmes graphiques
  const AF_COLOR = afColorFor(cfg.ghostColor), ghost2 = afCloneGhost(THREE, ghost, AF_COLOR); root.style.setProperty("--af-c", AF_COLOR); ghost2.visible = true; scene.add(ghost2);

  /* Fantôme : profil de vitesse tiré du tracé, calé sur le vrai meilleur tour ; départ arrêté */
  const START = N - 6, FIN = N + 6;          // la grille est 18 m avant la ligne ; un tour = de la grille à la ligne, +1 tour
  const gV0 = new Float32Array(N), G_ACC = 9;
  // Virages à environ 3,5 g une fois calé sur le vrai temps (avant : plus de 4,5 g en virage et des lignes droites trop lentes, d'où un fantôme imbattable)
  { const A_LAT = 40, A_BRK = 30, VMAX = 92, ds = DS;
    for (let i = 0; i < N; i++) gV0[i] = Math.min(VMAX, Math.sqrt(A_LAT / Math.max(1e-4, Math.abs(K[i]))));
    for (let r = 0; r < 2; r++) { for (let i = 1; i < N * 2; i++) { const a = i % N, b = (i - 1) % N; gV0[a] = Math.min(gV0[a], Math.sqrt(gV0[b] ** 2 + 2 * G_ACC * ds)); }
      for (let i = N * 2; i > 0; i--) { const a = i % N, b = (i + 1) % N; gV0[a] = Math.min(gV0[a], Math.sqrt(gV0[b] ** 2 + 2 * A_BRK * ds)); } } }
  let gT = new Float32Array(FIN + 1), GHOST_TOTAL = 0;
  const lvlLap = (l) => cfg.ghostLap * ARC_LVLS[l][1];
  function buildGhost(lap) {
    let t = 0; for (let i = 0; i < N; i++) t += DS / gV0[i];
    const k = t / lap, gV = gV0.map((v) => v * k);
    let v = 0; gT = new Float32Array(FIN + 1); for (let j = 0; j < FIN; j++) { const v1 = Math.min(gV[(START + j) % N], Math.sqrt(v * v + 2 * G_ACC * k * k * DS)); gT[j + 1] = gT[j] + 2 * DS / (v + v1 || 1); v = v1; }
    GHOST_TOTAL = gT[FIN];
  }
  /* Trajectoire idéale : ligne de courbure minimale dans la largeur de la piste (extérieur, corde, extérieur),
     puis vitesse conseillée : adhérence prudente en virage, moteur du joueur en accélération, freinage à 26 m/s² (marge sur les 34 réels) */
  const RL = new Float32Array(N), RLW = W / 2 - 1.3, vRec = new Float32Array(N), RLC = new Float32Array(N);
  // Vraie trajectoire : si la piste suit l'axe OSM, la ligne est l'écart réel entre le chemin GPS du vainqueur et cet axe (lissé sur ±12 m
  // pour gommer le bruit du GPS). Sinon (pas d'axe OSM), ligne de courbure minimale calculée.
  if (GPS) { const cellG = 15, GG = new Map(); GPS.forEach((p, k) => { const kk = `${Math.floor(p[0] / cellG)},${Math.floor(p[1] / cellG)}`; if (!GG.has(kk)) GG.set(kk, []); GG.get(kk).push(p); });
    const raw2 = new Float32Array(N);
    for (let i = 0; i < N; i++) { let best = Infinity, bp = null; const gx = Math.floor(P[i].x / cellG), gz = Math.floor(P[i].z / cellG);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of GG.get(`${gx + a},${gz + b}`) || []) { const d = (p[0] - P[i].x) ** 2 + (p[1] - P[i].z) ** 2; if (d < best) { best = d; bp = p; } }
      raw2[i] = bp ? (bp[0] - P[i].x) * L[i].x + (bp[1] - P[i].z) * L[i].z : 0; }
    for (let i = 0; i < N; i++) { let s = 0; for (let k = -4; k <= 4; k++) s += raw2[(i + k + N) % N]; RL[i] = Math.max(-RLW, Math.min(RLW, s / 9)); } }
  { for (let it = 0; it < (GPS ? 0 : 420); it++) { const kk = it < 220 ? 6 : 3;
      for (let i = 0; i < N; i++) { const a = (i - kk + N) % N, b = (i + kk) % N;
        const tx = (P[a].x + L[a].x * RL[a] + P[b].x + L[b].x * RL[b]) / 2 - P[i].x, tz = (P[a].z + L[a].z * RL[a] + P[b].z + L[b].z * RL[b]) / 2 - P[i].z;
        RL[i] += (Math.max(-RLW, Math.min(RLW, tx * L[i].x + tz * L[i].z)) - RL[i]) * 0.5; } }
    const rx = (i) => P[i].x + L[i].x * RL[i], rz = (i) => P[i].z + L[i].z * RL[i];
    for (let i = 0; i < N; i++) { const a = (i - 2 + N) % N, b = (i + 2) % N, h1 = Math.atan2(rx(i) - rx(a), rz(i) - rz(a)), h2 = Math.atan2(rx(b) - rx(i), rz(b) - rz(i));
      let d = h2 - h1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; RLC[i] = Math.abs(d) / (4 * DS); }
    for (let pass = 0; pass < 2; pass++) { const c = RLC.slice(); for (let i = 0; i < N; i++) RLC[i] = (c[(i - 1 + N) % N] + c[i] + c[(i + 1) % N]) / 3; }
    for (let i = 0; i < N; i++) vRec[i] = Math.min(90, Math.sqrt(34 / Math.max(1e-4, RLC[i])));
    for (let r = 0; r < 2; r++) {
      for (let i = 1; i < N * 2; i++) { const a = i % N, b = (i - 1) % N, eng = 13 * Math.max(0.05, 1 - (vRec[b] / 93) ** 2); vRec[a] = Math.min(vRec[a], Math.sqrt(vRec[b] ** 2 + 2 * eng * DS)); }
      for (let i = N * 2; i > 0; i--) { const a = i % N, b = (i + 1) % N; vRec[a] = Math.min(vRec[a], Math.sqrt(vRec[b] ** 2 + 2 * 26 * DS)); } } }
  // Panneaux de freinage 3, 2, 1 (150, 100 et 50 m avant l'entrée des virages qui demandent un vrai freinage, chicanes comprises)
  { const board = (n) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(64, 64, (c, w, h) => { c.fillStyle = "#f4f4f4"; c.fillRect(0, 0, w, h); c.strokeStyle = "#14161b"; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = "#14161b"; c.font = "bold 44px Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(n), w / 2, h / 2 + 3); }) });
    const mats = [null, board(1), board(2), board(3)], postM = new THREE.MeshLambertMaterial({ color: 0x30343c }), panelG = new THREE.PlaneGeometry(1.3, 1.3), postG = new THREE.BoxGeometry(0.12, 1.6, 0.12);
    let lastApex = -999, nb = 0;
    for (let i = 0; i < N; i++) {
      const v = vRec[i]; let isMin = v < 75; for (let k = -20; k <= 20 && isMin; k++) if (vRec[(i + k + N) % N] < v) isMin = false;
      if (!isMin || i - lastApex < 25) continue; lastApex = i;
      let t = i; while (vRec[(t - 1 + N) % N] < v * 1.08 && i - t < 80) t--;
      let b = t; while (vRec[(b - 1 + N) % N] > vRec[(b + N) % N] && t - b < 200) b--;
      if ((t - b) * DS < 24 || vRec[(b + N) % N] - v < 10) continue;
      const s = -sideOf(i);
      [3, 2, 1].forEach((n) => { const j = (((t - Math.round((n * 50) / DS)) % N) + N) % N; if ((t - j + N) % N > (t - b) + 25 || !clear(j, s * (W / 2 + 4.5))) return;
        const g = new THREE.Group(), p = P[j].clone().addScaledVector(L[j], s * (W / 2 + 4.5));
        const post = new THREE.Mesh(postG, postM); post.position.y = 0.8; g.add(post);
        const pan = new THREE.Mesh(panelG, mats[n]); pan.position.y = 1.9; g.add(pan);
        g.position.set(p.x, H[j] - 0.1, p.z); g.rotation.y = Math.atan2(T[j].x, T[j].z) + Math.PI; g.traverse((o) => (o.castShadow = !!o.isMesh)); scene.add(g); nb++; }); }
    q("tip").hidden = !nb; }
  // Trace de gomme : l'asphalte est plus sombre là où passent les voitures, c'est-à-dire sur la trajectoire idéale
  strip((i) => RL[i] - 1.1, (i) => RL[i] + 1.1, 0.025, new THREE.MeshLambertMaterial({ color: 0x1c1d21, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), null, 8);
  // Ligne au sol : verte = accélère, jaune = lève le pied, rouge = freine. Elle rougit plus tôt si tu arrives trop vite (freinage nécessaire > 22 m/s²).
  // Affichage comme dans les jeux F1 récents : des flèches posées sur la trajectoire tous les 9 m, seulement sur les ~170 m devant la voiture,
  // qui apparaissent en fondu devant elle et s'estompent au loin. Elles avancent avec la voiture.
  const RLB = new Uint8Array(N), RL_C = [[0.16, 0.85, 0.36], [1.0, 0.78, 0.1], [1.0, 0.15, 0.1]];
  for (let i = 0; i < N; i++) { const dv = (vRec[(i + 1) % N] ** 2 - vRec[i] ** 2) / (2 * DS); RLB[i] = dv < -6 ? 2 : dv < 0.5 && vRec[i] < 86 ? 1 : 0; }
  // Couleurs réelles : télémétrie du meilleur tour du vainqueur (rouge = il freinait, jaune = gaz partiel, vert = pied au plancher).
  // Chaque relevé est placé à sa fraction du tour ; chaque point de piste prend le relevé le plus proche.
  if (Array.isArray(cfg.tel) && cfg.tel.length > 50) {
    const tl = cfg.tel.slice().sort((a, b) => a[0] - b[0]); let k = 0;
    for (let i = 0; i < N; i++) { const f = i / N; while (k < tl.length - 1 && Math.abs(tl[k + 1][0] - f) <= Math.abs(tl[k][0] - f)) k++; const s = tl[k]; RLB[i] = s[2] ? 2 : s[1] < 95 ? 1 : 0; }
    console.info(`${cfg.circuit} : couleurs de la trajectoire tirées de la télémétrie réelle (${tl.length} relevés)`);
  }
  // Graphisme 2.0 : traces de freinage noires sur la trajectoire, dans chaque zone de freinage (plus marquées en approchant du virage),
  // en plusieurs passages un peu décalés comme sur une vraie piste après une course
  { const pos = [], uv = [], al = [];
    const streak = canvasTex(64, 256, (c, w, h) => { c.clearRect(0, 0, w, h); for (let k = 0; k < 26; k++) { const x = 4 + Math.random() * (w - 8), a = 0.25 + Math.random() * 0.6, g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(10,10,12,0)"); g.addColorStop(0.15 + Math.random() * 0.3, `rgba(10,10,12,${a})`); g.addColorStop(0.85, `rgba(10,10,12,${a})`); g.addColorStop(1, "rgba(10,10,12,0)"); c.fillStyle = g; c.fillRect(x, 0, 1 + Math.random() * 3, h); } });
    streak.wrapS = THREE.ClampToEdgeWrapping;
    for (let i = 0; i < N; i++) { if (RLB[i] !== 2 || RLB[(i - 1 + N) % N] === 2) continue;
      let j = i; while (RLB[j % N] === 2 && j - i < 60) j++; const n = j - i; if (n < 4) continue;
      for (let pass = 0; pass < 2; pass++) { const jit = (pass - 0.5) * 0.45 + (Math.random() - 0.5) * 0.2, k0 = Math.floor(n * 0.4);
        for (const side of [-0.8, 0.8]) for (let k = k0; k < n; k++) { const a = (i + k) % N, b = (i + k + 1) % N, fa = Math.min(1, (k - k0 + 0.5) / (n - k0)) * 0.22, fb = Math.min(1, (k - k0 + 1.5) / (n - k0)) * 0.22;
          const la = RL[a] + side + jit, lb = RL[b] + side + jit, w = 0.13, A = (l, ii, d) => [P[ii].x + L[ii].x * (l + d), H[ii] + 0.032, P[ii].z + L[ii].z * (l + d)];
          pos.push(...A(la, a, -w), ...A(la, a, w), ...A(lb, b, w), ...A(la, a, -w), ...A(lb, b, w), ...A(lb, b, -w));
          const v0 = k / n, v1 = (k + 1) / n; uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1); al.push(fa, fa, fb, fa, fb, fb); } } }
    if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aA", new THREE.Float32BufferAttribute(al, 1));
      const m = new THREE.ShaderMaterial({ uniforms: { map: { value: streak } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        vertexShader: "attribute float aA; varying float vA; varying vec2 vU; void main(){ vA = aA; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform sampler2D map; varying float vA; varying vec2 vU; void main(){ vec4 t = texture2D(map, vU); gl_FragColor = vec4(t.rgb, t.a * vA); }" });
      const sm = new THREE.Mesh(g, m); sm.renderOrder = 1; scene.add(sm); } }
  const CH = 3, M = Math.floor(N / CH), rlPos = new Float32Array(M * 18), rlCol = new Float32Array(M * 24), rlIdx = [], rlG = new THREE.BufferGeometry();
  // Une flèche « ^ » longue : 2,2 m de large, 4,4 m dans le sens de la marche, bras de 1,6 m. Vue en rasant depuis la caméra,
  // une flèche courte s'écrasait à quelques pixels ; la hauteur de chaque sommet suit le relief de la piste.
  const SHAPE = [[-1.1, -1.6], [-1.1, -3.2], [0, 1.2], [0, -0.4], [1.1, -1.6], [1.1, -3.2]];
  for (let c = 0; c < M; c++) { const i = c * CH, cx = P[i].x + L[i].x * RL[i], cz = P[i].z + L[i].z * RL[i];
    SHAPE.forEach(([x, z], v) => rlPos.set([cx + L[i].x * x + T[i].x * z, hS(S[i] + z) + 0.05, cz + L[i].z * x + T[i].z * z], c * 18 + v * 3));
    const o = c * 6; rlIdx.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 5, o + 2, o + 5, o + 4); }
  rlG.setAttribute("position", new THREE.BufferAttribute(rlPos, 3)); rlG.setAttribute("aC", new THREE.BufferAttribute(rlCol, 4)); rlG.setIndex(rlIdx); rlG.attributes.aC.setUsage(THREE.DynamicDrawUsage);
  const rlMesh = new THREE.Mesh(rlG, new THREE.ShaderMaterial({ vertexShader: "attribute vec4 aC; varying vec4 vC; void main(){ vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec4 vC; void main(){ if (vC.a < 0.01) discard; gl_FragColor = vC; }", transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  rlMesh.frustumCulled = false; rlMesh.renderOrder = 1; scene.add(rlMesh);
  const rlSet = (c, kind, a) => { const col = RL_C[kind]; for (let v = 0; v < 6; v++) rlCol.set([col[0], col[1], col[2], a], c * 24 + v * 4); };
  let rlLit = [];
  function rlPaintAll() { rlCol.fill(0); rlLit = []; rlG.attributes.aC.needsUpdate = true; rlMesh.visible = set.line !== 0; }
  // Guidage adouci (choix validé) : 7 flèches au plus, de 15 à 80 m devant ; elles partent d'un écart LISSÉ dans le temps (pas de saut d'une image
  // à l'autre) et rejoignent la vraie ligne ; une couleur fixe par zone (télémétrie), sans clignotement ; fondu de sortie si la voiture quitte la
  // piste, s'écarte de plus de 7 m de la ligne, recule ou est accidentée.
  let rlOff = null, rlShow = 1, rlLast = performance.now();
  function rlUpdate() {
    const now = performance.now(), dt = Math.min(0.1, (now - rlLast) / 1000); rlLast = now;
    rlLit.forEach((c) => rlSet(c, 0, 0)); rlLit = [];
    const ci = car.i, off = (car.x - P[ci].x) * L[ci].x + (car.z - P[ci].z) * L[ci].z;
    rlOff = rlOff == null ? off : rlOff + (off - rlOff) * Math.min(1, dt * 2.5);
    const ok = Math.abs(off) < W / 2 + 0.5 && Math.abs(off - RL[ci]) < 7 && car.v > -0.3 && !(crash > 0);
    rlShow += ((ok ? 1 : 0) - rlShow) * Math.min(1, dt * (ok ? 2 : 5)); if (rlShow < 0.02) { rlG.attributes.aC.needsUpdate = true; return; }
    // Distance à la voiture mesurée en continu (et plus par crans de 3 m) : sinon, dans les virages, chaque cran décalait les flèches d'un coup (effet accordéon)
    const along = ((car.x - P[ci].x) * T[ci].x + (car.z - P[ci].z) * T[ci].z) / DS;
    const latAt = (k, dd) => { const w = Math.min(1, Math.max(0, (dd - 5) / 14)), ww = w * w * (3 - 2 * w); return rlOff * (1 - ww) + RL[(k + N) % N] * ww; };
    for (let d = 5; d <= 27; d++) { const i = (ci + d) % N; if (i % CH) continue; const c = i / CH; if (c >= M) continue;
      const kind = RLB[i]; if (set.line === 1 && kind !== 2) continue;
      const dd = d - along, a = rlShow * (kind === 2 ? 0.8 : kind === 1 ? 0.7 : 0.6) * Math.max(0, Math.min(1, (dd - 4) / 3)) * Math.max(0, Math.min(1, (27 - dd) / 6));
      if (a < 0.01) continue;
      const lat = latAt(i, dd), px = P[i].x + L[i].x * lat, pz = P[i].z + L[i].z * lat;
      // Chaque flèche suit la direction de la courbe qu'elle dessine (pente latérale), au lieu de rester dans l'axe de la piste
      const slope = (latAt(i + 1, dd + 1) - latAt(i - 1, dd - 1)) / (2 * DS), fl = Math.hypot(1, slope);
      const fx = (T[i].x + L[i].x * slope) / fl, fz = (T[i].z + L[i].z * slope) / fl, sx = (L[i].x - T[i].x * slope) / fl, sz = (L[i].z - T[i].z * slope) / fl;
      SHAPE.forEach(([x, z], v) => rlPos.set([px + sx * x + fx * z, hS(S[i] + z) + 0.05, pz + sz * x + fz * z], c * 18 + v * 3));
      rlSet(c, kind, a); rlLit.push(c); }
    rlG.attributes.aC.needsUpdate = true; rlG.attributes.position.needsUpdate = true;
  }
  // Position continue du fantôme à l'instant t (distance interpolée, pas de saut d'un point à l'autre)
  const ghostAt = (t) => { let lo = 0, hi = FIN; while (lo < hi) { const m = (lo + hi) >> 1; if (gT[m] < t) lo = m + 1; else hi = m; } const i = Math.max(0, Math.min(FIN - 1, lo - 1)), f = Math.max(0, Math.min(1, (t - gT[i]) / ((gT[i + 1] - gT[i]) || 1))); return (i + f) * LEN / N; };

  // Lumière douce précalculée sur le sol : plus sombre sous les arbres (sous-bois) et au pied des bâtiments, une seule fois au chargement
  if (TERR && (AO_PTS.length || PARK_TINT.length)) { const g = TERR.geometry, pa = g.attributes.position, col = new Float32Array(pa.count * 3), col2 = new Float32Array(pa.count * 3), cs = 30, GA = new Map();
    AO_PTS.forEach((q) => { const k = `${Math.floor(q[0] / cs)},${Math.floor(q[1] / cs)}`; if (!GA.has(k)) GA.set(k, []); GA.get(k).push(q); });
    for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), z = pa.getZ(k), gx = Math.floor(x / cs), gz = Math.floor(z / cs); let occ = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [qx, qz, r, st] of GA.get(`${gx + a},${gz + b}`) || []) { const d = Math.hypot(qx - x, qz - z); if (d < r * 2) occ += st * (1 - d / (r * 2)) ** 1.5; }
      let pr = 0.96, pg = 1, pb = 0.92;
      for (const [pp, x0, x1, z0, z1] of PARK_TINT) { if (x < x0 || x > x1 || z < z0 || z > z1) continue; let ins = false;
        for (let a = 0, b = pp.length - 1; a < pp.length; b = a++) { const [xa, za] = pp[a], [xb, zb] = pp[b]; if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) ins = !ins; }
        if (ins) { pr = 0.84; pg = 0.98; pb = 0.78; break; } }
      const f = Math.max(0.5, 1 - occ * 0.5); col[k * 3] = f * pr; col[k * 3 + 1] = f * pg; col[k * 3 + 2] = f * pb; col2[k * 3] = pr; col2[k * 3 + 1] = pg; col2[k * 3 + 2] = pb; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); TERR.material.vertexColors = true; TERR.userData.colLum = new THREE.BufferAttribute(col2, 3); }
  await ld.step(84, "Lumière et matières…");
  /* Réalisme : matières physiques, ciel calculé, météo du vrai GP, effets (Ultra sur ordinateur) */
  const WET = !!cfg.wet, ULTRA = GFX === "ultra" && EXL >= 2, lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = WET ? .56 : .5;
  { // Toutes les matières simples deviennent physiques ; couleurs converties en linéaire, sinon tout paraît pastel
    const conv = new Map(), keep = new Set();
    player.traverse((o) => o.isMesh && keep.add(o)); ghost.traverse((o) => o.isMesh && keep.add(o)); ghost2.traverse((o) => o.isMesh && keep.add(o));
    const special = new Map([[armco, { metalness: .55, roughness: .42 }], [fence, { metalness: .6, roughness: .4 }], [kerbMat, { roughness: WET ? .25 : .55 }]]);
    const toStd = (m) => { if (!m || !(m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return m; if (conv.has(m)) return conv.get(m);
      const n = new THREE.MeshStandardMaterial({ map: m.map, color: m.map ? m.color.clone() : lin(m.color), transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, flatShading: m.flatShading, vertexColors: m.vertexColors, fog: m.fog, emissive: lin(m.emissive || 0), roughness: .9, metalness: 0, depthWrite: m.depthWrite, envMapIntensity: .3, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
      Object.assign(n, special.get(m) || {}); if (WET && !m.map && m.color.getHex() === 0x5d6168) n.roughness = .3; conv.set(m, n); m.dispose(); return n; };
    // Mode léger : on garde les matières simples, seules leurs couleurs passent en linéaire (même teinte à l'écran, bien moins de calcul par pixel)
    const toLin = (m) => { if (!m || conv.has(m)) return conv.get(m) || m;
      // matières déjà physiques du décor (façades, arbres…) : remplacées par des simples, mêmes couleurs (déjà linéaires) et mêmes images
      if (m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.onBeforeCompile.toString().includes("uTime")) { const n = new THREE.MeshLambertMaterial({ map: m.map, color: m.color.clone(), emissive: m.emissive.clone(), vertexColors: m.vertexColors,
          transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, fog: m.fog, depthWrite: m.depthWrite, flatShading: m.flatShading, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
        conv.set(m, n); return n; }
      if (!(m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return m; conv.set(m, m); if (!m.map) m.color.convertSRGBToLinear(); if (m.emissive) m.emissive.convertSRGBToLinear(); return m; };
    scene.traverse((o) => { if (!o.isMesh || keep.has(o)) return; const f = LIGHT ? toLin : toStd; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
    // Asphalte : grain en relief, trace de gomme plus lisse ; sous la pluie, sombre et brillant
    const a2 = canvasTex(512, 512, (c, w, h) => { noise(c, w, h, "#3d4046", .32, 50000); const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(.3, "rgba(0,0,0,0)"); g.addColorStop(.42, "rgba(10,10,12,.35)"); g.addColorStop(.55, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    const bump = canvasTex(256, 256, (c, w, h) => noise(c, w, h, "#808080", .9, 30000)); bump.colorSpace = THREE.NoColorSpace;
    const rough = canvasTex(64, 64, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, "#e6e6e6"); g.addColorStop(.42, "#8a8a8a"); g.addColorStop(.55, "#e6e6e6"); g.addColorStop(1, "#e6e6e6"); c.fillStyle = g; c.fillRect(0, 0, w, h); }); rough.colorSpace = THREE.NoColorSpace;
    asphaltMat.material = LIGHT ? new THREE.MeshLambertMaterial({ map: a2, color: WET ? new THREE.Color(.42, .44, .47) : new THREE.Color(1, 1, 1), side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: a2, bumpMap: bump, bumpScale: WET ? .01 : .03, roughnessMap: WET ? null : rough, roughness: WET ? .24 : 1, color: WET ? new THREE.Color(.42, .44, .47) : new THREE.Color(1, 1, 1), envMapIntensity: WET ? .38 : .3, side: THREE.DoubleSide });
    a2.repeat.set(1, 1); bump.repeat.set(2, 2);
    // La voiture du joueur : carrosserie vernie, carbone tissé, pneus mats, jantes métal
    const carbon = canvasTex(64, 64, (c, w, h) => { c.fillStyle = "#16181c"; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const g = c.createLinearGradient(x, y, x + 8, y + 8), o = ((x + y) / 8) % 2; g.addColorStop(0, o ? "#2b2f36" : "#121418"); g.addColorStop(1, o ? "#121418" : "#2b2f36"); c.fillStyle = g; c.fillRect(x, y, 8, 8); } }, [6, 6]);
    const R = { 0xd8231f: { roughness: .4, clearcoat: 1, clearcoatRoughness: .06 }, 0xf4f4f4: { roughness: .4, clearcoat: .8, clearcoatRoughness: .1 }, 0x17191e: { map: carbon, roughness: .45, metalness: .2, clearcoat: .5, clearcoatRoughness: .2, envMapIntensity: .3 }, 0x0c0d10: { roughness: .6, envMapIntensity: .25 }, 0x1a1b1e: { roughness: .92, envMapIntensity: .12 }, 0x3a3d44: { metalness: .9, roughness: .28 }, 0xf2c200: { roughness: .7 }, 0x0e1320: { metalness: .9, roughness: .06 } };
    const pc = new Map();
    player.traverse((o) => { if (!o.isMesh || !o.material.isMeshPhongMaterial) return; const m = o.material, hex = m.color.getHex();
      if (!pc.has(m)) pc.set(m, new THREE.MeshPhysicalMaterial({ color: R[hex]?.map ? new THREE.Color(1, 1, 1) : lin(m.color), envMapIntensity: .45, vertexColors: !!m.vertexColors, ...(R[hex] || { roughness: .6 }) })); o.material = pc.get(m); o.receiveShadow = true; });
    player.userData.paint = [...pc.values()];
  }
  // Nom et numéro sur la voiture (aucune marque réelle), ombre de contact sous la voiture
  { const txt = (s, w, h, fs, col) => { const t = canvasTex(w, h, (c) => { c.clearRect(0, 0, w, h); c.fillStyle = col; c.font = `800 ${fs}px "Arial Narrow", Arial, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, w / 2, h / 2 + 2); }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
    const dm = (t) => new THREE.MeshPhysicalMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: .35, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide });
    const name = dm(txt("DUEL DE RYTHME", 512, 64, 50, "#ffffff")), num = dm(txt("1", 128, 128, 110, "#14161a")), band = new THREE.MeshPhysicalMaterial({ color: lin(0x14161a), roughness: .3, clearcoat: 1 });
    [-1, 1].forEach((s) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .13), band); b.position.set(s * (CARM ? .688 : .728), .33, -.35); b.rotation.y = s * Math.PI / 2; player.add(b);
      const t = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .15), name); t.position.set(s * (CARM ? .692 : .732), .33, -.35); t.rotation.y = s * Math.PI / 2; player.add(t);
      const n = new THREE.Mesh(new THREE.PlaneGeometry(.3, .3), num); n.position.set(s * .015, .68, -1.72); n.rotation.y = s * Math.PI / 2; player.add(n); });
    const sh = canvasTex(64, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); g.addColorStop(0, "rgba(0,0,0,.78)"); g.addColorStop(.55, "rgba(0,0,0,.55)"); g.addColorStop(.82, "rgba(0,0,0,.16)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.save(); c.translate(0, 0); c.scale(1, h / w); c.fillStyle = g; c.fillRect(0, 0, w, w); c.restore(); }); sh.wrapS = sh.wrapT = THREE.ClampToEdgeWrapping;
    const cs = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 5.4), new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false })); cs.rotation.x = -Math.PI / 2; cs.position.set(0, .04, -.1); cs.renderOrder = 2; player.add(cs); player.userData.cs = cs; }
  // Ciel calculé (atmosphère) : il sert aussi de reflet à toutes les matières ; couvert et gris s'il a plu pendant le GP
  // Lumière : soleil franc qui domine (ombres nettes et contrastées), lumière d'ambiance et reflets du ciel en retrait
  // Après-midi clair (choix validé) : soleil à environ 40° de hauteur, venant de côté
  const LUM = { sun: [-0.62, 0.64, 0.45], col: 0xfff2e0, I: 3.5, hemi: .28, hcol: 0xbcd2ff, env: .42, exp: .58, turb: 2.4, ray: 1, mie: .004, fog: 0xb9cbe0 };
  const SUN = new THREE.Vector3(...LUM.sun).normalize();
  // Sensation de vitesse, dosage discret (choix validé) : flou léger sur les bords, champ de vision +6° au plus, caméra inclinée de 1,4° au plus
  const SPD = { blur: 0.45, fov: 5, roll: 0.025, shake: 0.05 };
  sun.intensity = WET ? 1.05 : LUM.I; sun.color.copy(lin(WET ? 0xdfe5ec : LUM.col)); hemi.intensity = (WET ? .9 : LUM.hemi) + (LIGHT ? (window.ARC_HEMI ?? 3) : 0);   // mode léger : la lumière du ciel (reflets) n'éclaire pas les matières simples, on la remplace par plus de lumière d'ambiance hemi.color.copy(lin(WET ? 0xb8c0ca : LUM.hcol));
  if (!WET) renderer.toneMappingExposure = LUM.exp;
  scene.fog = new THREE.Fog(lin(WET ? 0x8e979f : LUM.fog), WET ? 220 : 700, WET ? 2400 : 5200); camera.far = 7000; camera.updateProjectionMatrix();
  if (EXL >= 1 && THREE.Sky) {
    const mk = (sc) => { const s = new THREE.Sky(); s.scale.setScalar(sc); const u = s.material.uniforms; u.turbidity.value = WET ? 14 : LUM.turb; u.rayleigh.value = WET ? 3.8 : LUM.ray; u.mieCoefficient.value = WET ? .02 : LUM.mie; u.mieDirectionalG.value = WET ? .6 : .8; u.sunPosition.value.copy(SUN).multiplyScalar(WET ? .25 : 1); return s; };
    skyOld.visible = false; scene.add(mk(6000));
    const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(mk(50)); scene.environment = pm.fromScene(es).texture; pm.dispose();
  } else skyOld.material.toneMapped = false;
  if (WET) cloudsGrp.children.forEach((c) => c.material.color.setHex(0x9aa1a9));
  // Pluie : traits qui tombent autour de la caméra
  let rain = null;
  if (WET) { const n = touch ? 700 : 1600, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), drop = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { drop[i * 3] = (Math.random() - .5) * 50; drop[i * 3 + 1] = Math.random() * 24; drop[i * 3 + 2] = (Math.random() - .5) * 50; }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: lin(0xc4ccd6), transparent: true, opacity: .35, fog: false })); rain.frustumCulled = false; rain.userData.drop = drop; scene.add(rain); }
  // Ultra : reflets d'un vrai panorama HDR sur la voiture, ombrage d'ambiance, herbe en brins, reflet du soleil
  let grassF = null, envReady = null;
  if (ULTRA) {
    sun.shadow.mapSize.set(2048, 2048);
    // Ciel réel du circuit (panorama HDR CC0, assets/hdri) : il éclaire toute la scène (lumière d'ambiance) et se reflète sur la voiture.
    // Sans panorama propre au circuit, ancien reflet « parc » sur la voiture seulement.
    const useEnv = (tex, all) => { const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(tex).texture; pm.dispose(); tex.dispose();
      if (all) { scene.environment = env; if ("environmentIntensity" in scene) scene.environmentIntensity = WET ? 0.5 : LUM.env; }
      player.userData.paint.forEach((m) => { m.envMap = env; m.envMapIntensity *= 1.6; m.needsUpdate = true; }); };
    try {
      // Panorama attendu pendant le chargement (8 s au plus) : l'appliquer en pleine course recompilait toutes les matières (image figée)
      envReady = new Promise((ok) => { if (THREE.RGBELoader && ["monza", "spa", "monaco"].includes(CID)) new THREE.RGBELoader().load(`assets/hdri/${CID}.hdr`, (t) => { useEnv(t, true); ok(); }, undefined, ok);
        else new THREE.EXRLoader().load(cfg.hdri || "assets/park.exr", (t) => { useEnv(t, false); ok(); }, undefined, ok); });
    } catch {}
    if (!WET && THREE.Lensflare) { const fl = (r, a) => { const t = canvasTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, `rgba(255,244,220,${a})`); g.addColorStop(r, `rgba(255,214,160,${a * .35})`); g.addColorStop(1, "rgba(255,200,140,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
      const lf = new THREE.Lensflare(); lf.addElement(new THREE.LensflareElement(fl(.2, 1), 380, 0)); [[.4, .22, 60, .5], [.5, .16, 90, .7], [.3, .12, 140, 1]].forEach(([r, a, s, d]) => lf.addElement(new THREE.LensflareElement(fl(r, a), s, d))); lf.userData.sun = true; scene.add(lf); lf.position.copy(SUN).multiplyScalar(4500); }
    // Herbe : tronçons de 60 m autour de la voiture, remplis de nouveau quand elle avance
    const CH = 20, nCh = Math.ceil(N / CH), PER = 2400, SHOW = 7;
    const bg = new THREE.PlaneGeometry(.05, .38, 1, 3); bg.translate(0, .19, 0); { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - p.getY(i) / .42)); }
    const gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, side: THREE.DoubleSide }), gTime = { value: 0 };
    gm.onBeforeCompile = (s) => { s.uniforms.uTime = gTime; s.vertexShader = "uniform float uTime;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n float hh = position.y; vec4 ip = instanceMatrix[3]; transformed.x += sin(uTime * .8 + ip.x * .35 + ip.z * .25) * .16 * hh * hh; transformed.z += cos(uTime * .6 + ip.z * .3) * .07 * hh * hh;"); };
    const im = new THREE.InstancedMesh(bg, gm, PER * SHOW); im.name = "arc-grass"; im.frustumCulled = false; im.receiveShadow = true; scene.add(im);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cl = new THREE.Color(), v = new THREE.Vector3(), sc = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const fill = (slot, ch) => { let s = ch * 9973 + 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let j = 0; j < PER; j++) { const k = slot * PER + j, i = (ch * CH + Math.floor(r() * CH)) % N, side = j % 2 ? 1 : -1, off = side * (W / 2 + 3.6 + r() * 5.2);
        const bad = MON || (Math.abs(K[i]) > .008 && side === -sideOf(i)) || (side > 0 && inPit.has(i)) || !clear(i, off);
        if (bad) { im.setMatrixAt(k, zero); continue; }
        v.copy(P[i]).addScaledVector(L[i], off).addScaledVector(T[i], (r() - .5) * 3); v.y = H[i] - .25; const hk = .6 + r() * .9;
        e.set((r() - .5) * .5, r() * Math.PI, (r() - .5) * .5); q.setFromEuler(e); sc.set(1, hk, 1); m4.compose(v, q, sc); im.setMatrixAt(k, m4);
        cl.setHSL(.24 + r() * .06, .5 + r() * .2, .2 + r() * .14); im.setColorAt(k, cl); } };
    let cur = -1;
    grassF = { t: gTime, update(i) { const c = Math.floor(i / CH); if (c === cur) return; cur = c; for (let k = -3; k <= 3; k++) fill(k + 3, (c + k + nCh) % nCh); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } };
    grassF.update(START);
  }
  // Post-traitement sur ordinateur : (ombrage d'ambiance en Ultra), halo lumineux, puis conversion pour l'écran
  let composer = null, blurPass = null, aoPass = null, bloomPass = null, fxOff = false;
  if (EXL >= 1 && !touch && !LIGHT && renderer.capabilities.isWebGL2 !== false && THREE.EffectComposer) {
    const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
    composer = new THREE.EffectComposer(renderer, rt);
    // Image de base, puis (Ultra) ombrage d'ambiance GTAO, successeur du SSAO : l'ancien module SSAO donnait une image toute noire avec Three.js récent
    composer.addPass(new THREE.RenderPass(scene, camera));
    if (ULTRA && THREE.GTAOPass) { const ao = new THREE.GTAOPass(scene, camera, 16, 16); ao.updateGtaoMaterial?.({ radius: 2, distanceExponent: 1, thickness: 1, scale: 1 }); ao.blendIntensity = 0.8; composer.addPass(ao); aoPass = ao;
      // L'ombrage d'ambiance prenait les surfaces transparentes (ombre douce sous la voiture, traces, fumée, pluie, fantôme) pour de vraies
      // surfaces : il effaçait le relief du sol dessous, d'où un rectangle clair sous la voiture sur l'herbe et le gravier. On les cache pendant son calcul.
      const rk = typeof ao._renderOverride === "function" ? "_renderOverride" : "renderOverride";   // renommée dans les versions récentes
      if (typeof ao[rk] === "function") { const ro = ao[rk].bind(ao);
        ao[rk] = (r, mat, ...rest) => { if (mat !== ao.normalMaterial) return ro(r, mat, ...rest);
          const list = [player.userData.cs, ghost, ghost2, rain, rlMesh, cloudsGrp, ...(fx ? fx.meshes : [])].filter(Boolean), vis = list.map((o) => o.visible);
          list.forEach((o) => (o.visible = false)); ro(r, mat, ...rest); list.forEach((o, k) => (o.visible = vis[k])); }; } }
    bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(16, 16), .18, .4, .93); composer.addPass(bloomPass);
    // Flou de vitesse : l'image est étirée vers l'extérieur depuis le point de fuite, seulement sur les bords (le centre reste net)
    blurPass = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, uAmt: { value: 0 } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D tDiffuse; uniform float uAmt; varying vec2 vUv; void main(){ vec2 d = vUv - vec2(.5, .56); float k = uAmt * smoothstep(.16, .75, length(d)) * .1; vec4 a = vec4(0.); for (int i = 0; i < 8; i++) a += texture2D(tDiffuse, vUv - d * k * float(i) / 7.); gl_FragColor = a / 8.; }" });
    blurPass.enabled = false; composer.addPass(blurPass);
    // Passe finale : dans les versions récentes, tone mapping (ACES) et conversion pour l'écran se font ici, une seule fois
    if (THREE.OutputPass) composer.addPass(new THREE.OutputPass());
    else composer.addPass(new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = vec4(pow(texture2D(tDiffuse, vUv).rgb * 1.05, vec3(1.0 / 2.2)), 1.0); }" }));
  }
  // Effets « Ultra » (arcade-ultra.js) : reflets, flou de caméra, rayons de soleil, étalonnage et profondeur de champ, sur un PC à carte graphique « high »
  let ux = null;
  if (composer && ULTRA && aoPass && GPU.tier === "high" && typeof arcUltra === "function") {
    try { ux = arcUltra({ THREE, renderer, scene, camera, composer, ao: aoPass, wet: WET, sun: SUN, get lum() { return !!LUMX; }, player, road: [asphaltMat], runoff: WET ? [scene.children.find((o) => o.userData && o.userData.runoff)].filter(Boolean) : [],
      inTunnel: () => !!(tunSet && tunSet.has(car.i)), get state() { return state; }, get car() { return car; }, get view() { return view; }, get crashed() { return crash > 0; } }); } catch (e) { console.warn("Ultra :", e); ux = null; } }
  // Effets coupés (réglage automatique) : image dessinée directement, sans passer par les images intermédiaires (même tone mapping et mêmes couleurs)
  const draw = () => { if (composer && !fxOff) { if (ux) ux.pre(); composer.render(); } else renderer.render(scene, camera); };
  /* Textures photo (Poly Haven, CC0, assets/tex, 0,9 Mo en tout) : chargées après le démarrage, elles remplacent les textures dessinées en code
     dès qu'elles arrivent (asphalte de circuit avec relief, herbe, gravier, béton des dégagements et du sol de ville). En cas d'échec, on garde les anciennes. */
  let phReady = null, phRes = null, phApply = null, phDone = false, monTexApply = null;
  { const loader = new THREE.TextureLoader(), aniso = renderer.capabilities.getMaxAnisotropy ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    const load = (f, srgb, rx, ry) => new Promise((ok) => loader.load(`assets/tex/${f}.jpg`, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; ok(t); }, undefined, () => ok(null)));
    // Remplace la texture « ancienne » partout où elle sert (matières déjà converties en physiques comprises)
    const swap = (old, tex, extra = {}) => { if (!tex) return; scene.traverse((o) => { if (!o.isMesh) return; [].concat(o.material).forEach((m) => { if (m && m.map === old) { m.map = tex; Object.assign(m, extra); m.needsUpdate = true; } }); }); };
    // Graphisme 2.0 : herbe et gravier Poly Haven avec relief (normale) et rugosité, et sol qui ne se répète plus (arcMacro)
    const GS = 4.5, gRep = [grass.repeat.x * GS, grass.repeat.y * GS];
    phReady = Promise.all([load("asphalt_track_diff", true, 3, 2), load("asphalt_track_nor_gl", false, 3, 2), load("ph_grass_ground_diff", true, ...gRep), load("ph_gravel_ground_01_diff", true, 4, 1.5), load("concrete_floor_02_diff", true, 2, 1), load("concrete_floor_02_diff", true, pavement.repeat.x * 3, pavement.repeat.y * 3),
      LIGHT ? null : load("ph_grass_ground_nor_gl", false, ...gRep), LIGHT ? null : load("ph_gravel_ground_01_nor_gl", false, 4, 1.5), LIGHT ? null : load("ph_gravel_ground_01_rough", false, 4, 1.5),
      load("ph_asphalt_diff", true, 3, 2), LIGHT ? null : load("ph_asphalt_nor_gl", false, 3, 2), LIGHT ? null : load("ph_asphalt_arm", false, 3, 2)])
      .then((R) => { phRes = R; });
    // Monaco : dalles, tuiles, enduit et béton du tunnel (arcade-lumiere.js), attendus avec les autres textures
    const monTex = MON && OSM ? arcMonacoTex(THREE, scene, { light: LIGHT, aniso }) : null; if (monTex) phReady = Promise.all([phReady, monTex.then((f) => { monTexApply = f; })]);
    // Appliquées pendant l'écran de chargement (ou plus tard, mais jamais en pleine course : changer une texture recompile des programmes graphiques, d'où une image figée de plusieurs secondes sur un PC modeste)
    phApply = ([asp, aspN, gr, gv, conc, pav, grN, gvN, gvR, pa, paN, paA]) => {
        if (LIGHT) { swap(asphalt, asp); if (pa) { const am = asphaltMat.material; am.map = pa; am.color.setScalar(WET ? 1.5 : 2.7); am.needsUpdate = true; }   // mode léger : seulement les photos, sans relief
          swap(grass, gr, { color: lin(0xb8d98f) }); swap(gravel, gv, { color: lin(0xf2e6cf) }); return; }
        swap(asphalt, asp, aspN ? { normalMap: aspN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: WET ? 0.35 : 0.85 } : {});
        // Asphalte 2.0 : vrai asphalte de circuit (Poly Haven, 2k réduit à 1k) avec relief, rugosité et ombrage des creux, sans répétition visible
        if (pa) { const am = asphaltMat.material; am.map = pa; am.color.setScalar(WET ? 1.5 : 2.7); am.bumpMap = null;   // texture très sombre (albédo réel d'un asphalte de piste) : éclaircie pour notre exposition
          if (paN) { am.normalMap = paN; am.normalScale = new THREE.Vector2(WET ? 0.4 : 0.9, WET ? 0.4 : 0.9); }
          if (paA && !WET) { am.roughnessMap = paA; am.roughness = 1; am.aoMap = paA; am.aoMapIntensity = 0.8; }
          arcMacro(THREE, am, { amp: 0.1, mix2: 0.35, scale: 2 }); am.needsUpdate = true; }
        swap(grass, gr, { color: lin(0xb8d98f), ...(grN ? { normalMap: grN, normalScale: new THREE.Vector2(0.8, 0.8) } : {}) }); swap(gravel, gv, { color: lin(0xf2e6cf), ...(gvN ? { normalMap: gvN, roughnessMap: gvR, roughness: 1 } : {}) }); swap(pavement, pav);
        scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh) return; const m = o.material; if (m && !Array.isArray(m) && (m.map === gr || m.map === gv || m.map === pav || o.userData.runoff)) arcMacro(THREE, m, { amp: m.map === gr ? 0.22 : 0.14 }); });
        if (conc) scene.traverse((o) => { if (o.isMesh && o.userData.runoff && o.material && !o.material.map) { o.material.map = conc; o.material.needsUpdate = true; } });
      }; }
  { const ph0 = phApply; phApply = (R) => { ph0(R); if (monTexApply) monTexApply(); }; }
  const fx = arcFx(THREE, scene, touch);
  // La « plaque » sombre qui suivait la voiture était son ombre portée par le soleil : la voiture ne projette plus d'ombre,
  // seule l'ombre de contact douce (dessous) la pose sur la piste. La zone d'ombre du décor est agrandie et décalée vers l'avant.
  // La voiture projette de nouveau son ombre (sauf le fond plat, qui faisait une plaque) ; l'ombre de contact douce reste, plus légère.
  // Zone d'ombre portée à 300 m sur ordinateur (180 m sur téléphone) au lieu de 140 m : les ombres du décor ne surgissent plus devant la voiture.
  if (player.userData.cs) player.userData.cs.material.opacity = 0.55;
  // Lumière précalculée dans Blender (arcade-lumiere.js) : ombres et ombrage d'ambiance du décor lus dans deux images, attendues 8 s au plus.
  // Le décor ne projette plus d'ombre en direct : seule la voiture le fait encore, sur une petite zone (bien moins de calcul à chaque image).
  let LUMX = null;
  { const D = await Promise.race([LUMP, new Promise((r) => setTimeout(() => r(null), 8000))]);
    if (D) { try { LUMX = arcLumApply(THREE, LUM_LIST, D, { track: P }); } catch (e) { console.warn("Lumière précalculée :", e); LUMX = null; } }
    if (LUMX) { LUMX.car(player); LUMX.car(ghost); if (TERR && TERR.userData.colLum) TERR.geometry.setAttribute("color", TERR.userData.colLum); } }
  const SH_HALF = LUMX ? 16 : touch ? 90 : LIGHT ? 100 : 150, SH_AHEAD = LUMX ? 2 : SH_HALF * 0.55;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 900; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -SH_HALF, right: SH_HALF, top: SH_HALF, bottom: -SH_HALF }); sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(...(LUMX ? (touch || LIGHT ? [1024, 1024] : [2048, 2048]) : touch ? [2048, 2048] : ULTRA ? [4096, 4096] : LIGHT ? [1024, 1024] : [2048, 2048]));
  // Mode léger : les arbres ne projettent plus d'ombre (des milliers de feuillages redessinés une 2e fois pour la carte d'ombre)
  if (LIGHT) scene.traverse((o) => { if (o.isInstancedMesh && o.name !== "arc-tyres") o.castShadow = false; });
  // Boîte de vitesses simulée : 8 rapports, régime de 5 200 à 12 000 tr/min en 8e, passages automatiques (montée à 12 600, descente au freinage) ; elle pilote aussi le son (arcson.js)
  const GR = [0.29, 0.40, 0.50, 0.59, 0.68, 0.77, 0.87, 1.0], RPM_MAX = 12000, RPM_IDLE = 5200;
  const gb = { g: 1, rpm: RPM_IDLE, cool: 0, shift: 0 };
  function gbUpdate(dt, thr, brk = 0) {
    const v = Math.abs(car.v); gb.cool -= dt;
    if (state !== "race" && state !== "pause") { gb.g = 1; const tg = state === "lights" && thr > 0 ? 11000 : RPM_IDLE; gb.rpm += (tg - gb.rpm) * Math.min(1, dt * (tg > gb.rpm ? 7 : 3)); return; }
    if (car.v < -0.3) { gb.g = 0; gb.rpm = RPM_IDLE + (v / 8) * 4500; return; }
    const at = (g) => (RPM_MAX * v) / (93 * GR[g - 1]);
    if (gb.cool <= 0) {
      if (gb.g < 8 && at(gb.g) > 12600) { gb.g++; gb.shift = 1; gb.cool = 0.12; }
      // Au freinage, la boîte descend plus tôt (moteur gardé haut dans les tours, un coup de gaz par rapport, au plus un toutes les 0,2 s)
      else if (gb.g > 1 && at(gb.g - 1) < (brk > 0.3 ? 11500 : 10500)) { gb.g--; gb.shift = -1; gb.cool = brk > 0.3 ? 0.2 : 0.12; }
    }
    const tg = Math.max(RPM_IDLE + thr * 1200, Math.min(13000, at(gb.g)));
    gb.rpm = gb.shift ? tg : gb.rpm + (tg - gb.rpm) * Math.min(1, dt * 22);
  }

  /* Mini-carte */
  const map = root.querySelector(".a-map"), mctx = map.getContext("2d"), bb = new THREE.Box3().setFromPoints(P);
  const msc = Math.min((map.width - 30) / (bb.max.x - bb.min.x), (map.height - 30) / (bb.max.z - bb.min.z));
  const mp = (p) => [15 + (p.x - bb.min.x) * msc + ((map.width - 30) - (bb.max.x - bb.min.x) * msc) / 2, 15 + (p.z - bb.min.z) * msc + ((map.height - 30) - (bb.max.z - bb.min.z) * msc) / 2];
  // Le tracé est dessiné une seule fois dans une image ; à chaque image on ne redessine que les deux points
  const mapBg = document.createElement("canvas"); mapBg.width = map.width; mapBg.height = map.height;
  { const c = mapBg.getContext("2d"); c.lineWidth = 6; c.strokeStyle = "#c9ccd2"; c.lineJoin = "round"; c.beginPath(); P.forEach((p, i) => { const [x, y] = mp(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.stroke(); }
  const drawMap = (pp, gp, g2) => { mctx.clearRect(0, 0, map.width, map.height); mctx.drawImage(mapBg, 0, 0);
    const dot = (p, c) => { const [x, y] = mp(p); mctx.fillStyle = c; mctx.beginPath(); mctx.arc(x, y, 7, 0, 7); mctx.fill(); }; if (gp) dot(gp, cfg.ghostColor); if (g2) dot(g2, AF_COLOR); dot(pp, "#e10600"); const [x, y] = mp(pp); mctx.lineWidth = 2; mctx.strokeStyle = "#fff"; mctx.beginPath(); mctx.arc(x, y, 7, 0, 7); mctx.stroke(); };

  /* Commandes */
  const down = new Set(); let capture = null;
  const actOf = (k) => ARC_ACTIONS.map(([a]) => a).filter((a) => keys[a].some((x) => x.toLowerCase() === k.toLowerCase()));
  const onKey = (e) => {
    if (state === "race" || state === "lights") son.start();   // un geste du joueur débloque le son (manette au départ, retour de pause)
    if (e.target && e.target.tagName === "INPUT" && e.target.type === "text") { if (e.key === "Enter") { e.preventDefault(); sendScore(); } return; }   // saisie du pseudo : les touches ne pilotent pas
    if (capture) { e.preventDefault(); e.stopPropagation(); if (e.key !== "Escape") { ARC_ACTIONS.forEach(([a]) => (keys[a] = keys[a].filter((x) => x.toLowerCase() !== e.key.toLowerCase()))); keys[capture].push(e.key.length === 1 ? e.key.toLowerCase() : e.key); saveKeys(); } capture = null; renderSet(); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (state === "race" || state === "lights") pause(); else if (!scr("set").hidden) closeSet(); else if (state !== "pause") quit(); return; }
    const acts = actOf(e.key), kl = e.key.toLowerCase();
    if (!acts.length && !e.repeat && kl === "r") { e.preventDefault(); e.stopPropagation(); if (scr("set").hidden && state !== "menu") { tiltOn(); start(); } return; }
    if (!acts.length && e.key !== " ") return;
    e.preventDefault(); e.stopPropagation();
    acts.forEach((a) => down.add(a)); if (acts.includes("view") && !e.repeat) nextView();
    if (e.key === " " && state === "menu" && scr("set").hidden) start();
  };
  const onKeyUp = (e) => { actOf(e.key).forEach((a) => down.delete(a)); };
  addEventListener("keydown", onKey, true); addEventListener("keyup", onKeyUp, true);
  // Commandes tactiles : boutons (flèches à gauche, gaz et frein à droite) ou inclinaison (frein à gauche, gaz à droite)
  const pressed = new Map(); // pointerId → action
  const ICO = { left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>' };
  const pb = (a, cls, label, inner) => `<button class="a-pb ${cls}" data-p="${a}" aria-label="${label}">${inner}</button>`;
  function renderPads() {
    const brk = pb("down", "brk", "Freiner", "<span>FREIN</span>"), gas = pb("up", "gas", "Accélérer", "<span>GAZ</span>");
    const arrow = (a, l) => pb(a, "dir", l, `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${ICO[a]}</svg>`);
    q("pads").innerHTML = set.mode === "inclinaison" ? `<div class="a-side l">${brk}</div><div class="a-side r">${gas}</div>` : `<div class="a-side l">${arrow("left", "Tourner à gauche")}${arrow("right", "Tourner à droite")}</div><div class="a-side r">${brk}${gas}</div>`;
    pressed.clear(); syncPads();
  }
  // Un doigt = une commande. Le doigt peut glisser d'un bouton à l'autre sans se lever (◀ vers ▶, frein vers gaz) :
  // on regarde à chaque mouvement quel bouton est sous le doigt.
  const pads = q("pads");
  const padAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest && el.closest("#arc .a-pb"); };
  function syncPads() { const on = new Set(pressed.values()); pads.querySelectorAll(".a-pb").forEach((b) => b.classList.toggle("on", on.has(b.dataset.p))); }
  pads.addEventListener("pointerdown", (e) => { const b = e.target.closest(".a-pb"); if (!b) return; e.preventDefault(); try { pads.setPointerCapture(e.pointerId); } catch {} pressed.set(e.pointerId, b.dataset.p); syncPads(); });
  pads.addEventListener("pointermove", (e) => { if (!pressed.has(e.pointerId)) return; const b = padAt(e.clientX, e.clientY), a = b ? b.dataset.p : null; if (a && a !== pressed.get(e.pointerId)) { pressed.set(e.pointerId, a); syncPads(); } });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) => pads.addEventListener(ev, (e) => { if (pressed.delete(e.pointerId)) syncPads(); }));
  pads.addEventListener("contextmenu", (e) => e.preventDefault());
  renderPads();
  // Bug de zoom sur téléphone : Safari ignore parfois touch-action (double toucher rapide, deux pouces qui s'écartent = pincement).
  // Seule l'annulation des événements tactiles eux-mêmes bloque le zoom. Les boutons des menus gardent leur clic normal.
  const noTouch = (e) => { if (e.cancelable) e.preventDefault(); };
  ["touchstart", "touchmove", "touchend"].forEach((ev) => { pads.addEventListener(ev, noTouch, { passive: false }); canvas.addEventListener(ev, noTouch, { passive: false }); });
  const noGesture = (e) => e.preventDefault();
  ["gesturestart", "gesturechange", "gestureend"].forEach((ev) => document.addEventListener(ev, noGesture, { passive: false }));
  root.addEventListener("dblclick", noGesture);
  document.documentElement.classList.add("arc-lock");
  // Commandes relâchées si on change d'appli ou d'onglet (sinon un bouton peut rester enfoncé au retour), et pause automatique
  const release = () => { pressed.clear(); down.clear(); syncPads(); };
  const onHide = () => { release(); if (document.hidden) { pause(); son.pause(); } };
  addEventListener("blur", release); document.addEventListener("visibilitychange", onHide); addEventListener("pagehide", onHide);
  let tilt = 0, tiltZero = null;
  const onTilt = (e) => {
    const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
    const raw = ang === 90 ? e.beta : ang === 270 || ang === -90 ? -e.beta : e.gamma;
    if (raw == null) return; if (tiltZero == null) tiltZero = raw;
    tilt = Math.max(-1.5, Math.min(1.5, -(raw - tiltZero) / 18)) * (set.inv ? -1 : 1);
  };
  async function tiltOn() {
    if (!touch || set.mode !== "inclinaison") return;
    try { if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== "granted") throw 0; } }
    catch { set.mode = "boutons"; saveSet(); renderPads(); keyHelp(); (window.toast || console.warn)("Inclinaison refusée : les boutons sont activés."); return; }
    tiltZero = null; addEventListener("deviceorientation", onTilt);
  }
  function saveSet() { try { localStorage.setItem(ARC.setKey, JSON.stringify(set)); } catch {} }
  const input = () => {
    let steer = 0, thr = 0, brk = 0, drs = down.has("drs"), ers = down.has("ers");
    if (down.has("left")) steer += 1; if (down.has("right")) steer -= 1; if (down.has("up")) thr = 1; if (down.has("down")) brk = 1;
    if (touch) { for (const a of pressed.values()) { if (a === "up") thr = 1; else if (a === "down") brk = 1; else if (a === "left") steer += 1; else if (a === "right") steer -= 1; } if (set.mode === "inclinaison") steer += tilt; }
    // Manette (arcade-pilote.js) : stick gauche pour tourner, gâchettes droite / gauche pour gaz / frein (progressifs), A = DRS, B = boost, Y = vue, Start = pause
    const g = pil && pil.input();
    if (g) { steer += g.steer; thr = Math.max(thr, g.thr); brk = Math.max(brk, g.brk); }
    // DRS / boost demandés par la manette (A / B, arcade-pilote.js → arcDrsToggle / arcErsOn dans arcade-conduite.js)
    if (performance.now() - ARC_PAD_DRS < 300) drs = true; if (ARC_PAD_ERS) ers = true;
    if (window.ARC_DBG?.autoOn) return ARC_DBG.autoInput();
    return { steer: steer * set.sens, thr, brk, drs, ers };
  };
  function saveKeys() { try { localStorage.setItem(ARC.keysKey, JSON.stringify(keys)); } catch {} keyHelp(); }
  function renderSet() {
    q("acts").innerHTML = ARC_ACTIONS.map(([a, label]) => `<div class="a-act"><span>${label}</span><div class="a-chips">${keys[a].map((k, i) => `<button class="a-chip" data-rm="${a}:${i}" aria-label="Retirer ${esc2(arcKeyName(k))}">${esc2(arcKeyName(k))} <i>×</i></button>`).join("")}<button class="a-chip add ${capture === a ? "wait" : ""}" data-add="${a}">${capture === a ? "Appuie sur une touche…" : "+"}</button></div></div>`).join("");
    const r = root.querySelector("#arc-sens"); r.value = set.sens; q("sensv").textContent = `×${(+set.sens).toFixed(2).replace(".", ",")}`;
    root.querySelector(set.mode === "inclinaison" ? "#arc-m-i" : "#arc-m-b").checked = true; root.querySelector("#arc-inv").checked = set.inv; root.querySelector(GFXS() === "ultra" ? "#arc-g-u" : "#arc-g-s").checked = true; { const ga = root.querySelector('[data-k="gfxauto"]'); if (ga) ga.hidden = !!set.gfx || touch || (GPU.tier === "high" && !PERF0 && lvl === 0); } root.querySelector(`#arc-l${set.line}`).checked = true; root.querySelector(set.son ? "#arc-s1" : "#arc-s0").checked = true;
  }
  function renderLvls() {
    q("lvls").innerHTML = ARC_LVLS.map(([n], l) => `<button class="a-lvl ${set.lvl === l ? "on" : ""}" role="radio" aria-checked="${set.lvl === l}" data-lvl="${l}"><b>${n.toUpperCase()}</b><span>fantôme en ${fmt(lvlLap(l))}</span></button>`).join("");
    buildGhost(lvlLap(set.lvl));
  }
  renderLvls();
  // Adversaire : vainqueur du GP (par défaut), record en ligne ou mon record, avec ou sans le vainqueur en plus
  const AFC = cfg.circuitId || "x", AFS = { ...afOppLoad(), mine: afMineGet(AFC), web: null, webWait: true };
  let afP = null, afBoth = true, afName = "", afRec = null, afTrace = null; const afV = new THREE.Vector3(), afTag = q("g2tag");
  const renderOpp = () => { q("opps").innerHTML = afOppHtml(AFS, fmt, esc2); };
  renderOpp(); afOnlineBest(AFC).then((w) => { AFS.web = w; AFS.webWait = false; renderOpp(); });
  root.addEventListener("change", (e) => { if (e.target.matches("[data-oppboth]")) { AFS.both = e.target.checked; afOppSave({ opp: AFS.opp, both: AFS.both }); } });
  q("elev").textContent = (ELEV >= 5 ? ` · ${Math.round(ELEV)} m de dénivelé` : "") + (cfg.wet ? " · piste mouillée" : "");
  let setFrom = "start";
  const openSet = () => { setFrom = state === "pause" ? "pause" : "start"; renderSet(); show("set"); };
  const closeSet = () => { capture = null; show(setFrom); };
  root.querySelector("#arc-sens").addEventListener("input", (e) => { set.sens = +e.target.value; q("sensv").textContent = `×${set.sens.toFixed(2).replace(".", ",")}`; saveSet(); });
  root.querySelectorAll('input[name="arc-mode"]').forEach((r) => r.addEventListener("change", () => { set.mode = r.value; saveSet(); renderPads(); keyHelp(); }));
  root.querySelector("#arc-inv").addEventListener("change", (e) => { set.inv = e.target.checked; saveSet(); });
  const GFXS = () => set.gfx || GFX;
  root.querySelectorAll('input[name="arc-gfx"]').forEach((r) => r.addEventListener("change", () => { set.gfx = r.value; saveSet(); arcPerfClear(); }));   // choix à la main : on repart de zéro
  root.querySelectorAll('input[name="arc-son"]').forEach((r) => r.addEventListener("change", () => { set.son = r.value === "1"; saveSet(); son.setOn(set.son); if (set.son && (state === "race" || state === "lights")) son.start(); }));
  root.querySelectorAll('input[name="arc-line"]').forEach((r) => r.addEventListener("change", () => { set.line = +r.value; saveSet(); rlPaintAll(); }));
  rlPaintAll();
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.add) { capture = b.dataset.add; renderSet(); return; }
    if (b.dataset.lvl) { set.lvl = +b.dataset.lvl; saveSet(); renderLvls(); return; }
    if (b.dataset.opp) { AFS.opp = b.dataset.opp; afOppSave({ opp: AFS.opp, both: AFS.both }); renderOpp(); return; }
    if (b.dataset.rm) { const [a, i] = b.dataset.rm.split(":"); if (keys[a].length > 1) { keys[a].splice(+i, 1); saveKeys(); } renderSet(); return; }
    if (b.dataset.a === "go" || b.dataset.a === "restart") tiltOn();
    ({ menu: () => { timers.forEach(clearTimeout); reset(); state = "menu"; dEl.hidden = true; renderOpp(); show("start"); }, go: start, restart: start, set: openSet, setok: closeSet, setreset: () => { keys = JSON.parse(JSON.stringify(ARC_DEFAULT_KEYS)); saveKeys(); renderSet(); }, pause, resume, quit, pick: () => { quit(); cfg.onPick?.(); },
      board: () => { show("board"); renderBoard(q("board2")); }, boardback: () => show("start"), boardsend: sendScore })[b.dataset.a]?.();
  });

  /* Partie */
  let state = "menu", view = 0, idx = START, progress = 0, halfway = false, t0 = 0, pausedAt = 0, steerS = 0, timers = [];
  const car = { x: 0, z: 0, h: 0, v: 0, y: 0, i: START, gr: 0, dir: 1 };
  const reset = () => { const p = P[START]; car.x = p.x + L[START].x * -2; car.z = p.z + L[START].z * -2; car.h = Math.atan2(T[START].x, T[START].z); car.v = 0; car.y = H[START]; car.i = START; car.gr = 0; car.dir = 1; idx = START; progress = 0; halfway = false; steerS = 0; arcDriveReset(car); };
  // Mode test (adresse avec ?arcdebug) : placer la voiture à un point du tracé pour les captures et les tests automatiques
  if (/[?&]arcdebug/.test(location.search)) window.ARC_DBG = { N, light: () => LIGHT, lum: () => LUMX, ren: () => renderer, scn: () => scene, pt: (i) => [P[i].x, P[i].z], place: (i, off = 0) => { i = ((i % N) + N) % N; car.x = P[i].x + L[i].x * off; car.z = P[i].z + L[i].z * off; car.h = Math.atan2(T[i].x, T[i].z); idx = car.i = i; snapCam = true; prev.x = car.x; prev.z = car.z; prev.h = car.h; }, state: () => state, ultra: () => ux, speed: (v) => (car.v = v), tun: () => (tunSet ? [...tunSet] : []), perf: () => ({ lvl, pr, PR_MIN, slow, warm, fxOff, eco, tier: GPU.tier, gfx: GFX }), toggle: (k) => {
      if (k === "fx") fxOffNow(); else if (k === "shadows") { sun.castShadow = false; renderer.shadowMap.enabled = false; scene.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => m && (m.needsUpdate = true))); }
      else if (k === "grass") { const gr = scene.getObjectByName("arc-grass"); if (gr) gr.visible = false; grassF = null; }
      else if (k === "trees") scene.traverse((o) => { if (o.isInstancedMesh && o.name !== "arc-grass") o.visible = false; });
      else if (k === "pr07") { renderer.setPixelRatio(0.7); resize(); } else if (k === "pr05") { renderer.setPixelRatio(0.5); resize(); }
      else if (k === "big") scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.index && o.geometry.index.count / 3 > 8000 && o !== asphaltMat) o.visible = false; else if (o.isMesh && !o.isInstancedMesh && !o.geometry.index && o.geometry.attributes.position && o.geometry.attributes.position.count / 3 > 8000) o.visible = false; });
      else if (k === "std") scene.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && !o.material.isMeshPhysicalMaterial) { const m = o.material; o.material = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, vertexColors: m.vertexColors, transparent: m.transparent, alphaTest: m.alphaTest, side: m.side }); } }); }, info: () => renderer.info.render, probe: (i, off, y) => { const o = P[i].clone().addScaledVector(L[i], off); o.y = H[i] + y; const rc = new THREE.Raycaster(o, L[i].clone().multiplyScalar(Math.sign(off) || 1).setY(0).normalize(), 0, 30); rc.camera = camera; return rc.intersectObjects(scene.children, true).slice(0, 4).map((h) => [h.distance.toFixed(2), h.object.type, h.object.material && h.object.material.color && h.object.material.color.getHexString(), h.object.material && h.object.material.type]); }, terr: (i, off) => { const o = P[i].clone().addScaledVector(L[i], off); return [H[i], terrH(o.x, o.z), groundH(o.x, o.z)]; }, speed: (v) => { car.v = v; }, steer: (v) => { steerS = v; }, car: () => car, zones: () => DRSZ,
    // Banc de mesure : un tour complet (départ arrêté, grille → ligne + 1 tour) avec le pilote automatique, sans affichage
    bench: (o = {}) => { const st = state; state = "bench"; const r = arcDriveBench({ N, DS, P, L, RL, RLC, run: (pilot) => { reset(); crash = 0; revT = 0; OLDPHYS = !!o.old; car.rail = 0; const res0 = {}; let n = 0, crashes = 0, off = 0, was = false, vmax = 0;
      while (n < 60 * 400) { const c = pilot(car, car.i); step(STEP, { steer: c.steer, thr: c.thr, brk: c.brk, drs: c.drsKey, ers: c.ersKey, auto: !!o.auto }); n++; vmax = Math.max(vmax, car.v);
        if (crash > 0 && !was) crashes++; was = crash > 0; const [, of] = nearest(car.x, car.z); if (Math.abs(of) > W / 2 + 1.2) { off++; if (o.trace) (res0.offAt = res0.offAt || []).push([car.i, +of.toFixed(1), +RL[car.i].toFixed(1), Math.round(car.v), crash > 0 ? 1 : 0]); } if (halfway && progress >= FIN) break; }
      OLDPHYS = false; const t = n * STEP; reset(); const res = { t: +t.toFixed(3), crashes, rail: +((car.rail || 0) * STEP).toFixed(2), offTrack: +(off * STEP).toFixed(2), vmax: Math.round(vmax * 3.6), ghost: [0, 1, 2].map((l) => { buildGhost(lvlLap(l)); return +GHOST_TOTAL.toFixed(3); }), real: cfg.ghostLap, ...res0 }; buildGhost(lvlLap(set.lvl)); return res; } }, o); state = st; return r; },
    // Pilote automatique de test (?arcdebug, ARC_DBG.autoOn = true) : vise la trajectoire idéale un peu devant, freine sous la vitesse conseillée
    autoOn: false, autoInput: () => { const i = car.i, j = (i + 6 + Math.floor(Math.max(0, car.v) / 7)) % N, tx = P[j].x + L[j].x * RL[j], tz = P[j].z + L[j].z * RL[j];
      let e = Math.atan2(tx - car.x, tz - car.z) - car.h; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
      let vr = 1e9; for (let k = 0; k < 40; k++) vr = Math.min(vr, vRec[(i + k) % N] + k * 1.2); const over = car.v - vr;
      return { steer: Math.max(-1.5, Math.min(1.5, e * 3)), thr: over > 0 ? 0 : 1, brk: over > 2 ? 1 : 0 }; } };
  const nearest = (x, z) => { let bi = idx, bd = Infinity; for (let k = -25; k <= 60; k++) { const i = (idx + k + N) % N, dx = P[i].x - x, dz = P[i].z - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } } return [bi, (x - P[bi].x) * L[bi].x + (z - P[bi].z) * L[bi].z]; };
  const lights = root.querySelector(".a-lights"), dEl = root.querySelector(".a-delta");
  function start() {
    timers.forEach(clearTimeout); timers = []; reset(); resetSecs(); fx.clear(); state = "lights"; pilD = null; show(null); son.start();
    { const src = AFS.opp === "web" ? AFS.web : AFS.opp === "moi" ? AFS.mine : null, tr = src && afDecode(src.trace, src.ms);
      // Trace d'une autre version du tracé (longueur différente de plus de 1 %) : on l'écarte
      afP = tr && Math.abs(tr.sEnd - FIN * DS) < FIN * DS * 0.01 ? afPlayer(tr) : null; afBoth = !afP || AFS.both;
      afName = afP ? (AFS.opp === "moi" ? "Mon record" : src.name) : ""; afTag.textContent = afName; afRec = afRecorder(); afTrace = null; q("eg2").hidden = true; }
    lights.hidden = false; dEl.hidden = true; setT("lap", fmt(0));
    // Nouveau départ : l'écart de la course précédente ne doit pas rester affiché
    setT("delta", fmtD(0)); dCls = "a-hud a-delta"; dEl.className = dCls; revT = 0; acc = 0; thrS = 0; crash = 0; crashFx = false;
    const ls = [...lights.children]; ls.forEach((l) => l.classList.remove("on"));
    ls.forEach((l, k) => timers.push(setTimeout(() => l.classList.add("on"), 700 * (k + 1))));
    timers.push(setTimeout(() => { ls.forEach((l) => l.classList.remove("on")); lights.hidden = true; state = "race"; t0 = performance.now(); dEl.hidden = false; tiltZero = null; }, 700 * 5 + 500 + Math.random() * 900));
  }
  function pause() { if (state === "lights") { timers.forEach(clearTimeout); lights.hidden = true; state = "menu"; show("start"); return; } if (state !== "race") return; state = "pause"; pausedAt = performance.now(); show("pause"); son.pause(); }
  function resume() { if (state !== "pause") return; t0 += performance.now() - pausedAt; state = "race"; show(null); son.start(); }
  function finish(t) {
    state = "end"; const d = t - GHOST_TOTAL, win = d < 0;
    // Trace du tour : gardée comme « mon record » si c'est le meilleur temps de ce navigateur sur le circuit (tous niveaux), envoyée avec le temps
    { const ax = car.x - P[idx].x, az = car.z - P[idx].z; afTrace = afRec ? afRec.end(FIN * DS, t, ax * L[idx].x + az * L[idx].z) : null; afRec = null;
      let nm = "Moi"; try { nm = localStorage.getItem(ARC_PSEUDO) || nm; } catch {}
      if (afTrace && afMineSave(AFC, { name: nm, ms: Math.round(t * 1000), lvl: set.lvl, trace: afTrace })) AFS.mine = afMineGet(AFC);
      if (afP) { const e = q("eg2"), dd = t - afP.total; e.textContent = `Face à ${afName} : ${fmtD(dd)}`; e.hidden = false; } }
    while (secI < 3) secDone(t);
    // Où le temps s'est joué : les trois secteurs face au fantôme
    const es = q("esecs"), loss = secT.map((s) => s.you - s.gh), wk = loss.indexOf(Math.max(...loss));
    es.innerHTML = secT.map((s, k) => `<div class="a-es ${secEls[k].className}"><small>SECTEUR ${k + 1}</small><b>${fmtS(s.you)}</b><span>${fmtD(s.you - s.gh)}</span></div>`).join("")
      + `<p class="a-tip">${loss[wk] > 0 ? `C'est dans le secteur ${wk + 1} que tu perds le plus : ${fmtD(loss[wk])}.` : `Devant ${esc2(cfg.ghostName)} dans les trois secteurs.`}</p>`;
    es.hidden = false; renderBoard(q("board"), t);
    const lvlN = ARC_LVLS[set.lvl][0];
    q("etitle").textContent = win ? `TU BATS ${cfg.ghostName.toUpperCase()} !` : "PRESQUE !";
    q("eyou").textContent = fmt(t); q("eghost").textContent = fmt(GHOST_TOTAL); q("eglab").textContent = `${cfg.ghostName.toUpperCase()} · ${lvlN.toUpperCase()}`;
    q("ediff").textContent = win ? `${fmtD(d)} sur ${cfg.ghostName}, niveau ${lvlN}` : `Raté de ${Math.abs(d).toFixed(2).replace(".", ",")} s en ${lvlN}${set.lvl ? " · essaie le niveau en dessous" : ""}`; q("ediff").style.color = win ? "var(--arc-good)" : "var(--arc-bad)";
    if (!best || t < best) { best = t; try { localStorage.setItem(cfg.recKey, String(t)); } catch {} q("rec").textContent = fmt(t); }
    const u = q("unlock"); u.hidden = true;
    let items = [];
    if (win && cfg.onWin) { const r = cfg.onWin(t, { lvl: set.lvl }); const html = typeof r === "string" ? r : r?.html; if (html) { u.innerHTML = html; u.hidden = false; } items = r?.reveal || []; }
    show("end"); root.querySelector('[data-s="end"] [data-a="restart"]').focus();
    if (items.length) reveal(items);
  }
  // Classement : top 10 du circuit et du niveau choisis ; à l'arrivée, on peut envoyer son temps avec un pseudo
  let boardT = null, boardSent = false;
  function fillTop(el, rows, hi) {
    el.querySelector(".a-top").innerHTML = rows.length ? rows.map((r, k) => `<li class="${hi != null && r.ms === hi ? "me" : ""}"><span>${k + 1}</span><b>${esc2(r.name)}</b>${ARC_LVLS[r.lvl] ? `<small class="a-lv">${ARC_LVLS[r.lvl][0]}</small>` : "<small></small>"}<em>${fmt(r.ms / 1000)}</em></li>`).join("")
      : `<li class="a-load">Aucun temps pour l'instant : sois le premier.</li>`;
  }
  async function renderBoard(el, mine) {
    const c = cfg.circuitId || "x", l = set.lvl;
    if (mine != null) { boardT = mine; boardSent = false; }
    el.innerHTML = `<h3>CLASSEMENT · ${esc2(cfg.circuit.toUpperCase())}</h3><ol class="a-top"><li class="a-load">Chargement…</li></ol>`
      + (mine != null ? `<div class="a-send"><input type="text" maxlength="16" placeholder="Ton pseudo" aria-label="Ton pseudo" autocomplete="nickname"><button class="a-btn" data-a="boardsend">Envoyer mon temps</button></div>` : "") + `<p class="a-hint" data-k="bnote"></p>`;
    const inp = el.querySelector("input"); if (inp) { try { inp.value = localStorage.getItem(ARC_PSEUDO) || ""; } catch {} }
    try { const r = await arcBoardTop(c, l); fillTop(el, r.rows); el.querySelector('[data-k="bnote"]').textContent = r.online ? "Classement en ligne, tous joueurs et tous niveaux confondus." : "Classement de ce navigateur : le classement en ligne n'est pas encore activé."; }
    catch { el.querySelector(".a-top").innerHTML = `<li class="a-load">Classement indisponible pour le moment.</li>`; }
  }
  async function sendScore() {
    const el = q("board"), inp = el.querySelector("input"); if (!inp || boardT == null || boardSent) return;
    const name = arcCleanName(inp.value), note = el.querySelector('[data-k="bnote"]');
    if (name.length < 2) { note.textContent = "Choisis un pseudo de 2 à 16 caractères."; inp.focus(); return; }
    try { localStorage.setItem(ARC_PSEUDO, name); } catch {}
    const btn = el.querySelector('[data-a="boardsend"]'), ms = Math.round(boardT * 1000); btn.disabled = true; boardSent = true;
    try { const r = await arcBoardSend(cfg.circuitId || "x", set.lvl, name, ms, afTrace), top = await arcBoardTop(cfg.circuitId || "x", set.lvl); fillTop(el, top.rows, ms);
      note.textContent = r.rank ? `Temps enregistré : tu es ${r.rank === 1 ? "1er" : r.rank + "e"}${r.online ? " au classement en ligne" : " dans ce navigateur"}.` : "Temps enregistré."; el.querySelector(".a-send")?.remove();
      if (r.online && afTrace) afOnlineBest(AFC).then((w) => { if (w) { AFS.web = w; renderOpp(); } }); }
    catch { boardSent = false; btn.disabled = false; note.textContent = "Envoi impossible pour le moment. Réessaie dans un instant."; }
  }
  // Récompense : écran de révélation animé (rayons, confetti, objet qui jaillit), une étape par récompense
  function reveal(items) {
    const rv = document.createElement("div"); rv.className = "a-reveal"; rv.setAttribute("role", "dialog"); rv.setAttribute("aria-label", "Récompense");
    rv.innerHTML = `<div class="a-rays"></div><canvas class="a-confetti"></canvas><div class="a-rv-card"></div>`; root.appendChild(rv);
    const cv = rv.querySelector("canvas"), cx = cv.getContext("2d"), card = rv.querySelector(".a-rv-card"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let parts = [], craf = 0;
    const burst = (cols) => { cv.width = innerWidth; cv.height = innerHeight; if (still) return; for (let k = 0; k < 170; k++) parts.push({ x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .42, vx: (Math.random() - .5) * 15, vy: -Math.random() * 15 - 4, r: Math.random() * 6, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, c: cols[k % cols.length], s: (Math.random() - .5) * .4 });
      cancelAnimationFrame(craf); const step = () => { cx.clearRect(0, 0, cv.width, cv.height); parts = parts.filter((p) => p.y < cv.height + 20); parts.forEach((p) => { p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.s; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); cx.restore(); }); if (parts.length) craf = requestAnimationFrame(step); }; step(); };
    let i = 0;
    const next = () => { if (i >= items.length) { cancelAnimationFrame(craf); rv.classList.add("out"); setTimeout(() => rv.remove(), 300); root.querySelector('[data-s="end"] [data-a="restart"]').focus(); return; }
      const it = items[i++]; card.classList.remove("in"); void card.offsetWidth;
      card.innerHTML = `<div class="a-rv-kick">${esc2(it.kicker)}</div><div class="a-rv-art">${it.art}</div><h2 class="a-rv-title">${esc2(it.title)}</h2><p class="a-rv-sub">${esc2(it.sub || "")}</p><button class="a-btn" type="button">${i < items.length ? "SUITE" : "VOIR MON TOUR"}</button>`;
      card.classList.add("in"); rv.dataset.kind = it.kind || ""; burst(it.colors || ["#f2c200", "#e10600", "#ffffff", "#c6f0ff", "#e6d4ff"]);
      try { navigator.vibrate?.([40, 60, 90]); } catch {}
      const b = card.querySelector("button"); b.addEventListener("click", next); setTimeout(() => b.focus(), 50); };
    next();
  }
  function quit() {
    cancelAnimationFrame(raf); timers.forEach(clearTimeout); son.close(); pil && pil.close();
    removeEventListener("deviceorientation", onTilt); removeEventListener("keydown", onKey, true); removeEventListener("keyup", onKeyUp, true); removeEventListener("resize", resize);
    removeEventListener("blur", release); document.removeEventListener("visibilitychange", onHide); removeEventListener("pagehide", onHide);
    ["gesturestart", "gesturechange", "gestureend"].forEach((ev) => document.removeEventListener(ev, noGesture)); document.documentElement.classList.remove("arc-lock");

    // Libération complète de la mémoire graphique : toutes les textures des matières (relief, rugosité, reflets…), le ciel de reflet,
    // les images intermédiaires des effets, puis le contexte WebGL lui-même (avant, une partie restait à chaque « Changer de circuit »)
    const texKeys = ["map", "normalMap", "bumpMap", "roughnessMap", "metalnessMap", "alphaMap", "aoMap", "emissiveMap", "envMap", "lightMap", "clearcoatMap", "clearcoatNormalMap"];
    scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => { texKeys.forEach((k) => m[k]?.dispose?.()); Object.values(m.uniforms || {}).forEach((u) => u?.value?.isTexture && u.value.dispose()); m.dispose(); }); o.dispose?.(); });
    scene.environment?.dispose?.(); scene.background?.dispose?.();
    try { composer?.passes.forEach((ps) => ps.dispose?.()); composer?.dispose?.(); } catch {}
    try { sun.shadow.map?.dispose(); } catch {}
    renderer.dispose(); try { renderer.forceContextLoss(); } catch {}
    root.remove(); ARC.open = false; window.ARC_ON = false; cfg.onClose?.();
  }

  /* Boucle : physique à pas fixe (1/60 s), pour que la voiture avance au même rythme que le chrono même si l'appareil affiche peu d'images */
  const DRSZ = arcDriveZones(K, DS, N); let OLDPHYS = false;
  const VMAX = 93, A_LAT = 32, GRAV = 9.81, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
  let last = performance.now(), raf = 0, ghostS = 0, camYaw = 0, camY = 0; const tmp2 = new THREE.Vector3();
  player.rotation.order = ghost.rotation.order = "YXZ";
  let revT = 0, crash = 0, crashI = 0, crashFx = false, snapCam = false, pauseDrawn = false, lowTick = false, lodTick = 0;
  function step(h, inp) {
    // Après un accident : voiture immobile 1,8 s, puis replacée au milieu de la piste dans le sens de la course (le chrono continue)
    if (crash > 0) {
      crash -= h; car.v = 0;
      if (crash <= 0) { const k = (crashI - 4 + N) % N; car.x = P[k].x; car.z = P[k].z; car.h = Math.atan2(T[k].x, T[k].z); steerS = 0; revT = 0; snapCam = true;
        let d = k - idx; if (d < -N / 2) d += N; if (d > N / 2) d -= N; progress += d; idx = k; car.i = k; }
      return;
    }
    const [i, off] = nearest(car.x, car.z), onTrack = Math.abs(off) < W / 2 + 1.2, inGravel = Math.abs(off) > W / 2 + 3.5;
    const dir = Math.sin(car.h) * T[i].x + Math.cos(car.h) * T[i].z >= 0 ? 1 : -1, gr = grade(i) * dir;
    const vmax = onTrack ? VMAX : inGravel ? 24 : 45;
    // En montée la voiture perd de la vitesse, en descente elle en prend
    // Moteur : forte poussée à basse vitesse, qui s'annule à la vitesse de pointe ; sans gaz, frein moteur et air
    // Marche arrière : frein maintenu à l'arrêt plus de 0,4 s ; en recul, le frein fait reculer (29 km/h au plus) et le gaz freine
    if (inp.brk > 0.5 && car.v < 0.5) revT += h; else if (inp.brk <= 0.5) revT = 0;
    if (car.v < -0.05 || revT > 0.4) {
      const a = -inp.brk * 7 * (1 - (car.v / -8) ** 2) + inp.thr * 20 + (car.v < 0 ? 1.5 + 0.0009 * car.v * car.v : 0) - GRAV * gr;
      car.v = Math.min(0, Math.max(-8, car.v + a * h));
      steerS += (Math.max(-1.5, Math.min(1.5, inp.steer)) - steerS) * Math.min(1, h * 7);
      car.h += steerS * Math.min(1.6, A_LAT / Math.max(car.v, 8)) * Math.min(1, car.v / 6) * h; car.steer = steerS; arcDriveIdle(car, h);
    } else if (OLDPHYS) {   // ancienne conduite, gardée pour le banc de mesure (ARC_DBG.bench({ old: true }))
      const a = (inp.thr > 0 ? 13 * inp.thr * (1 - (car.v / vmax) ** 2) : -(1.5 + 0.0009 * car.v * car.v)) - inp.brk * 34 - (onTrack ? 0 : 0.6 * Math.max(0, car.v - vmax)) - GRAV * gr;
      car.v = Math.max(0, car.v + a * h);
      steerS += (Math.max(-1.5, Math.min(1.5, inp.steer)) - steerS) * Math.min(1, h * 7);
      car.h += steerS * Math.min(1.6, A_LAT / Math.max(car.v, 8)) * Math.min(1, car.v / 6) * h;
    } else {
      // Conduite « arcade réaliste » (arcade-conduite.js) : appui, transfert de masse, pneus à limite douce, DRS, boost électrique
      arcDriveStep(car, inp, h, { onTrack, inGravel, gr, zone: DRSZ[i] === 1, auto: inp.auto ?? touch, drsKey: inp.drs, ersKey: inp.ers });
      steerS = car.steer;
    }
    car.x += Math.sin(car.h) * car.v * h; car.z += Math.cos(car.h) * car.v * h;
    // Rail infranchissable : on teste tout le gabarit de la voiture (largeur 2 m, nez à 2,7 m, arrière à 2,3 m),
    // pas seulement son centre (avant, la moitié de la voiture et le nez passaient à travers le rail)
    const [j, offJ] = nearest(car.x, car.z), ln = Math.sin(car.h) * L[j].x + Math.cos(car.h) * L[j].z;
    const extR = offJ + 1.0 + Math.max(0, ln * 2.7, -ln * 2.3), extL = offJ - 1.0 + Math.min(0, ln * 2.7, -ln * 2.3);
    const s = extR > RO[j] ? 1 : extL < LO[j] ? -1 : 0;
    if (s) {
      car.rail = (car.rail || 0) + 1;
      const pen = s > 0 ? extR - RO[j] : LO[j] - extL;
      car.x -= L[j].x * s * pen; car.z -= L[j].z * s * pen;
      const into = ln * s * (car.v < 0 ? -1 : 1), vn = Math.abs(car.v) * Math.max(0, into);   // into : 1 = de face, 0 = parallèle au rail
      if (vn > 18) {
        // Gros choc (plus de 65 km/h de face) : accident, la voiture s'arrête net
        crash = 1.8; crashI = j; car.v = 0; hitV = 40; crashFx = true; hitX = car.x + L[j].x * s * 1.2; hitZ = car.z + L[j].z * s * 1.2;
      } else {
        if (into > 0.02) {
          if (vn + 4 > hitV) { hitV = vn + 4; hitX = car.x + L[j].x * s * 1.0; hitZ = car.z + L[j].z * s * 1.0; }
          car.v *= Math.max(0.3, 1 - into * 0.9);
          const th = Math.atan2(T[j].x * dir, T[j].z * dir); let d = th - car.h; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          car.h += d * 0.7;   // la voiture se remet presque dans l'axe du rail
        }
        car.v *= 1 - 0.8 * h;  // frottement tant qu'elle touche
      }
    }
    let d = i - idx; if (d < -N / 2) d += N; if (d > N / 2) d -= N; progress += d; idx = i;
    if (progress > N / 2) halfway = true;
    car.i = i; car.gr = gr; car.dir = dir;
  }
  // Vrai pas fixe : la physique avance toujours par tranches de 1/60 s (même conduite sur tous les appareils),
  // l'image affiche une position interpolée entre les deux derniers pas (fluide aussi sur les écrans 90 / 120 Hz)
  const STEP = 1 / 60, prev = { x: 0, z: 0, h: 0 }; let acc = 0, thrS = 0, hitV = 0, hitX = 0, hitZ = 0, lastBuzz = 0;
  // Affichage : on n'écrit dans la page que si la valeur a changé
  const hud = { lap: q("lap"), spd: q("spd"), gear: q("gear"), delta: q("delta") }, hudV = {}, driveHud = arcDriveHud(root);
  const setT = (k, v) => { if (hudV[k] !== v) { hudV[k] = v; hud[k].textContent = v; } };
  let dCls = "", fxO = -1, crashShown = false; const speedFx = root.querySelector(".a-speedfx"), crashEl = root.querySelector(".a-crash");
  // Netteté adaptative : sous 50 images/s on baisse la résolution d'un cran, on la remonte après 4 s fluides
  const PR_MAX = renderer.getPixelRatio(), PR_LOW = touch ? 0.6 : 0.7; let shadowEvery = 0, shF = 0, PR_MIN = Math.min(PR_MAX, touch ? 0.75 : 1), pr = PR_MAX, fpsN = 0, fpsT = 0, good = 0, warm = 2.5, slow = 0, eco = false, lvl = 0;
  function ecoMode() {
    if (eco) return; eco = true;
    // Avant le départ : ombres coupées (les programmes graphiques ne sont pas encore prêts, rien à recompiler).
    // En pleine course : couper les ombres recompilait tous les programmes graphiques (image figée plusieurs secondes) ;
    // on garde les ombres mais on ne les recalcule plus qu'une image sur six.
    if (state === "race" || state === "lights") { renderer.shadowMap.autoUpdate = false; shadowEvery = 6; }
    else { sun.castShadow = false; renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => m && (m.needsUpdate = true)); }); }
    const gr = scene.getObjectByName("arc-grass"); if (gr) gr.visible = false; grassF = null;
    console.info("Jeu : mode économie activé (appareil trop juste)");
  }
  // Réglage automatique par étapes, quand ça rame encore à la netteté normale : 1 effets coupés (ombrage d'ambiance, halo, flou),
  // 2 ombres et herbe en brins coupées, 3 netteté sous celle de l'écran. Étapes définitives pour la partie, et retenues pour ce PC.
  function fxOffNow() { fxOff = true; if (ux) ux.off(); if (aoPass) aoPass.enabled = false; if (bloomPass) bloomPass.enabled = false; if (blurPass) blurPass.enabled = false; console.info("Jeu : effets coupés (appareil trop juste)"); }
  function setLvl(n, save) { while (lvl < n) { lvl++; if (lvl === 1) fxOffNow(); else if (lvl === 2) ecoMode(); else if (lvl === 3) { PR_MIN = PR_LOW; pr = Math.max(PR_MIN, pr - 0.15); renderer.setPixelRatio(pr); resize(); } } if (save && n > arcPerfLoad()) arcPerfSave(n); }
  // Compteur d'images à l'écran pour diagnostiquer un PC (ajouter ?fps à l'adresse) : images/s, niveau de réglage, mode léger, carte graphique
  const fpsBox = /[?&]fps/.test(location.search) ? Object.assign(document.createElement("div"), { style: "position:absolute;left:8px;bottom:8px;z-index:9;font:12px monospace;color:#fff;background:rgba(0,0,0,.6);padding:4px 6px;border-radius:4px;pointer-events:none;max-width:60vw" }) : null;
  if (fpsBox) root.appendChild(fpsBox); let fbN = 0, fbT = 0;
  function fpsShow(el) { if (!fpsBox) return; fbN++; fbT += el; if (fbT < 0.5) return; fpsBox.textContent = `${(fbN / fbT).toFixed(0)} img/s · niveau ${lvl}${LIGHT ? " · léger" : ""} · ${GFX} · net. ${renderer.getPixelRatio().toFixed(2)} · ${GPU.tier} · ${GPU.name}`; fbN = 0; fbT = 0; }
  function adapt(el) {
    fpsShow(el);
    // 2,5 s de mise en route (avant : 90 images, soit 1 min 30 sur un PC à 1 image/s)
    if (document.hidden || el <= 0 || window.ARC_NOADAPT || (warm -= el) > 0) return; fpsN++; fpsT += el; if (fpsT < 1) return;
    const fps = fpsN / fpsT; fpsN = 0; fpsT = 0;
    if (fps < 50 && pr > PR_MIN) { pr = Math.max(PR_MIN, pr - 0.25); good = 0; slow = 0; renderer.setPixelRatio(pr); resize(); }
    // Toujours sous 40 images/s pendant 3 s à la netteté la plus basse permise : étape suivante
    else if (fps < 40 && pr <= PR_MIN && lvl < 3 && ++slow >= 3) { slow = 0; setLvl(lvl + 1, true); }
    else if (fps > 57 && pr < PR_MAX) { if (++good >= 4) { pr = Math.min(PR_MAX, pr + 0.25); good = 0; renderer.setPixelRatio(pr); resize(); } }
    else { good = 0; if (fps >= 40) slow = 0; }
  }
  // Temps par secteur (3 secteurs égaux) : violet = plus rapide que le fantôme, vert = ton record, jaune = plus lent
  const SB = [Math.round(FIN / 3), Math.round(FIN * 2 / 3), FIN], secEls = [...q("secs").children];
  let secI = 0, secLast = 0, secT = [], bestSec = []; try { bestSec = JSON.parse(localStorage.getItem(cfg.recKey + ":s")) || []; } catch {}
  const fmtS = (s) => `${s.toFixed(3).replace(".", ",")} s`;
  function resetSecs() { secI = 0; secLast = 0; secT = []; secEls.forEach((e) => { e.className = ""; e.removeAttribute("title"); }); }
  function secDone(t) {
    const k = secI++, you = t - secLast, gh = gT[SB[k]] - (k ? gT[SB[k - 1]] : 0); secLast = t; secT[k] = { you, gh };
    const pb = !bestSec[k] || you < bestSec[k]; secEls[k].className = pil ? pil.sector(k, you, gh, bestSec) : you < gh ? "p" : pb ? "g" : "y";
    secEls[k].title = `Secteur ${k + 1} : ${fmtS(you)} (${fmtD(you - gh)})`;
    if (pb) { bestSec[k] = you; try { localStorage.setItem(cfg.recKey + ":s", JSON.stringify(bestSec)); } catch {} }
  }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    // En pause, l'image est figée : on ne la redessine qu'une fois (avant, la 3D tournait à plein régime derrière le menu)
    if (state === "pause") { input(); if (!pauseDrawn) { draw(); pauseDrawn = true; } last = now; return; }
    pauseDrawn = false;
    // Menus (départ, arrivée) : 30 images/s suffisent pour la caméra qui tourne autour de la voiture (moitié moins de chauffe)
    if ((state === "menu" || state === "end") && (lowTick = !lowTick)) { input(); return; }
    const raw = Math.max(0, (now - last) / 1000), el = Math.min(0.25, raw), dt = el; last = now;
    if (state === "race" || state === "lights") adapt(Math.min(raw, 3));
    // Image figée (plus d'un quart de seconde) : la voiture n'avance pas pendant ce temps, donc le chrono et le fantôme non plus
    // (avant : ils continuaient à l'heure réelle, le fantôme « doublait » le joueur pendant que l'image était figée)
    if (state === "race" && raw > el) t0 += (raw - el) * 1000;
    if (shadowEvery && ++shF % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    if (phRes && !phDone && state !== "race" && state !== "lights") { phDone = true; phApply(phRes); }   // vraie durée de l'image (avant : plafonnée à 0,25 s, un PC très lent paraissait 4 fois plus rapide)
    const inp = input();
    // Gaz au doigt : montée en 0,12 s (plus doux qu'un tout-ou-rien), relâché d'un coup
    if (touch) { thrS = inp.thr < thrS ? inp.thr : thrS + (inp.thr - thrS) * Math.min(1, el / 0.12); inp.thr = thrS; }
    if (state === "race") {
      acc += el; let n = 0;
      while (acc >= STEP && n < 15) { prev.x = car.x; prev.z = car.z; prev.h = car.h; step(STEP, inp); acc -= STEP; n++; }
      const t = (now - t0) / 1000; setT("lap", fmt(t));
      // Trace du tour : distance le long de la piste depuis la grille et écart latéral au milieu
      const afX = car.x - P[idx].x, afZ = car.z - P[idx].z, afS = progress * DS + afX * T[idx].x + afZ * T[idx].z;
      afRec?.push(afS, t, afX * L[idx].x + afZ * L[idx].z);
      while (secI < 2 && progress >= SB[secI]) secDone(t);
      if (halfway && progress >= FIN) { finish(t); }
      else if (progress > 30) { const pi = Math.max(0, Math.min(FIN, progress)), delta = t - (afP ? afP.timeAt(afS) : gT[Math.floor(pi)]); pilD = delta; setT("delta", fmtD(delta)); const c = "a-hud a-delta " + (delta < 0 ? "ahead" : "behind"); if (c !== dCls) { dCls = c; dEl.className = c; } }
    } else { acc = 0; prev.x = car.x; prev.z = car.z; prev.h = car.h; }
    const al = state === "race" ? acc / STEP : 1; let dh = car.h - prev.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    const rx = prev.x + (car.x - prev.x) * al, rz = prev.z + (car.z - prev.z) * al, rh = prev.h + dh * al;
    // Hauteur de la voiture : le relief de la piste à sa position
    car.y = hS(S[car.i] + (rx - P[car.i].x) * T[car.i].x + (rz - P[car.i].z) * T[car.i].z);
    // Fantôme : sur la case voisine de la grille, il rejoint la trajectoire en douceur
    const tg = state === "race" ? (now - t0) / 1000 : state === "end" ? Infinity : 0;
    const sG = Math.min(FIN * DS, ghostS = tg === Infinity ? ghostS : ghostAt(tg)), sAbs = START * DS + sG, uG = (sAbs % LEN) / LEN;
    // Le fantôme suit la trajectoire idéale (il la rejoint en douceur depuis sa case de grille)
    const gf = ((sAbs / DS) % N + N) % N, gi = Math.floor(gf) % N, rlo = RL[gi] + (RL[(gi + 1) % N] - RL[gi]) * (gf - Math.floor(gf));
    const gp = curve.getPointAt(uG), gtan = curve.getTangentAt(uG), side = 2 * Math.max(0, 1 - sG / 150) + rlo * Math.min(1, sG / 150);
    ghost.position.set(gp.x - gtan.z * side, hS(sAbs), gp.z + gtan.x * side); ghost.rotation.set(-Math.atan(grade(Math.floor(sAbs / DS) % N)), Math.atan2(gtan.x, gtan.z), 0);
    ghost.visible = state !== "menu" && afBoth;
    // Fantôme du joueur choisi : sa distance à l'instant t, son écart latéral, son cap (suit les changements de ligne) ; masqué quand il se confond avec la voiture
    if (afP && state !== "menu") { const s2 = afP.at(tg), a2 = START * DS + s2, u2 = (a2 % LEN) / LEN, p2 = curve.getPointAt(u2), t2 = curve.getTangentAt(u2), l2 = afP.latAt(s2);
      ghost2.position.set(p2.x - t2.z * l2, hS(a2), p2.z + t2.x * l2);
      ghost2.rotation.set(-Math.atan(grade(Math.floor(a2 / DS) % N)), Math.atan2(t2.x, t2.z) - Math.atan((afP.latAt(s2 + 3) - afP.latAt(s2 - 3)) / 6), 0);
      ghost2.visible = Math.hypot(ghost2.position.x - player.position.x, ghost2.position.z - player.position.z) > 3.2 || state === "end"; }
    else ghost2.visible = false;
    // Voiture du joueur, inclinée dans les montées et descentes
    player.position.set(rx, car.y, rz);
    // Transfert de masse (arcade-conduite.js) : tangage au freinage / à l'accélération, roulis en virage, arrière qui glisse un peu (survirage)
    player.rotation.set(-Math.atan(car.gr || 0) + (car.pitch || 0), rh + (car.slip || 0), car.roll || 0);
    if (LUMX) LUMX.tick(dt);
    const spin = car.v * dt / 0.36; player.userData.wheels.forEach((w) => { w.spin.rotation.x += spin; if (w.front) w.g.rotation.y = steerS * 0.3; });
    // Ailerons mobiles 2026 : ouverts en ligne droite à pleine charge (moins de traînée), refermés au freinage et en virage
    { const ae = player.userData.aero; if (ae) { const want = state === "race" && car.drs ? 1 : 0; /* DRS : aileron ouvert dans les zones, refermé au freinage */ ae.open += (want - ae.open) * Math.min(1, dt * (want ? 3 : 8)); ae.rear.rotation.x = 0.45 - 0.38 * ae.open; ae.front.rotation.x = 0.2 - 0.14 * ae.open; } }
    // Caméra
    const fwd = tmp.set(Math.sin(rh), 0, Math.cos(rh));
    if ((state !== "race" && state !== "pause") || snapCam) { camYaw = rh; camY = car.y + 2.1; snapCam = false; }
    if (state === "menu") { const a = now / 6000; camPos.set(rx + Math.sin(a) * 8, car.y + 2.6, rz + Math.cos(a) * 8); camLook.set(rx, car.y + 0.5, rz); }
    else if (view === 0) {
      // Caméra arrière à distance fixe : seul son angle suit la voiture avec un léger retard (avant, sa position traînait derrière et elle s'éloignait avec la vitesse)
      let dy = rh - camYaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; camYaw += dy * Math.min(1, dt * 8);
      const back = tmp2.set(Math.sin(camYaw), 0, Math.cos(camYaw));
      camY += (car.y + 2.1 - camY) * Math.min(1, dt * 10);
      camPos.set(rx, camY, rz).addScaledVector(back, -6.0); camLook.set(rx, car.y + 0.9 + (car.gr || 0) * 6, rz).addScaledVector(back, 6); }
    else if (view === 2) { camPos.set(rx, car.y + 1.42, rz).addScaledVector(fwd, -0.95); camLook.copy(camPos).addScaledVector(fwd, 30).setY(H[(car.i + car.dir * 10 + N) % N] + 1.1); }   // T-cam : au-dessus de l'arceau
    else { camPos.set(rx, car.y + 1.12, rz).addScaledVector(fwd, -0.55); camLook.copy(camPos).addScaledVector(fwd, 30).setY(H[(car.i + car.dir * 10 + N) % N] + 1.0); }
    camera.position.copy(camPos); camera.lookAt(camLook);
    afTagPlace(afTag, ghost2, camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight, afV);
    // Accident : secousse de caméra brève qui s'amortit, bandeau « ACCIDENT » le temps de l'arrêt
    if (crash > 1.2) { const k = (crash - 1.2) * 0.5; camera.position.x += (Math.random() - .5) * k; camera.position.y += (Math.random() - .5) * k * .6; }
    const crOn = crash > 0 && (state === "race" || state === "pause"); if (crOn !== crashShown) { crashShown = crOn; crashEl.hidden = !crOn; }
    // Sensation de vitesse : caméra qui s'incline un peu dans les virages, secousses sur les vibreurs (et vibration du téléphone),
    // champ de vision qui s'ouvre avec la vitesse, flou radial sur les bords de l'image (ordinateur)
    const racing = state === "race" && !(crash > 0), vk = Math.min(1, Math.max(0, car.v) / 60);
    if (racing && view === 0) camera.rotateZ(-steerS * SPD.roll * vk);
    { const offC = (rx - P[car.i].x) * L[car.i].x + (rz - P[car.i].z) * L[car.i].z, kI = Math.abs(K[car.i]);
      const onKerb = racing && car.v > 8 && Math.abs(offC) > W / 2 - 0.45 && Math.abs(offC) < W / 2 + 1.5 && (kI > 0.02 || (kI > 0.012 && Math.sign(offC) === sideOf(car.i)));
      if (onKerb) { const a = SPD.shake * Math.min(1, car.v / 40); camera.position.y += (Math.random() - .5) * a; camera.position.x += (Math.random() - .5) * a * .5;
        pil && pil.rumble("kerb");
        if (touch && now - lastBuzz > 110) { lastBuzz = now; try { navigator.vibrate?.(14); } catch {} } } }
    if (blurPass) { const b = racing ? SPD.blur * Math.max(0, Math.min(1, (car.v - 45) / 40)) : 0; blurPass.uniforms.uAmt.value += (b - blurPass.uniforms.uAmt.value) * Math.min(1, dt * 4); blurPass.enabled = !fxOff && blurPass.uniforms.uAmt.value > 0.01; }
    const fovT = 55 + Math.min(SPD.fov, Math.max(0, car.v) / (93 / SPD.fov)); if (Math.abs(camera.fov - fovT) > 0.01) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    // Zone d'ombre calée devant la voiture (là où l'on regarde) : les ombres du décor apparaissent loin devant, plus sous nos yeux
    const sx = rx + fwd.x * SH_AHEAD, sz = rz + fwd.z * SH_AHEAD; sun.target.position.set(sx, car.y, sz); sun.position.copy(sun.target.position).addScaledVector(SUN, 400);
    const kmh = Math.round(Math.abs(car.v) * 3.6); setT("spd", String(kmh)); gbUpdate(dt, inp.thr, inp.brk); driveHud(car); son.update({ rpm: gb.rpm, thr: inp.thr, brk: inp.brk, v: car.v, boost: state === "race" && car.ersOn ? 1 : 0, cut: gb.shift === 1, blip: gb.shift === -1, quiet: state !== "race" && state !== "lights" }); setT("gear", car.v < -0.3 ? "R" : car.v < 0.5 ? "N" : String(gb.g));
    drawMap(player.position, ghost.visible ? ghost.position : null, ghost2.visible ? ghost2.position : null);
    if (set.line) rlUpdate();
    pil && pil.frame(dt);
    // Lignes de vitesse au-delà de 250 km/h, très discrètes
    const o = state === "race" ? Math.round(Math.max(0, Math.min(1, (car.v - 69) / 20)) * 20) / 20 : 0; if (o !== fxO) { fxO = o; speedFx.style.opacity = o; }
    // Fumée et traces au freinage fort, étincelles et vibration contre un rail
    if (fx) {
      const lx = fwd.z, lz = -fwd.x, skid = state === "race" && ((inp.brk > 0.5 && car.v > 18) || (Math.abs(steerS) > 1.15 && car.v > 45) || Math.abs(car.slip || 0) > 0.07 || ((car.us || 0) > 0.12 && car.v > 25));
      for (let w = -1; w <= 1; w += 2) { const wx = rx - fwd.x * 1.65 + lx * 0.78 * w, wz = rz - fwd.z * 1.65 + lz * 0.78 * w;
        fx.track(w > 0 ? 1 : 0, skid, wx, car.y + 0.03, wz, lx * 0.17, lz * 0.17);
        if (skid && Math.random() < el * 30) fx.smoke(wx, car.y + 0.25, wz, fwd.x * car.v * 0.25 + (Math.random() - .5), fwd.z * car.v * 0.25 + (Math.random() - .5)); }
      if (crashFx) { crashFx = false; for (let k = 0; k < 18; k++) fx.smoke(hitX + (Math.random() - .5) * 2, car.y + 0.4, hitZ + (Math.random() - .5) * 2, (Math.random() - .5) * 4, (Math.random() - .5) * 4);
        try { navigator.vibrate?.([0, 160, 60, 90]); } catch {} lastBuzz = now; pil && pil.rumble("crash"); }
      if (hitV > 6) { const n = Math.min(26, 6 + hitV * 0.4); for (let k = 0; k < n; k++) fx.spark(hitX, car.y + 0.35, hitZ, fwd.x * hitV * 0.5 + (Math.random() - .5) * 9, 1.5 + Math.random() * 4, fwd.z * hitV * 0.5 + (Math.random() - .5) * 9);
        if (hitV > 10 && !crashShown) pil && pil.rumble("hit", hitV);
        if (hitV > 10 && now - lastBuzz > 350) { lastBuzz = now; try { navigator.vibrate?.(25); } catch {} } }
      hitV = 0;
      fx.update(dt, renderer.domElement.height * camera.projectionMatrix.elements[5] / 2);
    }
    gb.shift = 0;
    if (grassF) { grassF.t.value = now / 1000; grassF.update(car.i); }
    if (treeLods.length && (lodTick = (lodTick + 1) % 15) === 0) treeLods.forEach((b) => b.update(camera.position));
    if (WET && player.userData.lamp) player.userData.lamp.material.color.setHex(Math.floor(now / 240) % 2 ? 0xff2a2a : 0x4a0b0b);
    if (rain) { const pa = rain.geometry.attributes.position.array, d = rain.userData.drop, n = d.length / 3, fall = 26 * dt;
      for (let k = 0; k < n; k++) { d[k * 3 + 1] -= fall; if (d[k * 3 + 1] < -3) d[k * 3 + 1] += 26; const x = camPos.x + d[k * 3], y = camPos.y + d[k * 3 + 1] - 4, z = camPos.z + d[k * 3 + 2]; pa[k * 6] = x; pa[k * 6 + 1] = y; pa[k * 6 + 2] = z; pa[k * 6 + 3] = x - fwd.x * car.v * .012; pa[k * 6 + 4] = y + .9; pa[k * 6 + 5] = z - fwd.z * car.v * .012; }
      rain.geometry.attributes.position.needsUpdate = true; }
    draw();
  }
  function resize() { pauseDrawn = false; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (composer) { const pr = renderer.getPixelRatio(); composer.setSize(innerWidth * pr, innerHeight * pr); } }
  addEventListener("resize", resize); resize(); reset();
  // Programmes graphiques préparés avant la première image (sinon gros à-coup au départ), puis l'écran de chargement s'efface
  await ld.step(94, "Préparation de l'image…");
  try { pil && pil.build(THREE, scene, camera); } catch (e) { console.warn("Volant :", e); }
  if (PERF0) setLvl(PERF0, false);   // PC déjà repéré comme juste : on démarre directement au bon niveau (avant la préparation des programmes graphiques)
  // Textures photo attendues 8 s au plus pendant le chargement, pour être prises en compte dans la préparation des programmes graphiques
  try { await Promise.race([Promise.all([phReady, envReady]), new Promise((r) => setTimeout(r, 8000))]); if (phRes && !phDone) { phDone = true; phApply(phRes); } } catch {}
  try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); } catch {}
  if (ux && !fxOff) ux.warm();   // passes Ultra compilées pendant l'écran de chargement
  if (!ARC.open) return;
  raf = requestAnimationFrame(tick); requestAnimationFrame(() => requestAnimationFrame(() => ld.done()));
  root.querySelector('[data-a="go"]').focus();
}

/* --- Sur le site : déclencheur caché et données du GP affiché --- */
const ARC_TAP = { n: 0, t: 0, timer: 0 };
function arcTap() {
  if (typeof NAV !== "undefined" && NAV.home) return;
  const now = performance.now(); if (now - ARC_TAP.t > 1600) ARC_TAP.n = 0; ARC_TAP.t = now; ARC_TAP.n++;
  const lights = document.querySelector("#hc-lights"); if (!lights) return;
  // Un feu par clic, au-dessus du tracé ; au 5e, extinction et départ
  lights.classList.add("on"); lights.querySelectorAll("i").forEach((l, i) => l.classList.toggle("lit", i < ARC_TAP.n));
  clearTimeout(ARC_TAP.timer);
  if (ARC_TAP.n >= 5) { ARC_TAP.n = 0; ARC_TAP.timer = setTimeout(() => { lights.querySelectorAll("i").forEach((l) => l.classList.remove("lit")); setTimeout(() => lights.classList.remove("on"), 200); arcFromGP(); }, 450); }
  else ARC_TAP.timer = setTimeout(() => { ARC_TAP.n = 0; lights.querySelectorAll("i").forEach((l) => l.classList.remove("lit")); lights.classList.remove("on"); }, 1600);
}
/* --- Classement des joueurs ---
   En ligne : une table Supabase (voir supabase/GUIDE-CLASSEMENT.md). L'adresse et la clé « anon » ci-dessous sont publiques par nature
   (elles ne permettent que lire et ajouter un temps, la base refuse le reste) ; tant qu'elles sont vides, classement local de ce navigateur. */
const ARC_BOARD = { url: "https://hlaifwkuubwpdydxdcge.supabase.co", key: "sb_publishable__J-eSSf2765Cd9vTSYGYPA_zg-muK6t" };
// En-têtes : les nouvelles clés publiables (sb_publishable_…) passent seulement dans « apikey » ; les anciennes clés « anon » (jeton eyJ…) aussi dans Authorization
const arcBoardHeaders = () => (ARC_BOARD.key.startsWith("sb_") ? { apikey: ARC_BOARD.key } : { apikey: ARC_BOARD.key, Authorization: `Bearer ${ARC_BOARD.key}` });
const ARC_PSEUDO = "f1duel:arcade:pseudo";
const arcOnline = () => !!(ARC_BOARD.url && ARC_BOARD.key);
function arcLocal(c, l) { try { return JSON.parse(localStorage.getItem(`f1duel:arcade:scores:${c}:${l}`)) || []; } catch { return []; } }
// Classement unique par circuit, tous niveaux confondus : le niveau ne change que le fantôme, pas la voiture (le niveau reste affiché à côté du temps)
function arcLocalAll(c) { return [0, 1, 2].flatMap((l) => arcLocal(c, l).map((e) => ({ ...e, lvl: l }))).sort((x, y) => x.ms - y.ms); }
function arcLocalAdd(c, l, name, ms) { const a = arcLocal(c, l); a.push({ name, ms, at: Date.now() }); a.sort((x, y) => x.ms - y.ms); try { localStorage.setItem(`f1duel:arcade:scores:${c}:${l}`, JSON.stringify(a.slice(0, 20))); } catch {} }
async function arcBoardTop(c, l) {
  if (!arcOnline()) return { online: false, rows: arcLocalAll(c).slice(0, 10) };
  const r = await fetch(`${ARC_BOARD.url}/rest/v1/arcade_scores?select=name,ms,lvl&circuit=eq.${c}&order=ms.asc&limit=10`, { headers: arcBoardHeaders() });
  if (!r.ok) throw new Error("board"); return { online: true, rows: await r.json() };
}
async function arcBoardSend(c, l, name, ms, trace) {
  if (!arcOnline()) { arcLocalAdd(c, l, name, ms); return { online: false, rank: arcLocalAll(c).findIndex((e) => e.ms === ms) + 1 }; }
  const h = { ...arcBoardHeaders(), "Content-Type": "application/json" };
  const post = (b) => fetch(`${ARC_BOARD.url}/rest/v1/arcade_scores`, { method: "POST", headers: { ...h, Prefer: "return=minimal" }, body: JSON.stringify(b) });
  // Avec la trace du tour (fantôme pour les autres joueurs) ; si la base la refuse (colonne pas encore créée), envoi du temps seul, sans rien afficher
  const tr = trace && afDecode(trace, ms) ? trace : null;
  let r = await post(tr ? { circuit: c, lvl: l, name, ms, trace: tr } : { circuit: c, lvl: l, name, ms });
  if (!r.ok && tr) r = await post({ circuit: c, lvl: l, name, ms });
  if (!r.ok) throw new Error("send");
  const q2 = await fetch(`${ARC_BOARD.url}/rest/v1/arcade_scores?select=id&circuit=eq.${c}&ms=lt.${ms}`, { headers: { ...h, Prefer: "count=exact", Range: "0-0" } });
  const tot = +(q2.headers.get("content-range") || "").split("/")[1]; return { online: true, rank: Number.isFinite(tot) ? tot + 1 : null };
}
// Pseudo : 2 à 16 caractères, lettres, chiffres, espace, tiret, point
const arcCleanName = (s) => String(s || "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 16);

/* --- Calage d'une carte OpenStreetMap sur un tracé : angle (tous les 2°, pour les deux sens), puis appariement au plus proche (ICP)
   avec rotation, échelle (0,95 à 1,05) et décalage recalculés 40 fois sur les 75 % de paires les plus proches.
   Renvoie la transformation carte → jeu et l'écart moyen (m), ou null si la carte ne contient pas de tracé. --- */
function arcOsmFit(osm, target) {
  const u = osm.unit || 0.1, R = []; (osm.race || []).forEach((w) => { for (let k = 0; k + 1 < w.length; k += 2) R.push([w[k] * u, w[k + 1] * u]); });
  if (R.length < 30 || target.length < 30) return null;
  const cell = 10, G = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  target.forEach((p) => { const k = key(p[0], p[1]); if (!G.has(k)) G.set(k, []); G.get(k).push(p); });
  const near = (x, z) => { let best = 900; const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const p of G.get(`${gx + a},${gz + b}`) || []) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) best = d; } return Math.sqrt(best); };
  const nearP = (x, z) => { let best = Infinity, bp = null; const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let r = 2; r <= 8 && !bp; r += 3) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const p of G.get(`${gx + a},${gz + b}`) || []) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) { best = d; bp = p; } } return bp; };
  const step = Math.max(1, Math.floor(R.length / 250)), sub = R.filter((_, k) => k % step === 0);
  const pc = [0, 0]; target.forEach((p) => { pc[0] += p[0] / target.length; pc[1] += p[1] / target.length; });
  const rc = [0, 0]; sub.forEach((p) => { rc[0] += p[0] / sub.length; rc[1] += p[1] / sub.length; });
  const err = (f, th, tx, tz, k = 1) => { const c = Math.cos(th) * k, s = Math.sin(th) * k;
    const ds = sub.map(([e, n]) => { const ex = e - rc[0], ny = (n - rc[1]) * f; return near(c * ex - s * ny + tx, s * ex + c * ny + tz); }).sort((a, b) => a - b);
    const m = Math.floor(ds.length * 0.8); let t = 0; for (let i = 0; i < m; i++) t += ds[i]; return t / m; };
  const starts = [];
  for (const f of [1, -1]) { const c2 = []; for (let d = 0; d < 360; d += 2) { const th = (d * Math.PI) / 180; c2.push({ e: err(f, th, pc[0], pc[1]), f, th, tx: pc[0], tz: pc[1] }); } c2.sort((a, b) => a.e - b.e); starts.push(...c2.slice(0, 3)); }
  let best = { e: 1e9 };
  for (const s0 of starts) { let { f, th, tx, tz } = s0, k = 1;
    for (let it = 0; it < 40; it++) { const c = Math.cos(th) * k, s = Math.sin(th) * k, pr = [];
      for (const [e, n] of sub) { const ex = e - rc[0], ny = (n - rc[1]) * f, x = c * ex - s * ny + tx, z = s * ex + c * ny + tz, p = nearP(x, z); if (p) pr.push([ex, ny, p[0], p[1], (p[0] - x) ** 2 + (p[1] - z) ** 2]); }
      pr.sort((a, b) => a[4] - b[4]); const kp = pr.slice(0, Math.max(10, Math.floor(pr.length * 0.75)));
      let sx = 0, sy = 0, dx = 0, dz = 0; kp.forEach((q) => { sx += q[0] / kp.length; sy += q[1] / kp.length; dx += q[2] / kp.length; dz += q[3] / kp.length; });
      let num = 0, den = 0, aa = 0; kp.forEach((q) => { const ax = q[0] - sx, ay = q[1] - sy, bx = q[2] - dx, bz = q[3] - dz; num += ax * bz - ay * bx; den += ax * bx + ay * bz; aa += ax * ax + ay * ay; });
      th = Math.atan2(num, den); k = Math.min(1.05, Math.max(0.95, Math.hypot(num, den) / (aa || 1))); const c3 = Math.cos(th) * k, s3 = Math.sin(th) * k; tx = dx - (c3 * sx - s3 * sy); tz = dz - (s3 * sx + c3 * sy); }
    const e = err(f, th, tx, tz, k); if (e < best.e) best = { e, f, th, tx, tz, k }; }
  const c = Math.cos(best.th) * best.k, s = Math.sin(best.th) * best.k;
  return { err: best.e, tf: (e, n) => { const ex = e * u - rc[0], ny = (n * u - rc[1]) * best.f; return [c * ex - s * ny + best.tx, s * ex + c * ny + best.tz]; } };
}

/* --- Circuits vitrine : on ne génère plus un circuit par GP. Trois tracés figés (assets/circuits/*.json, relief compris),
   fantôme = meilleur tour en course 2026 du vainqueur. Ouverture inchangée (5 clics ou Konami), puis choix libre du tracé. --- */
const ARC_CIRCUITS = [
  { id: "monza", name: "Monza", where: "Italie", tag: "Le temple de la vitesse : longues lignes droites et chicanes à freinage violent.", gp: ["Monza"] },
  { id: "spa", name: "Spa-Francorchamps", where: "Belgique", tag: "La forêt des Ardennes, l'Eau Rouge et un gros dénivelé.", gp: ["Spa-Francorchamps"] },
  { id: "monaco", name: "Monaco", where: "Monaco", tag: "Des rues étroites, des murs partout : aucune erreur permise.", gp: ["Monte Carlo", "Monaco"] },
];
const ARC_CACHE = {};
function arcCircuit(id) {
  if (!ARC_CACHE[id]) ARC_CACHE[id] = fetch(`assets/circuits/${id}.json`).then((r) => { if (!r.ok) throw new Error("circuit"); return r.json(); }).catch((e) => { delete ARC_CACHE[id]; throw e; });
  return ARC_CACHE[id];
}
function arcFont() { if (!document.querySelector("link[data-arc-font]")) { const f = document.createElement("link"); f.rel = "stylesheet"; f.href = "https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap"; f.dataset.arcFont = "1"; document.head.appendChild(f); } }
const arcLen = (tr) => { let l = 0; for (let i = 1; i < tr.length; i++) l += Math.hypot(tr[i][0] - tr[i - 1][0], tr[i][1] - tr[i - 1][1]) / 10; return l; };
const arcTime = (s) => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(3).padStart(6, "0").replace(".", ",")}`; };
function arcOutline(tr) {
  const xs = tr.map((p) => p[0]), ys = tr.map((p) => -p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1, k = Math.min(92 / w, 62 / h);
  const ox = (100 - w * k) / 2, oy = (70 - h * k) / 2;
  return "M" + tr.map((p, i) => `${(ox + (xs[i] - x0) * k).toFixed(1)} ${(oy + (ys[i] - y0) * k).toFixed(1)}`).join("L") + "Z";
}
async function arcFromGP() { if (ARC.open || ARC.loading || document.getElementById("arc-pick")) return; arcPick(); }
function arcPick() {
  if (ARC.open || ARC.loading || document.getElementById("arc-pick")) return;
  arcFont();
  const cur = typeof RACE !== "undefined" && RACE ? RACE.circuit_short_name : "", pre = (ARC_CIRCUITS.find((c) => c.gp.includes(cur)) || {}).id;
  const el = document.createElement("div"); el.id = "arc-pick"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Choisis ton circuit");
  el.innerHTML = `<div class="ap-card"><p class="ap-sub">DUEL DE RYTHME · ARCADE</p><h2 class="ap-logo">CHOISIS TON CIRCUIT</h2>
    <div class="ap-list">${ARC_CIRCUITS.map((c) => `<button class="ap-c${c.id === pre ? " pre" : ""}" data-c="${c.id}"><svg class="ap-tr" viewBox="0 0 100 70" aria-hidden="true"><path d=""/></svg>
      <b>${c.name.toUpperCase()}</b><span class="ap-where">${c.where}${c.id === pre ? " · circuit du GP affiché" : ""}</span><span class="ap-tag">${c.tag}</span><span class="ap-meta">Chargement…</span></button>`).join("")}</div>
    <button class="ap-back" data-x>Retour au GP</button></div>`;
  document.body.appendChild(el); window.ARC_ON = true;
  ARC_CIRCUITS.forEach(async (c) => {
    const b = el.querySelector(`[data-c="${c.id}"]`);
    try { const d = await arcCircuit(c.id); let rec = null; try { rec = +localStorage.getItem(`f1duel:arcade:c:${c.id}`) || null; } catch {}
      b.querySelector("path").setAttribute("d", arcOutline(d.trace));
      b.querySelector(".ap-meta").textContent = `${(arcLen(d.trace) / 1000).toFixed(1).replace(".", ",")} km · fantôme ${d.ghostCode} en ${arcTime(d.ghostLap)} · ton record ${rec ? arcTime(rec) : "—"}`;
    } catch { b.disabled = true; b.querySelector(".ap-meta").textContent = "Indisponible pour le moment"; }
  });
  const close = () => { el.remove(); window.ARC_ON = false; removeEventListener("keydown", onK, true); };
  const onK = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener("keydown", onK, true);
  el.addEventListener("click", async (e) => {
    if (e.target === el || e.target.closest("[data-x]")) { close(); return; }
    const b = e.target.closest("[data-c]"); if (!b || b.disabled || el.classList.contains("busy")) return;
    el.classList.add("busy"); b.classList.add("wait");
    try { const d = await arcCircuit(b.dataset.c); close(); arcStart(d); }
    catch { el.classList.remove("busy"); b.classList.remove("wait"); (window.toast || console.warn)("Ce circuit n'a pas pu se charger. Vérifie ta connexion."); }
  });
  setTimeout(() => (el.querySelector(".ap-c.pre") || el.querySelector(".ap-c"))?.focus(), 50);
}
async function arcStart(d) {
  if (ARC.open || ARC.loading) return;
  const meta = ARC_CIRCUITS.find((c) => c.id === d.id) || { name: d.name };
  // Chargement : écran affiché tout de suite, et plus de seconde ouverture possible tant que le jeu se prépare
  ARC.loading = true; const ld = arcLoader(meta.name); ld.step(5, "Téléchargement du circuit…");
  // Décor réel tiré d'OpenStreetMap (bâtiments, port, parcs, tunnel) quand il existe pour ce circuit ; sinon décor généré
  // Monaco : décor (bâtiments, port, tunnel) ; Monza : axe réel du circuit pour recoller la piste. Télémétrie réelle pour les couleurs de la trajectoire.
  const osmData = ["monaco", "monza", "spa"].includes(d.id) ? await fetch(`assets/circuits/${d.id}-osm.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
  const osm = d.id === "monaco" ? osmData : null, osmTrack = ["monza", "spa", "monaco"].includes(d.id) ? osmData : null;
  ARC.loading = false;
  arcOpen({ trace: d.trace, wet: false, osm, osmTrack, tel: d.tel || null, ghostLap: d.ghostLap, ghostName: d.ghostName, ghostColor: d.ghostColor, circuit: meta.name, circuitId: d.id, len: arcLen(d.trace), recKey: `f1duel:arcade:c:${d.id}`,
    onPick: () => arcPick(),
    onWin: (t, o) => typeof pkArcadeWin === "function" ? pkArcadeWin(meta.name, { sk: "c:" + d.id, lvl: o.lvl, t, trace: d.trace }) : "" });
}
if (typeof hcSvg === "function" && hcSvg()) hcSvg().addEventListener("click", arcTap);
// Code Konami (ordinateur), seulement sur une page de GP
{ const seq = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"]; let p = 0;
  addEventListener("keydown", (e) => { if (ARC.open || /input|textarea|select/i.test(e.target.tagName)) return; const k = e.key.toLowerCase(); p = k === seq[p] ? p + 1 : k === seq[0] ? 1 : 0; if (p === seq.length) { p = 0; if (typeof NAV === "undefined" || !NAV.home) arcFromGP(); } }); }
