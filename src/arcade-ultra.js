
/* ======================= Jeu caché : effets « Ultra » (arcade-ultra.js) =======================
   Seulement en Ultra sur un PC à carte graphique « high » (GFX ultra, GTAO présent, ordinateur). Standard, mode léger et téléphones : rien ne change.
   Tout s'insère dans le composer d'arcade.js (RenderPass → GTAO → … → OutputPass) sans aucun rendu de scène en plus :
   les passes réutilisent la profondeur et les normales que le GTAO calcule déjà. Le canal alpha de ses normales porte en plus
   un repère par objet (asphalte, dégagements, voiture), écrit par la matière de normales remplacée ci-dessous.
   Passes : reflets à l'écran (SSR, asphalte et voiture, 150 m au plus), flou de mouvement de caméra (reprojection de la profondeur
   avec la caméra de l'image précédente : pas de tampon de vitesse, la voiture reste nette), rayons de soleil (ciel visible près du soleil,
   rien dans le tunnel), étalonnage léger + profondeur de champ (menus, pause, arrivée), SMAA (interrupteur, coupé par défaut).
   Interrupteurs : ?ultra=-ssr,-rays,smaa dans l'adresse, ou f1duel:arcade:ultra (JSON), ou ARC_DBG.ultra().set("ssr", false) avec ?arcdebug.
   Le réglage automatique d'arcade.js (niveau 1 = effets coupés) appelle off() : passes désactivées, aucune recompilation. */
