
/* ======================= Jeu caché : fantômes des autres joueurs =======================
   Le tour d'un joueur est gardé sous forme de « trace » : le temps de passage tous les 10 m le long de la piste
   (depuis la case de grille), plus un écart latéral grossier (au quart de mètre) pour que le fantôme ne roule pas au milieu.
   Encodage compact : nombres entiers à longueur variable (LEB128), écarts de temps en centièmes, puis base64 avec le préfixe « g1. ».
   Monza ou Spa : environ 1,5 à 2 Ko de texte. Trois adversaires possibles sur l'écran de départ : le vainqueur du GP (par défaut),
   le record en ligne (meilleur temps du circuit avec trace, Supabase) et mon record (trace gardée dans ce navigateur),
   avec la possibilité de garder aussi le vainqueur (deux fantômes). Rien ne change au chrono ni au classement. */
const AF_STEP = 10, AF_MAX = 8000, AF_OPP_KEY = "f1duel:arcade:opp";
// Couleur du fantôme joueur : la plus éloignée de celle du vainqueur (cyan, rose ou vert anis), pour ne jamais les confondre
function afColorFor(winner) {
  const rgb = (h) => { const n = parseInt(String(h).replace("#", "").padEnd(6, "0").slice(0, 6), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; }, w = rgb(winner);
  return ["#3ee0ff", "#ff5fd2", "#c8ff3e"].map((c) => [c, rgb(c).reduce((a, v, k) => a + (v - w[k]) ** 2, 0)]).sort((a, b) => b[1] - a[1])[0][0];
}

function afVarPush(out, v) { v = Math.max(0, Math.round(v)); while (v >= 128) { out.push((v & 127) | 128); v = Math.floor(v / 128); } out.push(v); }
function afEncode(rec) {
  // rec : { s: [0, 10, 20, …, sEnd] (m), t: […] (s), lat: […] (m) } ; les marques sont tous les AF_STEP m, la dernière est l'arrivée
  const n = rec.s.length; if (n < 3) return null;
  const out = []; afVarPush(out, 1); afVarPush(out, AF_STEP); afVarPush(out, n); afVarPush(out, rec.s[n - 1] * 100);
  let prev = 0; for (let k = 1; k < n; k++) { const c = Math.round(rec.t[k] * 100); afVarPush(out, c - prev); prev = Math.max(prev, c); }
  for (let k = 0; k < n; k++) out.push(Math.max(-127, Math.min(127, Math.round(rec.lat[k] * 4))) & 255);
  let b = ""; out.forEach((x) => (b += String.fromCharCode(x)));
  const str = "g1." + btoa(b); return str.length <= AF_MAX ? str : null;
}
function afDecode(str, ms) {
  try {
    if (typeof str !== "string" || str.length > AF_MAX || !/^g1\.[A-Za-z0-9+/=]+$/.test(str)) return null;
    const b = atob(str.slice(3)), by = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) by[k] = b.charCodeAt(k);
    let p = 0; const rd = () => { let v = 0, m = 1, x; do { if (p >= by.length) throw 0; x = by[p++]; v += (x & 127) * m; m *= 128; } while (x & 128 && m < 2 ** 35); return v; };
    if (rd() !== 1) return null; const step = rd(), n = rd(), sEnd = rd() / 100;
    if (step < 1 || n < 3 || n > 3000 || sEnd <= 0) return null;
    const s = new Float32Array(n), t = new Float32Array(n), lat = new Float32Array(n);
    let c = 0; for (let k = 1; k < n; k++) { c += rd(); t[k] = c / 100; s[k] = k === n - 1 ? sEnd : k * step; }
    if (p + n > by.length) return null;
    for (let k = 0; k < n; k++) { const v = by[p++]; lat[k] = (v > 127 ? v - 256 : v) / 4; }
    if (s[n - 2] >= sEnd || (sEnd - s[n - 2]) > step + 0.01) return null;
    // Le temps de la trace doit être celui du classement (à un dixième près), sinon on l'écarte
    if (ms != null && Math.abs(t[n - 1] * 1000 - ms) > 100) return null;
    return { s, t, lat, n, sEnd, total: t[n - 1] };
  } catch { return null; }
}
// Enregistrement pendant la course : temps de passage interpolé à chaque marque de 10 m (on ne garde que les progrès, un recul est ignoré)
function afRecorder() {
  const R = { s: [0], t: [0], lat: [0] }; let ls = 0, lt = 0, ll = 0, started = false;
  return {
    push(s, t, lat) {
      if (!started) { started = true; R.lat[0] = lat; ls = 0; lt = t; ll = lat; return; }
      if (!(s > ls)) return;
      for (let m = (Math.floor(ls / AF_STEP) + 1) * AF_STEP; m <= s; m += AF_STEP) { const f = (m - ls) / (s - ls); R.s.push(m); R.t.push(lt + (t - lt) * f); R.lat.push(ll + (lat - ll) * f); }
      ls = s; lt = t; ll = lat;
    },
    end(sEnd, t, lat) {
      while (R.s.length > 1 && R.s[R.s.length - 1] >= sEnd) { R.s.pop(); R.t.pop(); R.lat.pop(); }
      R.s.push(sEnd); R.t.push(t); R.lat.push(lat); return afEncode(R);
    },
  };
}
// Lecture d'une trace : distance à l'instant t, temps de passage à la distance s, écart latéral à la distance s
function afPlayer(tr) {
  const { s, t, lat, n } = tr;
  const seg = (a, v) => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return Math.max(0, lo - 1); };
  return {
    total: tr.total, sEnd: tr.sEnd,
    at(tt) { if (!(tt > 0)) return 0; if (tt >= t[n - 1]) return s[n - 1]; const i = seg(t, tt), f = (tt - t[i]) / ((t[i + 1] - t[i]) || 1); return s[i] + (s[i + 1] - s[i]) * f; },
    timeAt(ss) { if (ss <= 0) return 0; if (ss >= s[n - 1]) return t[n - 1]; const i = seg(s, ss), f = (ss - s[i]) / ((s[i + 1] - s[i]) || 1); return t[i] + (t[i + 1] - t[i]) * f; },
    latAt(ss) { if (ss <= 0) return lat[0]; if (ss >= s[n - 1]) return lat[n - 1]; const i = seg(s, ss), f = (ss - s[i]) / ((s[i + 1] - s[i]) || 1); return lat[i] + (lat[i + 1] - lat[i]) * f; },
  };
}

