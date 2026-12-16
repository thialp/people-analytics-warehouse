"""Serves this folder, checks the sample numbers, shoots screenshots and measures the frame time.

    python seats/prototypes/build.py houselights
    python seats/prototypes/houselights/shoot.py

Screenshots go to shots/ (git-ignored).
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
VIEWS = {"wide": (1440, 900, 1), "desk": (1280, 800, 1), "phone": (390, 844, 3)}
NUMBERS = ["902", "1,275", "252", "121", "3,090", "185", "97", "43 days", "92.1%"]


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
        br = pw.chromium.launch()
        for view, (w, h, dpr) in VIEWS.items():
            for scheme in ("light", "dark"):
                if only and view not in only:
                    continue
                ctx = br.new_context(viewport={"width": w, "height": h}, color_scheme=scheme, device_scale_factor=dpr,
                                     has_touch=view == "phone")
                ctx.route("**/fonts.googleapis.com/**", lambda r: r.fulfill(status=200, content_type="text/css", body=""))
                page = ctx.new_page()
                errors = []
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto(url)
                tag = f"{view}_{scheme}"
                page.wait_for_function("window.__seats && window.__seats.runs > 0", timeout=20000)
                page.wait_for_timeout(1400)
                page.screenshot(path=str(SHOTS / f"{tag}_1_mid.png"))
                page.wait_for_timeout(1900)
                page.screenshot(path=str(SHOTS / f"{tag}_2_dim.png"))
                page.wait_for_timeout(1500)
                page.screenshot(path=str(SHOTS / f"{tag}_2_walk.png"))
                page.wait_for_function("window.__seats.done", timeout=20000)
                page.wait_for_timeout(200)
                page.screenshot(path=str(SHOTS / f"{tag}_3_done.png"))
                text = " ".join(page.inner_text("body").split())
                missing = [n for n in NUMBERS if n not in text]
                ms = page.evaluate("window.__seats.drawMs.slice()")
                # click a lit seat with candidates, then a lonely one, then a group
                info = page.evaluate("""() => {
                  const c = document.getElementById('hall').getBoundingClientRect();
                  return { top: c.top + scrollY, left: c.left };
                }""")
                page.screenshot(path=str(SHOTS / f"{tag}_4_full.png"), full_page=True)
                pt = page.evaluate("""() => window.__seats.pickDemo && window.__seats.pickDemo()""")
                if pt:
                    for name, (x, y) in pt.items():
                        page.mouse.click(x, y) if view != "phone" else page.touchscreen.tap(x, y)
                        page.wait_for_timeout(150)
                        page.screenshot(path=str(SHOTS / f"{tag}_5_click_{name}.png"))
                        page.keyboard.press("Escape")
                page.locator(".sec", has_text="Product").first.click()
                page.wait_for_timeout(150)
                page.screenshot(path=str(SHOTS / f"{tag}_6_group.png"))
                nums = page.inner_text("#numbers")
                page.locator(".sec", has_text="Product").first.click()
                report[tag] = {"errors": errors, "missing": missing, "draw_ms_mean": round(sum(ms) / max(1, len(ms)), 2),
                               "draw_ms_p95": round(sorted(ms)[int(len(ms) * 0.95)] if ms else 0, 2), "frames": len(ms),
                               "group_numbers": " ".join(nums.split())[:160]}
                ctx.close()
        # frame interval on the phone, with rAF timing over the whole run
        ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, has_touch=True)
        page = ctx.new_page()
        page.add_init_script("""
          window.__ivals = []; let last = 0;
          const tick = (t) => { if (last) window.__ivals.push(t - last); last = t; requestAnimationFrame(tick); };
          requestAnimationFrame(tick);
        """)
        page.goto(url)
        page.wait_for_function("window.__seats && window.__seats.runs > 0", timeout=20000)
        page.evaluate("window.__ivals.length = 0; window.__seats.drawMs.length = 0")
        page.wait_for_function("window.__seats.done", timeout=20000)
        iv = page.evaluate("window.__ivals.slice()")
        ms = page.evaluate("window.__seats.drawMs.slice()")
        iv.sort(); ms2 = sorted(ms)
        report["phone_frames"] = {"intervals": len(iv), "interval_median": round(iv[len(iv) // 2], 2), "interval_p95": round(iv[int(len(iv) * .95)], 2),
                                  "draw_mean": round(sum(ms) / len(ms), 2), "draw_p95": round(ms2[int(len(ms2) * .95)], 2), "draw_max": round(ms2[-1], 2)}
        ctx.close()
        br.close()
    httpd.shutdown()
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
