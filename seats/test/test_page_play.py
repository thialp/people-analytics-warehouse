"""Interaction checks for the seats page in a real browser (Playwright, Chromium).

    python seats/build_artifact.py
    python seats/test/test_page_play.py                  # every check (or: python -m pytest seats/test/test_page_play.py)
    python seats/test/test_page_play.py thumb [FONTS]    # writes artifact/thumb.png (1200 x 630, light)

Serves seats/artifact/ on a free port, as the artifact host does (the page fetches its four CSVs by relative
path). Google Fonts are blocked, so the checks run on the fallback fonts. For the thumbnail, FONTS is an
optional folder holding InstrumentSerif-Regular.ttf and InstrumentSans[wdth,wght].ttf, served in place of
Google Fonts. Screenshots go to seats/test/shots/ (git-ignored). Run locally; CI has no browsers installed.
"""
import csv
import functools
import http.server
import socket
import sys
import threading
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ART = HERE.parent / "artifact"
SHOTS = HERE / "shots"
FIX = HERE / "fixtures"
VIEWS = {"wide": (1440, 900), "desk": (1280, 800), "phone": (390, 844)}
MUST = ["902", "1,275", "252", "121", "3,090", "185", "97", "43 days", "92.1%"]
ZONES = [4527, 12202, 14551]
SAMPLE_INTAKE = ("Your files have 31,280 seats and 30,005 people, so 1,275 seats are empty: 902 are open jobs, "
                 "252 are frozen and 121 are waiting for approval. 3,090 candidates are in line for the open jobs, "
                 "185 seats have an offer out and 97 have no one yet. Half the jobs approved in the last year were "
                 "filled within 43 days.")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(ART)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{port}/index.html"


def expected_intake():
    """The intake the page must write for the visitor fixtures, computed here from the CSVs alone: seats_renamed
    with candidates_orphan and fills_nofilled (no filled_date, so no time sentence; no people file)."""
    seats = list(csv.DictReader((FIX / "seats_renamed.csv").read_text(encoding="utf-8").splitlines()))
    kind = {}
    for r in seats:
        st = r["Position Status"].strip().lower()
        kind[r["Position ID"]] = ("filled" if r["Worker ID"] else "hiring" if r["Req Approved Date"] or st == "approved"
                                  else "frozen" if st in ("frozen", "on hold") else "waiting")
    n = lambda k: sum(1 for v in kind.values() if v == k)
    f = lambda x: f"{x:,}"
    empty = len(seats) - n("filled")
    best, active, order = {}, 0, ["Applied", "Screen", "Interview", "Offer"]
    for c in csv.DictReader((FIX / "candidates_orphan.csv").read_text(encoding="utf-8").splitlines()):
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


def block_fonts(page):
    page.route("**/fonts.googleapis.com/**", lambda r: r.abort())
    page.route("**/fonts.gstatic.com/**", lambda r: r.abort())


