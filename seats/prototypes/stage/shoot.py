"""Serves this prototype, checks the numbers, measures frame time, walks the clicks and the visitor-file flow,
captures both downloads, and writes screenshots to shots/.

    python seats/prototypes/build.py stage
    python seats/prototypes/stage/shoot.py            # every view
    python seats/prototypes/stage/shoot.py phone      # one view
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
TEST = HERE / "test_files"
VIEWS = {"wide": (1440, 900), "desk": (1280, 800), "phone": (390, 844)}
MUST = ["902", "1,275", "252", "121", "3,090", "185", "97", "43 days", "92.1%", "4,527", "12,202", "14,551"]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def stats(ft):
    s = sorted(ft)
    return {"frames": len(ft), "mean_ms": round(sum(ft) / max(1, len(ft)), 2),
            "p95_ms": round(s[int(len(s) * .95)] if s else 0, 2), "max_ms": round(max(s) if s else 0, 2)}


def tech(page):
    # the Technology name; on a phone the names are out of sight (keyboard only), so the click goes to the button
    page.locator(".slab", has_text="Technology").dispatch_event("click")


def click_canvas(page, pt, touch=False):
    # a phone taps (pointerType touch); a desktop clicks with the mouse
    box = page.locator("#hall").bounding_box()
    if touch:
        page.touchscreen.tap(box["x"] + pt[0], box["y"] + pt[1])
    else:
        page.mouse.click(box["x"] + pt[0], box["y"] + pt[1])
    page.wait_for_timeout(150)


def expected_intake():
    """The intake the page must write for the visitor test files, computed here from the CSVs alone: seats_renamed
    with candidates_orphan and fills_nofilled (no filled_date, so no time sentence; no people file)."""
    import csv
    seats = list(csv.DictReader(open(TEST / "seats_renamed.csv")))
    kind = {}
    for r in seats:
        st = r["Position Status"].strip().lower()
        kind[r["Position ID"]] = ("filled" if r["Worker ID"] else "hiring" if r["Req Approved Date"] or st == "approved"
                                  else "frozen" if st in ("frozen", "on hold") else "waiting")
    n = lambda k: sum(1 for v in kind.values() if v == k)
    f = lambda x: f"{x:,}"
    empty = len(seats) - n("filled")
    best = {}
    active = 0
    order = ["Applied", "Screen", "Interview", "Offer"]
    for c in csv.DictReader(open(TEST / "candidates_orphan.csv")):
        if c["stage"] in order and kind.get(c["position_id"]) == "hiring":
            active += 1
            best[c["position_id"]] = max(best.get(c["position_id"], -1), order.index(c["stage"]))
    offer = sum(1 for v in best.values() if v == 3)
    none = n("hiring") - len(best)
    are = lambda x: "is" if x == 1 else "are"
    s1 = (f"Your files have {f(len(seats))} seats and {f(n('filled'))} people, so {f(empty)} seats are empty: "
          f"{f(n('hiring'))} are open jobs, {f(n('frozen'))} {are(n('frozen'))} frozen and {f(n('waiting'))} {are(n('waiting'))} waiting for approval.")
    tail = f"{f(none)} {'has' if none == 1 else 'have'} no one yet." if none else "every open job has someone in line."
    s2 = f"{f(active)} candidates are in line for the open jobs, {f(offer)} {'seat has' if offer == 1 else 'seats have'} an offer out and {tail}"
    return s1 + " " + s2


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
            if only and view not in only:
                continue
            for scheme in ("light", "dark"):
                ctx = b.new_context(viewport={"width": w, "height": h}, color_scheme=scheme, accept_downloads=True,
                                    device_scale_factor=2 if view != "phone" else 3, has_touch=view == "phone")
                page = ctx.new_page()
                errors = []
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.route("**/fonts.googleapis.com/**", lambda r: r.abort())
                page.route("**/fonts.gstatic.com/**", lambda r: r.abort())
                page.goto(url)
                tag = f"{view}_{scheme}"
                page.wait_for_timeout(1300)
                page.screenshot(path=str(SHOTS / f"{tag}_1_anim_fill.png"))
                page.wait_for_timeout(2200)
                page.screenshot(path=str(SHOTS / f"{tag}_2_anim_queue.png"))
                page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
                page.wait_for_timeout(200)
                page.screenshot(path=str(SHOTS / f"{tag}_3_done.png"))
                r = {"errors": errors}
                text = page.inner_text("body")
                r["missing"] = [m for m in MUST if m not in text]
                r["frame"] = stats(page.evaluate("window.__seats.ft"))
                r["pitch"] = page.evaluate("window.__seats.pitch()")
                size = page.evaluate("window.__seats.size()")
                r["hall_px"] = size
                r["hall_share_of_screen"] = round(size["w"] * size["h"] / (w * h), 2)
                r["zones"] = page.evaluate("window.__seats.zones")
                r["intake"] = page.inner_text("#intake")
                # a group, a zone, both, then a seat, then Escape
                tech(page); page.wait_for_timeout(150)
                page.screenshot(path=str(SHOTS / f"{tag}_4_group.png"))
                r["group"] = page.evaluate("window.__seats.cap")
                tech(page)
                page.locator(".zlab", has_text="Leaders").click(); page.wait_for_timeout(150)
                page.screenshot(path=str(SHOTS / f"{tag}_5_zone.png"))
                r["zone"] = page.evaluate("window.__seats.cap")
                tech(page); page.wait_for_timeout(150)
                page.screenshot(path=str(SHOTS / f"{tag}_6_both.png"))
                r["both"] = page.evaluate("window.__seats.cap")
                r["both_counts"] = page.inner_text("#counts")[:160].replace("\n", " | ")
                page.keyboard.press("Escape"); page.wait_for_timeout(100)
                r["after_escape"] = page.evaluate("window.__seats.cap")
                # a second click on the same label clears it
                tech(page); tech(page)
                page.locator(".zlab", has_text="Associates, professionals and seniors").click(); page.locator(".zlab", has_text="Associates, professionals and seniors").click()
                page.wait_for_timeout(100)
                r["second_click_clears"] = page.evaluate("window.__seats.cap")
                # every kind of seat: filled, hiring with candidates, hiring with no one yet, frozen, waiting
                r["seats"] = {}
                touch = view == "phone"
                for name, args in [("filled", "0,undefined"), ("hiring", "1,true"), ("noone", "1,false"), ("frozen", "2,undefined"), ("waiting", "3,undefined")]:
                    pt = page.evaluate(f"window.__seats.seatOf({args},{'true' if touch else 'false'})")
                    if not pt:
                        r["seats"][name] = None; continue
                    click_canvas(page, pt, touch)
                    page.screenshot(path=str(SHOTS / f"{tag}_7_seat_{name}.png"))
                    r["seats"][name] = page.inner_text("#pop").replace("\n", " | ") if page.locator("#pop").is_visible() else ""
                    click_canvas(page, pt, touch)
                    r["seats"][name + "_second_click_hidden"] = not page.locator("#pop").is_visible()
                # hover card on an empty seat (mouse only)
                if view != "phone":
                    pt = page.evaluate("window.__seats.seatOf(1,true)")
                    box = page.locator("#hall").bounding_box()
                    page.mouse.move(box["x"] + pt[0], box["y"] + pt[1]); page.wait_for_timeout(120)
                    r["hover"] = page.inner_text("#tip") if page.locator("#tip").is_visible() else ""
                    page.screenshot(path=str(SHOTS / f"{tag}_9_hover.png"))
                    page.mouse.move(2, 2)
                # the other theme by data-theme on the root
                other = "dark" if scheme == "light" else "light"
                page.evaluate(f"document.documentElement.dataset.theme='{other}'"); page.wait_for_timeout(150)
                page.evaluate("window.scrollTo(0,0)")
                page.screenshot(path=str(SHOTS / f"{tag}_10_datatheme_{other}.png"))
                page.screenshot(path=str(SHOTS / f"{tag}_11_datatheme_{other}_full.png"), full_page=True)
                page.evaluate("document.documentElement.removeAttribute('data-theme')"); page.wait_for_timeout(150)
                # Play again, caught mid-run
                page.evaluate("window.scrollTo(0,0)")
                page.click("#replay"); page.wait_for_timeout(900)
                page.screenshot(path=str(SHOTS / f"{tag}_12_play_again.png"))
                r["replay_runs"] = page.evaluate("window.__seats.runs")
                page.wait_for_function("window.__seats.done", timeout=30000)
                page.screenshot(path=str(SHOTS / f"{tag}_8_full.png"), full_page=True)
                r["scrollWidth"] = page.evaluate("document.documentElement.scrollWidth")
                # downloads from the sample
                if scheme == "light":
                    with page.expect_download() as d:
                        page.click("#mdBtn")
                    md = Path(d.value.path()).read_text()
                    with page.expect_download() as d2:
                        page.click("#csvLink")
                    csv = Path(d2.value.path()).read_text()
                    r["md"] = {"name": d.value.suggested_filename, "asks_ledger": "seat_ledger.csv" in md,
                               "asks_pdf": "seats_one_pager.pdf" in md, "lines": md.count("\n")}
                    r["csv"] = {"name": d2.value.suggested_filename, "rows": csv.count("\n") - 1, "head": csv.split("\n")[0]}
                    if view == "wide":
                        (SHOTS / "sample_how_we_count_seats.md").write_text(md)
                report[tag] = r
                ctx.close()

            # visitor files, once per view in light mode
            if view in ("wide", "phone"):
                ctx = b.new_context(viewport={"width": w, "height": h}, color_scheme="light", accept_downloads=True,
                                    device_scale_factor=2)
                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.route("**/fonts.*/**", lambda r: r.abort())
                page.goto(url)
                page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
                v = {"errors": errors}
                v["run_disabled_at_start"] = page.is_disabled("#runBtn")
                v["hint_at_start"] = page.inner_text("#runHint")
                page.locator(".filesband").screenshot(path=str(SHOTS / f"visitor_{view}_0_start.png"))
                page.set_input_files("#f-seats", str(TEST / "seats_renamed.csv")); page.wait_for_timeout(200)
                page.set_input_files("#f-candidates", str(TEST / "candidates_orphan.csv")); page.wait_for_timeout(200)
                page.set_input_files("#f-fills", str(TEST / "fills_nofilled.csv")); page.wait_for_timeout(200)
                v["runs_before"] = page.evaluate("window.__seats.runs")
                v["run_disabled_after_pick"] = page.is_disabled("#runBtn")
                v["hint_pending"] = page.inner_text("#runHint")
                v["md_disabled_pending"] = page.is_disabled("#mdBtn")
                v["notices_pending"] = page.inner_text("#notices")
                page.locator(".filesband").screenshot(path=str(SHOTS / f"visitor_{view}_1_pending.png"))
                page.click("#runBtn")
                page.wait_for_timeout(300)
                v["runs_after"] = page.evaluate("window.__seats.runs")
                page.wait_for_function("window.__seats.done", timeout=30000)
                page.evaluate("window.scrollTo(0,0)"); page.wait_for_timeout(100)
                page.screenshot(path=str(SHOTS / f"visitor_{view}_2_run.png"))
                page.locator(".filesband").screenshot(path=str(SHOTS / f"visitor_{view}_3_intake.png"))
                v["intake"] = page.inner_text("#intake")
                v["intake_expected"] = expected_intake()
                v["intake_matches"] = v["intake"].strip() == v["intake_expected"]
                v["notices"] = page.inner_text("#notices")
                v["zones"] = page.evaluate("window.__seats.zones")
                v["ttf"] = page.inner_text("#ttfLine")
                with page.expect_download() as d:
                    page.click("#mdBtn")
                md = Path(d.value.path()).read_text()
                v["md_asks"] = ["seat_ledger.csv" in md, "seats_one_pager.pdf" in md]
                with page.expect_download() as d2:
                    page.click("#csvLink")
                csv = Path(d2.value.path()).read_text()
                v["csv_rows"] = csv.count("\n") - 1
                v["csv_sample_row"] = csv.split("\n")[1]
                (SHOTS / f"visitor_{view}_how_we_count_seats.md").write_text(md)
                # seats without a level column
                page.set_input_files("#f-seats", str(TEST / "seats_nolevel.csv")); page.wait_for_timeout(200)
                page.click("#runBtn"); page.wait_for_function("window.__seats.done", timeout=30000)
                page.evaluate("window.scrollTo(0,0)"); page.wait_for_timeout(100)
                page.screenshot(path=str(SHOTS / f"visitor_{view}_4_nolevel.png"))
                v["nolevel_intake"] = page.inner_text("#intake")
                v["nolevel_cap"] = page.evaluate("window.__seats.cap")
                v["nolevel_zlabs"] = page.locator(".zlab").count()
                report[f"visitor_{view}"] = v
                ctx.close()
        # the stage at device pixel ratios 1 and 2, for the crispness check
        if not only or "wide" in only:
            for dpr in (1, 2):
                ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=dpr)
                page = ctx.new_page(); page.route("**/fonts.*/**", lambda r: r.abort()); page.goto(url)
                page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
                page.locator("#stage").screenshot(path=str(SHOTS / f"stage_dpr{dpr}.png"))
                report[f"stage_dpr{dpr}"] = {"capacity": page.evaluate("window.__seats.capacity")}
                ctx.close()
        b.close()
    httpd.shutdown()
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
