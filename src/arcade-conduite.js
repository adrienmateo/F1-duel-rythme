/* ======================= Jeu caché : conduite « arcade réaliste » =======================
   Sensations de F1 sans simulation : appui aérodynamique (adhérence qui grandit avec v²), transfert de masse
   (tangage au freinage et à l'accélération, roulis en virage), pneus à limite douce (glisse progressive),
   survirage léger si l'on remet les gaz trop tôt en sortie de virage lent, sous-virage si l'on freine trop tard,
   DRS dans les zones repérées sur le tracé, boost électrique (ERS) rechargé au freinage.
   Un seul pas de physique : arcDriveStep(car, inp, h, env), appelé par step() d'arcade.js à 1/60 s.
   État lisible par les autres modules : car.drs (0/1), car.drsZone (bool), car.ers (0..1), car.ersOn (bool),
   car.pitch / car.roll / car.slip (rad, pour l'affichage), car.us (sous-virage 0..1), car.os (survirage 0..1). */
const ARC_DRIVE = {
  // Réglages calés au banc (ARC_DBG.bench) pour garder le temps au tour d'avant à ±0,5 % sur Monza, Spa et Monaco
  VMAX: 83.5,                    // m/s (301 km/h), aileron fermé, sans boost
  DRS_V: 5.5, ERS_V: 2.5,        // vitesse de pointe en plus : DRS ouvert (+20 km/h), boost électrique (+9 km/h)
  ENG: 13, ERS_A: 2.6,           // poussée moteur à l'arrêt (× (1 − (v/vmax)²)), poussée du boost (m/s²)
  G_MECH: 31.5, G_AERO: 0.0017,  // adhérence latérale = mécanique + appui (× v²) : 32 m/s² à 70 km/h, 37 à 200, 43 à 300
  BRK0: 33, BRK_AERO: 0.0007,    // freinage maxi = 33 + 0,0007 v² (34 m/s² à 140 km/h, 38 à 300)
  YAW_MAX: 1.6,                  // braquage maxi (rad/s) à très basse vitesse
  BL: 0.45, SCRUB: 0.22, OS: 1,  // perte d'adhérence latérale au freinage, frottement du sous-virage, force du survirage
  ERS_USE: 1 / 7.5, ERS_REGEN: 0.075, ERS_COAST: 0.01,   // batterie : 7,5 s de boost, recharge au freinage
};
const arcGrip = (v) => ARC_DRIVE.G_MECH + ARC_DRIVE.G_AERO * v * v;
const arcBrk = (v) => ARC_DRIVE.BRK0 + ARC_DRIVE.BRK_AERO * v * v;
const arcSoft = (x) => { const a = Math.abs(x); return a < 0.85 ? x : Math.sign(x) * (0.85 + 0.15 * Math.tanh((a - 0.85) / 0.15)); };

// Zones DRS : longues lignes droites (courbure faible sur au moins 480 m), ouverture permise 90 m après le début
// et jusqu'au freinage ; 3 zones au plus, les plus longues. Retourne un tableau 0/1 par point du tracé.
// Manette (arcade-pilote.js) : A demande le DRS (impulsion), B tient le boost ; lus par input() dans arcade.js
let ARC_PAD_DRS = -1e9, ARC_PAD_ERS = false;
function arcDrsToggle() { ARC_PAD_DRS = performance.now(); }
function arcErsOn(on) { ARC_PAD_ERS = !!on; }

function arcDriveZones(K, DS, N) {
  const Z = new Uint8Array(N), str = new Uint8Array(N);
  for (let i = 0; i < N; i++) { let m = 0; for (let k = -3; k <= 3; k++) m = Math.max(m, Math.abs(K[(i + k + N) % N])); str[i] = m < 0.0028 ? 1 : 0; }
  let s0 = 0; while (s0 < N && str[s0]) s0++;          // départ dans une courbe pour ne pas couper une droite en deux
  if (s0 >= N) return Z;
  const runs = []; let a = -1;
  for (let k = 1; k <= N; k++) { const i = (s0 + k) % N; if (str[i] && a < 0) a = k; if ((!str[i] || k === N) && a >= 0) { runs.push([a, k - (str[i] ? 0 : 1)]); a = -1; } }
  runs.filter(([a, b]) => (b - a) * DS >= 480).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, 3)
    .forEach(([a, b]) => { for (let k = a + Math.round(90 / DS); k <= b - Math.round(25 / DS); k++) Z[(s0 + k) % N] = 1; });
  return Z;
}

