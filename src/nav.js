
/* ======================= Parcours : accueil « Choisis ton Grand Prix », adresses, chapitres plein écran sur mobile ======================= */
// Adresses : #<lieu>-<année> pour un GP, #<lieu>-<année>/<chapitre> pour un chapitre (mobile).
// Le bouton retour du navigateur ou du téléphone suit toujours le parcours.
const NAV = { home: false, homeWait: [], chap: null, slots: {}, seen: new Map(), settleT: 0, introDone: false };
const CHAPTERS = [
  { id: "moments", sec: "moments", k: "Les moments" },
  { id: "course", sec: "course", k: "La course" },
  { id: "duels", sec: "duels", k: "Les duels" },
  { id: "pneus", sec: "strategies", k: "Stratégies" },
  { id: "explorer", sec: "explorer", k: "Explorer" },
];
const slugify = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const slugOf = (r) => `${slugify(r.location || r.circuit_short_name || r.country_name)}-${r.year}`;
const parseHash = () => { const [g, c] = decodeURIComponent(location.hash.slice(1)).split("/"); return { g: g || "", c: c || "" }; };
function navGo(hash, replace) { if (NAV.chap && hash.includes("/") && location.hash.includes("/")) replace = true; // un seul chapitre dans l'historique
  if (location.hash !== hash) { history[replace ? "replaceState" : "pushState"](null, "", hash || location.pathname); } navRoute(); }
const navGP = (sk, replace) => { const r = RACES.find((x) => x.session_key === +sk); if (r) navGo("#" + slugOf(r), replace); };
// La voiture du haut de page attend que l'accueil soit refermé
const homeClosed = () => (NAV.home ? new Promise((r) => NAV.homeWait.push(r)) : Promise.resolve());

