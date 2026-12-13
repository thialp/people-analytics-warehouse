"""Interaction checks for the two lists page in a real browser (Playwright, Chromium).

    python3 two_lists/build_artifact.py
    python3 two_lists/test/test_page_play.py          # or: python3 -m pytest two_lists/test/test_page_play.py

Serves two_lists/artifact/ on a free port, as the artifact host does (the page fetches its two CSVs by
relative path). Screenshots go to two_lists/test/shots/ (git-ignored).
"""
import functools
import http.server
import socket
import threading
import time
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ART = HERE.parent / "artifact"
SHOTS = HERE / "shots"
VIEWS = {"desk": (1280, 800), "wide": (1440, 900), "phone": (390, 844)}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        port = free_port()
        handler = functools.partial(Quiet, directory=str(ART))
        cls.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{port}/index.html"
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.httpd.shutdown()

    def open(self, view="desk", scheme="light", wait=True):
        w, h = VIEWS[view]
        ctx = self.browser.new_context(viewport={"width": w, "height": h}, color_scheme=scheme,
                                       permissions=["clipboard-read", "clipboard-write"])
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(self.url)
        if wait:
            page.wait_for_function("window.__twoLists && window.__twoLists.zipDone", timeout=20000)
        self.addCleanup(ctx.close)
        return page, errors

    # ---------------------------------------------------------------- every view

    def test_sample_tally_and_no_console_errors(self):
        for view in ("desk", "phone"):
            for scheme in ("light", "dark"):
                with self.subTest(view=view, scheme=scheme):
                    page, errors = self.open(view, scheme)
                    tally = page.inner_text("#tally")
                    self.assertIn("407", tally)
                    self.assertIn("383", tally)
                    self.assertIn("407 differences on 383 records", " ".join(tally.split()))
                    self.assertEqual(page.locator(".bin").count(), 8)
                    self.assertEqual(errors, [])

    def test_no_overflow_on_a_phone(self):
        for scheme in ("light", "dark"):
            page, _ = self.open("phone", scheme)
            page.locator(".ccard").first.locator("summary").click()
            self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 390)
            page.click("#mtoggle")
            self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), 390)

    def test_bin_toggle(self):
        for view in ("desk", "phone"):
            with self.subTest(view=view):
                page, _ = self.open(view)
                b = page.locator(".bin").nth(2)
                b.click()
                self.assertEqual(b.get_attribute("aria-pressed"), "true")
                page.wait_for_timeout(900)
                cid = b.get_attribute("data-case")
                box = page.locator(f'.ccard[data-case="{cid}"]').bounding_box()
                self.assertTrue(-2 <= box["y"] < VIEWS[view][1] * 0.6, box)
                b.click()
                self.assertEqual(b.get_attribute("aria-pressed"), "false")
                self.assertEqual(page.locator('.bin[aria-pressed="true"]').count(), 0)
                b.click()
                page.click("#replay")
                self.assertEqual(page.locator('.bin[aria-pressed="true"]').count(), 0)
                page.wait_for_function("window.__twoLists.zipDone", timeout=20000)
                page.locator(".bin").nth(1).click()
                page.click("#runBtn")
                page.wait_for_function("window.__twoLists.zipDone", timeout=20000)
                self.assertEqual(page.locator('.bin[aria-pressed="true"]').count(), 0)

    # ---------------------------------------------------------------- one view

    def test_compare_reruns_the_zip_from_the_open_v(self):
        page, _ = self.open()
        closed = page.evaluate("document.getElementById('zip').toDataURL()")
        page.click("#runBtn")
        page.wait_for_timeout(300)
        mid = page.evaluate("document.getElementById('zip').toDataURL()")
        self.assertNotEqual(closed, mid)
        self.assertFalse(page.evaluate("window.__twoLists.zipDone"))
        page.wait_for_function("window.__twoLists.zipDone", timeout=20000)

    def test_compare_disabled_with_one_file(self):
        page, _ = self.open()
        self.assertTrue(page.is_enabled("#runBtn"))
        page.set_input_files("#fileA", files=[{"name": "mine.csv", "mimeType": "text/csv",
                                               "buffer": b"id,name,status\n1,Ana,Active\n2,Bo,Active\n"}])
        page.wait_for_function("document.getElementById('runBtn').disabled")
        self.assertIn("Pick both files first.", page.inner_text("#runHint"))
        self.assertEqual(page.input_value("#asOf"), page.evaluate(
            "(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()"))
        page.set_input_files("#fileB", files=[{"name": "theirs.csv", "mimeType": "text/csv",
                                               "buffer": b"key,name,status\n1,Ana,Active\n3,Cy,Active\n"}])
        page.wait_for_function("!document.getElementById('runBtn').disabled")
        page.click("#runBtn")
        page.wait_for_function("window.__twoLists.zipDone && window.__twoLists.compares > 1", timeout=20000)
        tally = " ".join(page.inner_text("#tally").split())
        self.assertIn("2 differences on 2 records", tally)
        self.assertIn("mine.csv", page.inner_text("#rulesPre"))

    def test_group_buttons(self):
        page, _ = self.open()
        card = page.locator('.ccard[data-case="status_differs"]')
        card.locator('.gbtn[data-v="accepted"]').click()
        card.locator('.gbtn[data-v="flag"]').click()
        self.assertEqual(card.locator('.gbtn[data-v="flag"]').get_attribute("aria-pressed"), "true")
        self.assertEqual(card.locator('.gbtn[data-v="accepted"]').get_attribute("aria-pressed"), "false")
        card.locator("summary").click()
        rows = card.locator(".rrow:not(.ex)")
        rows.nth(24).wait_for()
        self.assertEqual(rows.count(), 25)
        for i in range(rows.count()):
            self.assertEqual(rows.nth(i).locator('.choice[data-v="flag"]').get_attribute("aria-pressed"), "true")
        md = page.evaluate("window.__twoLists.md()")
        sec = md.split("Status differs (62)")[1].split("\n### ")[0]
        lines = [l for l in sec.splitlines() if l.startswith("- ")]
        self.assertEqual(len(lines), 62)
        self.assertTrue(all(l.endswith(": flag") for l in lines))
        card.locator(".gclear").click()
        md = page.evaluate("window.__twoLists.md()")
        sec = md.split("Status differs (62)")[1].split("\n### ")[0]
        self.assertTrue(all(l.endswith(": blank") for l in sec.splitlines() if l.startswith("- ")))
        self.assertEqual(card.locator('.gbtn[aria-pressed="true"]').count(), 0)
        # one record: toggle on, then off
        first = rows.first.locator('.choice[data-v="not_sure"]')
        first.click()
        self.assertEqual(first.get_attribute("aria-pressed"), "true")
        first.click()
        self.assertEqual(first.get_attribute("aria-pressed"), "false")

    def test_terminal_band_spans_the_full_line(self):
        page, _ = self.open()
        card = page.locator('.ccard[data-case="field_differs:cost_center"]')
        card.locator("summary").click()
        card.locator('.rrow:not(.ex) .choice[data-v="flag"]').first.click()
        page.wait_for_selector("#rulesPre .fresh")
        w = page.evaluate("""(()=>{const pre=document.getElementById('rulesPre');
            const s=pre.querySelector('.fresh');return [s.getBoundingClientRect().width, pre.clientWidth, s.textContent.length]})()""")
        self.assertAlmostEqual(w[0], w[1], delta=0.6)
        # a long line wraps inside the band
        page.locator('.ccard[data-case="status_differs"] .gbtn[data-v="flag"]').click()
        widths = page.evaluate("""[...document.querySelectorAll('#rulesPre .fresh')].map(s=>Math.round(s.getBoundingClientRect().width))""")
        cw = page.evaluate("document.getElementById('rulesPre').clientWidth")
        self.assertTrue(widths and all(abs(x - cw) <= 1 for x in widths), (widths, cw))

    def test_paging(self):
        page, _ = self.open()
        card = page.locator('.ccard[data-case="in_a_only"]')
        card.locator("summary").click()
        card.locator(".rlist .rrow").nth(24).wait_for()
        self.assertEqual(card.locator(".rlist .rrow").count(), 25)
        more = card.locator(".more")
        self.assertIn("Show more", more.inner_text())
        more.click()
        self.assertEqual(card.locator(".rlist .rrow").count(), 50)
        self.assertIn("Hide", card.locator("summary").inner_text())
        card.locator(".hideb").click()
        self.assertFalse(card.locator("details").evaluate("d=>d.open"))
        self.assertIn("Show all 114", card.locator("summary").inner_text())

    def test_copy(self):
        page, _ = self.open()
        page.locator('.ccard[data-case="status_differs"] .gbtn[data-v="flag"]').click()
        page.click("#copyBtn")
        page.wait_for_function("document.getElementById('copyMsg').textContent.length > 0")
        clip = page.evaluate("navigator.clipboard.readText()")
        self.assertTrue(clip.startswith("# Reconciliation: bridgeway_2026-06-30.csv and keystone_2026-06-30.csv"))
        self.assertIn("BW0", clip, "real keys in the copied file")
        self.assertEqual(page.inner_text("#copyMsg"), "Copied to your clipboard. 345 differences are still unanswered.")
        self.assertNotIn("BW0", page.inner_text("#cards"), "the page masks keys")

    def test_phone_panel(self):
        page, _ = self.open("phone")
        page.locator("#casesH").scroll_into_view_if_needed()
        panel = page.locator("#panel")
        self.assertEqual(panel.evaluate("p=>getComputedStyle(p).position"), "sticky")
        self.assertFalse(page.is_visible("#rulesPre"))
        self.assertTrue(page.is_visible("#panel .bar"))
        box = panel.bounding_box()
        self.assertAlmostEqual(box["y"] + box["height"], 844, delta=2)
        page.click("#mtoggle")
        self.assertTrue(page.is_visible("#rulesPre"))
        self.assertEqual(page.get_attribute("#mtoggle", "aria-expanded"), "true")
        page.click("#mtoggle")
        self.assertFalse(page.is_visible("#rulesPre"))

    def test_zipper_speed(self):
        page, _ = self.open(wait=False)
        page.wait_for_function("window.__twoLists && window.__twoLists.firstFrame > 0", timeout=10000)
        self.assertLess(page.evaluate("window.__twoLists.firstFrame"), 2000)
        self.assertEqual(page.evaluate("window.__twoLists.teeth()"), [12075, 12026])

    def test_review_block_hidden_without_claude(self):
        page, _ = self.open()
        self.assertFalse(page.is_visible("#review"))

    # ---------------------------------------------------------------- screenshots

    def test_screenshots(self):
        SHOTS.mkdir(exist_ok=True)
        for view in VIEWS:
            for scheme in ("light", "dark"):
                page, _ = self.open(view, scheme)
                page.screenshot(path=str(SHOTS / f"{view}_{scheme}_top.png"))
                page.locator("#numbers").scroll_into_view_if_needed()
                page.evaluate("window.scrollBy(0,-40)")
                page.screenshot(path=str(SHOTS / f"{view}_{scheme}_bins.png"))
                card = page.locator('.ccard[data-case="status_differs"]')
                card.locator('.gbtn[data-v="flag"]').click()
                card.locator("summary").click()
                card.scroll_into_view_if_needed()
                page.evaluate(f"document.querySelector('.ccard[data-case=\"status_differs\"]').scrollIntoView({{block:'start'}})")
                page.wait_for_timeout(700)
                page.screenshot(path=str(SHOTS / f"{view}_{scheme}_cards.png"))
                if view == "phone":
                    page.click("#mtoggle")
                    page.wait_for_timeout(300)
                    page.screenshot(path=str(SHOTS / f"{view}_{scheme}_panel.png"))
                    page.click("#mtoggle")
                page.locator(".lower").scroll_into_view_if_needed()
                page.wait_for_timeout(200)
                page.screenshot(path=str(SHOTS / f"{view}_{scheme}_lower.png"))
                page.screenshot(path=str(SHOTS / f"{view}_{scheme}_full.png"), full_page=True)


if __name__ == "__main__":
    unittest.main(verbosity=2)
