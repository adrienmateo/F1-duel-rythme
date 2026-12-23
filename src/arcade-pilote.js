/* ======================= Jeu caché : poste de pilotage (arcade-pilote.js) =======================
   Manette (Gamepad API), volant à écran en vue cockpit, bandeau compact en vue arrière / T-cam, secteurs façon télévision.
   arcOpen (arcade.js) crée le poste avec arcPilot(ctx) et l'appelle à quelques endroits seulement :
   input() à chaque image, build() avant la préparation des programmes graphiques, frame() à chaque image,
   sector() au passage d'un secteur, rumble() sur vibreurs et chocs, close() en quittant.
   Formes et couleurs génériques : aucune marque réelle. Interface mise à jour au plus 15 fois par seconde. */
const ARC_PAD_KEY = "f1duel:arcade:pad";
// Boutons de la disposition « standard » du navigateur (Xbox / PlayStation / génériques reconnus)
const ARC_PAD_MAP = [
  [7, "RT", "R2", "Accélérer (progressif)"],
  [6, "LT", "L2", "Freiner (progressif)"],
  ["ax", "Stick gauche", "Stick gauche", "Tourner"],
  [0, "A", "Croix", "DRS · Départ dans les menus", "drs"],
  [1, "B", "Rond", "Boost (maintenu)", "ers"],
  [3, "Y", "Triangle", "Changer de vue"],
  [9, "Start", "Options", "Pause"],
];
function arcPadLoad() { const d = { sens: 1, inv: false, rumble: true }; try { const v = JSON.parse(localStorage.getItem(ARC_PAD_KEY)); if (v) return { sens: Math.max(0.5, Math.min(1.6, +v.sens || 1)), inv: !!v.inv, rumble: v.rumble !== false }; } catch {} return d; }

