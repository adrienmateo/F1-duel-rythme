/* ======================= Notes « À noter » (décision 3B, règles du 6 décembre 2026) =======================
   Écrites par le site à partir des données du GP, avec des règles fixes ; jamais rédigées à la main.
   Un repère « ! » bat à côté de la donnée ; au toucher, la note se pose (geste « posée à la main ») et la page s'écarte.
   Familles : « Surprise » (S1 à S4) puis « Comprendre » (C1, C2). 3 notes au plus, une seule par bloc (podium, frise, chapitres).
   Une note fermée ne revient pas ; une notion « Comprendre » déjà ouverte sur un autre GP ne revient pas. Mémoire : f1duel:notes */
const NT_KEY = "f1duel:notes";
const ntLoad = () => { try { const o = JSON.parse(localStorage.getItem(NT_KEY) || "{}"); return { closed: o.closed || {}, seen: o.seen || {} }; } catch { return { closed: {}, seen: {} }; } };
const ntSave = (o) => { try { localStorage.setItem(NT_KEY, JSON.stringify(o)); } catch {} };
const ntOrd = (n) => (n === 1 ? "1<sup>er</sup>" : n + "<sup>e</sup>");

// Candidats dans l'ordre de priorité. Chaque règle renvoie null si sa condition n'est pas remplie ou si une donnée manque.
function notesCandidates() {
  const w = finishers[0], p2 = finishers[1], out = [];
  const towerRow = (d) => d && $(`#tower .tower-row[data-driver="${d.code}"]`);
  const neut = NEUTRAL.filter((r) => r.kind !== "Ralenti");
  const pole = drivers.find((d) => d.grid === 1);
  // S1 · Le vainqueur n'est pas parti en pole
  if (w && w.grid > 1 && pole && pole !== w)
    out.push({ id: "S1", bloc: "podium", txt: `Parti ${ntOrd(w.grid)}, <b>${esc(w.last)}</b> bat ${esc(pole.last)}, parti en pole.`, target: () => towerRow(w) });
  // S2 · Le meilleur rythme n'est pas le vainqueur
  const fast = paced[0];
  if (w && fast && fast !== w && fast.finish && !fast.out)
    out.push({ id: "S2", bloc: "podium", txt: `<b>${esc(fast.last)}</b> avait le meilleur rythme de course, mais finit ${ntOrd(fast.finish)}.`, target: () => towerRow(fast) || towerRow(w) });
  // S3 · Arrivée serrée
  const g = winnerGap();
  if (w && p2 && typeof g === "number" && g > 0 && g < 1)
    out.push({ id: "S3", bloc: "podium", txt: `Seulement ${fr(g)} s entre <b>${esc(w.last)}</b> et ${esc(p2.last)} après ${LAPS} tours.`, target: () => towerRow(p2) });
  // S4 · Stratégie du vainqueur à contre-courant
  if (w && finishers.length > 5) {
    const c = {}; finishers.forEach((d) => (c[d.pits.length] = (c[d.pits.length] || 0) + 1));
    const [mode, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [];
    const k = w.pits.length;
    if (mode != null && +mode !== k && n > finishers.length / 2)
      out.push({ id: "S4", bloc: "chap", txt: `<b>${esc(w.last)}</b> ${k === 0 ? "n'a fait aucun arrêt" : `s'est arrêté ${k} fois`}, quand la plupart l'ont fait ${+mode === 0 ? "sans arrêt" : `${mode} fois`}.`, target: () => $('.ch-row[data-ch="pneus"] .mc-pv') });
  }
  // C1 · Neutralisation expliquée (la première de la course)
  const r = neut[0];
  if (r) {
    const span = r.end > r.start ? `tours ${r.start} à ${r.end}` : `tour ${r.start}`;
    const txt = r.kind === "VSC" ? `VSC ${span} : toutes les voitures roulent au ralenti, alors s'arrêter à ce moment coûte moins de temps.`
      : r.kind === "SC" ? `Safety car ${span} : le peloton roule groupé derrière la voiture de sécurité ; s'arrêter à ce moment coûte moins de temps et les écarts s'effacent.`
      : `Drapeau rouge au tour ${r.start} : la course est arrêtée et les voitures attendent dans la voie des stands, où elles peuvent changer de pneus.`;
    out.push({ id: "C1", concept: "C1:" + r.kind, bloc: "frise", txt, target: () => (MOB() ? $("#log .fr-row.sc .fr-txt") : $("#log:not(.fr-nolab) .fr-lab.sc") || $("#log .fr-row.sc .fr-txt")) });
  }
  // C2 · Pneus pluie
  const wet = drivers.filter((d) => d.stints.some((st) => st[0] === "I" || st[0] === "W")).length;
  if (wet) out.push({ id: "C2", concept: "C2", bloc: "chap", txt: `Pneus verts = intermédiaires, bleus = pluie : ${wet} pilote${wet > 1 ? "s" : ""} en ${wet > 1 ? "ont" : "a"} chaussé pendant la course.`, target: () => $('.ch-row[data-ch="pneus"] .mc-pv') });
  return out;
}

function notesPick() {
  if (!RACE || !finishers.length) return [];
  const mem = ntLoad(), sk = RACE.session_key, used = new Set(), pick = [];
  for (const n of notesCandidates()) {
    if (pick.length >= 3 || used.has(n.bloc)) continue;
    if (mem.closed[sk + ":" + n.id]) continue;
    if (n.concept && mem.seen[n.concept] && mem.seen[n.concept] !== sk) continue;
    used.add(n.bloc); pick.push(n);
  }
  return pick;
}

const NT = { list: [], ro: null };
// Hôte de chaque bloc : le repère et la note y sont posés ; la note s'insère à la fin du bloc
const ntHost = (bloc) => (bloc === "podium" ? $("#tower") : bloc === "frise" ? $("#log") : $('.ch-row[data-ch="pneus"]'));
function renderNotes() {
  $$(".nt-pin, .nt-slot").forEach((x) => x.remove());
  NT.list = notesPick().map((n) => ({ ...n }));
  NT.list.forEach((n) => {
    const host = ntHost(n.bloc), tg = n.target(); if (!host || !tg) return;
    host.classList.add("nt-host");
    const pin = document.createElement("button");
    pin.type = "button"; pin.className = "nt-pin"; pin.innerHTML = "<i>!</i>";
    pin.setAttribute("aria-label", "À noter : " + n.txt.replace(/<[^>]+>/g, ""));
    pin.addEventListener("click", (e) => { e.stopPropagation(); ntOpen(n, e); });
    host.appendChild(pin); n.pin = pin; n.host = host;
  });
  ntPlace();
  if (!NT.ro && window.ResizeObserver) NT.ro = new ResizeObserver(() => requestAnimationFrame(ntPlace));
  if (NT.ro) { NT.ro.disconnect(); NT.list.forEach((n) => n.host && NT.ro.observe(n.host)); }
}
// Le repère suit sa donnée (classement déplié, largeur qui change…)
function ntPlace() {
  NT.list.forEach((n) => {
    if (!n.pin || !n.pin.isConnected || n.pin.hidden) return;
    const tg = n.target(); if (!tg || !tg.offsetParent) { n.pin.style.display = "none"; return; }
    n.pin.style.display = "";
    const h = n.host.getBoundingClientRect(), r = tg.getBoundingClientRect();
    let x, y;
    if (n.bloc === "podium") { const nm = tg.querySelector(".mv") || tg.querySelector(".name") || tg, q = nm.getBoundingClientRect(); x = q.right - h.left + 16; y = r.top - h.top + r.height / 2;
      const bd = [...tg.children].find((e) => e !== nm && e.getBoundingClientRect().left > q.right && /rythme/i.test(e.textContent)); if (bd && x + 14 > bd.getBoundingClientRect().left - h.left) { x = q.right - h.left + 4; y = r.bottom - h.top; } }
    else if (n.bloc === "frise") { const rg = document.createRange(); rg.selectNodeContents(tg); const q = rg.getBoundingClientRect(); x = q.right - h.left + 18; y = q.top - h.top + q.height / 2; }
    else { x = r.right - h.left - 6; y = r.top - h.top + 6; }
    n.pin.style.left = Math.max(12, Math.min(h.width - 12, x)) + "px"; n.pin.style.top = y + "px";
  });
}
function ntOpen(n, ev) {
  if (n.open) return; n.open = true;
  const mem = ntLoad(); if (n.concept) { mem.seen[n.concept] = mem.seen[n.concept] || RACE.session_key; ntSave(mem); }
  try { navigator.vibrate && navigator.vibrate(12); } catch {}
  if (ev && ev.clientX) { const r = document.createElement("span"); r.className = "nt-paf"; r.style.left = ev.clientX + "px"; r.style.top = ev.clientY + "px"; document.body.appendChild(r); setTimeout(() => r.remove(), 500); }
  const slot = document.createElement("div"); slot.className = "nt-slot";
  const el = document.createElement("div"); el.className = "nt-note"; el.setAttribute("role", "note");
  el.innerHTML = `<span class="nt-tie"></span><span class="nt-thumb"></span><span class="nt-k">À noter</span><p>${n.txt}</p><button type="button" class="nt-x" aria-label="Fermer la note">×</button>`;
  slot.appendChild(el);
  if (n.bloc === "chap") n.host.querySelector(".ch-h").after(slot); else n.host.appendChild(slot);
  const pr = n.pin.getBoundingClientRect(), sr = slot.getBoundingClientRect();
  el.style.setProperty("--tx", Math.max(14, Math.min(sr.width - 30, pr.left + pr.width / 2 - sr.left)) + "px");
  el.style.setProperty("--fx", Math.round(pr.left + pr.width / 2 - (sr.left + Math.min(sr.width, 420) / 2)) + "px");
  el.style.setProperty("--fy", Math.round(pr.top - sr.top - 14) + "px");
  slot.style.height = el.offsetHeight + 26 + "px";
  n.pin.hidden = true;
  requestAnimationFrame(() => el.classList.add("in"));
  setTimeout(() => { const t = n.target(); if (t) { t.classList.remove("nt-flash"); void t.offsetWidth; t.classList.add("nt-flash"); } }, reduce ? 0 : 850);
  el.querySelector(".nt-x").addEventListener("click", (e) => {
    e.stopPropagation();
    const m = ntLoad(); m.closed[RACE.session_key + ":" + n.id] = 1; ntSave(m);
    el.classList.remove("in"); el.classList.add("out");
    setTimeout(() => { slot.style.height = "0px"; }, reduce ? 0 : 200);
    setTimeout(() => slot.remove(), reduce ? 0 : 560);
  });
}

/* --- Décision 6A · chapitres sur téléphone, le graphique d'abord ---
   Le texte d'explication (phrase du chapitre + « Comment lire ») est rangé derrière un bouton « ? » ;
   au toucher, il se pose en note « À noter » au-dessus du graphique. Sur ordinateur, rien ne change. */
function setupHelp() {
  ["moments", "course", "duels", "strategies", "explorer"].forEach((id) => {
    const sec = $("#" + id); if (!sec || $(".ch-help", sec)) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "ch-help"; b.innerHTML = "<i>?</i>"; b.setAttribute("aria-label", "Comment lire ce graphique"); b.setAttribute("aria-expanded", "false");
    b.addEventListener("click", (e) => { e.stopPropagation(); helpToggle(sec, b, e); });
    const hd = [...sec.children].find((x) => x.classList.contains("sec-head") && x.querySelector(".sec-tools"));
    if (hd) hd.appendChild(b); else sec.prepend(b);
  });
}
function helpToggle(sec, b, ev) {
  const old = $(".nt-slot.help", sec);
  if (old) { helpClose(old, b); return; }
  const rd = [...sec.children].find((x) => x.classList.contains("read")), hw = [...sec.children].find((x) => x.classList.contains("howread"));
  const how = hw ? (hw.querySelector("span:last-child") || hw).innerHTML : "", read = rd && rd.textContent.trim() ? rd.innerHTML.replace(/<button[\s\S]*?<\/button>/g, "") : "";
  if (!how && !read) return;
  try { navigator.vibrate && navigator.vibrate(12); } catch {}
  if (ev && ev.clientX) { const r = document.createElement("span"); r.className = "nt-paf"; r.style.left = ev.clientX + "px"; r.style.top = ev.clientY + "px"; document.body.appendChild(r); setTimeout(() => r.remove(), 500); }
  const slot = document.createElement("div"); slot.className = "nt-slot help";
  const el = document.createElement("div"); el.className = "nt-note"; el.setAttribute("role", "note");
  el.innerHTML = `<span class="nt-thumb"></span><span class="nt-k">Comment lire</span><p>${how}</p>${read ? `<p class="nt-more">${read}</p>` : ""}<button type="button" class="nt-x" aria-label="Fermer">×</button>`;
  slot.appendChild(el);
  const head = [...sec.children].find((x) => x.classList.contains("sec-head"));
  (head || b).after(slot);
  const pr = b.getBoundingClientRect(), sr = slot.getBoundingClientRect();
  el.style.setProperty("--fx", Math.round(pr.left - sr.left - sr.width / 2) + "px"); el.style.setProperty("--fy", Math.round(pr.top - sr.top - 14) + "px");
  slot.style.height = el.offsetHeight + 26 + "px";
  b.setAttribute("aria-expanded", "true"); b.classList.add("on");
  requestAnimationFrame(() => el.classList.add("in"));
  el.querySelector(".nt-x").addEventListener("click", (e) => { e.stopPropagation(); helpClose(slot, b); });
}
function helpClose(slot, b) {
  const el = $(".nt-note", slot); el.classList.remove("in"); el.classList.add("out");
  b.setAttribute("aria-expanded", "false"); b.classList.remove("on");
  setTimeout(() => { slot.style.height = "0px"; }, reduce ? 0 : 200);
  setTimeout(() => slot.remove(), reduce ? 0 : 560);
}
setupHelp();