// Un pas de physique (h = 1/60 s). env : { onTrack, inGravel, gr (pente dans le sens de la marche), zone (zone DRS), auto (téléphone : DRS et boost automatiques), drsKey, ersKey (appuis) }
function arcDriveStep(car, inp, h, env) {
  const D = ARC_DRIVE, v = Math.max(0, car.v), thr = Math.max(0, Math.min(1, inp.thr)), brk = Math.max(0, Math.min(1, inp.brk));
  if (car.ers == null) arcDriveReset(car);
  // DRS : ouvert à la demande (ou tout seul sur téléphone) dans une zone, refermé au premier freinage ou en sortie de zone
  car.drsZone = !!(env.zone && env.onTrack);
  if (car.drs && (brk > 0.05 || !car.drsZone)) car.drs = 0;
  else if (!car.drs && car.drsZone && brk < 0.05 && v > 25 && (env.auto ? thr > 0.9 : env.drsKey)) car.drs = 1;
  // Boost électrique : touche maintenue (ordinateur, manette) ; téléphone : en sortie de virage, pied au plancher
  if (env.auto) { if (car.ersOn) car.ersOn = thr > 0.9 && brk < 0.05 && car.ers > 0.01 && v < D.VMAX - 6; else car.ersOn = thr > 0.9 && brk < 0.05 && car.ers > 0.12 && v > 12 && v < D.VMAX - 14 && Math.abs(car.steer || 0) < 0.6; }
  else car.ersOn = !!env.ersKey && thr > 0.5 && car.ers > 0.005;
  const vmax0 = env.onTrack ? D.VMAX + (car.drs ? D.DRS_V : 0) + (car.ersOn ? D.ERS_V : 0) : env.inGravel ? 24 : 45;
  const grip = arcGrip(v) * (car.drs ? 0.93 : 1) * (env.onTrack ? 1 : env.inGravel ? 0.55 : 0.75);
  // Direction : le volant demande une vitesse de rotation ; les pneus donnent au plus « grip » de force latérale (limite douce)
  car.steer = (car.steer || 0) + (Math.max(-1.5, Math.min(1.5, inp.steer)) - (car.steer || 0)) * Math.min(1, h * 7);
  const uB = brk;                                                   // part du freinage (0..1)
  const gain = 1 + 0.15 * uB;                                       // au freinage le train avant mord (la voiture tourne un peu mieux)…
  const latAv = grip * (1 - D.BL * uB * uB);                        // …mais trop de frein en virage = elle élargit (sous-virage)
  const yawMax = Math.min(D.YAW_MAX, grip * 1.08 / Math.max(v, 8)) * Math.min(1, v / 6);
  const aReq = car.steer * yawMax * gain * v;                       // force latérale demandée
  let aLat = latAv * arcSoft(aReq / Math.max(1e-3, latAv));
  const ex = Math.max(0, Math.abs(aReq) - Math.abs(aLat));          // ce que les pneus ne donnent pas : la voiture glisse de l'avant
  car.us = Math.min(1, ex / Math.max(1, latAv));
  // Moteur et boost ; survirage : en virage lent, trop de gaz pour l'adhérence restante, l'arrière décroche un peu
  let aDrive = thr * (D.ENG * (1 - (v / vmax0) ** 2) + (car.ersOn ? D.ERS_A : 0));
  const slow = Math.max(0, Math.min(1, (42 - v) / 18));
  const ur = (aLat / grip) ** 2 + (Math.max(0, aDrive) / (grip * 0.5)) ** 2;
  const os = slow * Math.max(0, ur - 1) * D.OS;
  car.os = Math.min(1, os);
  const slipT = Math.sign(aLat || car.steer || 1) * Math.min(0.2, os * 0.22);
  car.slip = (car.slip || 0) + (slipT - (car.slip || 0)) * Math.min(1, h * (Math.abs(slipT) > Math.abs(car.slip || 0) ? 5 : 3.5));
  aDrive *= 1 - Math.min(0.35, os * 0.45);                           // les roues arrière patinent : moins de poussée
  let a = (thr > 0 ? Math.max(aDrive, 0) : -(1.5 + 0.0009 * v * v)) - brk * arcBrk(v) - (env.onTrack ? 0 : 0.6 * Math.max(0, v - vmax0)) - 9.81 * (env.gr || 0);
  if (thr > 0 && v > vmax0) a = Math.min(a, -(0.0009 * v * v));    // au-delà de la vitesse de pointe (DRS refermé) : l'air freine
  a -= D.SCRUB * ex + 5 * Math.abs(car.slip);                          // glisse = frottement des pneus
  car.v = Math.max(0, v + a * h);
  // Rotation : la trajectoire suit la force latérale ; l'arrière qui glisse fait pivoter la voiture un peu plus (récupérable en relâchant)
  const yaw = (v > 0.5 ? aLat / Math.max(v, 1) : 0) + car.slip * 0.9;
  car.h += yaw * h;
  // Batterie : se vide pendant le boost, se recharge au freinage (et un peu pied levé)
  car.ers = Math.max(0, Math.min(1, car.ers - (car.ersOn ? D.ERS_USE * h : 0) + (brk * D.ERS_REGEN * Math.min(1, v / 40) + (thr < 0.05 ? D.ERS_COAST : 0)) * h));
  // Transfert de masse (affichage) : l'avant plonge au freinage, l'arrière s'écrase à l'accélération, roulis vers l'extérieur
  const k = Math.min(1, h * 9);
  car.pitch += (Math.max(-0.035, Math.min(0.05, -a * 0.0013)) - car.pitch) * k;
  car.roll += (-aLat * 0.0006 - car.roll) * k;
  car.aLat = aLat; car.aLong = a;
}
function arcDriveReset(car) { car.ers = 1; car.ersOn = false; car.drs = 0; car.drsZone = false; car.pitch = 0; car.roll = 0; car.slip = 0; car.us = 0; car.os = 0; car.steer = 0; car.aLat = 0; car.aLong = 0; }
// Hors marche avant (recul, accident) : l'état de conduite revient au calme
function arcDriveIdle(car, h) { car.drs = 0; car.ersOn = false; car.drsZone = false; const k = Math.min(1, h * 6); car.pitch -= car.pitch * k; car.roll -= car.roll * k; car.slip -= car.slip * k; car.us = 0; car.os = 0; }

