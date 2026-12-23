"""Exporte le décor fixe d'un circuit tel que le jeu le construit (Chromium sans écran), pour la cuisson Blender.
Usage : python3 tools/lumiere/export.py monaco <dossier_sortie> [iphone]  (iphone : décor tel que construit sur téléphone, pour vérifier qu'il est identique)
Écrit <dossier>/<circuit>.json (description) et <circuit>.bin (positions en float32 et UV de lumière)."""
import sys, os, json, base64, threading, http.server, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
cid, out = sys.argv[1], sys.argv[2]; dev = sys.argv[3] if len(sys.argv) > 3 else "pc"
os.makedirs(out, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
H.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/index.html?arcdebug&lumexport"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    pg = b.new_context(**(p.devices["iPhone 13 landscape"] if dev == "iphone" else {"viewport": {"width": 1280, "height": 720}})).new_page()
    pg.on("console", lambda m: print("console:", m.text) if any(k in m.text for k in ("Monaco", "Lumière", "lumi", "Error", "rror")) else None)
    pg.goto(url, wait_until="domcontentloaded")
    pg.wait_for_function("typeof arcStart === 'function'", timeout=60000)
    pg.evaluate(f"arcCircuit('{cid}').then((d) => arcStart(d))")
    pg.wait_for_function("window.ARC_LUM_DUMP", timeout=600000, polling=1000)
    meta = pg.evaluate("window.ARC_LUM_DUMP.meta")
    n = pg.evaluate("window.ARC_LUM_DUMP.bufs.length")
    with open(os.path.join(out, cid + ".bin"), "wb") as f:
        for i in range(n):
            s = pg.evaluate("""(i) => { const a = window.ARC_LUM_DUMP.bufs[i], u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode.apply(null, u.subarray(k, k + 32768)); return btoa(s); }""", i)
            f.write(base64.b64decode(s))
    json.dump(meta, open(os.path.join(out, cid + ".json"), "w"))
    tot = {}
    for m in meta["meshes"]:
        tot.setdefault(m["kind"], [0, 0]); tot[m["kind"]][0] += 1; tot[m["kind"]][1] += m["nv"]
    print("cartes", meta["n"], "k", meta["k"], "px/m, hauteur utilisée", meta["used"], "/", meta["S"], "plan", meta["plan"], tot)
    b.close()