/* --- Accueil --- */
const PAYS = { Australia: "Australie", China: "Chine", Japan: "Japon", Bahrain: "Bahreïn", "Saudi Arabia": "Arabie saoudite", "United States": "États-Unis", Italy: "Italie", Monaco: "Monaco", Spain: "Espagne", Canada: "Canada", Austria: "Autriche", "United Kingdom": "Grande-Bretagne", Hungary: "Hongrie", Belgium: "Belgique", Netherlands: "Pays-Bas", Azerbaijan: "Azerbaïdjan", Singapore: "Singapour", Mexico: "Mexique", Brazil: "Brésil", "United Arab Emirates": "Abu Dhabi", Qatar: "Qatar" };
// Lieux qui ne sont pas dans le pays annoncé par OpenF1 (course de remplacement mal étiquetée)
const LIEU_PAYS = { "Kuala Lumpur": "Malaisie", Sepang: "Malaisie", Imola: "Émilie-Romagne", "Portimão": "Portugal", Istanbul: "Turquie", Mugello: "Toscane", "Nürburg": "Eifel" };
const VILLES = { "Monte Carlo": "Monaco", "Mexico City": "Mexico", "São Paulo": "São Paulo", "Spa-Francorchamps": "Spa", "Miami Gardens": "Miami", "Marina Bay": "Singapour", "Yas Marina": "Abou Dabi", Barcelona: "Barcelone", Montréal: "Montréal" };
const villeFr = (r) => VILLES[r.location] || r.location || "";
const paysFr = (r) => LIEU_PAYS[r.location] || (r.country_name === "United States" && r.location && !/austin/i.test(r.location) ? villeFr(r) : PAYS[r.country_name] || r.country_name);
// Nom affiché d'un GP : pays en français, plus la ville quand le pays a deux courses dans l'année
function gpName(r) {
  const p = paysFr(r), twin = RACES.some((x) => x.session_key !== r.session_key && x.year === r.year && paysFr(x) === p);
  return twin && r.location ? `${p} · ${villeFr(r)}` : p;
}
const dateFr = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
function winnerOf(r) {
  if (r.winner) return r.winner;
  const p = store.get(r.session_key); if (!p) return null;
  const w = p.results.find((x) => x.position === 1 && !x.dnf && !x.dns && !x.dsq), d = w && p.drivers.find((x) => x.driver_number === w.driver_number);
  return d ? { code: d.name_acronym, name: d.last_name || d.name_acronym, color: "#" + (d.team_colour || "898781") } : null;
}
function outlineOf(r) {
  if (r.outline) return r.outline;
  try { return JSON.parse(localStorage.getItem(`f1duel:v4:trace:${r.session_key}`)); } catch { return null; }
}
function outlineSvg(pts, w, h, pad, cls) {
  if (!pts || pts.length < 10) return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true"></svg>`;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sc = Math.min((w - 2 * pad) / (x1 - x0 || 1), (h - 2 * pad) / (y1 - y0 || 1)), ox = (w - (x1 - x0) * sc) / 2, oy = (h - (y1 - y0) * sc) / 2;
  const d = "M" + pts.map(([x, y]) => `${(ox + (x - x0) * sc).toFixed(1)},${(h - (oy + (y - y0) * sc)).toFixed(1)}`).join("L") + "Z";
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}"/></svg>`;
}
/* --- Page de garde : titre, statistique, encart championnat (aucun résultat tant que le choix « révéler » n'est pas fait) --- */
const fmtPts = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
function renderGarde() {
  const st = $("#garde-stats"), n = RACES.length;
  st.hidden = !n;
  if (n) { const b = st.querySelector("[data-to]"); b.dataset.to = String(n); b.textContent = n; st.querySelector("span").textContent = `Grands Prix à revivre en ${$("#year").value}`; }
  if (n && NAV.home) gardeIntro(); // intro rejouée au premier affichage avec des courses chargées
  const box = $("#garde-champ"), year = +$("#year").value;
  champData(year).then((d) => {
    if (year !== +$("#year").value) return; // la saison a changé entre-temps
    box.hidden = !d.races.length;
    if (!d.races.length) { box.innerHTML = ""; return; }
    const seen = champSeen(), head = `<div class="gc-top"><b>Championnat ${d.year}</b><button type="button" id="gc-toggle">${seen ? "Masquer" : "Révéler"}</button></div>`;
    if (!seen) {
      box.innerHTML = head + [1, 2, 3].map((i) => `<div class="gc-row mask"><span>${i}</span><span></span><em></em></div>`).join("");
    } else {
      const { drv } = champStandings(d);
      box.innerHTML = head + drv.slice(0, 3).map((e, i) => `<div class="gc-row"><span>${i + 1}</span><span><i style="background:${e.color}"></i>${esc(e.name)}</span><em>${fmtPts(e.pts)}</em></div>`).join("") + `<button type="button" class="gc-more champ-open">Voir le classement complet</button>`;
    }
    $("#gc-toggle").addEventListener("click", () => { champSet(!seen); renderGarde(); });
  }).catch(() => { box.hidden = true; });
}
// Feux un par un, éteints ensemble, puis le compteur monte : une seule fois par chargement de page
function gardeIntro() {
  if (NAV.introDone || !RACES.length) return; NAV.introDone = true;
  const lights = [...$$("#garde-lights i")], num = $("#garde-stats [data-to]");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const to = +num.dataset.to || 0; num.textContent = "0";
  lights.forEach((l, i) => setTimeout(() => l.classList.add("on"), 200 * (i + 1)));
  setTimeout(() => {
    lights.forEach((l) => l.classList.remove("on"));
    const t0 = performance.now(), ease = (t) => 1 - Math.pow(1 - t, 4);
    const tick = (now) => { const t = Math.min(1, (now - t0) / 1100); num.textContent = Math.round(to * ease(t)); if (t < 1) requestAnimationFrame(tick); else num.textContent = num.dataset.to; };
    requestAnimationFrame(tick);
  }, 200 * lights.length + 300);
}
$("#garde-cta")?.addEventListener("click", () => $("#home-gps")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
function renderHome() {
  const el = $("#home"); if (!el) return;
  $("#home-years").innerHTML = [...$("#year").options].map((o) => `<button data-y="${o.value}" aria-pressed="${o.value === $("#year").value}">${o.value}</button>`).join("");
  $$("#home-years button").forEach((b) => b.addEventListener("click", async () => {
    if (b.dataset.y === $("#year").value || b.classList.contains("wait")) return;
    // La saison affichée reste en place pendant le chargement ; en cas d'échec on y reste, avec un message
    const prev = $("#year").value; b.classList.add("wait"); b.setAttribute("aria-busy", "true");
    let ok = false;
    try { ok = await loadRaces(+b.dataset.y); } catch { ok = false; }
    b.classList.remove("wait"); b.removeAttribute("aria-busy");
    if (!ok) { $("#year").value = prev; toast(`Les Grands Prix ${b.dataset.y} ne sont pas disponibles pour le moment. Réessaie plus tard.`); renderHome(); return; }
    $("#year").value = b.dataset.y; clearTimeout(qT); $("#home-q").value = ""; $("#home-empty").hidden = true;
    renderHome();
  }));
  $("#home-y").textContent = $("#year").value;
  renderGarde();
  if (!RACES.length) { $("#home-row").innerHTML = `<p class="home-empty">Aucun Grand Prix disponible pour le moment.</p>`; $("#home-pick").innerHTML = ""; $("#home-season").innerHTML = ""; $("#home-mark").innerHTML = ""; renderMap([]); $("#home-tools").hidden = true; return; }
  $("#home-tools").hidden = false;
  // Aucun résultat sur l'accueil (pas de spoiler) : le vainqueur se découvre sur la page du GP
  const f = RACES[RACES.length - 1];
  const round = (r) => "R" + String(RACES.indexOf(r) + 1).padStart(2, "0");
  // La saison : une case par GP (pleine = couru, rouge = le dernier, vide = à venir) et le prochain GP
  const season = (SEASON.length ? SEASON : RACES).filter((r) => r.year === f.year);
  const all = [...new Map([...season, ...RACES].map((r) => [r.session_key, r])).values()].sort((a, b) => new Date(a.date_start) - new Date(b.date_start));
  const next = all.find((r) => new Date(r.date_start) > new Date() && !RACES.includes(r));
  const days = next ? Math.ceil((new Date(next.date_start) - Date.now()) / 864e5) : 0;
  $("#home-season").innerHTML = `<div class="hs-dots">${all.map((r, i) => { const done = RACES.includes(r), last = r === f, t = `${done ? round(r) + " · " : ""}${gpName(r)} · ${dateFr(r.date_start)}${done ? "" : " · à venir"}`;
      return done ? `<button class="hs-dot on${last ? " last" : ""}" data-i="${i}" data-go="${r.session_key}" aria-label="${esc(t)}"></button>` : `<span class="hs-dot" data-i="${i}"></span>`; }).join("")}</div>
    <div class="hs-peek" id="hs-peek" aria-live="polite"><div class="hs-peek-in" id="hs-peek-in"></div></div>
    <div class="hs-txt"><span><b>${RACES.length}</b> GP courus sur ${all.length}<span class="hs-hint"> · glisse le doigt sur la saison</span></span>${next ? `<span>Prochain : <b>${esc(gpName(next))}</b> · ${dateFr(next.date_start)}${days <= 14 ? ` · ${days <= 1 ? "demain" : `dans ${days} jours`}` : ""}</span>` : ""}</div>`;
  seasonPeek(all, round);
  renderMap(all);
  const ol = outlineOf(f) || [];
  $("#home-mark").innerHTML = ol.length >= 10 ? outlineSvg(ol, 260, 130, 8, "hm-map") : "";
  // Rangée de la saison : un bouton par GP, les GP à venir sont grisés et ne se choisissent pas
  const mois = (r) => new Date(r.date_start).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
  $("#home-row").innerHTML = all.map((r) => RACES.includes(r)
    ? `<div role="listitem"><button type="button" class="gp${r === f ? " last" : ""}" data-sk="${r.session_key}"><small>${mois(r)}${r === f ? " · dernier" : ""}</small>${outlineSvg(outlineOf(r), 64, 40, 4, "gp-map")}<b>${esc(gpName(r))}</b></button></div>`
    : `<div role="listitem"><span class="gp soon" aria-disabled="true"><small>${mois(r)} · à venir</small>${outlineSvg(outlineOf(r), 64, 40, 4, "gp-map")}<b>${esc(gpName(r))}</b></span></div>`).join("");
  $$("#home-row .gp[data-sk]").forEach((b) => b.addEventListener("click", () => pickGP(b.dataset.sk)));
  pickGP(RACES.some((r) => r.session_key === NAV.pick) ? NAV.pick : f.session_key);
}
// Recherche sans accents ni majuscules, parmi les GP courus
const flat = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
function findGP(q) {
  const k = flat(q); if (!k) return null;
  return RACES.find((r) => flat(`${gpName(r)} ${villeFr(r)} ${r.location || ""}`).includes(k)) || null;
}
// Accroche sans résultat : nombre de tours, pluie. Chaîne vide si rien n'est disponible
const HOOKS = new Map(); // accroches déjà calculées, par course : un seul téléchargement par GP
async function gpHook(r) {
  if (HOOKS.has(r.session_key)) return HOOKS.get(r.session_key);
  let t = "";
  try {
    const pack = store.get(r.session_key) || (await fromArchive(`${r.session_key}.json`));
    if (pack?.data) {
      const laps = (pack.data.laps || []).reduce((m, l) => Math.max(m, +l[1] || 0), 0), wx = pack.data.wx;
      t = [laps ? `${laps} tours` : "", wx && wx.n && wx.rain / wx.n >= .1 ? "pluie" : ""].filter(Boolean).join(" · ");
    }
  } catch { t = ""; }
  HOOKS.set(r.session_key, t); return t;
}
function pickGP(sk) {
  const r = RACES.find((x) => x.session_key === +sk); if (!r) return;
  NAV.pick = r.session_key;
  const row = $("#home-row"); let cur = null;
  $$("#home-row .gp").forEach((b) => { const on = +b.dataset.sk === r.session_key; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); if (on) cur = b; });
  if (cur && row.scrollWidth > row.clientWidth) row.scrollTo({ left: row.scrollLeft + cur.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - cur.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const ol = outlineOf(r) || [], n = RACES.indexOf(r) + 1;
  $("#home-pick").innerHTML = `<div class="pick-in">${ol.length >= 10 ? outlineSvg(ol, 150, 90, 8, "pick-map") : ""}
      <div class="pick-t"><small>R${String(n).padStart(2, "0")} · ${dateFr(r.date_start)}${r.location ? " · " + esc(villeFr(r)) : ""}</small><b>${esc(gpName(r))}</b><em class="pick-hook" id="pick-hook" hidden></em></div>
      <button type="button" class="pick-go">Voir le GP <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></button></div>`;
  $("#home-pick .pick-go").addEventListener("click", () => navGP(r.session_key));
  gpHook(r).then((t) => { const h = $("#pick-hook"); if (t && h && NAV.pick === r.session_key) { h.textContent = t; h.hidden = false; } });
  typeof renderMapPick === "function" && renderMapPick(sk);
}
let qT = 0;
$("#home-q")?.addEventListener("input", (e) => { clearTimeout(qT); qT = setTimeout(() => {
  const q = e.target.value, r = findGP(q);
  $("#home-empty").hidden = !flat(q) || !!r;
  if (r) pickGP(r.session_key);
}, 200); });
$("#home-first")?.addEventListener("click", () => RACES.length && pickGP(RACES[0].session_key));
$("#home-last")?.addEventListener("click", () => RACES.length && pickGP(RACES[RACES.length - 1].session_key));
// Survol d'une case de la saison : le GP apparaît dessous, dans un panneau qui s'ouvre et pousse le texte vers le bas
function seasonPeek(all, round) {
  const box = $("#home-season"), peek = $("#hs-peek"), inn = $("#hs-peek-in");
  let cur = -1, hideT = 0;
  const show = (i) => {
    clearTimeout(hideT); if (i === cur) return; cur = i;
    const r = all[i], done = RACES.includes(r), ol = outlineOf(r) || [], days = Math.ceil((new Date(r.date_start) - Date.now()) / 864e5);
    inn.innerHTML = `${ol.length >= 10 ? outlineSvg(ol, 72, 44, 4, "hp-map") : ""}
      <span class="hp-t"><small>${done ? round(r) + " · " : ""}${dateFr(r.date_start)}${r.location ? " · " + esc(villeFr(r)) : ""}</small><b>${esc(gpName(r))}</b></span>
      ${done ? `<button type="button" class="hp-go" data-go="${r.session_key}">Voir le GP <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></button>` : `<span class="hp-soon">À venir${days > 0 && days <= 30 ? ` · dans ${days} jour${days > 1 ? "s" : ""}` : ""}</span>`}`;
    inn.classList.remove("in"); void inn.offsetWidth; inn.classList.add("in");
    peek.classList.add("on");
    box.querySelectorAll(".hs-dot").forEach((d) => d.classList.toggle("hot", +d.dataset.i === i));
  };
  const hide = () => { hideT = setTimeout(() => { cur = -1; peek.classList.remove("on"); box.querySelectorAll(".hs-dot").forEach((d) => d.classList.remove("hot")); }, 260); };
  box.querySelectorAll(".hs-dot").forEach((d) => {
    d.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") show(+d.dataset.i); });
    d.addEventListener("focus", () => { if (d.matches(":focus-visible")) show(+d.dataset.i); });
    d.addEventListener("click", (e) => { if (e.pointerType && e.pointerType !== "mouse") return; if (d.dataset.go) navGP(d.dataset.go); });
  });
  // Mobile : on pose le doigt sur la rangée et on glisse, le panneau suit GP par GP (comme le curseur d'une vidéo)
  const row = box.querySelector(".hs-dots"), dots = [...row.querySelectorAll(".hs-dot")];
  const at = (x) => { let best = 0, bd = 1e9; dots.forEach((d, k) => { const r = d.getBoundingClientRect(), c = r.left + r.width / 2, dd = Math.abs(x - c); if (dd < bd) { bd = dd; best = k; } }); return +dots[best].dataset.i; };
  const scrub = (e) => { const i = at(e.clientX); if (i !== cur) { show(i); try { navigator.vibrate?.(6); } catch {} } };
  row.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") return; row.setPointerCapture?.(e.pointerId); row.classList.add("scrub"); scrub(e); });
  row.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" && row.classList.contains("scrub")) scrub(e); });
  ["pointerup", "pointercancel"].forEach((t) => row.addEventListener(t, () => row.classList.remove("scrub")));
  box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
  peek.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) navGP(b.dataset.go); });
}
/* --- Carte du monde (ordinateur) : un point par GP, placé d'après la table COORDS (lieu → [latitude, longitude]) ---
   Un lieu absent de la table n'a pas de point : le GP reste dans la rangée et dans la recherche. */