class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        SHOTS.mkdir(exist_ok=True)
        cls.httpd, cls.url = serve()
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def open(self, view="wide", scheme="light", **kw):
        w, h = VIEWS[view]
        opts = dict(viewport={"width": w, "height": h}, color_scheme=scheme, accept_downloads=True,
                    device_scale_factor=3 if view == "phone" else 2, has_touch=view == "phone")
        opts.update(kw)
        ctx = self.browser.new_context(**opts)
        self.addCleanup(ctx.close)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        block_fonts(page)
        page.goto(self.url)
        page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
        page.wait_for_timeout(150)
        return page, errors

    # ---------------------------------------------------------------- every view, light and dark

    def test_every_view(self):
        for view in VIEWS:
            for scheme in ("light", "dark"):
                with self.subTest(view=view, scheme=scheme):
                    self.walk(view, scheme)

    def walk(self, view, scheme):
        w, _ = VIEWS[view]
        tag = f"{view}_{scheme}"
        page, errors = self.open(view, scheme)
        page.screenshot(path=str(SHOTS / f"{tag}_1_done.png"))
        text = page.inner_text("body")
        self.assertEqual([m for m in MUST if m not in text], [])
        self.assertEqual(page.evaluate("window.__seats.zones"), ZONES)
        self.assertEqual(" ".join(page.inner_text("#intake").split()), SAMPLE_INTAKE)
        self.assertEqual(page.evaluate("document.documentElement.scrollWidth"), w, "no horizontal scroll")
        self.assertGreater(page.evaluate("window.__seats.pitch()"), 0.8)

        # a group, a zone, both, Escape, then a second click on each clears it
        tech(page)
        self.assertTrue(page.evaluate("window.__seats.cap").startswith("Technology: "))
        tech(page)
        page.locator(".zlab", has_text="Leaders").first.dispatch_event("click")
        self.assertTrue(page.evaluate("window.__seats.cap").startswith("Leaders"))
        tech(page)
        self.assertEqual(page.evaluate("window.__seats.cap"), "Technology, Leaders (L6 and up): 1,737 seats, 62 empty.")
        page.screenshot(path=str(SHOTS / f"{tag}_2_both.png"))
        page.keyboard.press("Escape")
        page.wait_for_timeout(100)
        self.assertEqual(page.evaluate("window.__seats.cap"), "31,280 seats, 1,275 empty.")
        tech(page); tech(page)
        self.assertEqual(page.evaluate("window.__seats.cap"), "31,280 seats, 1,275 empty.")

        # every kind of seat opens its own card, and a second click or tap closes it
        touch = view == "phone"
        for name, args in [("filled", "0,undefined"), ("hiring", "1,true"), ("noone", "1,false"), ("frozen", "2,undefined"), ("waiting", "3,undefined")]:
            pt = page.evaluate(f"window.__seats.seatOf({args},{'true' if touch else 'false'})")
            self.assertTrue(pt, name)
            click_canvas(page, pt, touch)
            self.assertTrue(page.locator("#pop").is_visible(), name)
            page.screenshot(path=str(SHOTS / f"{tag}_3_seat_{name}.png"))
            click_canvas(page, pt, touch)
            self.assertFalse(page.locator("#pop").is_visible(), name + " second click")

        # the other theme by data-theme on the root
        other = "dark" if scheme == "light" else "light"
        page.evaluate(f"document.documentElement.dataset.theme='{other}'")
        page.wait_for_timeout(150)
        page.screenshot(path=str(SHOTS / f"{tag}_4_datatheme_{other}_full.png"), full_page=True)
        page.evaluate("document.documentElement.removeAttribute('data-theme')")

        # Play again runs once more and ends on the same numbers
        runs = page.evaluate("window.__seats.runs")
        page.evaluate("window.scrollTo(0,0)")
        page.click("#replay")
        page.wait_for_timeout(600)
        self.assertFalse(page.evaluate("window.__seats.done"))
        page.wait_for_function("window.__seats.done", timeout=30000)
        self.assertEqual(page.evaluate("window.__seats.runs"), runs + 1)
        page.screenshot(path=str(SHOTS / f"{tag}_5_full.png"), full_page=True)
        self.assertEqual(page.evaluate("document.documentElement.scrollWidth"), w)
        self.assertEqual(errors, [])

    # ---------------------------------------------------------------- one view

    def test_sample_downloads(self):
        page, errors = self.open("wide")
        with page.expect_download() as d:
            page.click("#mdBtn")
        md = Path(d.value.path()).read_text()
        self.assertIn("seat_ledger.csv", md)
        self.assertIn("seats_one_pager.pdf", md)
        with page.expect_download() as d2:
            page.click("#csvLink")
        rows = Path(d2.value.path()).read_text().strip("\n").split("\n")
        self.assertEqual(len(rows) - 1, 31280)
        self.assertIn("zone", rows[0])
        self.assertEqual(errors, [])

    def test_visitor_files(self):
        for view in ("wide", "phone"):
            with self.subTest(view=view):
                page, errors = self.open(view)
                self.assertTrue(page.is_disabled("#runBtn"))
                self.assertEqual(page.inner_text("#runHint"), "The hall shows the sample files until you pick one of your own.")
                page.set_input_files("#f-seats", str(FIX / "seats_renamed.csv")); page.wait_for_timeout(200)
                page.set_input_files("#f-candidates", str(FIX / "candidates_orphan.csv")); page.wait_for_timeout(200)
                page.set_input_files("#f-fills", str(FIX / "fills_nofilled.csv")); page.wait_for_timeout(200)
                self.assertEqual(page.evaluate("window.__seats.runs"), 1, "nothing redraws before the button")
                self.assertFalse(page.is_disabled("#runBtn"))
                self.assertTrue(page.is_disabled("#mdBtn"))
                self.assertTrue(page.locator("#intake").is_hidden())
                page.click("#runBtn")
                page.wait_for_function("window.__seats.done", timeout=30000)
                self.assertEqual(page.evaluate("window.__seats.runs"), 2)
                self.assertEqual(" ".join(page.inner_text("#intake").split()), expected_intake())
                notices = page.inner_text("#notices")
                self.assertIn("Not found in the seats file", notices)
                self.assertIn("Missing column", notices)
                self.assertIn("Level not read", notices)
                self.assertEqual(page.evaluate("window.__seats.zones"), [88, 250, 262])
                page.evaluate("window.scrollTo(0,0)")
                page.screenshot(path=str(SHOTS / f"visitor_{view}_run.png"))
                with page.expect_download() as d:
                    page.click("#mdBtn")
                md = Path(d.value.path()).read_text()
                self.assertTrue("seat_ledger.csv" in md and "seats_one_pager.pdf" in md)
                with page.expect_download() as d2:
                    page.click("#csvLink")
                self.assertEqual(Path(d2.value.path()).read_text().strip("\n").count("\n"), 600)
                # a seats file with no level column: one zone and a calm notice
                page.set_input_files("#f-seats", str(FIX / "seats_nolevel.csv")); page.wait_for_timeout(200)
                page.click("#runBtn")
                page.wait_for_function("window.__seats.done", timeout=30000)
                self.assertIn("No level column", page.inner_text("#notices"))
                self.assertEqual(page.locator(".zlab").count(), 0)
                self.assertEqual(errors, [])

    def test_reduced_motion_skips_to_the_last_frame(self):
        page, errors = self.open("wide", reduced_motion="reduce")
        self.assertEqual(page.evaluate("window.__seats.ft.length"), 0, "no animation frames")
        self.assertEqual(page.evaluate("window.__seats.cap"), "31,280 seats, 1,275 empty.")
        page.click("#replay")
        self.assertTrue(page.evaluate("window.__seats.done"))
        self.assertEqual(page.evaluate("window.__seats.ft.length"), 0)
        self.assertEqual(errors, [])

    def test_phone_first_screen_and_landscape(self):
        # a phone shows the hall right after the title and the lede; on its side the whole hall fits the height
        page, errors = self.open("phone")
        order = page.evaluate("""(() => { const y = (s) => document.querySelector(s).getBoundingClientRect().top;
            return [y('.hero .lede') < y('#stage'), y('#stage') < y('.privacy'), y('.privacy') < y('.does')]; })()""")
        self.assertEqual(order, [True, True, True])
        ctx = self.browser.new_context(viewport={"width": 844, "height": 390}, has_touch=True, device_scale_factor=2)
        self.addCleanup(ctx.close)
        land = ctx.new_page()
        block_fonts(land)
        land.goto(self.url)
        land.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
        h = land.evaluate("document.getElementById('stage').getBoundingClientRect().height")
        self.assertLessEqual(h, 390 - 40)
        out = land.evaluate("""(() => { const s = document.getElementById('stage').getBoundingClientRect();
            return [...document.querySelectorAll('.slab,.zlab')].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect())
              .filter((r) => r.top < s.top - 1 || r.bottom > s.bottom + 1).length; })()""")
        self.assertEqual(out, 0)
        self.assertEqual(errors, [])

    def test_theme_change_keeps_the_run(self):
        page, errors = self.open("wide")
        runs = page.evaluate("window.__seats.runs")
        page.click("#replay")
        page.wait_for_timeout(800)
        page.evaluate("document.documentElement.dataset.theme='dark'")
        page.wait_for_timeout(100)
        self.assertEqual(page.evaluate("window.__seats.runs"), runs + 1, "the run carries on")
        page.wait_for_function("window.__seats.done", timeout=30000)
        self.assertEqual(errors, [])

    def test_declined_save_says_not_saved(self):
        for verdict, msg in (("reject", "Not saved. You can try again."), ("resolve", "Saved. Put it in the folder")):
            with self.subTest(verdict=verdict):
                ctx = self.browser.new_context(viewport={"width": 1440, "height": 900})
                self.addCleanup(ctx.close)
                page = ctx.new_page()
                page.add_init_script("window.claude = { use: (n) => Promise.resolve(n === 'downloads' ? "
                                     "{ save: () => Promise.%s(new Error('declined')) } : null) };" % verdict)
                block_fonts(page)
                page.goto(self.url)
                page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
                page.click("#mdBtn")
                page.wait_for_timeout(200)
                self.assertTrue(page.inner_text("#dlMsg").startswith(msg))

    def test_copy_md_and_viewer_without_downloads(self):
        ctx = self.browser.new_context(viewport={"width": 1440, "height": 900})
        self.addCleanup(ctx.close)
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        page = ctx.new_page()
        # a shared-link visitor: the viewer answers, but with no downloads capability
        page.add_init_script("window.claude = { use: () => Promise.resolve(null) };")
        block_fonts(page)
        page.goto(self.url)
        page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
        page.wait_for_timeout(200)
        self.assertTrue(page.locator("#mdBtn").is_hidden())
        self.assertTrue(page.locator("#csvLink").is_hidden())
        page.click("#copyBtn")
        page.wait_for_timeout(200)
        self.assertTrue(page.inner_text("#dlMsg").startswith("Copied."))
        md = page.evaluate("navigator.clipboard.readText()")
        self.assertIn("seat_ledger.csv", md)
        self.assertIn("seats_one_pager.pdf", md)

    def test_external_links_open_safely(self):
        page, _ = self.open("wide")
        bad = page.evaluate("""[...document.querySelectorAll('a[href^="http"]')]
            .filter((a) => !(a.rel || '').split(/\\s+/).includes('noopener')).map((a) => a.href)""")
        self.assertEqual(bad, [])

    def test_no_text_under_13px(self):
        for view in ("wide", "phone"):
            with self.subTest(view=view):
                page, _ = self.open(view)
                small = page.evaluate("""(() => { const out = [];
                  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                  while (w.nextNode()) { const n = w.currentNode, e = n.parentElement;
                    if (!n.textContent.trim() || !e || e.closest('svg')) continue;
                    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
                    if (!r.width || cs.visibility === 'hidden' || e.closest('[hidden]')) continue;
                    if (parseFloat(cs.fontSize) < 12.9) out.push(n.textContent.trim().slice(0, 30) + ' ' + cs.fontSize); }
                  return out; })()""")
                self.assertEqual(small, [])


