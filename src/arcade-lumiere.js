/* --- Lumière précalculée (« cartes de lumière », Monaco pour commencer).
   Le décor fixe (immeubles OSM, murs, tunnel, sol, piste) est construit dans le navigateur, toujours de la même façon (graine fixe).
   Il a été exporté une fois, puis Blender (Cycles) y a calculé deux choses pour le soleil de l'après-midi (LUM.sun) :
   - R = soleil reçu (1 = plein soleil, 0 = à l'ombre d'un immeuble, du tunnel, d'un arbre) ;
   - G = ciel visible (ombrage d'ambiance : rues étroites, pied des murs, dessous des balcons).
   Deux images : « sol » vue de dessus (sol, piste, parcs, port) et « murs » (atlas des façades, toits, murs, tribunes, stands).
   Le jeu garde son soleil et son ciel en direct, mais chaque matière du décor les multiplie par ces deux valeurs : les ombres du décor
   ne sont plus recalculées à chaque image, seule la voiture projette encore une ombre en direct (petite zone).
   Les UV de lumière (2e jeu d'UV) des objets « murs » sont recalculés ici de façon déterministe, à l'identique de la cuisson ; si le décor
   ne correspond plus (nombre de sommets, découpage), on garde l'éclairage d'avant, sans erreur.
   Outils de cuisson : tools/lumiere/ (export par Playwright, cuisson par Blender). --- */
const ARC_LUM = { monaco: { v: 1 } };

// Objets présents à la fin de la construction du décor (avant les voitures, la trajectoire et les effets)
function arcLumSnap(scene) { const L = []; scene.traverse((o) => { if (o.isMesh || o.isInstancedMesh) L.push(o); }); return L; }

// Tri des objets : « plan » (vu de dessus : sol, piste, parcs, eau), « atlas » (le reste du décor éclairé), « inst » (arbres, pneus : objets répétés)
function arcLumSort(list) {
  const plan = [], atlas = [], inst = [];
  for (const o of list) {
    const tag = o.userData.lum; if (tag === "skip") continue;
    const mats = [].concat(o.material || []); if (!mats.length || mats.some((m) => !m || m.isMeshBasicMaterial || m.isShaderMaterial || m.isSpriteMaterial)) continue;
    if (o.isInstancedMesh) { inst.push(o); continue; }
    if (tag === "plan") { plan.push(o); continue; }
    const g = o.geometry; if (!g || !g.attributes.position) continue;
    if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere.radius > 2500) continue;   // ciel, montagnes : hors cuisson
    atlas.push(o);
  }
  return { plan, atlas, inst };
}

// Triangles d'un objet en coordonnées du monde (arrondies au millimètre : mêmes valeurs sur tous les navigateurs)
function arcLumTris(THREE, o) {
  o.updateWorldMatrix(true, false);
  const g = o.geometry, p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count, out = new Float64Array(n * 3), v = new THREE.Vector3();
  for (let k = 0; k < n; k++) { const i = idx ? idx.getX(k) : k; v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); out[k * 3] = Math.round(v.x * 1000) / 1000; out[k * 3 + 1] = Math.round(v.y * 1000) / 1000; out[k * 3 + 2] = Math.round(v.z * 1000) / 1000; }
  return out;
}

