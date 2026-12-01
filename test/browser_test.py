"""Test du site dans Chromium, avec OpenF1 simulé (aucun accès réseau). Données : fixture_data.py
Usage : python3 test/browser_test.py [chemin/vers/echarts.min.js] [dossier_captures]"""
import json, sys, os
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from fixture_data import DATA, location, _parse

ECHARTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "node_modules", "echarts", "dist", "echarts.min.js")
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/tmp"
INDEX = "file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "index.html"))
calls = []

def handle(route):
    u = urlparse(route.request.url); ep = u.path.rsplit("/", 1)[-1]; calls.append(ep)
    if ep == "location":
        q = {}
        for part in u.query.split("&"):
            part = unquote(part)
            for op in (">", "<", "="):
                if op in part:
                    k, v = part.split(op, 1); q[k + (op if op != "=" else "")] = unquote(v); break
        body = location(int(q["driver_number"]), _parse(q["date>"]), _parse(q["date<"]))
    else:
        body = DATA[ep]
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))

# Depuis file://, Chromium refuse fetch("assets/monde.svg") : on sert le vrai fichier du dépôt à la place (la carte du monde en dépend)
with open(os.path.join(os.path.dirname(__file__), "..", "assets", "monde.svg"), encoding="utf-8") as f:
    MONDE = f.read()