/* --- Stockage : mon record (ce navigateur) et record en ligne --- */
const afMineKey = (c) => `f1duel:arcade:ghost:${c}`;
function afMineGet(c) { try { const v = JSON.parse(localStorage.getItem(afMineKey(c))); return v && afDecode(v.trace, v.ms) ? v : null; } catch { return null; } }
function afMineSave(c, rec) { const old = afMineGet(c); if (old && old.ms <= rec.ms) return false; try { localStorage.setItem(afMineKey(c), JSON.stringify(rec)); return true; } catch { return false; } }
// Meilleur temps en ligne qui a une trace. Tant que la colonne « trace » n'existe pas, la base répond une erreur : pas de fantôme en ligne, sans rien afficher
async function afOnlineBest(c) {
  if (typeof arcOnline !== "function" || !arcOnline()) return null;
  try {
    const r = await fetch(`${ARC_BOARD.url}/rest/v1/arcade_scores?select=name,ms,lvl,trace&circuit=eq.${encodeURIComponent(c)}&trace=not.is.null&order=ms.asc&limit=3`, { headers: arcBoardHeaders() });
    if (!r.ok) return null;
    const rows = await r.json(); return (Array.isArray(rows) ? rows : []).find((x) => afDecode(x.trace, x.ms)) || null;
  } catch { return null; }
}
function afOppLoad() { try { const v = JSON.parse(localStorage.getItem(AF_OPP_KEY)); if (v) return { opp: ["gp", "web", "moi"].includes(v.opp) ? v.opp : "gp", both: !!v.both }; } catch {} return { opp: "gp", both: false }; }
function afOppSave(o) { try { localStorage.setItem(AF_OPP_KEY, JSON.stringify(o)); } catch {} }

/* --- Second fantôme dans la scène : clone du fantôme du vainqueur (mêmes formes, même programme graphique), seule la couleur change --- */
function afCloneGhost(THREE, ghost, color) {
  const g = ghost.clone(true), mats = new Map(), col = new THREE.Color(color);
  g.traverse((o) => { if (!o.isMesh) return; const one = (m) => { if (!m) return m; if (!mats.has(m)) { const c = m.clone(); if (c.color) c.color.copy(col); mats.set(m, c); } return mats.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
  g.visible = false; g.rotation.order = "YXZ"; g.userData.mats = [...mats.values()]; return g;
}
// Pseudo au-dessus du fantôme : simple étiquette HTML placée à l'écran (pas de nouvelle matière 3D, donc rien à préparer en pleine course)
function afTagPlace(el, obj, camera, W, H, v3) {
  if (!el) return;
  if (!obj.visible) { if (!el.hidden) el.hidden = true; return; }
  v3.copy(obj.position); v3.y += 1.7; const d = v3.distanceTo(camera.position); v3.project(camera);
  const on = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && d < 160;
  if (el.hidden === on) el.hidden = !on; if (!on) return;
  el.style.transform = `translate(${((v3.x + 1) / 2 * W).toFixed(1)}px, ${((1 - v3.y) / 2 * H).toFixed(1)}px) translate(-50%, -100%)`;
}

/* --- Choix de l'adversaire sur l'écran de départ --- */
function afOppHtml(st, fmt, esc) {
  const it = (k, label, sub, ok) => `<button class="a-opp ${st.opp === k ? "on" : ""}" role="radio" aria-checked="${st.opp === k}" data-opp="${k}" ${ok ? "" : "disabled"}><b>${label}</b><span>${sub}</span></button>`;
  return it("gp", "VAINQUEUR DU GP", "niveau choisi", true)
    + it("web", "RECORD EN LIGNE", st.web ? `${esc(st.web.name)} · ${fmt(st.web.ms / 1000)}` : st.webWait ? "chargement…" : "aucun pour l'instant", !!st.web)
    + it("moi", "MON RECORD", st.mine ? fmt(st.mine.ms / 1000) : "pas encore de tour", !!st.mine)
    + (st.opp !== "gp" ? `<label class="a-oppboth"><input type="checkbox" data-oppboth ${st.both ? "checked" : ""}> Garder aussi le vainqueur</label>` : "");
}