// Découpage en « cartes » : triangles consécutifs dans un même plan (mur, toit, façade d'un étage à l'autre) réunis, puis dépliés
// à plat (sans déformation) ; une carte ne dépasse pas 64 m et ne garde pas de grand vide.
function arcLumCharts(pos) {
  const nt = pos.length / 9, charts = [], tri = new Int32Array(nt), loc = new Float64Array(nt * 6);
  let C = null;
  const sub = (a, b) => [pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const close = () => { if (C) charts.push(C); C = null; };
  for (let t = 0; t < nt; t++) {
    const a = t * 3, e1 = sub(a, a + 1), e2 = sub(a, a + 2), cr = cross(e1, e2), ar = Math.hypot(...cr) / 2;
    const nn = ar > 1e-9 ? cr.map((c) => c / (2 * ar)) : [0, 1, 0], d = nn[0] * pos[a * 3] + nn[1] * pos[a * 3 + 1] + nn[2] * pos[a * 3 + 2];
    let pu = [], ok = false;
    const proj = (B) => { const P = B.map((vi) => { const q = [pos[vi * 3] - B0[0], pos[vi * 3 + 1] - B0[1], pos[vi * 3 + 2] - B0[2]]; return [dot(q, Bu), dot(q, Bv)]; }); return P; };
    let B0, Bu, Bv;
    if (C && ar > 1e-9 && dot(nn, C.n) > 0.999 && Math.abs(d - C.d) < 0.05) {
      B0 = C.o; Bu = C.u; Bv = C.v; pu = proj([a, a + 1, a + 2]);
      const x0 = Math.min(C.x0, ...pu.map((q) => q[0])), x1 = Math.max(C.x1, ...pu.map((q) => q[0])), y0 = Math.min(C.y0, ...pu.map((q) => q[1])), y1 = Math.max(C.y1, ...pu.map((q) => q[1]));
      if (x1 - x0 <= 64 && y1 - y0 <= 64 && (x1 - x0) * (y1 - y0) <= 2.5 * (C.area + ar) + 4) { ok = true; Object.assign(C, { x0, x1, y0, y1 }); C.area += ar; }
    }
    if (!ok) { close();
      const l1 = Math.hypot(...e1) || 1; B0 = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]]; Bu = e1.map((c) => c / l1); Bv = cross(nn, Bu); pu = proj([a, a + 1, a + 2]);
      C = { o: B0, u: Bu, v: Bv, n: nn, d, area: ar, t0: t, t1: t, x0: Math.min(...pu.map((q) => q[0])), x1: Math.max(...pu.map((q) => q[0])), y0: Math.min(...pu.map((q) => q[1])), y1: Math.max(...pu.map((q) => q[1])) }; }
    C.t1 = t; tri[t] = charts.length; for (let k = 0; k < 3; k++) { loc[t * 6 + k * 2] = pu[k][0]; loc[t * 6 + k * 2 + 1] = pu[k][1]; }
  }
  close();
  return { charts, tri, loc };
}

// Rangement des cartes dans l'atlas (S × S pixels, k pixels par mètre) : par étagères, des plus hautes aux plus basses ; 1 pixel de marge
// Densité réduite loin de la piste (f, de 1 à 0,3) : la place gagnée va aux murs que l'on voit de près
function arcLumPack(all, S, k) {
  const items = []; all.forEach((M, mi) => M.charts.forEach((c, ci) => items.push({ mi, ci, w: Math.max(1, Math.ceil((c.x1 - c.x0) * k * c.f)) + 2, h: Math.max(1, Math.ceil((c.y1 - c.y0) * k * c.f)) + 2 })));
  items.sort((a, b) => b.h - a.h || b.w - a.w || a.mi - b.mi || a.ci - b.ci);
  let x = 0, y = 0, rowH = 0;
  for (const it of items) { if (x + it.w > S) { y += rowH; x = 0; rowH = 0; } if (it.w > S) return null; it.x = x; it.y = y; x += it.w; rowH = Math.max(rowH, it.h); }
  const used = y + rowH; if (used > S) return null;
  all.forEach((M) => (M.place = new Array(M.charts.length))); items.forEach((it) => (all[it.mi].place[it.ci] = it));
  return { used, n: items.length };
}

