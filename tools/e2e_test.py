"""Test de bout en bout : 1 écran TV + 3 téléphones simulés qui jouent une partie complète (mode ?fast).
Usage : lancer tools/run-dev.sh puis  python3 tools/e2e_test.py
"""
import os
import random
import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
OUT = "tools/shots"
NAMES = ["Léa", "Snam", "Tom"]
errors = []


def log_errors(page, who):
    page.on("console", lambda m: errors.append(f"[{who}] {m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"[{who}] pageerror: {e}"))


def bot(page, i, tv, state):
    """Une action de joueur selon l'écran affiché."""
    try:
        if page.locator("#go").count() and page.locator("#name").count():
            page.fill("#name", NAMES[i])
            page.locator("#avs .pick").nth(i * 3).click()
            page.locator("#cols .pick").nth(i).click()
            page.click("#go")
            return "join"
        if page.locator("#all").count():
            if state.get("start_ok"):
                queue = state.get("queue")
                if queue:
                    g = queue.pop(0)
                    page.click(f'[data-g="{g}"]')
                elif queue is None:
                    page.click("#all")
                else:
                    state["done"] = True
                    return "lobby"
                return "start"
            return "lobby"
        if page.locator(".cbtn").count():
            btns = page.locator(".cbtn:not(.dim)")
            n = btns.count()
            if n and random.random() < 0.7:
                btns.nth(random.randint(0, n - 1)).click(timeout=2000)
            return "buttons"
        if page.locator(".pcell").count():
            for _ in range(5):
                page.locator(".pcell").nth(random.randint(0, 39)).click(timeout=2000)
            return "paint"
        if page.locator(".tapbtn").count():
            for _ in range(6):
                page.locator(".tapbtn").nth(0).click()
                page.locator(".tapbtn").nth(1).click()
            return "tap"
        if page.locator("#b").count():
            for _ in range(3):
                page.click("#b", timeout=2000)
            return "bomb"
        if page.locator("#skip").count() and random.random() < 0.3:
            page.click("#skip")
            return "skip"
        if page.locator("#again").count():
            if state.get("queue"):
                page.click("#again")
            return "final"
    except Exception as e:  # l'écran a changé pendant l'action
        return "race:" + str(e)[:60]
    return "idle"


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--autoplay-policy=no-user-gesture-required", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    tvctx = browser.new_context(viewport={"width": 1280, "height": 720})
    tv = tvctx.new_page()
    log_errors(tv, "tv")
    tv.goto(BASE + "/tv/?fast")
    time.sleep(1.5)
    tv.screenshot(path=f"{OUT}/01_lobby_empty.png")

    phones = []
    for i in range(3):
        c = browser.new_context(viewport={"width": 390, "height": 760}, device_scale_factor=2, is_mobile=True, has_touch=False)
        pg = c.new_page()
        log_errors(pg, f"phone{i}")
        pg.goto(BASE + "/phone/")
        phones.append(pg)
    time.sleep(1.2)
    phones[0].screenshot(path=f"{OUT}/02_phone_join.png")

    state = {"queue": os.environ["GAMES"].split(",") if os.environ.get("GAMES") else None}
    seen = {}
    shots = {}
    t0 = time.time()
    while time.time() - t0 < 420:
        for i, pg in enumerate(phones):
            a = bot(pg, i, tv, state)
            seen[a] = seen.get(a, 0) + 1
        tvstate = tv.evaluate("SP.state + ':' + (SP.ctx ? SP.ctx.game.id : '')")
        if tvstate == "lobby:" and len(tv.evaluate("SP.list(true).map(p=>p.id)")) == 3 and "lobby" not in shots:
            time.sleep(0.8)
            tv.screenshot(path=f"{OUT}/03_lobby_full.png")
            phones[0].screenshot(path=f"{OUT}/04_phone_lobby_vip.png")
            shots["lobby"] = 1
            state["start_ok"] = True
        key = tvstate
        if key not in shots and tvstate.startswith(("game", "intro", "results", "final")):
            shots[key] = 0
        if key in shots and shots[key] < 2 and not tvstate.startswith("lobby"):
            n = shots[key]
            if n == 0 or time.time() - state.get("last_" + key, 0) > 2.5:
                name = key.replace(":", "_") + f"_{n}"
                tv.screenshot(path=f"{OUT}/tv_{name}.png")
                phones[1].screenshot(path=f"{OUT}/ph_{name}.png")
                if "paint" in key or "tug" in key:
                    for pg in phones:
                        if pg.locator(".pcell").count() or pg.locator(".tapbtn").count():
                            pg.screenshot(path=f"{OUT}/ph_team_{key.split(':')[1]}_{n}.png")
                shots[key] = n + 1
                state["last_" + key] = time.time()
        if tvstate == "final:" and not state.get("queue"):
            time.sleep(2.5)
            tv.screenshot(path=f"{OUT}/99_final.png")
            phones[0].screenshot(path=f"{OUT}/99_phone_final.png")
            break
        time.sleep(0.25)

    print("Actions :", seen)
    print("États TV vus :", sorted(shots.keys()))
    print("Pièces :", tv.evaluate("SP.list().map(p=>p.name+':'+p.coins).join(', ')"))
    # Reconnexion : recharge un téléphone et vérifie qu'il retrouve son joueur
    phones[2].reload()
    time.sleep(1.5)
    print("Après reconnexion, joueurs :", tv.evaluate("SP.list().length"), "| écran tél 3 contient Victoire/place :",
          phones[2].locator(".h1").inner_text() if phones[2].locator(".h1").count() else "?")
    browser.close()

print("ERREURS :", len(errors))
for e in errors[:40]:
    print(" ", e)
