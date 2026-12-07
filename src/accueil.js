
/* ======================= Accueil animé (décembre 2026) =======================
   Arrivée : feux plein écran une fois par jour, titre lettre par lettre, F1 qui tourne sur le tracé du dernier GP,
   tuiles, cartes « À la une » (Reprendre, Prochain GP, GP récents) reliées à la carte du monde, apparitions au défilement,
   barre de progression, halos doux sur les côtés (ordinateur). Aucun résultat affiché (accueil sans spoiler). */
const HM = { raf: 0, lineT: 0, cdT: 0, io: null, laps: 0, lap: 1, t0: 0, next: null, built: false };
const hmReduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const hmToday = () => new Date().toISOString().slice(0, 10);
// Tracé normalisé dans un carré de 120 (chaîne vide si le tracé manque)
function hmPath(r, size = 120, pad = 8) {
  const ol = r && outlineOf(r); if (!ol || ol.length < 10) return "";
  const m = outlineSvg(ol, size, size, pad, "x").match(/ d="([^"]+)"/); return m ? m[1] : "";
}
// Titre : une lettre par span (le mot ne se coupe jamais), délai croissant
function hmTitle() {
  if (HM.built) return; HM.built = true;
  let i = 0;
  $$("#home .hm-ln").forEach((l) => {
    l.innerHTML = l.dataset.t.split(" ").map((w) => `<span class="wd">${[...w].map((c) => `<span class="ch" style="--i:${i++}">${esc(c)}</span>`).join("")}</span>`).join(" ");
    l.setAttribute("aria-hidden", "true");
  });
  $("#home .hm-ln.acc")?.insertAdjacentHTML("beforeend", '<span class="hm-lap" id="hm-lap" hidden></span>');
  $("#hm-replay")?.addEventListener("click", () => hmArrive(true));
  $$("#hm-tiles .hm-tile").forEach((t) => t.addEventListener("click", () => $("#home-gps")?.scrollIntoView({ behavior: hmReduce() ? "auto" : "smooth", block: "start" })));
  $$("#hm-railwrap .hm-arrows button").forEach((b) => b.addEventListener("click", () => $("#hm-rail").scrollBy({ left: +b.dataset.d * 600, behavior: hmReduce() ? "auto" : "smooth" })));
  const home = $("#home");
  home.addEventListener("scroll", () => { const p = home.scrollTop / Math.max(1, home.scrollHeight - home.clientHeight); $("#hm-progress").style.transform = `scaleX(${Math.min(1, p).toFixed(4)})`; }, { passive: true });
  $("#hm-intro").addEventListener("click", hmGo);
}
// Apparitions au défilement (le défilement se fait dans #home)
function hmReveal() {
  const els = $$("#home .hm-rv:not(.in), #home .hm-card:not(.in)");
  if (hmReduce() || !("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
  if (!HM.io) HM.io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); HM.io.unobserve(e.target); } }), { root: $("#home"), threshold: .12 });
  els.forEach((e) => HM.io.observe(e));
}
/* --- Arrivée --- */
function hmArrive(replay) {
  hmTitle();
  const home = $("#home"), intro = $("#hm-intro");
  clearTimeout(HM.goT); (HM.lt || []).forEach(clearTimeout); HM.lt = [];
  home.classList.remove("go");
  let seen = ""; try { seen = localStorage.getItem("f1duel:intro") || ""; } catch {}
  if (hmReduce() || (!replay && seen === hmToday())) { intro.hidden = true; return hmGo(); }
  try { localStorage.setItem("f1duel:intro", hmToday()); } catch {}
  home.scrollTop = 0;
  const lights = [...intro.querySelectorAll(".hm-light")];
  lights.forEach((l) => l.classList.remove("on")); intro.classList.remove("up"); intro.hidden = false;
  lights.forEach((l, i) => HM.lt.push(setTimeout(() => l.classList.add("on"), 300 + i * 320)));
  HM.goT = setTimeout(hmGo, 300 + lights.length * 320 + 500);
}
// Extinction des feux : le rideau monte, la page arrive
function hmGo() {
  clearTimeout(HM.goT); (HM.lt || []).forEach(clearTimeout); HM.lt = [];
  const home = $("#home"), intro = $("#hm-intro");
  intro.querySelectorAll(".hm-light").forEach((l) => l.classList.remove("on"));
  if (!intro.hidden) { intro.classList.add("up"); setTimeout(() => { intro.hidden = true; intro.classList.remove("up"); }, hmReduce() ? 0 : 750); }
  void home.offsetWidth; home.classList.add("go");
  HM.t0 = 0; HM.lap = 1; hmLapText();
  // Compteur de la première tuile
  const num = $("#garde-stats [data-to]");
  if (num) {
    const to = +num.dataset.to || 0;
    if (hmReduce()) num.textContent = to;
    else { num.textContent = "0"; setTimeout(() => { const t0 = performance.now(), ease = (t) => 1 - Math.pow(1 - t, 4);
      const tick = (now) => { const t = Math.min(1, (now - t0) / 1100); num.textContent = Math.round(to * ease(t)); if (t < 1) requestAnimationFrame(tick); else num.textContent = num.dataset.to; };
      requestAnimationFrame(tick); }, 1000); }
  }
  setTimeout(hmLines, 1300);
  hmReveal(); hmLoop();
}
/* --- Héros : F1 qui tourne sur le tracé du dernier GP, compteur de tours --- */
function hmLapText() { const el = $("#hm-lap"); if (!el) return; el.hidden = !HM.laps; if (HM.laps) el.textContent = `T${HM.lap}/${HM.laps}`; }
function hmArt(f) {
  const box = $("#hm-art"), d = hmPath(f);
  if (!d) { box.innerHTML = ""; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<svg viewBox="0 0 120 120"><path d="${d}" class="hm-edge"/><path d="${d}" class="hm-trk" pathLength="100"/><path d="${d}" class="hm-dash" id="hm-tp"/>
    <g id="hm-car"><rect x="-3.6" y="-1.3" width="7.2" height="2.6" rx="1.2" class="hm-body"/><rect x="2.4" y="-2.2" width="1.1" height="4.4" class="hm-wing"/><rect x="-3.8" y="-2.2" width="1.1" height="4.4" class="hm-wing"/></g></svg>
    <div class="hm-cap">Dernier GP · ${esc(villeFr(f) || gpName(f))}</div>`;
  HM.laps = 0; hmLapText();
  gpHook(f).then((t) => { const n = +(String(t).match(/(\d+) tours/) || [])[1] || 0; if (RACES[RACES.length - 1] === f) { HM.laps = n; HM.lap = Math.min(HM.lap, n || 1); hmLapText(); } });
}
// Une seule boucle d'animation pour la voiture du héros et le duo de la tuile ; arrêtée hors de l'accueil
function hmLoop() {
  cancelAnimationFrame(HM.raf);
  if (hmReduce()) { hmPlace(0); return; }
  const step = (ts) => {
    if (!NAV.home) { HM.raf = 0; return; }
    if (!HM.t0) HM.t0 = ts;
    const u = (ts - HM.t0) / 7000; hmPlace(u);
    if (HM.laps) { const n = Math.min(HM.laps, 1 + Math.floor(u)); if (n !== HM.lap) { HM.lap = n; hmLapText(); } }
    HM.raf = requestAnimationFrame(step);
  };
  HM.raf = requestAnimationFrame(step);
}
function hmPlace(u) {
  const tp = $("#hm-tp"), car = $("#hm-car");
  if (tp && car) { const L = tp.getTotalLength(), f = u % 1, a = tp.getPointAtLength(f * L), b = tp.getPointAtLength(((f + .004) % 1) * L);
    car.setAttribute("transform", `translate(${a.x.toFixed(2)} ${a.y.toFixed(2)}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 57.3).toFixed(1)})`); }
  const dp = $("#hm-dp"), d1 = $("#hm-d1"), d2 = $("#hm-d2");
  if (dp && d1 && d2) { const L = dp.getTotalLength(), v = u * .58, a = dp.getPointAtLength((v % 1) * L), b = dp.getPointAtLength(((v * .982) % 1) * L);
    d1.setAttribute("cx", a.x.toFixed(2)); d1.setAttribute("cy", a.y.toFixed(2)); d2.setAttribute("cx", b.x.toFixed(2)); d2.setAttribute("cy", b.y.toFixed(2)); }
}
/* --- Tuiles : positions qui se dessinent (illustration), deux pilotes sur un vrai tracé --- */
function hmTiles(f) {
  const S = $("#hm-lines"), cols = ["var(--accent)", "#00A19C", "#FF8000", "#E8002D"];
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  S.innerHTML = cols.map((c, k) => { let y = 15 + k * 20, d = "M0 " + y; for (let x = 20; x <= 300; x += 20) { if (rnd() < .22) y = Math.max(10, Math.min(80, y + (rnd() < .5 ? -20 : 20))); d += ` L${x} ${y}`; }
    return `<path d="${d}" stroke="${c}" pathLength="100" class="hm-l2"/>`; }).join("");
  const D = $("#hm-duo"), other = RACES[RACES.length - 2] || f, d = hmPath(other);
  D.innerHTML = d ? `<path d="${d}" class="hm-trk2" id="hm-dp"/><circle r="5" fill="#00A19C" id="hm-d1"/><circle r="5" fill="#FF8000" id="hm-d2"/>` : "";
}
function hmLines() {
  clearInterval(HM.lineT);
  const draw = () => $$("#hm-lines .hm-l2").forEach((p, k) => { p.style.transition = "none"; p.style.strokeDashoffset = 100;
    requestAnimationFrame(() => requestAnimationFrame(() => { p.style.transition = `stroke-dashoffset 1.8s ${k * .12}s ease-out`; p.style.strokeDashoffset = 0; })); });
  if (hmReduce()) { $$("#hm-lines .hm-l2").forEach((p) => (p.style.strokeDashoffset = 0)); return; }
  draw(); HM.lineT = setInterval(() => { if (NAV.home) draw(); }, 5200);
}
/* --- Cartes « À la une » --- */
function hmRemember(r, c) { try { localStorage.setItem("f1duel:reprendre", JSON.stringify({ sk: r.session_key, c: c || "", t: Date.now() })); } catch {} }
function hmResume() { try { return JSON.parse(localStorage.getItem("f1duel:reprendre")) || null; } catch { return null; } }
// État du prochain GP : en piste (pendant la course), ce week-end (moins de 3 jours), ou compte à rebours
function hmNextState(r) {
  const t = new Date(r.date_start).getTime(), now = Date.now();
  if (now > t + 2.5 * 36e5) return "done";
  if (now >= t) return "live";
  if (t - now <= 3 * 864e5) return "week";
  return "far";
}
function hmCountdown() {
  const el = $("#hm-cd"), r = HM.next; if (!el || !r) return;
  const st = hmNextState(r), tag = $("#hm-next-tag");
  if (tag) { tag.className = "hm-tag red" + (st === "live" ? " live" : ""); tag.textContent = st === "done" ? "Arrivée" : st === "live" ? "En piste maintenant" : st === "week" ? "Ce week-end" : "Prochain GP"; }
  if (st === "done") { el.innerHTML = `<p class="hm-cd-live">Course terminée. Elle arrive ici très vite.</p>`; return; }
  if (st === "live") { el.innerHTML = `<p class="hm-cd-live">La course est en cours. Elle sera ici après l'arrivée.</p>`; return; }
  let s = Math.max(0, Math.floor((new Date(r.date_start) - Date.now()) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = (v) => String(v).padStart(2, "0");
  const parts = d ? [[d, "J"], [p(h), "H"], [p(m), "MIN"]] : [[p(h), "H"], [p(m), "MIN"], [p(x), "S"]];
  el.innerHTML = `<div class="hm-cd-n">${parts.map(([v, k]) => `<span>${v}<small>${k}</small></span>`).join('<span class="sep">:</span>')}</div>`;
}
function hmRail(all, next, f) {
  const wrap = $("#hm-railwrap"), rail = $("#hm-rail");
  clearInterval(HM.cdT); HM.next = next;
  if (!f) { wrap.hidden = true; rail.innerHTML = ""; return; }
  const pic = (r) => { const d = hmPath(r); return d ? `<svg viewBox="0 0 120 120" aria-hidden="true"><path d="${d}" class="hm-edge"/><path d="${d}" class="hm-trk" pathLength="100"/></svg>` : ""; };
  const small = (r) => `${dateFr(r.date_start)}${r.location ? " · " + esc(villeFr(r)) : ""}`;
  const cards = [];
  const res = hmResume(), rr = res && RACES.find((x) => x.session_key === res.sk);
  if (rr) { const ch = CHAPTERS.find((c) => c.id === res.c);
    cards.push(`<div role="listitem"><button type="button" class="hm-card resume" data-sk="${rr.session_key}" data-k="${rr.session_key}" data-c="${esc(res.c)}"><span class="hm-pic"><span class="hm-tag">Reprendre</span>${pic(rr)}</span><span class="hm-meta"><b>${esc(gpName(rr))}</b><small>${ch ? esc(ch.k) : "Le GP en 30 secondes"}</small></span></button></div>`); }
  if (next) cards.push(`<div role="listitem"><div class="hm-card next" data-k="${next.session_key}"><span class="hm-pic"><span class="hm-tag red" id="hm-next-tag">Prochain GP</span><span class="hm-cd" id="hm-cd"></span></span><span class="hm-meta"><b>${esc(gpName(next))}</b><small>${small(next)}</small></span></div></div>`);
  RACES.slice().reverse().slice(0, 10).forEach((r, i) => {
    cards.push(`<div role="listitem"><button type="button" class="hm-card" data-sk="${r.session_key}" data-k="${r.session_key}"><span class="hm-pic"><span class="hm-tag${i ? "" : " acc"}">${i ? "Manche " + (RACES.indexOf(r) + 1) : "Nouveau"}</span>${pic(r)}</span><span class="hm-meta"><b>${esc(gpName(r))}</b><small>${small(r)}</small></span></button></div>`);
  });
  rail.innerHTML = cards.join(""); wrap.hidden = false; rail.scrollLeft = 0;
  rail.querySelectorAll(".hm-card").forEach((c, i) => c.style.setProperty("--i", Math.min(i, 6)));
  rail.querySelectorAll("button.hm-card").forEach((b) => b.addEventListener("click", () => { const r = RACES.find((x) => x.session_key === +b.dataset.sk); if (!r) return; navGo("#" + slugOf(r) + (b.dataset.c ? "/" + b.dataset.c : "")); }));
  // Inclinaison 3D au survol (souris) et lien avec la carte du monde
  rail.querySelectorAll(".hm-card").forEach((c) => {
    c.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || hmReduce()) return; const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5;
      c.style.transform = `perspective(800px) rotateY(${(x * 10).toFixed(2)}deg) rotateX(${(-y * 10).toFixed(2)}deg) translateY(-6px)`; });
    c.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hmHl(c.dataset.k); });
    c.addEventListener("pointerleave", () => { c.style.transform = ""; hmHl(null); });
  });
  const ar = $("#hm-railwrap .hm-arrows"); requestAnimationFrame(() => { ar.hidden = rail.scrollWidth <= rail.clientWidth + 4; });
  if (next) { hmCountdown(); HM.cdT = setInterval(() => { if (NAV.home) hmCountdown(); }, 1000); }
  hmReveal();
}
// Carte survolée : son point pulse sur la carte du monde (et inversement, la carte de la rangée s'éclaire)
function hmHl(k, fromMap) {
  $$("#home-map .dot").forEach((g) => g.classList.toggle("hl", !!k && g.dataset.k === String(k)));
  $$("#hm-rail .hm-card").forEach((c) => c.classList.toggle("hl", !!k && c.dataset.k === String(k)));
  const g = k && $(`#home-map .dot[data-k="${k}"]`);
  if (typeof mapFit === "function") mapFit();
  if (!fromMap && typeof mapTip === "function") mapTip(g || null);
  if (fromMap && k) { const c = $(`#hm-rail .hm-card[data-k="${k}"]`), rail = $("#hm-rail"); if (c && rail) rail.scrollTo({ left: c.parentElement.offsetLeft - 4, behavior: hmReduce() ? "auto" : "smooth" }); }
}
/* --- Icônes en relief (raccourcis, façon Airbnb) --- */
const HM_IC = [
  ["last", "Dernier GP", '<g class="flag"><path d="M6 26V5h16l-3.5 5L22 15H6" fill="#5B3FC4"/></g><path d="M6 5v23" stroke="#1F1A2B" stroke-width="2.6" stroke-linecap="round"/>'],
  ["season", "La saison", '<rect x="3" y="7" width="26" height="21" rx="4" fill="#fff" stroke="#1F1A2B" stroke-width="2"/><rect x="3" y="7" width="26" height="7" rx="3" fill="#5B3FC4"/><circle cx="10" cy="20" r="2" fill="#1F1A2B"/><circle cx="16" cy="20" r="2" fill="#1F1A2B"/><circle cx="22" cy="20" r="2" fill="#E8002D"/>'],
  ["champ", "Championnat", '<g class="cup"><path d="M9 5h14v6a7 7 0 01-14 0z" fill="#E3B341"/><path d="M13 18h6v4h3v4H10v-4h3z" fill="#1F1A2B"/><path d="M9 7H5a4 4 0 004 5M23 7h4a4 4 0 01-4 5" stroke="#E3B341" stroke-width="2" fill="none"/></g>'],
  ["coll", "Ma collection", '<circle cx="16" cy="16" r="12" fill="#fff" stroke="#1F1A2B" stroke-width="2"/><path d="M4 16h24" stroke="#1F1A2B" stroke-width="2"/><rect x="8" y="17" width="16" height="6" rx="3" fill="#1F1A2B"/><path d="M16 4v8" stroke="#E8002D" stroke-width="3"/>'],
  ["explorer", "Explorer", '<circle cx="14" cy="14" r="9" fill="#fff" stroke="#1F1A2B" stroke-width="2.4"/><path d="M21 21l7 7" stroke="#5B3FC4" stroke-width="3.4" stroke-linecap="round"/>'],
];
function hmIcons(f) {
  const box = $("#hm-icons"); if (!box) return;
  if (!f) { box.innerHTML = ""; return; }
  const champ = $$(".champ-open").some((b) => !b.hidden);
  box.innerHTML = HM_IC.filter(([k]) => k !== "champ" || champ).map(([k, t, svg]) =>
    `<button type="button" class="hm-ic${k === "champ" ? " champ-open" : k === "coll" ? " pk-open" : ""}" data-a="${k}"><span class="g"><svg viewBox="0 0 32 32" aria-hidden="true">${svg}</svg></span>${t}</button>`).join("");
  box.querySelectorAll(".hm-ic").forEach((b) => b.addEventListener("click", () => {
    b.classList.add("pop"); setTimeout(() => b.classList.remove("pop"), 300);
    const a = b.dataset.a;
    if (a === "last") navGo("#" + slugOf(f));
    else if (a === "explorer") navGo("#" + slugOf(f) + "/explorer");
    else if (a === "season") { const h = $("#home .hm-sub"); if (h) h.scrollIntoView({ behavior: hmReduce() ? "auto" : "smooth", block: "start" }); }
  }));
}
/* --- Point d'entrée, appelé par renderHome --- */
function hmRender(all, next, f) {
  hmTitle();
  const n = (all || []).length;
  $("#hm-kick").textContent = f ? `Saison ${f.year} · ${n} Grand${n > 1 ? "s" : ""} Prix` : "La saison";
  if (f) { hmArt(f); hmTiles(f); } else { $("#hm-art").innerHTML = ""; }
  hmRail(all, next, f);
  hmIcons(f);
  if (NAV.home && $("#home").classList.contains("go")) { hmReveal(); hmLoop(); hmLines(); }
}
