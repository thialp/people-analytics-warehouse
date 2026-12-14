"""Interaction checks for the two lists page in a real browser (Playwright, Chromium).

    python3 two_lists/build_artifact.py
    python3 two_lists/test/test_page_play.py          # or: python3 -m pytest two_lists/test/test_page_play.py

Serves two_lists/artifact/ on a free port, as the artifact host does (the page fetches its two CSVs by
relative path). Screenshots go to two_lists/test/shots/ (git-ignored).
"""
import csv
import functools
import http.server
import re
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

    VISITOR_A = "\n".join([
        "id,First Name,Last Name,Team,Start,End,Status",
        "W10158,Ana,Silva,Ops,2026-01-05,2026-12-31,Active",
        "0012,Bo,Lund,Ops,2026-02-01,2026-12-31,Active",
        "W10160,Cy,Moreau,Sales,2026-01-12,2026-12-31,Active",
        "W10161,Dara,Quist,Sales,2026-03-02,2026-12-31,Active",
        "W10162,Eli,Novak,Ops,2026-01-19,2026-06-30,Active",
        "W10163,Fay,Okafor,Sales,2026-02-16,2026-12-31,Active",
        "W10163,Fay,Okafor,Sales,2026-02-16,2026-03-31,Inactive",
        "W10165,Gus,Reyes,Ops,2026-04-06,2026-12-31,Active",
        ",Hana,Ito,Ops,2026-05-04,2026-12-31,Active"]).encode()
    VISITOR_B = "\n".join([
        "id,First Name,Last Name,Team,Start,End,Status",
        " W10158,Ana,Silva,Ops,2026-01-05,2026-12-31,Active",
        "12,Bo,Lund,Ops,2026-02-01,2026-12-31,Active",
        "W10160,Cy,Moreau,Ops,2026-01-12,2026-12-31,Active",
        "W10161,D.,Quist,Sales,2026-03-02,2026-12-31,Active",
        "W10162,Eli,Novak,Ops,2026-01-19,2026-07-02,Active",
        "W10163,Fay,Okafor,Sales,2026-02-16,2026-12-31,Inactive",
        "W10166,Ivo,Petrov,Ops,2026-05-11,2026-12-31,Active",
        "W10167,Hana,Ito,Ops,2026-05-04,2026-12-31,Active"]).encode()

    def test_visitor_files_match_on_id(self):
        for scheme in ("light", "dark"):
            page, errors = self.open("desk", scheme)
            page.set_input_files("#fileA", files=[{"name": "a_small.csv", "mimeType": "text/csv", "buffer": self.VISITOR_A}])
            page.wait_for_function("document.getElementById('fnA').textContent === 'a_small.csv'")
            self.assertEqual(page.input_value("#keyA"), "id")
            self.assertNotIn(page.input_value("#keyB"), ("start_date", "first_name", "last_name"))
            self.assertIn("Choose your List B file too.", page.inner_text("#runHint"))
            self.assertNotIn("Sample files loaded", page.inner_text("#foot"))
            page.set_input_files("#fileB", files=[{"name": "b_small.csv", "mimeType": "text/csv", "buffer": self.VISITOR_B}])
            page.wait_for_function("!document.getElementById('runBtn').disabled")
            self.assertEqual((page.input_value("#keyA"), page.input_value("#keyB")), ("id", "id"))
            page.click("#runBtn")
            page.wait_for_function("window.__twoLists.zipDone && window.__twoLists.compares > 1", timeout=20000)
            cases = page.eval_on_selector_all(".bin", "bs => bs.map(b => b.dataset.case)")
            self.assertIn("id_written_differently", cases)
            self.assertNotIn("field_differs:id", cases)
            self.assertEqual(page.inner_text("#foot"), "Your two files are loaded. They stay in this browser.")
            # a small file still draws a zipper with height
            self.assertGreater(page.evaluate("document.getElementById('zip').getBoundingClientRect().height"), 150)
            self.assertEqual(errors, [])

    def test_compare_above_the_fold(self):
        for scheme in ("light", "dark"):
            page, _ = self.open("desk", scheme)
            box = page.locator("#runBtn").bounding_box()
            self.assertLessEqual(box["y"] + box["height"], 800, box)

    def test_no_layout_jump_on_first_load(self):
        for view in ("phone", "desk"):
            page, _ = self.open(view, wait=False)
            page.wait_for_selector(".files")
            early = page.evaluate("document.querySelector('.files').getBoundingClientRect().top + scrollY")
            self.assertNotEqual(page.input_value("#keyA"), "")
            page.wait_for_function("window.__twoLists && window.__twoLists.zipDone", timeout=20000)
            late = page.evaluate("document.querySelector('.files').getBoundingClientRect().top + scrollY")
            self.assertEqual(early, late)

    def test_no_layout_jump_before_the_script_runs(self):
        """The first paint can come before the inline scripts run. Serve the page with its scripts removed,
        measure the file boxes, then compare with the full page once the zip is done."""
        for view in ("phone", "desk"):
            w, h = VIEWS[view]
            ctx = self.browser.new_context(viewport={"width": w, "height": h})
            self.addCleanup(ctx.close)
            bare = ctx.new_page()
            html = (ART / "index.html").read_text(encoding="utf-8")
            stripped = re.sub(r"<script>[\s\S]*?</script>", "", html)
            bare.route("**/index.html", lambda route: route.fulfill(status=200, content_type="text/html", body=stripped))
            bare.goto(self.url)
            early = bare.evaluate("document.querySelector('.files').getBoundingClientRect().top + scrollY")
            page, _ = self.open(view)
            late = page.evaluate("document.querySelector('.files').getBoundingClientRect().top + scrollY")
            self.assertLessEqual(abs(early - late), 4, (view, early, late))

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
        self.assert_panel_fits(page)
        page.click("#mtoggle")
        self.assertFalse(page.is_visible("#rulesPre"))
        # opened near the top of the cards, after a decision: still fits, Copy on screen
        page.locator(".ccard").first.locator('.gbtn[data-v="flag"]').click()
        page.locator(".ccard").first.scroll_into_view_if_needed()
        page.click("#mtoggle")
        self.assert_panel_fits(page)
        page.click("#copyBtn")
        page.wait_for_function("document.getElementById('copyMsg').textContent.length > 0")
        self.assert_panel_fits(page)
        share = page.evaluate("document.querySelector('#panel .term').getBoundingClientRect().height / document.getElementById('panel').getBoundingClientRect().height")
        self.assertGreaterEqual(share, 0.4, "the terminal keeps at least 40% of the sheet with the Copy message shown")
        page.click("#mtoggle")
        self.assertTrue(page.evaluate("(()=>{const m=document.getElementById('mbarTxt');return m.scrollWidth<=m.clientWidth})()"), "collapsed bar text fits")
        self.assertIn(" open", page.inner_text("#mbarTxt"))
        for fid in ("#fnA", "#fnB"):
            self.assertTrue(page.inner_text(fid).endswith("06-30.csv"), page.inner_text(fid))
            self.assertTrue(page.evaluate(f"(()=>{{const m=document.querySelector('{fid}');return m.scrollWidth<=m.clientWidth}})()"))

    def assert_panel_fits(self, page):
        box = page.locator("#panel").bounding_box()
        self.assertLessEqual(box["height"], 844 * 0.6 + 1, box)
        self.assertLessEqual(box["y"] + box["height"], 844 + 1, box)
        cb = page.locator("#copyBtn").bounding_box()
        self.assertGreaterEqual(cb["y"], box["y"])
        self.assertLessEqual(cb["y"] + cb["height"], 844, cb)
        pre = page.evaluate("(()=>{const p=document.getElementById('rulesPre');return [p.scrollHeight,p.clientHeight]})()")
        self.assertGreater(pre[0], pre[1], "the md scrolls inside the panel")

    def test_zipper_speed(self):
        page, _ = self.open(wait=False)
        page.wait_for_function("window.__twoLists && window.__twoLists.firstFrame > 0", timeout=10000)
        self.assertLess(page.evaluate("window.__twoLists.firstFrame"), 2000)
        self.assertEqual(page.evaluate("window.__twoLists.teeth()"), [12075, 12026])

    def test_review_block_hidden_without_claude(self):
        page, _ = self.open()
        self.assertFalse(page.is_visible("#review"))

    # ---------------------------------------------------------------- ask Claude, with a stub of window.claude

    def open_stub(self, mode, clock=False):
        """mode: null | ok | not_granted | rate_limited | error. The stub records every sample call and runs both
        page tools, so the test sees the whole payload."""
        ctx = self.browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        self.addCleanup(ctx.close)
        page.add_init_script("""(() => {
          const mode = %s;
          const rec = window.__stub = { uses: [], calls: [], outputs: [] };
          async function sample(input, opts) {
            rec.calls.push({ input, keys: Object.keys(opts || {}), tools: (opts.tools || []).map((t) => t.name) });
            if (mode === 'not_granted' || mode === 'rate_limited') throw { code: mode, message: mode };
            if (mode === 'error') throw { code: 'failed', message: 'boom' };
            const tools = Object.fromEntries(opts.tools.map((t) => [t.name, t]));
            const sum = await tools.get_case_summary.execute({});
            rec.outputs.push(JSON.stringify(sum));
            for (const c of sum.cases) rec.outputs.push(JSON.stringify(await tools.get_masked_examples.execute({ case_id: c.case_id, limit: 5 })));
            opts.onText && opts.onText({ text: 'Stub read.', delta: 'Stub read.' });
            return { text: 'Stub read.', truncated: false };
          }
          window.claude = { use: (name) => { rec.uses.push(name); return Promise.resolve(mode === 'null' ? null : sample); } };
        })();""" % repr(mode))
        if clock:
            page.clock.install()
        page.goto(self.url)
        if mode != "null":
            page.wait_for_selector("#review:not([hidden])", timeout=15000)
        return page

    def stub(self, page):
        return page.evaluate("window.__stub")

    def test_review_null_sample_stays_hidden(self):
        page = self.open_stub("null")
        page.wait_for_function("window.__stub.uses.length > 0")
        page.wait_for_timeout(500)
        self.assertFalse(page.is_visible("#review"))
        self.assertEqual(self.stub(page)["uses"], ["sample"])

    def test_review_ok_passes_tools_and_no_cache(self):
        page = self.open_stub("ok")
        page.click("#reviewBtn")
        page.wait_for_function("document.getElementById('reviewOut').textContent === 'Stub read.'")
        st = self.stub(page)
        self.assertEqual(len(st["calls"]), 1)
        call = st["calls"][0]
        self.assertEqual(call["tools"], ["get_case_summary", "get_masked_examples"])
        self.assertNotIn("cache", call["keys"])
        self.assertTrue(page.is_enabled("#reviewBtn"))

    def test_review_not_granted_hides_the_block(self):
        page = self.open_stub("not_granted")
        page.click("#reviewBtn")
        page.wait_for_selector("#review", state="hidden")
        self.assertEqual(len(self.stub(page)["calls"]), 1)

    def test_review_rate_limited_backs_off_and_never_recalls(self):
        page = self.open_stub("rate_limited", clock=True)
        page.click("#reviewBtn")
        page.wait_for_function("document.getElementById('reviewMsg').textContent.includes('busy')")
        self.assertTrue(page.is_disabled("#reviewBtn"))
        self.assertEqual(len(self.stub(page)["calls"]), 1)
        page.clock.run_for(30000)
        self.assertTrue(page.is_disabled("#reviewBtn"))
        page.clock.run_for(31000)
        self.assertEqual(len(self.stub(page)["calls"]), 1, "no re-call after the wait")
        self.assertTrue(page.is_enabled("#reviewBtn"))
        self.assertEqual(page.inner_text("#reviewMsg"), "")

    def test_review_error_shows_a_message_once(self):
        page = self.open_stub("error")
        page.click("#reviewBtn")
        page.wait_for_function("document.getElementById('reviewMsg').textContent.includes('could not answer')")
        page.wait_for_timeout(1500)
        self.assertEqual(len(self.stub(page)["calls"]), 1)
        self.assertTrue(page.is_enabled("#reviewBtn"))

    def test_review_payload_has_no_raw_values(self):
        page = self.open_stub("ok")
        page.click("#reviewBtn")
        page.wait_for_function("document.getElementById('reviewOut').textContent === 'Stub read.'")
        st = self.stub(page)
        payload = st["calls"][0]["input"] + "\n" + "\n".join(st["outputs"])
        self.assertGreater(len(st["outputs"]), 8, "summary plus one output per case")
        self.assertNotIn("bridgeway_2026-06-30.csv", payload)
        self.assertNotIn("keystone_2026-06-30.csv", payload)
        keys, names, dates = set(), set(), set()
        for fname in ("bridgeway_2026-06-30.csv", "keystone_2026-06-30.csv"):
            with open(ART / fname, newline="", encoding="utf-8") as fh:
                for row in csv.DictReader(fh):
                    for col, v in row.items():
                        v = (v or "").strip()
                        if not v:
                            continue
                        if col in ("bw_worker_id", "person_id", "position_id"):
                            keys.add(v)
                        elif col in ("first_name", "last_name") and len(v) >= 3:
                            names.add(v)
                        elif re.fullmatch(r"\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{4}", v):
                            dates.add(v)
        self.assertTrue(keys and names and dates)
        leaked = [k for k in keys if k in payload]
        leaked += [n for n in names if re.search(r"(?<![A-Za-z])" + re.escape(n) + r"(?![A-Za-z])", payload)]
        leaked += [d for d in dates if d in payload]
        self.assertEqual(leaked, [])

    def test_review_payload_masks_values_by_source_not_content(self):
        """A value that already looks masked ("Foxx Staffing" has xx, "Ann••Co" has dots) is still masked: the
        page masks by where a value came from, not by what it looks like."""
        page = self.open_stub("ok")
        a = (b"id,first_name,last_name,supplier,start_date,status\n"
             b"W1001,Ann,Lee,Foxx Staffing,2024-01-08,Active\n"
             b"W1002,Bo,Kim,Ann\xe2\x80\xa2\xe2\x80\xa2Co,2024-02-05,Active\n"
             b"W1003,Cy,Day,Acme,2024-03-04,Active\n")
        b = (b"id,first_name,last_name,supplier,start_date,status\n"
             b"W1001,Ann,Lee,Foxx Staffing Group,2024-01-08,Active\n"
             b"W1002,Bo,Kim,Ann\xe2\x80\xa2\xe2\x80\xa2Co Ltd,2024-02-05,Active\n"
             b"W1003,Cy,Day,Acme,2024-03-04,Active\n")
        page.set_input_files("#fileA", files=[{"name": "a.csv", "mimeType": "text/csv", "buffer": a}])
        page.set_input_files("#fileB", files=[{"name": "b.csv", "mimeType": "text/csv", "buffer": b}])
        page.wait_for_function("!document.getElementById('runBtn').disabled")
        page.click("#runBtn")
        page.wait_for_function("window.__twoLists.compares > 1", timeout=20000)
        page.click("#reviewBtn")
        page.wait_for_function("document.getElementById('reviewOut').textContent === 'Stub read.'")
        st = self.stub(page)
        payload = "\n".join(st["outputs"])
        self.assertIn("field_differs:supplier", payload)
        for raw in ("Foxx", "Staffing", "Ann\u2022\u2022Co", "Group", "Ltd"):
            self.assertNotIn(raw, payload)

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