def thumb(fonts=None):
    """artifact/thumb.png: the finished hero in light mode, 1200 x 630 (a 1440 x 756 view at 5/6 scale)."""
    httpd, url = serve()
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 756}, device_scale_factor=1200 / 1440, color_scheme="light")
        page = ctx.new_page()
        if fonts:
            fonts = Path(fonts)
            css = ("@font-face{font-family:'Instrument Serif';font-weight:400;src:url(https://fonts.gstatic.com/l/serif.ttf)}"
                   "@font-face{font-family:'Instrument Sans';font-weight:400 600;src:url(https://fonts.gstatic.com/l/sans.ttf)}")
            page.route("**/fonts.googleapis.com/**", lambda r: r.fulfill(status=200, content_type="text/css", body=css))
            files = {"serif.ttf": fonts / "InstrumentSerif-Regular.ttf", "sans.ttf": fonts / "InstrumentSans[wdth,wght].ttf"}
            page.route("**/fonts.gstatic.com/l/*", lambda r: r.fulfill(status=200, content_type="font/ttf",
                                                                       body=files[r.request.url.rsplit("/", 1)[1]].read_bytes()))
        else:
            block_fonts(page)
        page.goto(url)
        page.wait_for_function("window.__seats && window.__seats.done", timeout=30000)
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(600)
        page.wait_for_function("window.__seats.done", timeout=30000)
        page.screenshot(path=str(ART / "thumb.png"), clip={"x": 0, "y": 0, "width": 1440, "height": 756})
        b.close()
    httpd.shutdown()
    httpd.server_close()
    print(f"wrote {ART / 'thumb.png'}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["thumb"]:
        thumb(sys.argv[2] if len(sys.argv) > 2 else None)
    else:
        unittest.main(verbosity=2)