INIT = "const _f = window.fetch.bind(window); window.fetch = (u, o) => String(u).endsWith('assets/monde.svg') ? Promise.resolve(new Response(%s, {status: 200})) : _f(u, o);" % json.dumps(MONDE)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for scheme, w in [("light", 1300), ("dark", 390)]:
        ctx = b.new_context(viewport={"width": w, "height": 900}, color_scheme=scheme)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        # Chromium n'indique pas l'adresse dans « Failed to load resource » : on suit les requêtes échouées, seules les polices Google (bloquées exprès) sont permises
        page.on("console", lambda m: m.type == "error" and "fonts" not in m.text and "Failed to load resource" not in m.text and errors.append(m.text))
        page.on("response", lambda r: r.status >= 400 and print("  HTTP", r.status, r.url))
        page.on("requestfailed", lambda r: "fonts.googleapis.com" in r.url or "fonts.gstatic.com" in r.url or errors.append("requête échouée : " + r.url))
        page.add_init_script(INIT)
        page.route("https://fonts.googleapis.com/**", lambda r: r.abort())
        page.route("**/echarts.min.js", lambda r: r.fulfill(path=ECHARTS, content_type="application/javascript"))
        page.route("https://api.openf1.org/**", handle)
        page.goto(INDEX)
        page.wait_for_selector("#home-row .gp[data-sk]", timeout=20000)
        page.wait_for_selector("#home-pick .pick-go", timeout=20000)
        page.wait_for_function("(() => { const n = document.querySelector('#garde-stats [data-to]'); return n && n.textContent === n.dataset.to; })()", timeout=8000)  # le compteur finit son animation
        print("Garde :", page.locator("#garde-stats").inner_text().replace("\n", " "), "| champ :", page.locator("#garde-champ").is_visible())
        print("Rangée :", page.locator("#home-row .gp[data-sk]").count(), "GP cliquables,", page.locator("#home-row .gp.soon").count(), "à venir (non cliquables) | cases saison :", page.locator("#home-season .hs-dot").count())
        pick_name = page.locator("#home-pick .pick-t b").inner_text()
        print("GP choisi :", pick_name)
        # Recherche : un GP trouvé change le GP choisi
        target = page.locator("#home-row .gp[data-sk]").first.locator("b").inner_text()
        page.fill("#home-q", target[:4]); page.wait_for_function("t => document.querySelector('#home-pick .pick-t b').textContent.toLowerCase().includes(t)", arg=target[:4].lower(), timeout=3000)
        print("Recherche « %s » :" % target[:4], page.locator("#home-pick .pick-t b").inner_text())
        page.fill("#home-q", "zzzz"); page.wait_for_selector("#home-empty:not([hidden])", timeout=3000); print("Recherche sans résultat : message affiché")
        page.fill("#home-q", "")
        if scheme == "light":
            page.wait_for_selector("#home-map .dot", timeout=5000)
            print("Carte : points", page.locator("#home-map .dot").count(), "dont cliquables", page.locator("#home-map .dot[data-sk]").count())
            assert page.locator("#home-map .dot").count() > 0
        else:
            print("Carte masquée sur mobile :", not page.locator("#home-map").is_visible())
        page.screenshot(path=f"{SHOTS}/site_accueil_{scheme}.png")
        page.click("#home-pick .pick-go")
        page.wait_for_selector("#tower .tower-row", timeout=20000)
        page.wait_for_timeout(1500)
        if scheme == "light":
            print("GP proposés :", page.locator("#gp option").all_inner_texts())
            print("Titre :", page.locator("#headline").inner_text())
            assert page.locator("#kpis").count() == 0, "#kpis (La course en bref) devrait avoir disparu"
            print("Duels :", page.locator("#read-duels").inner_text())
            page.screenshot(path=f"{SHOTS}/site_top.png")
            page.locator("#mchaps").scroll_into_view_if_needed(); page.wait_for_timeout(600)
            page.screenshot(path=f"{SHOTS}/site_chapitres.png")
            chap = lambda c: (page.evaluate(f"navGo(`#${{parseHash().g}}/{c}`)"), page.wait_for_timeout(1500))
            print("Frise :", " | ".join(page.locator("#log .fr-row").all_inner_texts()).replace("\n", " "))
            boxes = [b for b in (page.locator("#log .fr-pin").nth(i).bounding_box() for i in range(page.locator("#log .fr-pin").count())) if b]
            over = [(i, j) for i in range(len(boxes)) for j in range(i + 1, len(boxes)) if boxes[i]["x"] < boxes[j]["x"] + boxes[j]["width"] - 0.5 and boxes[j]["x"] < boxes[i]["x"] + boxes[i]["width"] - 0.5 and boxes[i]["y"] < boxes[j]["y"] + boxes[j]["height"] - 0.5 and boxes[j]["y"] < boxes[i]["y"] + boxes[i]["height"] - 0.5]
            print("Marqueurs de la frise :", len(boxes), "| chevauchements :", over or "aucun")
            assert boxes and not over, f"marqueurs de la frise qui se chevauchent : {over}"
            page.locator("#log").scroll_into_view_if_needed(); page.screenshot(path=f"{SHOTS}/site_frise.png")
            chap("moments"); page.wait_for_timeout(6000)
            print("Moments :", " | ".join(page.locator("#moments .mom-t").all_inner_texts()))
            page.screenshot(path=f"{SHOTS}/site_moments.png")
            page.keyboard.press("Escape"); page.wait_for_timeout(600)
            print("Chapitres vus avant :", page.locator("#ch-seen").inner_text())
            page.click("#chh-course"); page.wait_for_timeout(2500)
            print("Chapitres vus après :", page.locator("#ch-seen").inner_text())
            assert "2/4 chapitres vus" in page.locator("#ch-seen").inner_text()
            print("Panneau ouvert :", page.evaluate("location.hash"), page.evaluate("!!document.querySelector('.ch-row.open #course')"))
            page.click("#play"); page.wait_for_timeout(2500); page.click("#play")
            print("Replay arrêté au tour", page.evaluate("replayLap"))
            page.screenshot(path=f"{SHOTS}/site_course.png")
            page.click("#course-chips [data-code='LEC']"); page.wait_for_timeout(500)
            print("Suivi :", page.locator("#follow-txt").inner_text())
            for c, sec in [("course", "#course"), ("pneus", "#u-deg"), ("pneus", "#u-pits")]:
                chap(c); page.locator(f"{sec} .acc-btn").first.scroll_into_view_if_needed(); page.locator(f"{sec} .acc-btn").first.click(); page.wait_for_timeout(900)
            page.screenshot(path=f"{SHOTS}/site_strat.png")
            print("Arrêts :", page.locator("#read-pits").inner_text())
            print("Usure :", page.locator("#read-deg").inner_text())
            chap("explorer")
            for code in ["PIA", "VER", "RUS"]: page.click(f"#ex-chips [data-code='{code}']"); page.wait_for_timeout(300)
            print("5e pilote refusé :", page.evaluate("exSel"), "|", page.locator("#toast").inner_text())
            page.click("#ex-ref [data-ref='VER']"); page.click("[data-ex=gap]"); page.wait_for_timeout(1200)
            print("Écart en piste :", page.locator("#read-ex").inner_text(), "|", page.locator("#how-ex").inner_text().replace("\n", " "))
            page.screenshot(path=f"{SHOTS}/site_ecart.png")
            page.click("[data-ex=laps]"); page.wait_for_timeout(600); print("Temps au tour :", page.locator("#read-ex").inner_text())
            page.click("#ex-all"); page.wait_for_timeout(900)
            print("Tous les tours :", page.evaluate("charts['ch-ex'].inst.getOption().series.map(s => s.name + ':' + s.data.filter(v => v != null).length).join(' ')"))
            page.mouse.move(700, 700); page.wait_for_timeout(300); page.screenshot(path=f"{SHOTS}/site_tous_tours.png"); page.click("#ex-all"); page.wait_for_timeout(300)
            page.click("[data-ex=box]"); page.wait_for_timeout(1500)
            print("Régularité :", page.locator("#read-ex").inner_text().replace("\n", " "))
            page.screenshot(path=f"{SHOTS}/site_regularite.png")
            page.click("[data-ex=circuit]"); page.locator("#circ").scroll_into_view_if_needed(); page.wait_for_timeout(9000)
            print("Circuit :", page.locator("#circ-who").inner_text().replace("\n", " "), "|", page.locator("#cside").inner_text().replace("\n", " "))
            page.screenshot(path=f"{SHOTS}/site_circuit.png")
            page.click(".ch-row.open .ch-btn"); page.wait_for_timeout(800)
            print("Repli :", page.evaluate("location.hash"), "ouvert :", page.evaluate("document.querySelectorAll('.ch-row.open').length"))
            page.click("nav.sections a[href='#duels']"); page.wait_for_timeout(1200)
            print("Menu du haut :", page.evaluate("location.hash"))
            page.wait_for_timeout(300)
            print("Chapitre Duels ouvert :", page.evaluate("document.querySelector('.ch-row.open')?.dataset.ch"))
            page.evaluate("showDuel(computeDuels()[0])"); page.wait_for_timeout(4500)
            page.screenshot(path=f"{SHOTS}/site_duel.png"); page.evaluate("closeDialog()"); page.wait_for_timeout(500)
            page.select_option("#gp", index=2); page.wait_for_timeout(3000)
            print("Après changement de GP :", page.locator("#headline").inner_text())
            page.screenshot(path=f"{SHOTS}/site_full.png", full_page=True)
            n = len(calls); page.reload(); page.wait_for_selector("#tower .tower-row", timeout=20000)
            print("Appels au rechargement (cache local) :", calls[n:])
        else:
            print("Mobile scrollWidth :", page.evaluate("document.documentElement.scrollWidth"))
            page.screenshot(path=f"{SHOTS}/site_mobile_top.png")
            page.locator("#mchaps .ch-btn").first.scroll_into_view_if_needed(); page.screenshot(path=f"{SHOTS}/site_mobile_chaps.png")
            page.click("#chh-course"); page.wait_for_timeout(1500)
            print("Chapitre ouvert :", page.evaluate("location.hash"), page.evaluate("!!document.querySelector('.ch-row.open #course')"))
            page.screenshot(path=f"{SHOTS}/site_mobile_course.png")
            page.click(".ch-row.open .ch-next"); page.wait_for_timeout(1200); print("Suivant :", page.evaluate("location.hash"))
            page.go_back(); page.wait_for_timeout(800)
            print("Retour :", page.evaluate("location.hash"), "lignes ouvertes :", page.evaluate("document.querySelectorAll('.ch-row.open').length"))
            page.go_back(); page.wait_for_timeout(800); print("Accueil revenu :", page.evaluate("!document.querySelector('#home').hidden"))
            page.screenshot(path=f"{SHOTS}/site_mobile_dark.png", full_page=True)
        ctx.close()
    b.close()
print("Erreurs JS :", errors or "aucune")