// UV de lumière (2e jeu d'UV, attribut « uvL ») de tous les objets « atlas ». k : pixels par mètre (donné par la cuisson) ou cherché ici.
function arcLumAtlas(THREE, atlas, S, kGiven, track) {
  const all = atlas.map((o) => { const pos = arcLumTris(THREE, o); return { o, pos, ...arcLumCharts(pos) }; });
  const G = new Map(), cs = 50; track.forEach((q) => { const key = `${Math.floor(q.x / cs)},${Math.floor(q.z / cs)}`; if (!G.has(key)) G.set(key, []); G.get(key).push(q); });
  const dTrack = (x, z) => { let b = 1e9; const gx = Math.floor(x / cs), gz = Math.floor(z / cs); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) for (const q of G.get(`${gx + a},${gz + c}`) || []) b = Math.min(b, (q.x - x) ** 2 + (q.z - z) ** 2); return Math.sqrt(b); };
  for (const M of all) for (const c of M.charts) { const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2, x = c.o[0] + c.u[0] * mx + c.v[0] * my, z = c.o[2] + c.u[2] * mx + c.v[2] * my, d = dTrack(x, z);
    c.f = d < 40 ? 1 : Math.max(0.3, Math.round((1 - ((d - 40) / 260) * 0.7) * 20) / 20); }
  let k = kGiven, pk = null;
  if (k) pk = arcLumPack(all, S, k);
  else { let lo = 0.05, hi = 8; for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (arcLumPack(all, S, mid)) lo = mid; else hi = mid; } k = Math.floor(lo * 1000) / 1000; pk = arcLumPack(all, S, k); }
  if (!pk) return null;
  for (const M of all) { const nt = M.pos.length / 9, uv = new Float32Array(nt * 6);
    for (let t = 0; t < nt; t++) { const c = M.charts[M.tri[t]], it = M.place[M.tri[t]];
      for (let v = 0; v < 3; v++) { uv[t * 6 + v * 2] = (it.x + 1 + (M.loc[t * 6 + v * 2] - c.x0) * k * c.f) / S; uv[t * 6 + v * 2 + 1] = (it.y + 1 + (M.loc[t * 6 + v * 2 + 1] - c.y0) * k * c.f) / S; } }
    M.uv = uv; }
  return { all, k, used: pk.used, n: pk.n };
}

// Export pour la cuisson (mode test ?lumexport) : positions du monde (triangles), UV de lumière, et emprise de l'image « sol »
function arcLumExport(THREE, list, { S = 4096, track } = {}) {
  const { plan, atlas, inst } = arcLumSort(list), A = arcLumAtlas(THREE, atlas, S, 0, track);
  const meshes = [], bufs = [];
  const add = (kind, o, pos, uv, extra = {}) => { meshes.push({ kind, name: o.name || o.type, nv: pos.length / 3, cast: !!o.castShadow, uv: !!uv, ...extra }); bufs.push(Float32Array.from(pos)); if (uv) bufs.push(uv); };
  for (const o of plan) add("plan", o, arcLumTris(THREE, o), null, { role: o.userData.lumRole || "flat" });
  A.all.forEach((M) => add("atlas", M.o, M.pos, M.uv, { geomNv: M.o.geometry.attributes.position.count }));
  // Objets répétés qui font de l'ombre (arbres, pneus) : seulement comme obstacles au soleil et au ciel
  const v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  for (const o of inst) { if (!o.castShadow) continue; o.updateWorldMatrix(true, false); const g = o.geometry, p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count, out = new Float32Array(n * 3 * o.count);
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); for (let k = 0; k < n; k++) { v.fromBufferAttribute(p, idx ? idx.getX(k) : k).applyMatrix4(m4); out.set([v.x, v.y, v.z], (i * n + k) * 3); } }
    add("occ", o, out, null); }
  let xs = [], zs = []; track.forEach((q) => { xs.push(q.x); zs.push(q.z); });
  const M0 = 260, x0 = Math.floor(Math.min(...xs) - M0), x1 = Math.ceil(Math.max(...xs) + M0), z0 = Math.floor(Math.min(...zs) - M0), z1 = Math.ceil(Math.max(...zs) + M0);
  return { meta: { S, k: A.k, used: A.used, n: A.n, plan: { x0, z0, sx: x1 - x0, sz: z1 - z0 }, meshes }, bufs };
}