const COORDS = {
  Austin: [30.13, -97.64], Baku: [40.37, 49.85], Barcelona: [41.57, 2.26], Budapest: [47.58, 19.25], Imola: [44.34, 11.72], Jeddah: [21.63, 39.10],
  "Kuala Lumpur": [2.76, 101.74], "Las Vegas": [36.11, -115.17], Lusail: [25.49, 51.45], Madrid: [40.46, -3.61], "Marina Bay": [1.29, 103.86],
  Melbourne: [-37.85, 144.97], "Mexico City": [19.40, -99.09], Miami: [25.96, -80.24], "Miami Gardens": [25.96, -80.24], Monaco: [43.73, 7.42],
  "Monte Carlo": [43.73, 7.42], "Montréal": [45.50, -73.52], Monza: [45.62, 9.29], Sakhir: [26.03, 50.51], Shanghai: [31.34, 121.22],
  Silverstone: [52.07, -1.02], "Spa-Francorchamps": [50.44, 5.97], Spielberg: [47.22, 14.76], Suzuka: [34.84, 136.54], "São Paulo": [-23.70, -46.70],
  "Yas Island": [24.47, 54.60], Zandvoort: [52.39, 4.54],
};
const MAP_VIEWS = { monde: [0, 0, 1000, 420], europe: [463, 72, 125, 52.5] };
const MAP = { vb: MAP_VIEWS.monde.slice(), view: "monde", raf: 0, tm: 0, tok: 0, land: null };
// Les continents (assets/monde.svg) ne sont téléchargés qu'une fois ; chaîne vide si le fichier manque (la carte reste alors cachée)
// Un échec n'est pas gardé : le prochain affichage de l'accueil réessaie
const mapLand = () => MAP.land || (MAP.land = fetch("assets/monde.svg").then((r) => r.ok ? r.text() : "").then((t) => (t.match(/ d="([^"]+)"/) || [])[1] || "").catch(() => "").then((d) => { if (!d) MAP.land = null; return d; }));
// Étiquette au-dessus (ou sous) le point g ; suit le point quand la vue change
function mapTip(g) {
  const tip = $("#home-map .map-tip"), wrap = $("#home-map .map-wrap"); if (!tip || !wrap) return;
  if (!g) { MAP.tipG = null; tip.hidden = true; return; }
  MAP.tipG = g; tip.textContent = g.dataset.t; tip.hidden = false;
  const b = wrap.getBoundingClientRect(), d = g.querySelector(".dv").getBoundingClientRect(), half = tip.offsetWidth / 2, below = d.top - b.top < 40;
  tip.classList.toggle("below", below);
  tip.style.left = Math.max(half + 6, Math.min(b.width - half - 6, d.left + d.width / 2 - b.left)) + "px";
  tip.style.top = (below ? d.bottom - b.top + 10 : d.top - b.top - 10) + "px";
}
// Point le plus proche du pointeur dans un rayon de 14 px (les points voisins se chevauchent à l'échelle du monde)
function mapNearest(e, clickable) {
  let best = null, bd = 14;
  $$(clickable ? "#home-map .dot[data-sk]" : "#home-map .dot").forEach((g) => { const r = g.querySelector(".dv").getBoundingClientRect(), d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); if (d <= bd) { bd = d; best = g; } });
  return best;
}
// Courbe cubic-bezier(.22, 1, .36, 1), sans rebond
function mapEase(t) {
  let a = 0, b = 1, s = t;
  for (let k = 0; k < 20; k++) { s = (a + b) / 2; const x = 3 * (1 - s) * (1 - s) * s * .22 + 3 * (1 - s) * s * s * .36 + s * s * s; if (x < t) a = s; else b = s; }
  return 3 * (1 - s) * (1 - s) * s + 3 * (1 - s) * s * s + s * s * s;
}
// Applique la vue courante ; les points gardent le même rayon à l'écran quel que soit le zoom
function mapFit() {
  const svg = $("#home-map .map-svg"); if (!svg) return;
  const w = svg.getBoundingClientRect().width; if (w < 2) return;
  const k = MAP.vb[2] / w;
  svg.setAttribute("viewBox", MAP.vb.map((v) => +v.toFixed(3)).join(" "));
  svg.querySelectorAll(".dot").forEach((g) => {
    const on = g.classList.contains("on"), run = g.classList.contains("run"), ring = on || g.classList.contains("foc");
    g.querySelector(".dh").setAttribute("r", (ring ? 12 : 0) * k);
    const v = g.querySelector(".dv"); v.setAttribute("r", (on ? 6.5 : run ? 5 : 4) * k); v.setAttribute("stroke-width", 1.5 * k);
  });
  if (MAP.tipG && MAP.tipG.isConnected) mapTip(MAP.tipG);
}
function mapZoom(name) {
  const to = MAP_VIEWS[name]; if (!to) return;
  const from = MAP.vb.slice();
  MAP.view = name; mapTip(null);
  $$("#home-map .map-zoom button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === name));
  cancelAnimationFrame(MAP.raf); clearTimeout(MAP.tm);
  const end = () => { MAP.vb = to.slice(); mapFit(); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return end();
  const t0 = performance.now(), D = 700;
  const step = (now) => {
    const t = Math.min(1, (now - t0) / D), e = mapEase(t);
    MAP.vb = from.map((v, i) => v + (to[i] - v) * e); mapFit();
    if (t < 1) MAP.raf = requestAnimationFrame(step);
  };
  MAP.raf = requestAnimationFrame(step);
  MAP.tm = setTimeout(() => { cancelAnimationFrame(MAP.raf); end(); }, D + 60); // onglet en arrière-plan : on arrive quand même
}
function renderMap(all) {
  const box = $("#home-map"); if (!box) return;
  const pts = (all || []).map((r, i) => ({ r, i, c: COORDS[r.location] })).filter((p) => p.c);
  const tok = ++MAP.tok;
  if (!pts.length) { box.innerHTML = ""; box.hidden = true; return; }
  const last = RACES[RACES.length - 1], xy = (c) => [(c[1] + 180) / 360 * 1000, (80 - c[0]) / 140 * 420];
  mapLand().then((land) => {
    if (tok !== MAP.tok) return;
    if (!land) { box.innerHTML = ""; box.hidden = true; return; }
    cancelAnimationFrame(MAP.raf); clearTimeout(MAP.tm); MAP.vb = MAP_VIEWS[MAP.view].slice();
    const dots = pts.map((p) => {
      const [x, y] = xy(p.c), done = RACES.includes(p.r), t = `R${String((done ? RACES.indexOf(p.r) : p.i) + 1).padStart(2, "0")} · ${gpName(p.r)} · ${dateFr(p.r.date_start)}`;
      return `<g class="dot ${done ? "run" : "soon"}${p.r === last ? " last" : ""}" data-t="${esc(t)}"${done ? ` data-sk="${p.r.session_key}" tabindex="0" role="button" aria-label="${esc(t)}"` : ""}><circle class="dh" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="0"/><circle class="dv" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="5"/></g>`;
    }).join("");
    const line = pts.map((p) => xy(p.c).map((v) => v.toFixed(1)).join(",")).join(" ");
    box.hidden = false;
    box.innerHTML = `<div class="map-wrap"><svg class="map-svg" viewBox="${MAP.vb.join(" ")}" role="group" aria-label="Carte des Grands Prix de la saison"><path class="map-land" d="${land}"/><polyline class="map-line" points="${line}"/>${dots}</svg>
      <div class="map-tip" hidden></div>
      <div class="map-zoom" role="group" aria-label="Zoom de la carte"><button type="button" data-v="monde" aria-pressed="${MAP.view === "monde"}">Monde</button><button type="button" data-v="europe" aria-pressed="${MAP.view === "europe"}">Europe</button></div></div>`;
    const svg = box.querySelector(".map-svg");
    const focused = () => svg.querySelector(".dot.foc");
    // Souris : un seul gestionnaire, le point le plus proche du pointeur gagne (voisins serrés à l'échelle du monde)
    // Survol : le point clicable voisin passe avant un GP à venir (qui reste visible s'il est seul à portée)
    svg.addEventListener("pointermove", (e) => { const c = mapNearest(e, true), g = c || mapNearest(e); svg.style.cursor = c ? "pointer" : ""; mapTip(g || focused()); });
    svg.addEventListener("pointerleave", () => { svg.style.cursor = ""; mapTip(focused()); });
    svg.addEventListener("click", (e) => { const g = mapNearest(e, true); if (g) pickGP(g.dataset.sk); });
    svg.querySelectorAll(".dot").forEach((g) => {
      g.addEventListener("focus", () => { if (!g.matches(":focus-visible")) return; g.classList.add("foc"); mapFit(); mapTip(g); });
      g.addEventListener("blur", () => { g.classList.remove("foc"); mapFit(); mapTip(null); });
      g.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && g.dataset.sk) { e.preventDefault(); pickGP(g.dataset.sk); } });
    });
    box.querySelectorAll(".map-zoom button").forEach((b) => b.addEventListener("click", () => mapZoom(b.dataset.v)));
    mapFit();
    renderMapPick(NAV.pick);
  });
}
// GP choisi : son point grossit et prend la couleur d'accent
function renderMapPick(sk) {
  $$("#home-map .dot").forEach((g) => { const on = !!g.dataset.sk && g.dataset.sk === String(sk); g.classList.toggle("on", on); if (on) g.setAttribute("aria-current", "true"); else g.removeAttribute("aria-current"); });
  mapFit();
}
addEventListener("resize", mapFit);
function showHome(on) {
  NAV.home = on; const el = $("#home");
  document.body.classList.toggle("at-home", on);
  if (on) { renderHome(); el.hidden = false; requestAnimationFrame(() => el.classList.add("on")); el.scrollTop = 0; gardeIntro(); }
  else { el.classList.remove("on"); setTimeout(() => { if (!NAV.home) el.hidden = true; }, 320); NAV.homeWait.splice(0).forEach((r) => r()); }
}