// Affichage minimal provisoire (le volant de l'agent « Pilote » le remplacera) : pastille DRS + jauge de batterie
function arcDriveHud(root) {
  const el = document.createElement("div"); el.className = "a-hud a-drive"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<b class="a-drs">DRS</b><span class="a-ers"><i></i></span><small>ERS</small>';
  root.appendChild(el);
  const drs = el.querySelector(".a-drs"), bar = el.querySelector(".a-ers i"), box = el.querySelector(".a-ers"); let last = "";
  return (car) => { const s = `${car.drs ? 2 : car.drsZone ? 1 : 0}${car.ersOn ? 1 : 0}${Math.round((car.ers || 0) * 40)}`; if (s === last) return; last = s;
    drs.className = "a-drs" + (car.drs ? " on" : car.drsZone ? " av" : ""); bar.style.width = `${Math.round((car.ers || 0) * 100)}%`; box.classList.toggle("on", !!car.ersOn); };
}

/* --- Banc de mesure (mode test ?arcdebug : ARC_DBG.bench()) : pilote automatique « bon pilote », commandes à 60 Hz.
   Il suit la trajectoire idéale (poursuite pure), roule à la vitesse que la voiture permet (profil avant / arrière
   tiré des capacités du modèle), dose les gaz en sortie de virage lent, ouvre le DRS et prend le boost. --- */
