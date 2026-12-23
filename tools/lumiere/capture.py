"""Captures et mesures du jeu sur un circuit (Chromium sans carte graphique).
Usage : python3 tools/lumiere/capture.py <dossier> [circuit] [appareil: pc|iphone] [options d'adresse, ex. nolum] [points: 120,400,...]
Pour chaque point du tracé : capture <dossier>/<appareil>-<opt>-<point>.png ; puis mesure images/s et objets dessinés par image."""
import sys, os, json, time, threading, http.server, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
out = sys.argv[1]; cid = sys.argv[2] if len(sys.argv) > 2 else "monaco"; dev = sys.argv[3] if len(sys.argv) > 3 else "pc"
opt = sys.argv[4] if len(sys.argv) > 4 else ""; pts = [int(x) for x in sys.argv[5].split(",")] if len(sys.argv) > 5 and sys.argv[5] else [40, 300, 520, 700]
os.makedirs(out, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); H.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/index.html?arcdebug&fps" + (f"&{opt}" if opt else "")
tag = f"{dev}-{opt or 'base'}"
logs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    ctx = b.new_context(**(p.devices["iPhone 13 landscape"] if dev == "iphone" else {"viewport": {"width": 1280, "height": 720}}))
    pg = ctx.new_page()
    pg.on("console", lambda m: logs.append(m.text))
    pg.on("pageerror", lambda e: logs.append("ERREUR " + str(e)))
    pg.goto(url, wait_until="domcontentloaded")
    pg.wait_for_function("typeof arcStart === 'function'", timeout=60000)
    t0 = time.time()
    pg.evaluate(f"window.ARC_NOADAPT = true; arcCircuit('{cid}').then((d) => arcStart(d))")
    pg.wait_for_function("window.ARC_DBG && document.querySelector('#arc [data-a=go]') && !document.querySelector('.arc-load, #arc-load')", timeout=600000, polling=500)
    load = time.time() - t0
    pg.wait_for_timeout(1500)
    pg.evaluate("document.querySelector('#arc [data-a=go]').click()")
    pg.wait_for_function("ARC_DBG.state() === 'race'", timeout=60000, polling=200)
    pg.add_style_tag(content="#arc .a-hud,#arc .a-map,#arc .a-pads,#arc .a-pause,#arc .a-keys{display:none!important}")
    sh = pg.evaluate("(() => { const L = ARC_DBG.lum(); if (!L) return []; const r = []; for (let i = 0; i < ARC_DBG.N; i += 10) { const [x, z] = ARC_DBG.pt(i); r.push([i, +L.at(x, z)[0].toFixed(2)]); } return r; })()")
    if sh: print("points de piste à l'ombre (soleil < 0,4) :", [i for i, v in sh if v < 0.4][:60])
    for i in pts:
        pg.evaluate(f"ARC_DBG.place({i}, 0); ARC_DBG.speed(0)")
        pg.wait_for_timeout(2500)
        pg.screenshot(path=os.path.join(out, f"{tag}-{i}.png"))
    # Mesure : 6 s au premier point, images/s réelles et objets dessinés par image
    pg.evaluate(f"ARC_DBG.place({pts[0]}, 0)")
    pg.wait_for_timeout(1500)
    r = pg.evaluate("""() => new Promise((ok) => { let n = 0, t0 = performance.now(), calls = 0, tris = 0; const f = () => { n++; const i = ARC_DBG.info(); calls += i.calls; tris += i.triangles;
        if (performance.now() - t0 < 6000) requestAnimationFrame(f); else ok({ fps: n / ((performance.now() - t0) / 1000), calls: calls / n, tris: tris / n, perf: ARC_DBG.perf() }); }; requestAnimationFrame(f); })""")
    r["chargement_s"] = round(load, 1)
    print(tag, json.dumps(r))
    for l in logs:
        if any(k in l for k in ("Lumière", "ERREUR", "rror", "Monaco :")): print("  console:", l[:300])
    b.close()