function arcPilot(ctx) {
  const { root, touch } = ctx, ps = arcPadLoad();
  const savePs = () => { try { localStorage.setItem(ARC_PAD_KEY, JSON.stringify(ps)); } catch {} };
  const hook = (n) => { try { return ctx.hook ? ctx.hook(n) : null; } catch { return null; } };
  const call = (n, ...a) => { const f = hook(n); if (f) { try { f(...a); } catch {} } };
  const fmt3 = (d) => `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(3).replace(".", ",")} s`;
  const fmtS = (s) => `${s.toFixed(3).replace(".", ",")} s`;
  const fmt2 = (d) => `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(2).replace(".", ",")}`;
  const PS = (id) => /playstation|dualsense|dualshock|054c/i.test(id || "") || /^wireless controller/i.test(id || "");

  /* --- Interface : bandeau compact (vue arrière, T-cam), message manette, passage de secteur --- */
  const dash = document.createElement("div"); dash.className = "a-dash"; dash.hidden = true; dash.setAttribute("aria-hidden", "true");
  dash.innerHTML = `<div class="a-leds">${"<i></i>".repeat(15)}</div><div class="a-dr"><div class="a-dv"><b data-pk="spd">0</b><small>KM/H</small></div><b class="a-dg" data-pk="gear">N</b><div class="a-dx"><span class="a-drs" data-pk="drs">DRS</span><span class="a-ers" data-pk="ersw"><i data-pk="ers"></i></span></div></div>`;
  const msg = document.createElement("div"); msg.className = "a-padmsg"; msg.hidden = true; msg.setAttribute("role", "status");
  const pop = document.createElement("div"); pop.className = "a-secpop"; pop.hidden = true; pop.setAttribute("aria-live", "polite");
  root.append(dash, msg, pop);
  const pk = (k, el = root) => el.querySelector(`[data-pk="${k}"]`);
  const leds = [...dash.querySelectorAll(".a-leds i")], dSpd = pk("spd", dash), dGear = pk("gear", dash), dDrs = pk("drs", dash), dErsW = pk("ersw", dash), dErs = pk("ers", dash);
  let msgT = 0, popT = 0;
  const say = (t) => { msg.textContent = t; msg.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => (msg.hidden = true), 2600); };

  /* --- Réglages : section « Manette » dans « Commandes » --- */
  const setBox = root.querySelector(".a-set"), note = setBox && setBox.querySelector(".a-note");
  const padSet = document.createElement("div"); padSet.className = "a-gfx a-padset";
  padSet.innerHTML = `<h3>MANETTE</h3><p class="a-hint" data-pk="pst"></p>
    <div class="a-sens"><label for="arc-psens">Direction (manette)</label><input id="arc-psens" type="range" min="0.5" max="1.6" step="0.05"><span data-pk="psv"></span></div>
    <label class="a-opt small"><input type="checkbox" id="arc-pinv"><span>Inverser la direction</span></label>
    <label class="a-opt small"><input type="checkbox" id="arc-prum"><span>Vibrations sur les vibreurs et les chocs (si la manette en a)</span></label>
    <details class="a-pmap"><summary>Voir les boutons</summary><ul data-pk="pmap"></ul><p class="a-hint">Appuie sur un bouton : sa ligne s'allume.</p></details>`;
  if (setBox) setBox.insertBefore(padSet, note || null);
  const pSens = padSet.querySelector("#arc-psens"), pSv = pk("psv", padSet), pSt = pk("pst", padSet), pMap = pk("pmap", padSet);
  const sv = () => (pSv.textContent = `×${(+ps.sens).toFixed(2).replace(".", ",")}`);
  pSens.value = ps.sens; sv(); padSet.querySelector("#arc-pinv").checked = ps.inv; padSet.querySelector("#arc-prum").checked = ps.rumble;
  pSens.addEventListener("input", () => { ps.sens = +pSens.value; sv(); savePs(); });
  padSet.querySelector("#arc-pinv").addEventListener("change", (e) => { ps.inv = e.target.checked; savePs(); });
  padSet.querySelector("#arc-prum").addEventListener("change", (e) => { ps.rumble = e.target.checked; savePs(); if (ps.rumble) rumble("test"); });
  function renderMap() {
    const sony = PS(cur && cur.id);
    pMap.innerHTML = ARC_PAD_MAP.map(([b, x, p, what, need]) => { const off = need && !hook(need === "drs" ? "arcDrsToggle" : "arcErsOn");
      return `<li data-b="${b}" class="${off ? "off" : ""}"><b>${sony ? p : x}</b><span>${what}</span><small>${sony ? x : p}</small></li>`; }).join("");
    pSt.textContent = cur ? `Manette détectée : ${String(cur.id).replace(/\s*\(.*\)\s*$/, "").slice(0, 48) || "manette"}${cur.mapping === "standard" ? "" : " (boutons non reconnus : certains peuvent différer)"}.` : "Aucune manette détectée : branche-la (ou connecte-la en Bluetooth) puis appuie sur un bouton.";
  }
  padSet.querySelector("details").addEventListener("toggle", renderMap);

  /* --- Manette --- */
  let cur = null, prev = [], known = "", ersHeld = false, trig = { 2: false, 5: false }, lastRum = 0;
  const pick = () => { if (!navigator.getGamepads) return null; let list = []; try { list = [...navigator.getGamepads()].filter((g) => g && g.connected); } catch {} return list.find((g) => g.mapping === "standard") || list[0] || null; };
  function input() {
    const gp = pick(), was = cur; cur = gp;
    if (!gp) { if (was) { say("Manette déconnectée"); prev = []; if (ersHeld) { ersHeld = false; call("arcErsOn", false); } if (ctx.state === "race") ctx.pause(); if (!padSet.closest("[hidden]")) renderMap(); } return null; }
    if (gp.id !== known) { known = gp.id; say(PS(gp.id) ? "Manette PlayStation connectée" : "Manette connectée"); if (!padSet.closest("[hidden]")) renderMap(); }
    const bv = (n) => { const b = gp.buttons[n]; return b ? (b.value || (b.pressed ? 1 : 0)) : 0; };
    let rt = bv(7), lt = bv(6);
    // Disposition non standard : gâchettes souvent en axes (−1 au repos). On ne s'en sert qu'une fois vues au repos, sinon 0 = mi-course.
    if (gp.mapping !== "standard" && gp.axes.length >= 6) for (const [a, k] of [[5, "rt"], [2, "lt"]]) { const v = gp.axes[a]; if (v <= -0.9) trig[a] = true; if (trig[a]) { const t = Math.max(0, (v + 1) / 2); if (k === "rt") rt = Math.max(rt, t); else lt = Math.max(lt, t); } }
    // Direction : zone morte, puis courbe douce (précise au centre, pleine en bout de course)
    const ax = gp.axes[0] || 0, a = Math.abs(ax), DZ = 0.1; let steer = 0;
    if (a > DZ) { const n = Math.min(1, (a - DZ) / (1 - DZ)); steer = -Math.sign(ax) * (0.35 * n + 0.65 * n * n) * 1.3 * ps.sens * (ps.inv ? -1 : 1); }
    const on = (n) => bv(n) > 0.5, edge = (n) => on(n) && !(prev[n] > 0.5), up = (n) => !on(n) && prev[n] > 0.5, st = ctx.state;
    if (edge(3)) ctx.nextView();
    if (edge(9)) { if (st === "race" || st === "lights") ctx.pause(); else if (st === "pause") ctx.resume(); }
    if (edge(0)) { if ((st === "menu" || st === "end") && ctx.canStart()) ctx.start(); else if (st === "race") call("arcDrsToggle"); }
    if (st === "race") { if (edge(1)) { ersHeld = true; call("arcErsOn", true); } else if (up(1) && ersHeld) { ersHeld = false; call("arcErsOn", false); } }
    else if (ersHeld) { ersHeld = false; call("arcErsOn", false); }
    // « Voir les boutons » ouvert : la ligne du bouton appuyé s'allume
    if (pMap.offsetParent) pMap.querySelectorAll("li").forEach((li) => li.classList.toggle("on", li.dataset.b === "ax" ? a > DZ : on(+li.dataset.b) || (+li.dataset.b === 7 && rt > 0.5) || (+li.dataset.b === 6 && lt > 0.5)));
    for (let n = 0; n < gp.buttons.length; n++) prev[n] = bv(n);
    return { steer, thr: rt, brk: lt };
  }
  function rumble(kind, k = 1) {
    if (!ps.rumble || !cur) return; const va = cur.vibrationActuator; if (!va || !va.playEffect) return;
    const now = performance.now(); if (kind === "kerb" && now - lastRum < 110) return; lastRum = now;
    const e = { kerb: [70, 0.45, 0.08], hit: [120, 0.35, Math.min(1, Math.max(0.2, (k - 6) / 22))], crash: [420, 1, 1], test: [180, 0.6, 0.4] }[kind]; if (!e) return;
    const type = va.effects && !va.effects.includes("dual-rumble") ? va.effects[0] : "dual-rumble";
    try { const r = va.playEffect(type, { startDelay: 0, duration: e[0], weakMagnitude: e[1], strongMagnitude: e[2] }); if (r && r.catch) r.catch(() => {}); } catch {}
  }

  /* --- Volant 3D (vue cockpit) : plaque carbone, deux poignées, écran au centre, voyants de régime en haut, boutons de couleur --- */
  let wheel = null, spin = null, scr = null, sctx = null, stex = null;
  function build(THREE, scene, camera) {
    const lin = (h) => new THREE.Color().setHex(h).convertSRGBToLinear();
    const body = new THREE.MeshStandardMaterial({ color: lin(0x1b1d22), roughness: 0.55, metalness: 0.25, fog: false });
    const grip = new THREE.MeshStandardMaterial({ color: lin(0x0d0e10), roughness: 0.95, metalness: 0, fog: false });
    const sh = new THREE.Shape(), R = 0.018, w = 0.105, top = 0.062, bot = -0.05;
    // Plaque : haut droit, flancs qui descendent vers les poignées, bas étroit
    sh.moveTo(-w + R, top); sh.lineTo(w - R, top); sh.quadraticCurveTo(w, top, w + 0.004, top - R);
    sh.lineTo(w + 0.012, -0.012); sh.quadraticCurveTo(w + 0.006, bot, w - 0.03, bot); sh.lineTo(-w + 0.03, bot);
    sh.quadraticCurveTo(-w - 0.006, bot, -w - 0.012, -0.012); sh.lineTo(-w - 0.004, top - R); sh.quadraticCurveTo(-w, top, -w + R, top);
    const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 6 }), body);
    plate.position.z = -0.018;
    spin = new THREE.Group(); spin.add(plate);
    for (const s of [-1, 1]) { const g = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.075, 4, 10), grip); g.position.set(s * 0.128, 0.0, -0.006); g.rotation.z = s * 0.12; spin.add(g); }
    // Boutons et molettes de couleur (génériques)
    const btn = (c, x, y, r = 0.0075) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.006, 14), new THREE.MeshBasicMaterial({ color: lin(c), fog: false })); m.rotation.x = Math.PI / 2; m.position.set(x, y, 0.004); spin.add(m); };
    btn(0xe10600, -0.088, 0.03); btn(0x2f7bff, -0.088, 0.006); btn(0xf2c200, 0.088, 0.03); btn(0x4ade80, 0.088, 0.006);
    btn(0x9aa0aa, -0.05, -0.036, 0.011); btn(0x9aa0aa, 0.05, -0.036, 0.011); btn(0xffffff, 0, -0.04, 0.006);
    // Écran + bande de voyants : une seule image (canevas) mise à jour au plus 15 fois par seconde
    scr = document.createElement("canvas"); scr.width = 384; scr.height = 224; sctx = scr.getContext("2d");
    stex = new THREE.CanvasTexture(scr); stex.colorSpace = THREE.SRGBColorSpace; stex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.144, 0.084), new THREE.MeshBasicMaterial({ map: stex, fog: false, toneMapped: false }));
    face.position.set(0, 0.014, 0.0045); spin.add(face);
    wheel = new THREE.Group(); wheel.add(spin);
    // Placé devant la caméra cockpit, un peu bas, incliné vers le pilote
    wheel.position.set(0, -0.2, -0.5); wheel.rotation.x = -0.28; wheel.scale.setScalar(touch ? 0.9 : 0.78); if (touch) wheel.position.y = -0.21;
    wheel.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 5; } });
    if (!camera.parent) scene.add(camera);
    camera.add(wheel); drawScreen(true);
    // Visible pendant la préparation des programmes graphiques (pas d'à-coup au premier passage en cockpit), masqué dès la première image
    wheel.visible = true;
  }
  const LED_C = (k) => (k < 5 ? "#3be37a" : k < 10 ? "#ff3b30" : "#b26bff");
  function drawScreen(force) {
    if (!sctx) return; const c = sctx, W = scr.width, H = scr.height, d = info;
    c.fillStyle = "#07080a"; c.fillRect(0, 0, W, H);
    // Voyants de régime
    const lit = d.lit, flash = d.max && Math.floor(performance.now() / 90) % 2;
    for (let k = 0; k < 15; k++) { const x = 22 + k * (W - 44) / 14; c.beginPath(); c.arc(x, 18, 9, 0, 7); c.fillStyle = flash ? "#2f7bff" : k < lit ? LED_C(k) : "#1d2027"; c.fill(); }
    // Écran
    c.fillStyle = "#0f1217"; c.beginPath(); c.roundRect ? c.roundRect(10, 40, W - 20, H - 50, 12) : c.rect(10, 40, W - 20, H - 50); c.fill();
    c.textBaseline = "middle"; c.textAlign = "center"; c.fillStyle = "#f4f5f7";
    c.font = "700 92px ui-monospace, Menlo, monospace"; c.fillText(d.gear, W / 2, 112);
    c.textAlign = "left"; c.font = "700 40px ui-monospace, Menlo, monospace"; c.fillText(d.spd, 26, 88);
    c.font = "600 16px system-ui, sans-serif"; c.fillStyle = "#a7adb8"; c.fillText("KM/H", 28, 118);
    c.textAlign = "right"; c.font = "700 34px ui-monospace, Menlo, monospace";
    c.fillStyle = d.delta == null ? "#a7adb8" : d.delta < 0 ? "#4ade80" : "#ff6a5f"; c.fillText(d.delta == null ? "--,--" : fmt2(d.delta), W - 24, 88);
    c.font = "600 16px system-ui, sans-serif"; c.fillStyle = "#a7adb8"; c.fillText("FANTÔME", W - 26, 118);
    // Bas d'écran : DRS et batterie
    if (d.drs != null) { const on = d.drs === 2, av = d.drs === 1; c.lineWidth = 3; c.strokeStyle = on || av ? "#4ade80" : "#3a3f4a"; c.fillStyle = on ? "#4ade80" : "transparent";
      c.beginPath(); c.roundRect ? c.roundRect(24, 162, 86, 38, 7) : c.rect(24, 162, 86, 38); if (on) c.fill(); c.stroke();
      c.textAlign = "center"; c.font = "800 22px system-ui, sans-serif"; c.fillStyle = on ? "#07080a" : av ? "#4ade80" : "#5d6370"; c.fillText("DRS", 67, 182); }
    if (d.ers != null) { const x = 128, y = 170, w = W - 152, h = 22; c.fillStyle = "#1d2027"; c.fillRect(x, y, w, h); c.fillStyle = d.ersOn ? "#f2c200" : "#2f7bff"; c.fillRect(x, y, w * d.ers, h);
      c.textAlign = "left"; c.font = "600 14px system-ui, sans-serif"; c.fillStyle = "#a7adb8"; c.fillText(d.ersOn ? "BOOST" : "BATTERIE", x, y - 12); }
    stex.needsUpdate = true;
  }

  /* --- Image : volant (chaque image), interface (15 fois par seconde au plus) --- */
  const info = { spd: "0", gear: "N", lit: 0, max: false, delta: null, drs: null, ers: null, ersOn: false };
  let acc = 1, dashOn = false, sh = {};
  function frame(dt) {
    const st = ctx.state, cock = ctx.view === 1 && st !== "menu";
    if (wheel) { if (wheel.visible !== cock) wheel.visible = cock; if (cock) spin.rotation.z = Math.max(-1.5, Math.min(1.5, ctx.steerS)) * 0.9; }
    if ((acc += dt) < 1 / 15) return; acc = 0;
    const car = ctx.car, gb = ctx.gb;
    info.spd = String(Math.round(Math.abs(car.v) * 3.6)); info.gear = car.v < -0.3 ? "R" : car.v < 0.5 ? "N" : String(gb.g);
    const f = (gb.rpm - 10200) / 2300; info.lit = Math.max(0, Math.min(15, Math.round(f * 15))); info.max = st === "race" && gb.rpm >= 12450;
    info.delta = st === "race" ? ctx.delta : null;
    // DRS / batterie : affichés seulement si la conduite les fournit (car.drs, car.drsZone, car.ers, car.ersOn)
    info.drs = "drs" in car || "drsZone" in car ? (car.drs ? 2 : car.drsZone ? 1 : 0) : null;
    info.ers = typeof car.ers === "number" ? Math.max(0, Math.min(1, car.ers > 1 ? car.ers / 100 : car.ers)) : null; info.ersOn = !!car.ersOn;
    const want = (st === "race" || st === "lights") && !cock;
    if (want !== dashOn) { dashOn = want; dash.hidden = !want; }
    dash.classList.toggle("nodx", info.drs == null && info.ers == null);
    if (want) {
      if (sh.spd !== info.spd) dSpd.textContent = sh.spd = info.spd;
      if (sh.gear !== info.gear) dGear.textContent = sh.gear = info.gear;
      const lk = info.max ? -1 : info.lit; if (sh.lit !== lk) { sh.lit = lk; dash.classList.toggle("max", info.max); leds.forEach((l, k) => l.classList.toggle("on", k < info.lit)); }
      const dk = info.drs == null ? "na" : ["", "av", "on"][info.drs]; if (sh.drs !== dk) { sh.drs = dk; dDrs.className = "a-drs " + dk; }
      const ek = info.ers == null ? "na" : Math.round(info.ers * 50) + (info.ersOn ? "b" : ""); if (sh.ers !== ek) { sh.ers = ek; dErsW.classList.toggle("na", info.ers == null); dErsW.classList.toggle("boost", info.ersOn); if (info.ers != null) dErs.style.width = `${Math.round(info.ers * 100)}%`; }
    }
    if (cock) drawScreen();
  }

  /* --- Secteurs façon télévision : violet = record du circuit, vert = meilleur de la session, jaune = plus lent --- */
  const sess = [];
  function sector(k, you, gh, best) {
    const rec = best && best[k], sb = sess[k];
    const cls = !rec || you < rec ? "p" : !sb || you < sb ? "g" : "y";
    if (!sb || you < sb) sess[k] = you;
    const ref = rec || gh, d = you - ref;
    pop.className = "a-secpop " + cls;
    pop.innerHTML = `<b>S${k + 1}</b><span>${fmtS(you)}</span><em>${fmt3(d)}</em><small>${rec ? "ton record" : "fantôme"}</small>`;
    pop.hidden = false; clearTimeout(popT); popT = setTimeout(() => (pop.hidden = true), 2800);
    return cls;
  }
  function close() { clearTimeout(msgT); clearTimeout(popT); if (ersHeld) call("arcErsOn", false); }
  return { input, build, frame, sector, rumble, close, renderMap };
}