function arcDriveBench(E, o = {}) {
  const keep = { ...ARC_DRIVE }; if (o.p) Object.assign(ARC_DRIVE, o.p);
  try { return arcDriveBench1(E, o); } finally { Object.assign(ARC_DRIVE, keep); }
}
function arcDriveBench1(E, o) {
  const { N, DS, P, L, RL, RLC } = E, old = !!o.old, m = o.margin ?? 0.96;
  const lat = old ? () => 32 : (v) => arcGrip(v) * 0.985, acc = old ? (v) => 13 * Math.max(0.03, 1 - (v / 93) ** 2) : (v) => ARC_DRIVE.ENG * Math.max(0.03, 1 - (v / (ARC_DRIVE.VMAX + 2)) ** 2) + 1.2;
  const brkA = old ? () => 34 * 0.9 : (v) => arcBrk(v) * 0.9, vTop = old ? 93 : ARC_DRIVE.VMAX + ARC_DRIVE.DRS_V;
  const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  // Cap et courbure (signée, même sens que car.h) de la trajectoire idéale
  const lx = (i) => P[i].x + L[i].x * RL[i], lz = (i) => P[i].z + L[i].z * RL[i], HL = new Float32Array(N), KL = new Float32Array(N);
  for (let i = 0; i < N; i++) { const b = (i + 1) % N; HL[i] = Math.atan2(lx(b) - lx(i), lz(b) - lz(i)); }
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -3; k <= 3; k++) { const a = (i + k + N) % N; s += wrap(HL[(a + 1) % N] - HL[a]); } KL[i] = s / (7 * DS); }
  const vT = new Float32Array(N);
  for (let i = 0; i < N; i++) { let v = vTop; for (let it = 0; it < 8; it++) v = Math.min(vTop, Math.sqrt(lat(v) * m / Math.max(1e-5, RLC[i], Math.abs(KL[i])))); vT[i] = v; }
  for (let r = 0; r < 2; r++) { for (let i = 1; i < N * 2; i++) { const a = i % N, b = (i - 1) % N; vT[a] = Math.min(vT[a], Math.sqrt(vT[b] ** 2 + 2 * acc(vT[b]) * DS)); }
    for (let i = N * 2; i > 0; i--) { const a = i % N, b = (i + 1) % N; vT[a] = Math.min(vT[a], Math.sqrt(vT[b] ** 2 + 2 * brkA(vT[b]) * DS)); } }
  const pilot = (car, i) => {
    const v = Math.max(0, car.v), lag = Math.round((v * 0.16) / DS);
    const off = (car.x - P[i].x) * L[i].x + (car.z - P[i].z) * L[i].z, e = off - RL[i];
    const hd = HL[i] + Math.atan((1.2 * e) / (v + 4)), kap = KL[(i + lag) % N] + (2.2 * wrap(hd - car.h)) / Math.max(7, v * 0.3);
    const yawU = old ? Math.min(1.6, 32 / Math.max(v, 8)) * Math.min(1, v / 6) : Math.min(ARC_DRIVE.YAW_MAX, arcGrip(v) * 1.08 / Math.max(v, 8)) * Math.min(1, v / 6);
    let steer = Math.max(-1, Math.min(1, (kap * Math.max(v, 3)) / Math.max(0.05, yawU)));
    const tgt = vT[(i + 2) % N]; let thr = 0, brk = 0;
    if (v > tgt + 0.4) brk = Math.min(1, (v - tgt) / 2.5); else if (v < tgt - 0.2) thr = 1; else thr = 0.35;
    if (!old && thr > 0.3 && v < 42) {   // dose les gaz en sortie de virage lent : juste ce que l'arrière accepte
      const g = arcGrip(v), room = g * 0.5 * Math.sqrt(Math.max(0, 1 - ((car.aLat || 0) / g) ** 2)) * 1.05, eng = ARC_DRIVE.ENG * Math.max(0.05, 1 - (v / ARC_DRIVE.VMAX) ** 2) + (car.ersOn ? ARC_DRIVE.ERS_A : 0);
      thr = Math.min(thr, Math.max(0.15, room / eng)); }
    return { steer, thr, brk, drsKey: !o.noAids, ersKey: !o.noAids && thr > 0.9 && Math.abs(steer) < 0.6 && v > 12 };
  };
  return E.run(pilot);
}
