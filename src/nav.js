
/* ======================= Parcours : accueil « Choisis ton Grand Prix », adresses, chapitres plein écran sur mobile ======================= */
// Adresses : #<lieu>-<année> pour un GP, #<lieu>-<année>/<chapitre> pour un chapitre (mobile).
// Le bouton retour du navigateur ou du téléphone suit toujours le parcours.
const NAV = { home: false, homeWait: [], chap: null, slots: {}, seen: new Map(), settleT: 0 };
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
    $("#year").value = b.dataset.y;
    renderHome();
  }));
  $("#home-y").textContent = $("#year").value;
  if (!RACES.length) { $("#home-feat").innerHTML = `<p class="home-empty">Aucun Grand Prix disponible pour le moment.</p>`; $("#home-list").innerHTML = ""; return; }
  // Aucun résultat sur l'accueil (pas de spoiler) : le vainqueur se découvre sur la page du GP
  const list = [...RACES].reverse(), f = list[0];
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
  const ol = outlineOf(f) || [];
  $("#home-mark").innerHTML = ol.length >= 10 ? outlineSvg(ol, 260, 130, 8, "hm-map") : "";
  $("#home-feat").innerHTML = `<button class="hf" data-sk="${f.session_key}">
      <span class="hf-top"><span class="eyebrow">Dernier GP · ${round(f)}</span><span class="mono">${dateFr(f.date_start)}</span></span>
      ${ol.length >= 10 ? outlineSvg(ol, 320, 150, 14, "hf-map") : ""}
      <span class="hf-name">${esc(gpName(f))}</span>
      <span class="hf-sub">${esc(villeFr(f))}<small>Le résultat est sur la page du GP</small></span>
      <span class="hf-cta">Voir le GP <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span>
    </button>`;
  $("#home-list").innerHTML = list.slice(1).map((r) => `<button class="hr" data-sk="${r.session_key}">
      <span class="hr-r">${round(r)}</span><span class="hr-t"><b>${esc(gpName(r))}</b><small>${dateFr(r.date_start)}</small></span>${outlineSvg(outlineOf(r), 64, 40, 4, "hr-map")}</button>`).join("");
  $$("#home [data-sk]").forEach((b) => b.addEventListener("click", () => navGP(b.dataset.sk)));
}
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
function showHome(on) {
  NAV.home = on; const el = $("#home");
  document.body.classList.toggle("at-home", on);
  if (on) { renderHome(); el.hidden = false; requestAnimationFrame(() => el.classList.add("on")); el.scrollTop = 0; }
  else { el.classList.remove("on"); setTimeout(() => { if (!NAV.home) el.hidden = true; }, 320); NAV.homeWait.splice(0).forEach((r) => r()); }
}