/* --- Chapitres : sommaire en cartes, chapitre ouvert en plein écran (mobile) ou en grand panneau (ordinateur) --- */
function mobileNav() { return true; }
// Petit aperçu « vrai mini-graphique » dessiné à partir des données de la course (décision 5A)
function chapPreview(id) {
  const W = 360, H = 112, uid = "pv" + id, svg = (inner, defs = "") => `<svg class="mc-prev" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>${defs}</defs>${inner}</svg>`;
  const t = (x, y, txt, cls = "pv-t", anchor = "start") => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}" dominant-baseline="middle">${esc(txt)}</text>`;
  const car = (x, y, c) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect x="-9" y="-3.5" width="18" height="7" rx="3.5" fill="${c}"/><rect x="5" y="-5.5" width="3" height="11" rx="1" fill="${c}"/><rect x="-9" y="-5.5" width="3" height="11" rx="1" fill="${c}"/></g>`;
  const grad = (k, c) => `<linearGradient id="${uid}${k}" x1="0" x2="1"><stop offset="0" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
  try {
    if (id === "moments") {
      const zones = NEUTRAL.filter((r) => r.kind !== "Ralenti");
      if (!MOMENTS.length && !zones.length) return "";
      const X = (lap) => 16 + ((lap ?? LAPS) - 1) / Math.max(1, LAPS - 1) * (W - 60), y = 56;
      return svg(`<rect x="4" y="${y - 10}" width="${W - 34}" height="20" rx="10" class="pv-road"/><line x1="16" x2="${W - 44}" y1="${y}" y2="${y}" class="pv-dash"/>` +
        zones.map((r) => `<rect x="${X(r.start)}" y="${y - 10}" width="${Math.max(6, X(r.end) - X(r.start))}" height="20" fill="url(#${uid}h)"/>` + t((X(r.start) + X(r.end)) / 2, y - 24, r.kind === "Rouge" ? "Rouge" : NK[r.kind], "pv-code", "middle")).join("") +
        `<rect x="${W - 32}" y="${y - 14}" width="28" height="28" rx="4" fill="url(#${uid}c)"/>` +
        MOMENTS.filter((m) => m.lap).map((m, i) => `<circle cx="${X(m.lap)}" cy="${y}" r="12" fill="${m.main.color}" class="pv-pin"/><text x="${X(m.lap)}" y="${y + 1}" class="pv-n" text-anchor="middle" dominant-baseline="middle">${i + 1}</text>` + t(X(m.lap), y - 24, m.main.code, "pv-code", "middle") + t(X(m.lap), y + 28, "T" + m.lap, "pv-t", "middle")).join("") +
        t(W - 18, y + 28, "T" + LAPS, "pv-t", "middle"),
        `<pattern id="${uid}h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="#f5c518"/><rect x="3" width="3" height="6" fill="#c99a00"/></pattern><pattern id="${uid}c" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#fff"/><rect width="3.5" height="3.5" fill="#14161a"/><rect x="3.5" y="3.5" width="3.5" height="3.5" fill="#14161a"/></pattern>`);
    }
    if (id === "course") {
      const top = finishers.slice(0, 3); if (!top.length) return "";
      const maxP = Math.min(10, Math.max(4, ...top.flatMap((d) => d.pos.filter(Boolean))));
      const x0 = 6, x1 = W - 52, X = (lap) => x0 + ((lap - 1) / Math.max(1, LAPS - 1)) * (x1 - x0), Y = (p) => 12 + ((Math.min(p, maxP) - 1) / (maxP - 1)) * (H - 24);
      const pts = (d) => d.pos.map((p, k) => (p ? [X(k + 1), Y(p)] : null)).filter(Boolean);
      const path = (P) => P.map((q, k) => (k ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("");
      const lead = pts(top[0]);
      const area = lead.length > 1 ? `<path d="${path(lead)}L${lead[lead.length - 1][0].toFixed(1)} ${H}L${lead[0][0].toFixed(1)} ${H}Z" fill="url(#${uid}a)"/>` : "";
      const grid = [1, Math.ceil(maxP / 2), maxP].map((p) => `<line x1="${x0}" x2="${x1}" y1="${Y(p)}" y2="${Y(p)}" class="pv-grid"/>`).join("");
      const dashed = (d) => top.findIndex((o) => o.color === d.color) < top.indexOf(d); // 2e pilote d'une écurie en tirets
      const lines = top.slice().reverse().map((d) => { const P = pts(d); return P.length > 1 ? `<path d="${path(P)}" class="pv-line" stroke="${d.color}"${dashed(d) ? ' stroke-dasharray="6 4"' : ""}/>` : ""; }).join("");
      const ends = top.map((d) => { const P = pts(d), q = P[P.length - 1]; return q ? car(q[0], q[1], d.color) + t(q[0] + 14, q[1], d.code, d === top[0] ? "pv-code" : "pv-t") : ""; }).join("");
      return svg(grid + area + lines + ends, `<linearGradient id="${uid}a" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${top[0].color}" stop-opacity=".28"/><stop offset="1" stop-color="${top[0].color}" stop-opacity="0"/></linearGradient>`);
    }
    if (id === "duels") {
      const ds = computeDuels().filter((d) => d.valid).slice(0, 3); if (!ds.length) return "";
      const rh = H / 3, max = ds[0].gap || 1;
      return svg(ds.map((d, i) => { const y = i * rh + rh / 2, w = 24 + (W - 196) * (d.gap / max);
        return t(0, y, d.fast.code, "pv-code") + t(36, y, "› " + d.slow.code, "pv-t") + `<rect x="96" y="${y - 7}" width="${w.toFixed(1)}" height="14" rx="7" fill="url(#${uid}${i})"/>` + t(W, y, gapS(d.gap), "pv-code", "end"); }).join(""), ds.map((d, i) => grad(i, d.color)).join(""));
    }
    if (id === "pneus") {
      const rows = finishers.slice(0, 5), rh = H / 5, X = (lap) => 40 + ((lap - 1) / Math.max(1, LAPS)) * (W - 40);
      return svg(rows.map((d, i) => { const y = i * rh + rh / 2;
        return t(0, y, d.code, "pv-code") + d.stints.map(([c, a, b]) => { const x = X(a) + 1.5, w = Math.max(4, X(Math.min(b, LAPS) + 1) - X(a) - 3), C = COMP[c] || COMP["?"];
          return `<rect x="${x.toFixed(1)}" y="${y - 7}" width="${w.toFixed(1)}" height="14" rx="7" fill="${C.c}"/>` + (w > 18 ? `<text x="${(x + w / 2).toFixed(1)}" y="${y + 0.5}" class="pv-tyre" text-anchor="middle" dominant-baseline="middle">${esc(C.name[0])}</text>` : ""); }).join(""); }).join(""));
    }
    if (id === "explorer") {
      const two = finishers.slice(0, 2).filter((d) => d.clean.length >= 3); if (!two.length) return "";
      const rh = H / 2, X = (lap) => 40 + ((lap - 1) / Math.max(1, LAPS)) * (W - 40), cw = Math.max(1.5, (W - 40) / Math.max(1, LAPS) - 1.5);
      const col = ["var(--good)", "#e3a008", "var(--bad)", "var(--track)"];
      return svg(two.map((d, i) => { const y = i * rh + rh / 2;
        return t(0, y, d.code, "pv-code") + regOf(d).cells.map((c) => `<rect x="${X(c.lap).toFixed(1)}" y="${y - 12}" width="${cw.toFixed(1)}" height="24" rx="2" fill="${col[c.k]}"/>`).join(""); }).join(""));
    }
  } catch (e) { return ""; }
  return "";
}
const CH_SEEN_SET = ["moments", "course", "duels", "pneus"]; // Explorer ne compte pas dans « n/4 chapitres vus »
const CH_CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>';
function renderChapterCards() {
  const box = $("#mchaps"); if (!box || !drivers.length) return;
  clearTimeout(NAV.settleT); Object.keys(NAV.slots).forEach(releaseChap); NAV.chap = null; // les sections reviennent à leur place avant de reconstruire les lignes
  const first = (id) => ($("#" + id)?.textContent || "").replace(/\s+/g, " ").trim().split(/(?<=\.)\s/)[0] || "";
  const duels = computeDuels().filter((d) => d.valid);
  const sw = (cols) => `<span class="mc-sw">${cols.slice(0, 4).map((c) => `<i style="background:${c}"></i>`).join("")}</span>`;
  const info = {
    moments: [(typeof MOMENTS !== "undefined" && MOMENTS.length ? MOMENTS.map((m) => (m.lap ? "T" + m.lap + " " : "") + m.txt.replace(/<[^>]+>/g, "")).join(" · ") : first("read-moments")), sw(MOMENTS.map((m) => m.main.color))],
    course: [first("read-course"), sw(finishers.slice(0, 3).map((d) => d.color))],
    rythme: [first("read-rythme"), sw(paced.slice(0, 3).map((d) => d.color))],
    duels: [first("read-duels"), sw(duels.slice(0, 3).map((d) => d.color))],
    pneus: [(() => { const c = {}; finishers.forEach((d) => (c[d.pits.length] = (c[d.pits.length] || 0) + 1)); const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return top ? `Le plus courant : ${+top[0] === 0 ? "aucun arrêt" : plural(+top[0], "arrêt")} (${top[1]} pilote${top[1] > 1 ? "s" : ""}). Qui a choisi quels pneus, et quand.` : ""; })(), `<span class="mc-sw mc-tyres">${[...new Set(drivers.flatMap((d) => d.stints.map((st) => st[0])))].filter((c) => COMP[c] && c !== "?").map((c) => `<span><i style="background:${COMP[c].c}"></i>${COMP[c].name}</span>`).join("")}</span>`],
    explorer: ["Choisis jusqu'à 4 pilotes : temps au tour, écart en piste, régularité, et leur meilleur tour sur le circuit.", sw(finishers.slice(0, 2).map((d) => d.color))],
  };
  box.innerHTML = `<div class="ch-head"><h2 class="mc-title">Comprendre la course</h2><div class="ch-seen"><span id="ch-seen"></span><span class="ch-bars" aria-hidden="true">${"<i></i>".repeat(CH_SEEN_SET.length)}</span></div></div>` + CHAPTERS.map((c, i) => {
    const h2 = $(`#${c.sec} h2`)?.textContent || c.k, [txt, prev] = info[c.id], nx = CHAPTERS[(i + 1) % CHAPTERS.length];
    const cta = c.id === "explorer", pv = chapPreview(c.id);
    return `<div class="ch-row${cta ? " ch-cta" : ""}" data-ch="${c.id}"><h3 class="ch-h"><button type="button" class="ch-btn" id="chh-${c.id}" aria-expanded="false" aria-controls="chb-${c.id}">${cta ? "" : `<span class="mc-num" aria-hidden="true">0${i + 1}</span>`}<span class="mc-txt"><span class="mc-k">${cta ? "À toi de jouer" : c.k}<span class="mc-lu"> · lu ✓</span></span><b>${esc(h2)}</b><small>${esc(txt)}</small>${cta ? `<span class="mc-go">Ouvrir l'Explorer</span>` : ""}</span>${pv ? `<span class="mc-pv">${pv}</span>` : '<span class="mc-pv empty"></span>'}<span class="ch-chev" aria-hidden="true">${CH_CHEV}</span></button></h3>` +
      `<div class="ch-body" id="chb-${c.id}" role="region" aria-labelledby="chh-${c.id}"><div class="ch-in"><div class="ch-foot">${c.id === "pneus" ? `<button type="button" class="ch-alt" data-alt="explorer">Comparer les pilotes de ton choix</button>` : ""}<button type="button" class="ch-next" data-next="${nx.id}"><span><small>Chapitre suivant</small><br><b>${nx.k}</b></span>${CH_CHEV}</button></div></div></div></div>`;
  }).join("");
  $$("#mchaps .ch-btn").forEach((b) => b.addEventListener("click", () => { const { g } = parseHash(), id = b.closest(".ch-row").dataset.ch; navGo(NAV.chap === id ? "#" + g : `#${g}/${id}`); }));
  $$("#mchaps .ch-next").forEach((b) => { b.addEventListener("click", () => { const { g } = parseHash(), nx = b.dataset.next; navGo(`#${g}/${nx}`, true); setTimeout(() => $("#chh-" + nx)?.focus({ preventScroll: true }), 0); }); try { wanderIO.observe(b); } catch {} });
  $$("#mchaps .ch-alt").forEach((b) => b.addEventListener("click", () => { const { g } = parseHash(); navGo(`#${g}/${b.dataset.alt}`, true); }));
  updateSeen();
  setTimeout(renderNotes, 0); // notes « À noter » : une fois le podium, la frise et les chapitres dessinés
  const { g, c } = parseHash(); if (c && RACE && g === slugOf(RACE)) setTimeout(() => openChapter(c), 60); // adresse ouverte directement ou GP rechargé : le chapitre demandé se déplie
}
function updateSeen() {
  const set = NAV.seen.get(+$("#gp").value) || new Set(), n = CH_SEEN_SET.filter((id) => set.has(id)).length;
  const el = $("#ch-seen"); if (el) el.textContent = `${n}/${CH_SEEN_SET.length} lus`;
  $$("#mchaps .ch-bars i").forEach((i, k) => i.classList.toggle("on", set.has(CH_SEEN_SET[k])));
  $$("#mchaps .ch-row").forEach((r) => r.classList.toggle("seen", set.has(r.dataset.ch)));
}
function markNav(sec) { $$("nav.sections a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + sec)); }
// Un chapitre se déplie sur place : sa section est déplacée dans le corps de sa ligne, la précédente se replie
function openChapter(id) {
  const c = CHAPTERS.find((x) => x.id === id); if (!c) return closeChapter();
  const row = $(`.ch-row[data-ch="${id}"]`), sec = $("#" + c.sec); if (!row || !sec) return; // lignes pas encore dessinées : renderChapterCards rouvrira le chapitre
  if (NAV.chap && NAV.chap !== id) collapseChap(NAV.chap);
  if (NAV.chap !== id || !row.classList.contains("open")) {
    if (!NAV.slots[id]) { NAV.slots[id] = document.createComment("chapitre"); sec.before(NAV.slots[id]); }
    $(".ch-in", row).insertBefore(sec, $(".ch-foot", row)); sec.classList.add("in");
    row.classList.remove("settled"); row.classList.add("open"); $(".ch-btn", row).setAttribute("aria-expanded", "true");
    NAV.chap = id;
    const sk = +$("#gp").value; if (sk) { if (!NAV.seen.has(sk)) NAV.seen.set(sk, new Set()); NAV.seen.get(sk).add(id); updateSeen(); }
    clearTimeout(NAV.settleT);
    const fitCharts = () => Object.values(charts).forEach((ch) => { if (ch.el && row.contains(ch.el)) { if (ch.inst) ch.inst.resize(); else if (ch.el.offsetParent) draw(ch.el.id); } });
    requestAnimationFrame(() => requestAnimationFrame(fitCharts)); // la largeur est connue dès que le corps est visible
    NAV.settleT = setTimeout(() => {
      fitCharts();
      $$(".mswipe", row).forEach((w) => w._refit && w._refit()); placeIndicators(); placeCursor();
      row.classList.add("settled");
      if (Math.abs(row.getBoundingClientRect().top - 76) > 60) row.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    }, reduce ? 0 : 480);
  }
  markNav(c.sec);
  requestAnimationFrame(() => row.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }));
}
function collapseChap(id) {
  const row = $(`.ch-row[data-ch="${id}"]`); if (!row) return releaseChap(id);
  row.classList.remove("open", "settled"); $(".ch-btn", row).setAttribute("aria-expanded", "false"); stopReplay();
  setTimeout(() => { if (!row.classList.contains("open")) releaseChap(id); }, reduce ? 0 : 500);
}
// Remet la section à sa place d'origine (cachée) ; les graphiques se redessinent à la prochaine ouverture
function releaseChap(id) {
  const slot = NAV.slots[id], c = CHAPTERS.find((x) => x.id === id), sec = c && $("#" + c.sec);
  if (slot && sec && slot.isConnected) slot.replaceWith(sec);
  delete NAV.slots[id];
}
function closeChapter() {
  if (!NAV.chap) return;
  clearTimeout(NAV.settleT); collapseChap(NAV.chap); NAV.chap = null; markNav("gp-section");
  setTimeout(placeIndicators, reduce ? 0 : 500);
}

/* --- Routeur --- */
let navLoading = null;
async function navRoute() {
  const { g, c } = parseHash();
  if (g.startsWith("paddock=")) { pkImport(g.slice(8)); history.replaceState(null, "", location.pathname); closeChapter(); showHome(true); return; } // lien de sauvegarde de la collection
  if (g === "championnat") { closeChapter(); showChamp(true); return; }
  showChamp(false);
  if (!g) { closeChapter(); showHome(true); return; }
  let r = RACES.find((x) => slugOf(x) === g);
  if (!r) { // GP d'une autre saison : on charge sa liste
    const y = +(g.match(/-(\d{4})$/) || [])[1];
    if (y && y !== +$("#year").value && [...$("#year").options].some((o) => +o.value === y)) { $("#year").value = y; try { await loadRaces(y); } catch {} r = RACES.find((x) => slugOf(x) === g); }
  }
  if (!r) { navGo("", true); return; }
  showHome(false); NAV.fromGP = true;
  if ($("#gp").value !== String(r.session_key) || !RACE || RACE.session_key !== r.session_key) {
    $("#gp").value = r.session_key;
    document.body.classList.add("gp-wait"); // la page de l'ancien GP ne se devine pas derrière l'accueil qui s'efface
    if (!(navLoading && navLoading.sk === r.session_key)) { navLoading = { sk: r.session_key, p: loadGP(r.session_key) }; navLoading.p.finally(() => { if (navLoading?.sk === r.session_key) { navLoading = null; document.body.classList.remove("gp-wait"); } }); }
  }
  if (c) openChapter(c); else closeChapter();
}
addEventListener("popstate", navRoute);
// Liens internes (menu du haut, raccourcis) : un chapitre s'ouvre, le reste défile jusqu'à la bonne partie
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a || a.closest("#home")) return;
  const id = a.getAttribute("href").slice(1), ch = CHAPTERS.find((x) => x.sec === id), el = document.getElementById(id);
  if (!ch && !el) return;
  e.preventDefault(); if (typeof closeSheets === "function") closeSheets();
  const { g } = parseHash();
  if (ch) { navGo(`#${g}/${ch.id}`, !!NAV.chap); return; }
  if (NAV.chap) navGo("#" + g, true);
  setTimeout(() => (id === "gp-section" ? scrollTo({ top: 0, behavior: "smooth" }) : el.scrollIntoView({ behavior: "smooth" })), NAV.chap ? 380 : 0);
}, true);
$$(".brand").forEach((b) => { b.style.cursor = "pointer"; b.addEventListener("click", () => navGo("")); });
/* --- Typographie française : espace fine insécable avant ? ! : ; » et après « (le signe ne se retrouve jamais seul en début de ligne) --- */
function frTypo(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && !n.parentElement.closest("script, style, textarea, input, code") && /( [?!:;»]|« )/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const list = []; while (w.nextNode()) list.push(w.currentNode);
  list.forEach((n) => { n.nodeValue = n.nodeValue.replace(/ ([?!:;»])/g, " $1").replace(/« /g, "« "); });
}
(() => {
  let pend = new Set(), raf = 0;
  const run = () => { raf = 0; const roots = [...pend]; pend = new Set(); roots.forEach((r) => r.isConnected && frTypo(r)); };
  new MutationObserver((ms) => { ms.forEach((m) => { const t = m.type === "characterData" ? m.target.parentElement : m.target; if (t) pend.add(t); }); if (!raf) raf = requestAnimationFrame(run); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
  frTypo(document.body);
})();

/* --- Partager un GP : lien vers sa page de partage (titre + image) quand elle existe, sinon l'adresse du GP --- */
function shareUrl() {
  if (!RACE) return location.href;
  const base = location.href.split("#")[0].replace(/[^/]*$/, ""), slug = slugOf(RACE);
  return ARCH.has(RACE.session_key) && location.protocol !== "file:" ? `${base}gp/${slug}.html` : `${base}#${slug}`;
}
$("#share-gp")?.addEventListener("click", async () => {
  const url = shareUrl(), title = `${gpName(RACE)} ${RACE.year} · ${$("#headline").textContent}`;
  try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); toast("Lien du GP copié"); } catch { prompt("Copie ce lien :", url); }
});