// Chargement, lancé dès l'ouverture du jeu : description + deux images. null si le circuit n'a pas de lumière précalculée ou en cas d'échec.
function arcLumLoad(THREE, cid) {
  if (!ARC_LUM[cid] || /[?&](lumexport|nolum)/.test(location.search)) return Promise.resolve(null);
  const base = `assets/light/${cid}`, ld = (f, mip) => new Promise((ok) => new THREE.TextureLoader().load(f, (t) => {
    t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; ok(t); }, undefined, () => ok(null)));
  return fetch(base + ".json").then((r) => (r.ok ? r.json() : null)).then((meta) => meta && meta.v === ARC_LUM[cid].v
    ? Promise.all([ld(base + "-sol.webp", true), ld(base + "-murs.webp", false)]).then(([sol, murs]) => (sol && murs ? { meta, sol, murs } : null)) : null).catch(() => null);
}

// Application aux matières du décor. Renvoie null (éclairage d'avant gardé) si le décor ne correspond pas à la cuisson.
function arcLumApply(THREE, list, D, { track, ao = 1 } = {}) {
  const t0 = performance.now(), { plan, atlas, inst } = arcLumSort(list), M = D.meta;
  const A = M.atlas.length === atlas.length ? arcLumAtlas(THREE, atlas, M.S, M.k, track) : null;
  const bad = !A ? `${atlas.length} objets au lieu de ${M.atlas.length}` : A.n !== M.n || A.used !== M.used ? "découpage différent" : A.all.findIndex((X, i) => X.pos.length / 3 !== M.atlas[i]) >= 0 ? "nombre de sommets différent" : "";
  if (bad) { console.info(`Lumière précalculée ignorée (décor modifié depuis la cuisson : ${bad}) : éclairage en direct gardé`); return null; }
  // Image « sol » lue aussi côté processeur (au quart) : la voiture passe à l'ombre des immeubles et dans le tunnel
  let cpu = null;
  try { const im = D.sol.image, w = Math.max(64, Math.round(im.width / 4)), h = Math.max(64, Math.round(im.height / 4)), c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); cpu = { w, h, d: x.getImageData(0, 0, w, h).data }; } catch {}
  const P = M.plan, uPlan = { value: new THREE.Vector4(P.x0, P.z0, 1 / P.sx, 1 / P.sz) }, uSol = { value: D.sol }, uMurs = { value: D.murs }, uAO = { value: ao }, uLamp = { value: window.ARC_LAMP ?? 1.2 };
  const cache = new Map();
  const patch = (m, kind, uCar) => {
    const key = m.uuid + kind; if (cache.has(key)) return cache.get(key);
    const n = kind === "car" ? m : m.clone(), prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    if (kind !== "car") n.userData = { ...m.userData };
    n.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uLumLamp = uLamp;
      if (kind === "car") sh.uniforms.uLumCar = uCar; else { sh.uniforms.uLumMap = kind === "atlas" ? uMurs : uSol; sh.uniforms.uLumPlan = uPlan; sh.uniforms.uLumAO = uAO; }
      const vsrc = kind === "atlas" ? "vLumUv = uvL;" : kind === "plan" ? "vLumUv = ((modelMatrix * vec4(transformed, 1.0)).xz - uLumPlan.xy) * uLumPlan.zw;"
        : "vLumUv = ((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz - uLumPlan.xy) * uLumPlan.zw;";
      if (kind !== "car") sh.vertexShader = `uniform vec4 uLumPlan; varying vec2 vLumUv;${kind === "atlas" ? " attribute vec2 uvL;" : ""}\n` + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n${vsrc}`);
      const fsrc = kind === "car" ? "float lumSun = uLumCar.x, lumSky = uLumCar.y, lumVis = (uLumCar.y - 0.35) / 0.65;"
        : `vec2 lumT = texture2D(uLumMap, vLumUv).rg;${kind === "atlas" ? "" : " float lumE = min(min(vLumUv.x, 1.0 - vLumUv.x), min(vLumUv.y, 1.0 - vLumUv.y)); lumT = mix(vec2(1.0), lumT, clamp(lumE * 60.0, 0.0, 1.0));"}
          float lumSun = lumT.r, lumSky = mix(1.0, max(lumT.g, 0.32), uLumAO), lumVis = mix(1.0, lumT.g, uLumAO);`;   // plancher : lumière renvoyée par les murs et le sol, lampes du tunnel
      sh.fragmentShader = "uniform float uLumLamp;\n" + (kind === "car" ? "uniform vec2 uLumCar;\n" : "uniform sampler2D uLumMap; uniform float uLumAO; varying vec2 vLumUv;\n") + sh.fragmentShader.replace("#include <aomap_fragment>", `#include <aomap_fragment>
        { ${fsrc}
          reflectedLight.directDiffuse *= lumSun; reflectedLight.directSpecular *= lumSun; reflectedLight.indirectDiffuse *= lumSky; reflectedLight.indirectSpecular *= lumSky;
          // Lampes du tunnel : là où le ciel est presque invisible (sous un plafond), lumière douce des lampes (avant : route et voiture noires)
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uLumLamp * (1.0 - smoothstep(0.04, 0.2, lumVis));
          #ifdef USE_CLEARCOAT
            clearcoatSpecularDirect *= lumSun; clearcoatSpecularIndirect *= lumSky;
          #endif
        }`);
    };
    n.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|lum-" + kind; };
    n.needsUpdate = true; cache.set(key, n); return n;
  };
  const put = (o, kind) => { o.material = Array.isArray(o.material) ? o.material.map((m) => patch(m, kind)) : patch(o.material, kind); o.castShadow = false; };
  const users = new Map(); for (const o of atlas) users.set(o.geometry, (users.get(o.geometry) || 0) + 1);
  A.all.forEach((X) => { const o = X.o; let g = o.geometry; if (users.get(g) > 1) g = g.clone(); if (g.index) { const g2 = g.toNonIndexed(); if (g !== o.geometry) g.dispose(); g = g2; } else if (g === o.geometry && users.get(g) > 1) g = g.clone();
    if (g !== o.geometry) { if (users.get(o.geometry) === 1) o.geometry.dispose(); o.geometry = g; }
    g.setAttribute("uvL", new THREE.BufferAttribute(X.uv, 2)); put(o, "atlas"); o.receiveShadow = false; });
  plan.forEach((o) => put(o, "plan"));       // le sol et la piste reçoivent encore l'ombre de la voiture
  inst.forEach((o) => { put(o, "inst"); o.receiveShadow = false; });
  const at = (x, z) => { if (!cpu) return [1, 1]; const u = (x - P.x0) / P.sx, v = (z - P.z0) / P.sz; if (u < 0 || v < 0 || u > 1 || v > 1) return [1, 1];
    const fx = u * (cpu.w - 1), fy = (1 - v) * (cpu.h - 1), ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy, r = [0, 0];
    for (const [dx, dy, wgt] of [[0, 0, (1 - ax) * (1 - ay)], [1, 0, ax * (1 - ay)], [0, 1, (1 - ax) * ay], [1, 1, ax * ay]]) { const k = (Math.min(cpu.h - 1, iy + dy) * cpu.w + Math.min(cpu.w - 1, ix + dx)) * 4; r[0] += (cpu.d[k] / 255) * wgt; r[1] += (cpu.d[k + 1] / 255) * wgt; }
    return r; };
  const cars = [];
  console.info(`Lumière précalculée : ${atlas.length} objets « murs », ${plan.length} « sol », ${inst.length} groupes d'arbres et pneus (${Math.round(performance.now() - t0)} ms)`);
  return {
    at, cars,
    // Voitures : soleil et ciel atténués selon l'endroit (à l'ombre d'un immeuble, dans le tunnel)
    car(obj) { const u = { value: new THREE.Vector2(1, 1) }, c = { obj, u, s: null }; obj.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material) && !o.material.userData.lumCar) { o.material.userData.lumCar = true; patch(o.material, "car", u); } }); cars.push(c); return c; },
    tick(dt) { for (const c of cars) { const p = c.obj.position, [s, k] = at(p.x, p.z), a = c.s ? Math.min(1, dt * 10) : 1; c.s = c.s || [s, k]; c.s[0] += (s - c.s[0]) * a; c.s[1] += (k - c.s[1]) * a; c.u.value.set(c.s[0], 0.35 + 0.65 * c.s[1]); } },
  };
}