/* --- Chapitres : sommaire en cartes, chapitre ouvert en plein écran (mobile) ou en grand panneau (ordinateur) --- */
function mobileNav() { return true; }
// Petit aperçu dessiné à partir des données de la course, pour la carte du chapitre (ordinateur)
function chapPreview(id) {
  const W = id === "course" ? 300 : 520, H = 92, svg = (inner) => `<svg class="mc-prev" viewBox="0 0 ${W} ${H}" preserveAspectRatio="${id === "course" ? "none" : "xMinYMid meet"}" aria-hidden="true">${inner}</svg>`;
  const t = (x, y, txt, cls = "pv-t", anchor = "start") => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}" dominant-baseline="middle">${esc(txt)}</text>`;
  try {
    if (id === "moments") {
      if (!MOMENTS.length) return "";
      const X = (lap) => 12 + ((lap ?? LAPS) - 1) / Math.max(1, LAPS - 1) * (W - 24);
      return svg(`<line x1="12" x2="${W - 12}" y1="46" y2="46" class="pv-axis"/>` + NEUTRAL.map((r) => `<rect x="${X(r.start)}" y="40" width="${Math.max(3, X(r.end) - X(r.start))}" height="12" rx="3" fill="var(--sc)" opacity=".55"/>`).join("") +
        MOMENTS.map((m, i) => `<circle cx="${X(m.lap)}" cy="46" r="11" fill="${m.main.color}"/><text x="${X(m.lap)}" y="47" class="pv-n" text-anchor="middle" dominant-baseline="middle">${i + 1}</text><text x="${X(m.lap)}" y="76" class="pv-t" text-anchor="middle" dominant-baseline="middle">${m.lap ? "T" + m.lap : "course"}</text>`).join(""));
    }
    if (id === "course") {
      const N = Math.max(2, drivers.length), X = (lap) => 4 + ((lap - 1) / Math.max(1, LAPS - 1)) * (W - 8), Y = (p) => 6 + ((p - 1) / (N - 1)) * (H - 12);
      const line = (d, cls, col) => { const pts = d.pos.map((p, k) => (p ? `${X(k + 1).toFixed(1)},${Y(p).toFixed(1)}` : null)).filter(Boolean); return pts.length > 1 ? `<polyline points="${pts.join(" ")}" class="${cls}"${col ? ` stroke="${col}"` : ""}/>` : ""; };
      return svg(finishers.slice(3, 10).map((d) => line(d, "pv-ghost")).join("") + finishers.slice(0, 3).reverse().map((d) => line(d, "pv-line", d.color)).join(""));
    }
    if (id === "rythme") {
      const top = paced.slice(0, 4); if (!top.length) return "";
      const span = Math.max(0.3, (top[top.length - 1].median - top[0].median) * 1.4), rh = H / 4;
      return svg(top.map((d, i) => { const y = i * rh + rh / 2, w = (W - 120) * (1 - (d.median - top[0].median) / span);
        return t(0, y, d.code, "pv-code") + `<rect x="46" y="${y - 7}" width="${w.toFixed(1)}" height="14" rx="4" fill="${d.color}"/>` + t(W, y, i ? gapS(d.median - top[0].median) : "réf.", "pv-t", "end"); }).join(""));
    }
    if (id === "duels") {
      const ds = computeDuels().filter((d) => d.valid).slice(0, 3); if (!ds.length) return "";
      const rh = H / 3, max = ds[0].gap || 1;
      return svg(ds.map((d, i) => { const y = i * rh + rh / 2, w = 30 + (W - 210) * (d.gap / max);
        return t(0, y, d.fast.code, "pv-code") + `<rect x="46" y="${y - 6}" width="${w.toFixed(1)}" height="12" rx="4" fill="${d.color}"/>` + t(52 + w, y, d.slow.code, "pv-t") + t(W, y, gapS(d.gap), "pv-t", "end"); }).join(""));
    }
    if (id === "pneus") {
      const rows = finishers.slice(0, 5), rh = H / 5, X = (lap) => 46 + ((lap - 1) / Math.max(1, LAPS)) * (W - 46);
      return svg(rows.map((d, i) => { const y = i * rh + rh / 2;
        return t(0, y, d.code, "pv-code") + d.stints.map(([c, a, b]) => `<rect x="${(X(a) + 1).toFixed(1)}" y="${y - 6}" width="${Math.max(2, X(Math.min(b, LAPS) + 1) - X(a) - 3).toFixed(1)}" height="12" rx="4" fill="${(COMP[c] || COMP.U || { c: "#999" }).c}"/>`).join(""); }).join(""));
    }
    if (id === "explorer") {
      const two = finishers.slice(0, 2).filter((d) => d.clean.length >= 3); if (!two.length) return "";
      const rh = H / 2, X = (lap) => 46 + ((lap - 1) / Math.max(1, LAPS)) * (W - 46), cw = Math.max(1.5, (W - 46) / Math.max(1, LAPS) - 1.5);
      const col = ["var(--good)", "#e3a008", "var(--bad)", "var(--track)"];
      return svg(two.map((d, i) => { const y = i * rh + rh / 2;
        return t(0, y, d.code, "pv-code") + regOf(d).cells.map((c) => `<rect x="${X(c.lap).toFixed(1)}" y="${y - 9}" width="${cw.toFixed(1)}" height="18" rx="2" fill="${col[c.k]}"/>`).join(""); }).join(""));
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
  box.innerHTML = `<div class="ch-head"><div class="mc-title">Comprendre la course</div><div class="ch-seen"><span id="ch-seen"></span><span class="ch-bars" aria-hidden="true">${"<i></i>".repeat(CH_SEEN_SET.length)}</span></div></div>` + CHAPTERS.map((c, i) => {
    const h2 = $(`#${c.sec} h2`)?.textContent || c.k, [txt, prev] = info[c.id], nx = CHAPTERS[(i + 1) % CHAPTERS.length];
    return `<div class="ch-row" data-ch="${c.id}"><h3 class="ch-h"><button type="button" class="ch-btn" id="chh-${c.id}" aria-expanded="false" aria-controls="chb-${c.id}"><span class="mc-txt"><span class="mc-k"><span class="mc-n">0${i + 1}</span>${c.k}</span><b>${esc(h2)}</b><small>${esc(txt)}</small></span>${prev}${chapPreview(c.id)}<span class="ch-chev" aria-hidden="true">${CH_CHEV}</span></button></h3>` +
      `<div class="ch-body" id="chb-${c.id}" role="region" aria-labelledby="chh-${c.id}"><div class="ch-in"><div class="ch-foot">${c.id === "pneus" ? `<button type="button" class="ch-alt" data-alt="explorer">Comparer les pilotes de ton choix</button>` : ""}<button type="button" class="ch-next" data-next="${nx.id}"><span><small>Chapitre suivant</small><br><b>${nx.k}</b></span>${CH_CHEV}</button></div></div></div></div>`;
  }).join("");
  $$("#mchaps .ch-btn").forEach((b) => b.addEventListener("click", () => { const { g } = parseHash(), id = b.closest(".ch-row").dataset.ch; navGo(NAV.chap === id ? "#" + g : `#${g}/${id}`); }));
  $$("#mchaps .ch-next").forEach((b) => { b.addEventListener("click", () => { const { g } = parseHash(), nx = b.dataset.next; navGo(`#${g}/${nx}`, true); setTimeout(() => $("#chh-" + nx)?.focus({ preventScroll: true }), 0); }); try { wanderIO.observe(b); } catch {} });
  $$("#mchaps .ch-alt").forEach((b) => b.addEventListener("click", () => { const { g } = parseHash(); navGo(`#${g}/${b.dataset.alt}`, true); }));
  updateSeen();
  const { g, c } = parseHash(); if (c && RACE && g === slugOf(RACE)) setTimeout(() => openChapter(c), 60); // adresse ouverte directement ou GP rechargé : le chapitre demandé se déplie
}
function updateSeen() {
  const set = NAV.seen.get(+$("#gp").value) || new Set(), n = CH_SEEN_SET.filter((id) => set.has(id)).length;
  const el = $("#ch-seen"); if (el) el.textContent = `${n}/${CH_SEEN_SET.length} chapitres vus`;
  $$("#mchaps .ch-bars i").forEach((i, k) => i.classList.toggle("on", set.has(CH_SEEN_SET[k])));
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
  // Totaux : courses + sprints ; on garde la dernière écurie et la dernière couleur connues de chaque pilote
  const D = new Map(), Tm = new Map();
  const add = (pts) => pts.forEach(([code, name, team, color, p]) => {
    const e = D.get(code) || { code, name, team, color, pts: 0, wins: 0 }; e.pts += p; e.team = team || e.team; e.color = color || e.color; D.set(code, e);
    const t = Tm.get(team) || { team, color, pts: 0 }; t.pts += p; t.color = color || t.color; Tm.set(team, t);
  });
  d.races.forEach((r) => add(r.pts));
  d.sprints.forEach((s) => add(s.pts || []));
  d.races.forEach((r) => { const e = r.winner && D.get(r.winner.code); if (e) e.wins++; }); // départage à égalité de points
  const drv = [...D.values()].sort((a, b) => b.pts - a.pts || b.wins - a.wins), tms = [...Tm.values()].filter((t) => t.team).sort((a, b) => b.pts - a.pts);
  const fmt = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
  const rows = (list, max, kind) => list.map((e, i) => `<div class="cr${i >= 10 && kind === "d" ? " more" : ""}"><span class="cr-p">P${i + 1}</span><span class="cr-n">${kind === "d" ? `<i style="background:${e.color}"></i>${esc(e.name)}` : esc(e.team)}</span><span class="cr-b"><span style="width:${(e.pts / max) * 100}%;background:${e.color}"></span></span><span class="cr-v">${fmt(e.pts)}</span></div>`).join("");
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