/* --- Championnat : points pilotes et écuries (courses + sprints archivés), masqué par défaut pour ne rien dévoiler --- */
let CHAMP = null; // { year, races, sprints }
async function champData(year) {
  if (CHAMP && CHAMP.year === year) return CHAMP;
  const races = (await fromArchive(`races-${year}.json`)) || [], sprints = (await fromArchive(`sprints-${year}.json`)) || [];
  CHAMP = { year, races: races.filter((r) => r.pts && r.pts.length).sort((a, b) => new Date(a.date_start) - new Date(b.date_start)), sprints };
  return CHAMP;
}
// Le bouton « Championnat » n'apparaît que si l'archive contient des points
async function champButtons() {
  const d = await champData(+$("#year").value);
  $$(".champ-open").forEach((b) => (b.hidden = !d.races.length));
}
const champSeen = () => { try { return localStorage.getItem("f1duel:champ") === "1"; } catch { return false; } };
const champSet = (v) => { try { v ? localStorage.setItem("f1duel:champ", "1") : localStorage.removeItem("f1duel:champ"); } catch {} };
// Totaux : courses + sprints ; on garde la dernière écurie et la dernière couleur connues de chaque pilote
function champStandings(d) {
  const D = new Map(), Tm = new Map();
  const add = (pts) => pts.forEach(([code, name, team, color, p]) => {
    const e = D.get(code) || { code, name, team, color, pts: 0, wins: 0 }; e.pts += p; e.team = team || e.team; e.color = color || e.color; D.set(code, e);
    const t = Tm.get(team) || { team, color, pts: 0 }; t.pts += p; t.color = color || t.color; Tm.set(team, t);
  });
  d.races.forEach((r) => add(r.pts));
  d.sprints.forEach((s) => add(s.pts || []));
  d.races.forEach((r) => { const e = r.winner && D.get(r.winner.code); if (e) e.wins++; }); // départage à égalité de points
  const drv = [...D.values()].sort((a, b) => b.pts - a.pts || b.wins - a.wins), tms = [...Tm.values()].filter((t) => t.team).sort((a, b) => b.pts - a.pts);
  return { drv, tms };
}
async function renderChamp() {
  const d = await champData(+$("#year").value), body = $("#champ-body");
  const last = d.races.at(-1), nR = d.races.length;
  $("#champ-eyebrow").textContent = last ? `Championnat ${d.year} · après ${nR} GP${d.sprints.length ? ` et ${d.sprints.length} sprint${d.sprints.length > 1 ? "s" : ""}` : ""} · ${gpName(last)}` : `Championnat ${d.year}`;
  $("#champ-back-t").textContent = RACE && NAV.fromGP ? `${gpName(RACE)} ${RACE.year}` : "Tous les Grands Prix";
  const shown = champSeen(); $("#champ-hide").hidden = !shown;
  if (!shown) {
    body.innerHTML = `<div class="champ-mask"><div class="champ-blur" aria-hidden="true">${[70, 62, 55, 49, 41, 35, 28].map((w, i) => `<i style="width:${w}%;background:${["#27F4D2", "#3671C6", "#FF8000", "#E8002D", "#229971", "#64C4FF", "#B6BABD"][i]}"></i>`).join("")}</div>
      <div class="champ-veil"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><path d="M4 4l16 16"/></svg>
      <b>Classement masqué</b><p>Il contient les résultats de toutes les courses déjà courues. Pas encore vu le dernier GP ?</p>
      <button type="button" class="btn" id="champ-show">Révéler le classement</button><small>Ton choix est gardé sur cet appareil</small></div></div>`;
    $("#champ-show").addEventListener("click", () => { champSet(true); renderChamp(); });
    return;
  }
  const { drv, tms } = champStandings(d);
  const rows = (list, max, kind) => list.map((e, i) => `<div class="cr${i >= 10 && kind === "d" ? " more" : ""}"><span class="cr-p">P${i + 1}</span><span class="cr-n">${kind === "d" ? `<i style="background:${e.color}"></i>${esc(e.name)}` : esc(e.team)}</span><span class="cr-b"><span style="width:${(e.pts / max) * 100}%;background:${e.color}"></span></span><span class="cr-v">${fmtPts(e.pts)}</span></div>`).join("");
  const wins = d.races.map((r) => `<span class="cw" style="background:${r.winner?.color || "var(--track)"}" title="${esc(`${gpName(r)} · ${r.winner?.name || ""}`)}"></span>`).join("");
  body.innerHTML = `<div class="champ-grid">
    <div class="card champ-card"><div class="champ-h"><b>Pilotes</b><span>points</span></div>${rows(drv, drv[0]?.pts || 1, "d")}${drv.length > 10 ? `<button type="button" class="see-all" id="champ-more">Voir les ${drv.length - 10} autres pilotes</button>` : ""}</div>
    <div class="champ-side"><div class="card champ-card"><div class="champ-h"><b>Écuries</b><span>points</span></div>${rows(tms, tms[0]?.pts || 1, "t")}</div>
      <div class="card champ-card champ-wins"><b>Les victoires de la saison</b><div class="cw-row">${wins}</div><small>Une case par GP, à la couleur de l'écurie gagnante. Survole une case pour le GP et son vainqueur.</small></div></div></div>
    <p class="fine">Points des Grands Prix${d.sprints.length ? " et des sprints" : ""} archivés. Pénalités appliquées après coup par les commissaires : non prises en compte.</p>`;
  $("#champ-more")?.addEventListener("click", (e) => { body.querySelectorAll(".cr.more").forEach((r) => r.classList.add("on")); e.currentTarget.remove(); });
}
function showChamp(on) {
  const el = $("#champ"); if (!el) return;
  if (on === !el.hidden && on) { renderChamp(); return; }
  if (on) { NAV.champ = true; document.body.classList.add("at-home"); renderChamp(); el.hidden = false; requestAnimationFrame(() => el.classList.add("on")); el.scrollTop = 0; }
  else if (NAV.champ) { NAV.champ = false; el.classList.remove("on"); setTimeout(() => { if (!NAV.champ) el.hidden = true; }, 320); if (!NAV.home) document.body.classList.remove("at-home"); }
}
document.addEventListener("click", (e) => { if (e.target.closest(".champ-open")) { $("#msheet-menu")?.classList.remove("on"); $("#mscrim")?.classList.remove("on"); navGo("#championnat"); } });
$("#champ-back")?.addEventListener("click", () => (RACE && NAV.fromGP ? navGP(RACE.session_key) : navGo("")));
$("#champ-hide")?.addEventListener("click", () => { champSet(false); renderChamp(); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && NAV.champ) $("#champ-back").click(); });