/* --- Textures photo de Monaco (Poly Haven, CC0, assets/tex) : dalles de trottoir en béton pour le sol de la ville, tuiles de terre cuite
   sur les toits rouges (vues des hauteurs du circuit), grain d'enduit sur les façades, béton brut dans le tunnel.
   Appliquées pendant l'écran de chargement avec les autres textures (jamais en pleine course). --- */
function arcLumDetail(THREE, mat, tex, { scale = 1, amp = 0.5, mode = "uv" } = {}) {
  if (!mat || mat.userData.lumDetail) return; mat.userData.lumDetail = mode; const uT = { value: tex }, prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); sh.uniforms.uDetail = uT;
    if (mode === "roof") sh.vertexShader = "varying vec3 vWpD; varying float vWnY;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWpD = (modelMatrix * vec4(transformed, 1.0)).xyz; vWnY = normalize(mat3(modelMatrix) * objectNormal).y;");
    const look = mode === "roof"
      // toit : tuiles seulement sur les toits plats et rouges (couleur de sommet), projetées vu de dessus ; ailleurs rien ne change
      ? `vec3 dT = texture2D(uDetail, vWpD.xz * ${(1 / scale).toFixed(4)}).rgb; float dOn = step(0.9, abs(vWnY)) * smoothstep(1.08, 1.3, vColor.r / max(vColor.g, 0.001));
         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * dT * 2.2, dOn * ${amp.toFixed(2)});`
      : `vec3 dT = texture2D(uDetail, vMapUv * ${scale.toFixed(3)}).rgb; diffuseColor.rgb *= mix(1.0, dot(dT, vec3(0.333)) * 1.45, ${amp.toFixed(2)});`;
    sh.fragmentShader = "uniform sampler2D uDetail;" + (mode === "roof" ? " varying vec3 vWpD; varying float vWnY;" : "") + "\n" + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${look}`); };
  mat.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|det-" + mode + scale + amp; }; mat.needsUpdate = true;
}
function arcMonacoTex(THREE, scene, { light = false, aniso = 4 } = {}) {
  const loader = new THREE.TextureLoader(), load = (f, srgb) => new Promise((ok) => loader.load(`assets/tex/${f}.jpg`, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; ok(t); }, undefined, () => ok(null)));
  return Promise.all([load("ph_concrete_pavers_02_diff", true), light ? null : load("ph_concrete_pavers_02_nor_gl", false), load("ph_clay_roof_tiles_02_diff", true), load("ph_white_stucco_diff", true), load("ph_concrete_wall_001_diff", true)])
    .then((T) => (apply) => {
      const [pav, pavN, roof, stucco, conc] = T, seen = new Set();
      scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh) return; for (const m of [].concat(o.material)) { if (!m || seen.has(m)) continue; seen.add(m);
        const src = m.map && m.map.image && m.map.image.src || "";
        // Sol de la ville : dalles de 20 cm (la texture couvre 2 m), avec relief hors mode léger
        if (o.userData.lumRole === "terrain" && pav) { const t = pav.clone(); t.repeat.set(25, 25); t.needsUpdate = true; m.map = t; m.color.setScalar(1.15);
          if (pavN && "normalMap" in m && !m.isMeshLambertMaterial) { const n = pavN.clone(); n.repeat.set(25, 25); n.needsUpdate = true; m.normalMap = n; m.normalScale = new THREE.Vector2(0.6, 0.6); } m.needsUpdate = true; }
        else if (o.userData.lumRoof && roof) arcLumDetail(THREE, m, roof, { mode: "roof", scale: 3, amp: 0.9 });
        else if (/facade_/.test(src) && stucco) arcLumDetail(THREE, m, stucco, { scale: 1.6, amp: 0.35 });
        else if (o.userData.lumTunnel && conc) { const t = conc.clone(); t.repeat.set(1, 1.6); t.needsUpdate = true; m.map = t; m.color.setScalar(m.isMeshLambertMaterial ? 1 : 1); m.needsUpdate = true; } } });
      if (apply) apply();
    });
}
