"""Screenshots and frame timing for the seat map prototype (Playwright, Chromium).

    python seats/prototypes/build.py seatmap
    python seats/prototypes/seatmap/shoot.py

Serves this folder on a free port; screenshots go to shots/ (git-ignored).
"""
import functools, http.server, socket, sys, threading, json
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SHOTS = HERE / "shots"; SHOTS.mkdir(exist_ok=True)
VIEWS = {"wide": (1440, 900, 2), "desk": (1280, 800, 2), "phone": (390, 844, 3)}

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def main(only=None):
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(HERE)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/index.html"
    report = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for view, (w, h, dpr) in VIEWS.items():
            for scheme in ("light", "dark"):
                if only and only not in (view, scheme, view + "-" + scheme): continue
                ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, color_scheme=scheme)
                page = ctx.new_page(); errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(url)
                tag = f"{view}-{scheme}"
                page.wait_for_function("window.__seats && window.__seats.draws > 0", timeout=20000)
                page.wait_for_timeout(1700); page.screenshot(path=str(SHOTS / f"{tag}-0-filling.png"))
                page.wait_for_timeout(2300); page.screenshot(path=str(SHOTS / f"{tag}-1-queues.png"))
                page.wait_for_function("window.__seats.done", timeout=20000)
                page.wait_for_timeout(300)
                page.screenshot(path=str(SHOTS / f"{tag}-2-done.png"))
                fr = page.evaluate("window.__seats.frames")
                lay = page.evaluate("window.__seats.layout()")
                # click a group label (Commercial), then a seat with a queue inside it
                page.locator(".glab").nth(1).click(); page.wait_for_timeout(200)
                q = page.evaluate("window.__seats.find('queue', 1)")
                page.mouse.click(q["x"], q["y"] - page.evaluate("scrollY")); page.wait_for_timeout(250)
                page.screenshot(path=str(SHOTS / f"{tag}-3-group-seat.png"))
                page.keyboard.press("Escape"); page.keyboard.press("Escape"); page.wait_for_timeout(150)
                # hover a frozen seat and a seat with no one yet
                for kind in ("frozen", "waiting", "alone"):
                    p = page.evaluate(f"window.__seats.find('{kind}')")
                    page.mouse.move(p["x"], p["y"] - page.evaluate("scrollY")); page.wait_for_timeout(220)
                    page.screenshot(path=str(SHOTS / f"{tag}-4-hover-{kind}.png"))
                page.mouse.move(2, 2)
                page.evaluate("scrollTo(0, document.querySelector('#counts').offsetTop - 20)"); page.wait_for_timeout(150)
                page.screenshot(path=str(SHOTS / f"{tag}-5-counts.png"))
                page.screenshot(path=str(SHOTS / f"{tag}-6-full.png"), full_page=True)
                txt = page.inner_text("body")
                need = ["902", "1,275", "252", "121", "3,090", "185", "97", "43 days", "92.1%"]
                miss = [n for n in need if n not in txt]
                fr_sorted = sorted(fr)
                report[tag] = {"errors": errs, "missing": miss, "layout": lay, "frames": len(fr),
                               "avg_ms": round(sum(fr) / max(1, len(fr)), 2),
                               "p95_ms": round(fr_sorted[int(len(fr) * .95)] if fr else 0, 2), "max_ms": round(max(fr) if fr else 0, 2)}
                ctx.close()
        b.close()
    httpd.shutdown()
    print(json.dumps(report, indent=1))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