const ARC_UX_MODS = [["postprocessing/SMAAPass.js", ["SMAAPass"]]];
const ARC_UX_KEY = "f1duel:arcade:ultra";
const ARC_UX_DEF = { ssr: true, mblur: true, rays: true, grade: true, dof: true, smaa: false };
function arcUxLoad() {
  const s = { ...ARC_UX_DEF };
  try { Object.assign(s, JSON.parse(localStorage.getItem(ARC_UX_KEY)) || {}); } catch {}
  const m = /[?&]ultra=([^&#]*)/.exec(location.search);
  if (m) decodeURIComponent(m[1]).split(",").forEach((w) => { w = w.trim(); const off = w[0] === "-", k = off ? w.slice(1) : w; if (k in ARC_UX_DEF) s[k] = !off; });
  return s;
}
const ARC_UX_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
// Repères écrits dans l'alpha des normales du GTAO (alpha = 1 − m ; ciel et décor : m = 0)
const ARC_UX_CAR = 1.0, ARC_UX_ROAD = 0.5, ARC_UX_RUNOFF = 0.36;

function arcUltra(ctx) {
  const { THREE, renderer, scene, camera, composer, ao, wet } = ctx;
  if (!composer || !ao || !THREE.ShaderPass || /[?&]ultra=off/.test(location.search)) return null;   // ?ultra=off : comme avant (mesures)
  const S = arcUxLoad();
  const res = new THREE.Vector2(16, 16);

  /* --- Normales du GTAO + repère par objet --- */
  const nl = THREE.ShaderLib.normal;
  const nm = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([nl.uniforms, { uM: { value: 0 } }]), vertexShader: nl.vertexShader,
    fragmentShader: "uniform float uM;\n" + nl.fragmentShader.replace(/gl_FragColor = vec4\( packNormalToRGB\( normal \), [^;]*\);/, "gl_FragColor = vec4( packNormalToRGB( normal ), 1.0 - uM );").replace(/#ifdef OPAQUE\s*gl_FragColor\.a = 1\.0;\s*#endif/, "") });
  nm.blending = THREE.NoBlending; nm.side = THREE.DoubleSide; ao.normalMaterial = nm;   // deux faces : tribunes et murs vus de dos gardent leur profondeur
  const tagged = new WeakSet();
  const tag = (o, m) => { if (!o || !o.isMesh || tagged.has(o)) return; tagged.add(o); const b = o.onBeforeRender, a = o.onAfterRender;
    o.onBeforeRender = function (r, s, c, g, mat, gr) { if (mat === nm) { nm.uniforms.uM.value = m; nm.uniformsNeedUpdate = true; } return b.call(this, r, s, c, g, mat, gr); };
    o.onAfterRender = function (r, s, c, g, mat, gr) { if (mat === nm) { nm.uniforms.uM.value = 0; nm.uniformsNeedUpdate = true; } return a.call(this, r, s, c, g, mat, gr); }; };
  (ctx.road || []).forEach((o) => tag(o, ARC_UX_ROAD)); (ctx.runoff || []).forEach((o) => tag(o, ARC_UX_RUNOFF));
  const tagCar = () => { ctx.player.traverse((o) => tag(o, ARC_UX_CAR)); camera.traverse((o) => tag(o, ARC_UX_CAR)); };   // volant du cockpit compris
  tagCar();
  // Ciel et halo de lentille hors du calcul des normales : le ciel garde la profondeur maximale (repérage du ciel pour les rayons), un peu moins de travail pour le GTAO
  const sky = []; scene.traverse((o) => { if (THREE.Sky && o instanceof THREE.Sky) sky.push(o); });
  const flare = []; scene.traverse((o) => { if (o.userData && o.userData.sun) flare.push(o); });
  // Décalques transparents sans profondeur (gomme sur la trajectoire, traces de freinage…) : dessinés opaques par la matière de remplacement,
  // ils recouvraient l'asphalte (repère effacé, et fausses normales pour le GTAO)
  let decals = [];
  const findDecals = () => { decals = []; scene.traverse((o) => { if (!o.isMesh || tagged.has(o)) return; const m = [].concat(o.material)[0]; if (m && m.transparent && m.depthWrite === false) decals.push(o); }); };
  findDecals();
  { const rk = typeof ao._renderOverride === "function" ? "_renderOverride" : "renderOverride";
    if (typeof ao[rk] === "function") { const ro = ao[rk].bind(ao);
      ao[rk] = (r, mat, ...rest) => { if (mat !== nm) return ro(r, mat, ...rest); const l = sky.concat(flare, decals), v = l.map((o) => o.visible); l.forEach((o) => (o.visible = false)); try { return ro(r, mat, ...rest); } finally { l.forEach((o, k) => (o.visible = v[k])); } }; } }
  // Monaco (lumière précalculée : ciel visible déjà cuit dans les murs et le sol) : ombrage d'ambiance allégé, sinon il noircit en double
  const aoBlend0 = ao.blendIntensity;   // appliqué dans warm(), une fois la lumière précalculée chargée

  const GB = { tDepth: { value: null }, tNormal: { value: null } };
  const shared = () => { GB.tDepth.value = ao.depthTexture; GB.tNormal.value = ao.normalTexture || (ao.normalRenderTarget && ao.normalRenderTarget.texture); };
  // ShaderPass copie ses uniformes : la taille et les tampons partagés sont rebranchés après coup
  const pass = (u, fs) => { const p = new THREE.ShaderPass({ uniforms: { tDiffuse: { value: null }, ...u }, vertexShader: ARC_UX_VS, fragmentShader: fs });
    Object.assign(p.material.uniforms, { tDepth: GB.tDepth, tNormal: GB.tNormal, uRes: { value: res } }); return p; };
  const HEAD = "uniform sampler2D tDiffuse; uniform highp sampler2D tDepth; uniform sampler2D tNormal; uniform vec2 uRes; varying vec2 vUv;\n"
    + "float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n";

  /* --- 1. Reflets à l'écran (SSR) --- */
  const ssr = pass({ uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uMaxD: { value: 150 },
    uRoad: { value: new THREE.Vector2(wet ? 0.05 : 0.0, wet ? 0.3 : 0.06) }, uCar: { value: new THREE.Vector2(0.03, 0.3) }, uRough: { value: wet ? 1.6 : 6 }, uDbg: { value: 0 } }, HEAD + `
    uniform mat4 uProj, uInvProj; uniform float uMaxD, uRough, uDbg; uniform vec2 uRoad, uCar;
    vec3 vpos(vec2 uv, float d){ vec4 p = uInvProj * vec4(uv * 2. - 1., d * 2. - 1., 1.); return p.xyz / p.w; }
    vec2 proj(vec3 p){ vec4 c = uProj * vec4(p, 1.); return c.xy / c.w * .5 + .5; }
    void main(){
      vec4 base = texture2D(tDiffuse, vUv); vec4 nn = texture2D(tNormal, vUv); float m = 1. - nn.a;
      gl_FragColor = base; if (uDbg > .5) { gl_FragColor = vec4(m, texture2D(tDepth, vUv).x >= 1. ? 1. : 0., nn.b, 1.); return; } if (m < .2) return;
      float d = texture2D(tDepth, vUv).x; if (d >= 1.) return;
      vec3 P = vpos(vUv, d); float dist = -P.z, fd = 1. - smoothstep(uMaxD * .65, uMaxD, dist); if (fd <= 0.) return;
      bool car = m > .75; vec2 kk = car ? uCar : uRoad * min(1., m * 2.);
      vec3 N = normalize(nn.rgb * 2. - 1.), V = normalize(P), R = normalize(reflect(V, N));
      if (R.z > .35) return;
      float fres = pow(1. - max(dot(-V, N), 0.), 5.), a = (kk.x + kk.y * fres) * fd; if (a < .01) return;
      float st = .35 + dist * .02, j = ign(gl_FragCoord.xy); vec3 r = P + R * st * j; vec2 huv = vec2(-1.); float hs = 0.;
      for (int i = 0; i < 26; i++) {
        r += R * st; st *= 1.13; vec2 uv = proj(r);
        if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. || r.z > -.05) break;
        float sd = texture2D(tDepth, uv).x; if (sd >= 1.) continue;
        float df = vpos(uv, sd).z - r.z;
        if (df > 0. && df < st * 2.5 + .25) {
          vec3 lo = r - R * st, hi = r;   // affinage par dichotomie
          for (int k = 0; k < 5; k++) { vec3 mi = (lo + hi) * .5; vec2 u2 = proj(mi); if (vpos(u2, texture2D(tDepth, u2).x).z - mi.z > 0.) hi = mi; else lo = mi; }
          huv = proj(hi); hs = float(i); break; }
      }
      float w = 1.;
      if (huv.x < 0.) {   // rien touché : reflet du ciel, là où le rayon file à l'infini (s'il y a du ciel à cet endroit de l'image)
        huv = proj(P + R * 2000.); float ob = max(max(-huv.x, huv.x - 1.), max(-huv.y, (huv.y - 1.) * .6)); if (ob > .35) return;
        w = .8 * (1. - smoothstep(0., .35, ob)); huv = clamp(huv, .005, .995); if (texture2D(tDepth, huv).x < 1.) return; hs = 0.; }
      vec2 e = hs > 0. ? smoothstep(0., .07, huv) * smoothstep(1., .93, huv) : vec2(1.); w *= e.x * e.y * (1. - hs / 26.);
      vec2 o = vec2(0., uRough * (1. + dist * .02)) / uRes;   // asphalte sec : reflet flou (rugosité), mouillé : net
      vec3 rc = (texture2D(tDiffuse, huv).rgb * 2. + texture2D(tDiffuse, huv + o).rgb + texture2D(tDiffuse, huv - o).rgb) * .25;
      gl_FragColor = vec4(mix(base.rgb, rc, clamp(a * w, 0., .4)), base.a);
    }`);

  /* --- 3. Flou de mouvement de caméra --- */
  const mb = pass({ uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uAmt: { value: 0 }, uMax: { value: 0.012 } }, HEAD + `
    uniform mat4 uInvVP, uPrevVP; uniform float uAmt, uMax;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv); gl_FragColor = base;
      if (1. - texture2D(tNormal, vUv).a > .75) return;   // voiture (et volant) nets : ils suivent la caméra
      float d = texture2D(tDepth, vUv).x; vec4 w = uInvVP * vec4(vUv * 2. - 1., d * 2. - 1., 1.); w /= w.w;
      vec4 pc = uPrevVP * w; vec2 v = (vUv - (pc.xy / pc.w * .5 + .5)) * uAmt; float l = length(v); if (l > uMax) v *= uMax / l;
      if (length(v * uRes) < .75) return;
      vec4 acc = base; float n = 1., j = ign(gl_FragCoord.xy) - .5;
      for (int i = 0; i < 8; i++) { vec2 uv = vUv + v * ((float(i) + j) / 7. - .5); if (1. - texture2D(tNormal, uv).a > .75) continue; acc += texture2D(tDiffuse, uv); n += 1.; }
      gl_FragColor = acc / n;
    }`);

  /* --- 4. Rayons de soleil --- */
  const rays = pass({ uSun: { value: new THREE.Vector2() }, uI: { value: 0 }, uCol: { value: new THREE.Color(1, 0.88, 0.7) }, uAsp: { value: 1 } }, HEAD + `
    uniform vec2 uSun; uniform float uI, uAsp; uniform vec3 uCol;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv); gl_FragColor = base; if (uI < .002) return;
      vec2 dl = uSun - vUv; float L = length(dl * vec2(uAsp, 1.)); vec2 st = dl * (.82 / 28.); vec2 uv = vUv + st * ign(gl_FragCoord.xy);
      float s = 0., dc = 1.;
      for (int i = 0; i < 28; i++) { uv += st; if (uv.x >= 0. && uv.x <= 1. && uv.y >= 0. && uv.y <= 1. && texture2D(tDepth, uv).x >= .99999) s += dc * exp(-length((uv - uSun) * vec2(uAsp, 1.)) * 2.6); dc *= .955; }
      s /= 7.;   // seul le ciel proche du soleil éclaire : les rayons naissent aux bords des arbres et des tribunes gl_FragColor = vec4(base.rgb + uCol * s * s * uI * exp(-L * 1.1), base.a);
    }`);

  /* --- 5. Étalonnage léger et profondeur de champ (après la conversion pour l'écran) --- */
  const grade = pass({ uGrade: { value: 1 }, uDof: { value: 0 }, uFocus: { value: 8 }, uNear: { value: camera.near }, uFar: { value: camera.far } }, HEAD + `
    uniform float uGrade, uDof, uFocus, uNear, uFar;
    float lin(float d){ float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    void main(){
      vec4 base = texture2D(tDiffuse, vUv); vec3 c = base.rgb;
      if (uDof > .01) { float z = lin(texture2D(tDepth, vUv).x), coc = clamp(abs(z - uFocus) / max(z, .1) * 1.6, 0., 1.) * uDof;
        if (coc > .03) { vec3 acc = c; float n = 1., j = ign(gl_FragCoord.xy) * 6.283;
          for (int i = 0; i < 16; i++) { float fi = float(i) + .5, rr = sqrt(fi / 16.), th = fi * 2.39996 + j; vec2 uv = vUv + vec2(cos(th), sin(th)) * rr * coc * 9. / uRes;
            float zs = lin(texture2D(tDepth, uv).x); if (zs < uFocus * .8 && z > uFocus * 1.2) continue;   // la voiture nette ne bave pas sur le fond flou
            acc += texture2D(tDiffuse, uv).rgb; n += 1.; }
          c = acc / n; } }
      if (uGrade > .01) { vec3 g = clamp(c, 0., 1.); g = mix(g, g * g * (3. - 2. * g), .16 * uGrade);
        float l = dot(g, vec3(.2126, .7152, .0722)); g = mix(vec3(l), g, 1. + .05 * uGrade);
        g += uGrade * (vec3(.010, .004, -.010) * smoothstep(.5, 1., l) + vec3(-.006, 0., .008) * (1. - smoothstep(0., .35, l)));
        c = g; }
      gl_FragColor = vec4(c, base.a);
    }`);

  let smaa = null; try { if (THREE.SMAAPass) smaa = new THREE.SMAAPass(16, 16); } catch {}
  // Ordre : … GTAO → SSR → flou de caméra → rayons → (halo, flou radial existants) → OutputPass → étalonnage/profondeur de champ → SMAA
  const ia = composer.passes.indexOf(ao); composer.insertPass(ssr, ia + 1); composer.insertPass(mb, ia + 2); composer.insertPass(rays, ia + 3);
  composer.addPass(grade); if (smaa) composer.addPass(smaa);
  const P = { ssr, mblur: mb, rays, grade, smaa };
  let dead = false;
  const apply = () => { ssr.enabled = !dead && S.ssr; mb.enabled = false; rays.enabled = false; grade.enabled = !dead && (S.grade || S.dof); if (smaa) smaa.enabled = !dead && S.smaa; };
  apply();

  /* --- Chaque image, juste avant composer.render() --- */
  const prevPos = new THREE.Vector3(), prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), sunV = new THREE.Vector3(), camD = new THREE.Vector3(); let hasPrev = false, lastT = 0, mbA = 0, raysA = 0, dofA = 0;
  const SUN = ctx.sun ? ctx.sun.clone().normalize() : null;
  function pre() {
    if (dead) return; shared(); res.set(composer.renderTarget1.width, composer.renderTarget1.height);
    const now = performance.now(), dt = lastT ? Math.min(0.25, (now - lastT) / 1000) : 1 / 60; lastT = now;
    const st = ctx.state, car = ctx.car || { v: 0 }, racing = st === "race" && !ctx.crashed, tun = !!(ctx.inTunnel && ctx.inTunnel());
    camera.updateMatrixWorld(); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (ssr.enabled) { ssr.uniforms.uProj.value.copy(camera.projectionMatrix); ssr.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse); }
    // Flou de caméra : obturateur de 1/120 s quelle que soit la fluidité, de 45 à 85 m/s (comme le flou radial validé)
    const mbT = S.mblur && racing && ctx.view !== 1 ? 0.35 * Math.max(0, Math.min(1, (car.v - 45) / 40)) : 0; mbA += (mbT - mbA) * Math.min(1, dt * 4);
    const jump = prevPos.distanceTo(camera.position) > Math.max(6, Math.abs(car.v) * dt * 3); prevPos.copy(camera.position);   // caméra replacée : pas de flou sur cette image
    mb.enabled = mbA > 0.01 && hasPrev && !jump; if (mb.enabled) { mb.uniforms.uInvVP.value.copy(vp).invert(); mb.uniforms.uPrevVP.value.copy(prevVP); mb.uniforms.uAmt.value = mbA * Math.min(1.5, (1 / 60) / Math.max(window.ARC_UX_DT || dt, 1 / 240)); }   // ARC_UX_DT : durée d'image imposée (captures de test)
    prevVP.copy(vp); hasPrev = st === "race" || st === "lights";
    // Rayons : soleil devant soi (même hors du cadre, juste au-dessus), jamais sous la pluie ni dans le tunnel
    let rT = 0;
    if (S.rays && SUN && !wet && !tun) { camera.getWorldDirection(camD); const k = camD.dot(SUN); if (k > 0.15) { sunV.copy(camera.position).addScaledVector(SUN, 3000).project(camera);
      const u = sunV.x * .5 + .5, v = sunV.y * .5 + .5; rays.uniforms.uSun.value.set(u, v); const off = Math.max(0, Math.abs(u - .5) - .5, Math.abs(v - .5) - .5); rT = 0.55 * Math.max(0, Math.min(1, (k - 0.15) / 0.45)) * Math.max(0, 1 - off / 1.4); } }   // soleil haut (≈ 40°) : souvent au-dessus du cadre
    raysA += (rT - raysA) * Math.min(1, dt * 3); rays.enabled = raysA > 0.005; rays.uniforms.uI.value = raysA; rays.uniforms.uAsp.value = res.x / res.y;
    flare.forEach((f) => (f.visible = !tun));
    // Profondeur de champ : menus, pause (image figée : réglée d'un coup) et arrivée, jamais en course
    const dT = S.dof && (st === "menu" || st === "end" || st === "pause") ? 1 : 0; dofA = st === "pause" ? dT : dofA + (dT - dofA) * Math.min(1, dt * 2.5);
    grade.uniforms.uDof.value = dofA; grade.uniforms.uGrade.value = S.grade ? 1 : 0; grade.uniforms.uFar.value = camera.far; grade.uniforms.uNear.value = camera.near;
    grade.uniforms.uFocus.value = camera.position.distanceTo(ctx.player.position);
    grade.enabled = S.grade || dofA > 0.01;
  }
  return {
    pre, P, composer,   // composer exposé pour le banc de mesure (?arcdebug)
    info: () => ({ flou: +mbA.toFixed(3), rayons: +raysA.toFixed(3), profondeur: +dofA.toFixed(3), off: dead }),
    get set() { return { ...S }; },
    set(k, on) { if (!(k in S)) return; S[k] = !!on; apply(); try { localStorage.setItem(ARC_UX_KEY, JSON.stringify(S)); } catch {} },
    // Réglage automatique, niveau 1 : tout coupé, sans recompilation (passes simplement sautées)
    off() { dead = true; apply(); mb.enabled = rays.enabled = false; flare.forEach((f) => (f.visible = true)); },
    // Préparation pendant l'écran de chargement : une image avec toutes les passes actives compile leurs programmes (et les normales repérées)
    warm() { tagCar(); findDecals(); shared(); if (ctx.lum) ao.blendIntensity = Math.min(aoBlend0, 0.4); const was = composer.passes.map((p) => p.enabled); [ssr, mb, rays, grade, smaa].forEach((p) => p && (p.enabled = true));
      mb.uniforms.uAmt.value = 0; rays.uniforms.uI.value = 0.01; grade.uniforms.uDof.value = 0.5;
      try { composer.render(); } catch (e) { console.warn("Ultra :", e); }
      composer.passes.forEach((p, k) => (p.enabled = was[k])); apply(); },
  };
}
