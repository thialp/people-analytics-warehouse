"""Serves this prototype, checks the numbers, measures frame time and writes screenshots to shots/.

    python seats/prototypes/build.py auditorium
    python seats/prototypes/auditorium/shoot.py
"""
import functools
import http.server
import json
import socket
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SHOTS = HERE / "shots"
VIEWS = {"wide": (1440, 900), "desk": (1280, 800), "phone": (390, 844)}
MUST = ["902", "1,275", "252", "121", "3,090", "185", "97", "43 days", "92.1%"]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    SHOTS.mkdir(exist_ok=True)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(HERE)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/index.html"
    only = sys.argv[1:]
    report = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for view, (w, h) in VIEWS.items():
            for scheme in ("light", "dark"):
                if only and view not in only:
                    continue
                ctx = b.new_context(viewport={"width": w, "height": h}, color_scheme=scheme,
                                    device_scale_factor=2 if view != "phone" else 3)
                page = ctx.new_page()
                errors = []
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.route("**/fonts.googleapis.com/**", lambda r: r.abort())
                page.route("**/fonts.gstatic.com/**", lambda r: r.abort())
                page.goto(url)
                tag = f"{view}_{scheme}"
                if scheme == "light":
                    page.wait_for_timeout(1300)
                    page.screenshot(path=str(SHOTS / f"{tag}_anim1.png"))
                    page.wait_for_timeout(2000)
                    page.screenshot(path=str(SHOTS / f"{tag}_anim2.png"))
                page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
                page.wait_for_timeout(200)
                page.screenshot(path=str(SHOTS / f"{tag}_hero.png"))
                text = page.inner_text("body")
                missing = [m for m in MUST if m not in text]
                ft = page.evaluate("window.__seats.ft")
                gaps = page.evaluate("window.__seats.gaps")
                ft_sorted = sorted(ft)
                stats = {"frames": len(ft), "mean_ms": round(sum(ft) / max(1, len(ft)), 2),
                         "p95_ms": round(ft_sorted[int(len(ft) * .95)] if ft else 0, 2),
                         "max_ms": round(max(ft) if ft else 0, 2),
                         "mean_gap_ms": round(sum(gaps) / max(1, len(gaps)), 2)}
                # click a group label, then a seat with an offer out
                page.locator(".slab", has_text="Technology").click()
                page.wait_for_timeout(150)
                page.screenshot(path=str(SHOTS / f"{tag}_group.png"))
                grp = page.inner_text("#counts")
                page.locator(".slab", has_text="Technology").click()
                pt = page.evaluate("""() => { const h = window.__seats; return h.pick ? h.pick() : null; }""")
                if pt:
                    box = page.locator("#hall").bounding_box()
                    page.mouse.click(box["x"] + pt[0], box["y"] + pt[1])
                    page.wait_for_timeout(150)
                    page.screenshot(path=str(SHOTS / f"{tag}_seat.png"))
                pop = page.inner_text("#pop") if page.locator("#pop").is_visible() else ""
                page.keyboard.press("Escape")
                page.screenshot(path=str(SHOTS / f"{tag}_full.png"), full_page=True)
                sw = page.evaluate("document.documentElement.scrollWidth")
                report[tag] = {"errors": errors, "missing": missing, "frame": stats, "group_counts": grp[:120].replace("\n", " | "),
                               "pop": pop.replace("\n", " | "), "scrollWidth": sw,
                               "pitch": page.evaluate("window.__seats.pitch && window.__seats.pitch()")}
                ctx.close()
        b.close()
    httpd.shutdown()
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
