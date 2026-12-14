"""Tests for the two lists sample pair. Run: python two_lists/test_export_sample.py

The page must show Dashboard #4's number on the sample: 407 differences on 383 contractors at the
June 2026 close, flag by flag.
"""
import csv
import json
import unittest
from collections import defaultdict
from itertools import permutations
from pathlib import Path

import duckdb

import export_sample
import reference_match

HERE = Path(__file__).resolve().parent
DB = HERE.parent / "warehouse" / "arcadia.duckdb"
PAIRS = [(c, c) for c in ["first_name", "last_name", "start_date", "status", "cost_center"]]
GAPS_SQL = """
SELECT contractor_key, flag_code, bw_worker_id, person_id FROM marts.mart_cw_gap_close
WHERE month_end_date = CAST(? AS DATE)
"""


def read(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def assign(diffs, flags, page_cases):
    """Give each difference on one contractor to one of its flags, the most flags covered.
    On a tie the later flag wins (F08 status before F01 identity on the same contractor)."""
    best = {}
    for order in permutations(sorted(flags, reverse=True)):
        got, free = {}, list(order)
        for d in diffs:
            f = next((f for f in free if d["case"] in page_cases[f]), None)
            if f:
                got[f] = got.get(f, 0) + 1
                free.remove(f)
        if sum(got.values()) > sum(best.values()):
            best = got
    return best


class SampleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        con = duckdb.connect(str(DB), read_only=True)
        cls.bw, cls.ks = export_sample.export(con)
        cls.gaps = con.execute(GAPS_SQL, [export_sample.CLOSE]).fetchall()
        cls.snap = con.execute(
            """SELECT COUNT(*) FILTER (WHERE bw_service_order_id IS NOT NULL), COUNT(*) FILTER (WHERE ks_exists),
                      COUNT(*) FILTER (WHERE bw_working), COUNT(*) FILTER (WHERE ks_working)
               FROM intermediate.int_cw_reconciliation_snapshot WHERE month_end_date = CAST(? AS DATE)""",
            [export_sample.CLOSE]).fetchone()
        con.close()
        fm = json.loads((HERE / "flag_map.json").read_text(encoding="utf-8"))
        cls.as_of, cls.flag_map = fm["as_of"], fm["flags"]

    def test_dashboard_numbers(self):
        counts = defaultdict(int)
        for _, flag, _, _ in self.gaps:
            counts[flag] += 1
        self.assertEqual(sum(counts.values()), 407)
        self.assertEqual(len({g[0] for g in self.gaps}), 383)
        self.assertEqual(dict(counts), {"F01": 28, "F02": 49, "F03": 25, "F04": 100, "F05": 69,
                                        "F06": 48, "F07": 22, "F08": 54, "F09": 12})
        self.assertEqual({f: v["dashboard_count"] for f, v in self.flag_map.items()}, dict(counts))

    def test_csv_shapes(self):
        # The population the dashboard compares: every contractor either system shows working at
        # the close (int_cw_reconciliation_snapshot, 11,954). Bridgeway holds 11,948 of them
        # (11,941 working, 7 ended while Keystone shows them active); Keystone holds 11,929
        # (11,875 active, 54 ended while Bridgeway shows them working).
        self.assertEqual(self.snap, (11948, 11929, 11941, 11875))
        # Bridgeway adds one row per worker with an order open or billed after its last day (100,
        # flag F04). Keystone has one row per active job record (22 people hold two, flag F07) and
        # adds the 48 people who hold a PID the ledger shows they left (flag F06). Both add the
        # earlier engagement of the 27 people who came back under a second Bridgeway ID (F01).
        self.assertEqual(len(self.bw), 11948 + 100 + 27)
        self.assertEqual(len(self.ks), 11929 + 22 + 48 + 27)
        self.assertEqual(sum(r["status"] == "Active" for r in self.bw), 11941 + 99)
        self.assertEqual(sum(r["status"] == "Active" for r in self.ks), 11875 + 22)
        for name, rows, cols, key in (("bridgeway", self.bw, export_sample.BW_COLUMNS, "bw_worker_id"),
                                      ("keystone", self.ks, export_sample.KS_COLUMNS, "bw_worker_id")):
            for r in rows:
                self.assertEqual(list(r), cols, name)
            keys = [r[key] for r in rows if r[key]]
            self.assertEqual(keys, sorted(keys), name)

    def test_committed_csvs_match_export(self):
        self.assertEqual(read(export_sample.BW_PATH), self.bw)
        self.assertEqual(read(export_sample.KS_PATH), self.ks)

    def test_tie(self):
        a, b = read(export_sample.BW_PATH), read(export_sample.KS_PATH)
        diffs = reference_match.compare(a, b, PAIRS, "bw_worker_id", "bw_worker_id", as_of=self.as_of)
        contractor = {}
        flags = defaultdict(list)
        for key, flag, bw_id, person_id in self.gaps:
            flags[key].append(flag)
            if bw_id:
                contractor["A" + bw_id] = key
            if person_id:
                contractor["B" + person_id] = key
        by_contractor = defaultdict(list)
        for d in diffs:
            keys = {contractor.get("A" + a[i]["bw_worker_id"]) for i in d["a"]}
            keys |= {contractor.get("B" + b[j]["person_id"]) for j in d["b"]}
            keys.discard(None)
            self.assertEqual(len(keys), 1, f"difference with no single dashboard contractor: {d}")
            by_contractor[keys.pop()].append(d)
        page_cases = {f: set(v["page_cases"]) for f, v in self.flag_map.items()}
        page = defaultdict(int)
        for key, ds in by_contractor.items():
            for f, n in assign(ds, flags[key], page_cases).items():
                page[f] += n
        for f, v in self.flag_map.items():
            self.assertEqual(page[f], v["page_count"], f)
            self.assertEqual(v["page_count"], v["dashboard_count"], f)
        self.assertEqual(len(diffs), 407)
        self.assertEqual(len({d["record"] for d in diffs}), 383)

    def test_as_of_none_skips_row_check(self):
        a, b = read(export_sample.BW_PATH), read(export_sample.KS_PATH)
        diffs = reference_match.compare(a, b, PAIRS, "bw_worker_id", "bw_worker_id")
        self.assertEqual(len(diffs), 406)
        self.assertNotIn("same_row:open_after_end", {d["case"] for d in diffs})


class RepeatedKeyTests(unittest.TestCase):
    def test_latest_end_wins_over_agreement(self):
        # The stale row agrees with List B on every paired column; the current row has the later
        # end date and another cost center. The current row is the one compared.
        base = {"bw_worker_id": "X1", "first_name": "Ana", "last_name": "Lee", "start_date": "2024-01-01"}
        a = [dict(base, end_date="2026-03-31", status="Active", cost_center="CC-1"),
             dict(base, end_date="2027-03-31", status="Active", cost_center="CC-2")]
        b = [dict(base, status="Active", cost_center="CC-1")]
        diffs = reference_match.compare(a, b, PAIRS, "bw_worker_id", "bw_worker_id", as_of="2026-06-30")
        cases = sorted(d["case"] for d in diffs)
        self.assertEqual(cases, ["field_differs:cost_center", "same_id_twice"])
        self.assertEqual(next(d for d in diffs if d["case"] == "field_differs:cost_center")["a"], [1])

    def test_blank_end_is_open_ended_and_latest(self):
        # R6: the row with a blank end date is open-ended and ranks above a dated row.
        base = {"bw_worker_id": "X1", "first_name": "Ana", "last_name": "Lee", "start_date": "2024-01-01"}
        a = [dict(base, end_date="2027-03-31", status="Active", cost_center="CC-1"),
             dict(base, end_date="", status="Active", cost_center="CC-2")]
        b = [dict(base, status="Active", cost_center="CC-1")]
        diffs = reference_match.compare(a, b, PAIRS, "bw_worker_id", "bw_worker_id", as_of="2026-06-30")
        self.assertEqual(sorted(d["case"] for d in diffs), ["field_differs:cost_center", "same_id_twice"])
        self.assertEqual(next(d for d in diffs if d["case"] == "field_differs:cost_center")["a"], [1])

    def test_end_column_needs_a_whole_word(self):
        rows = [{"vendor": "2024-01-01", "depend": "2024-01-01", "contract_end": "x"},
                {"vendor": "2024-01-01", "depend": "2024-01-01", "contract_end": "6/30/2026"}]
        self.assertEqual(reference_match._end_column(rows), "contract_end")
        self.assertIsNone(reference_match._end_column([{"vendor": "2024-01-01", "depend": "2024-01-01"}]))

    def test_dates_parse_iso_and_us(self):
        self.assertEqual(reference_match.parse_date("6/30/2026"), reference_match.parse_date("2026-06-30"))
        self.assertIsNone(reference_match.parse_date("30.06.2026"))

    def test_padded_key_and_initial_names(self):
        a = [{"id": "W1", "name": "Dara Quist", "cc": "x"}, {"id": "W2", "name": "Bo Kim", "cc": "x"}]
        b = [{"id": " W1", "name": "D. Quist", "cc": "x"}, {"id": "W2", "name": "Kim, Bo", "cc": "x"}]
        diffs = reference_match.compare(a, b, [("name", "name"), ("cc", "cc")], "id", "id")
        self.assertEqual(sorted(d["case"] for d in diffs),
                         ["id_written_differently", "name_written_differently", "name_written_differently"])

    def test_same_person_pairs_one_to_one(self):
        base = {"first_name": "Ana", "last_name": "Lee"}
        a = [dict(base, bw_worker_id="A1", start_date="2024-01-01", end_date="2024-06-30", status="Ended", cost_center="x"),
             dict(base, bw_worker_id="A2", start_date="2024-01-01", end_date="2024-06-30", status="Ended", cost_center="x"),
             dict(base, bw_worker_id="A3", start_date="2024-07-01", end_date="", status="Active", cost_center="x"),
             dict(base, bw_worker_id="A4", start_date="2024-07-01", end_date="", status="Active", cost_center="x")]
        b = [dict(base, bw_worker_id="A3", start_date="2024-07-01", status="Active", cost_center="x")]
        diffs = reference_match.compare(a, b, PAIRS, "bw_worker_id", "bw_worker_id")
        self.assertEqual([d["a"] for d in diffs if d["case"] == "same_person_two_ids"], [[0, 2], [1, 3]])

    def test_roles_come_from_whole_column_names(self):
        """Mirrors the engine tests: manager_name is not a person name, work_state is not a status."""
        cols = ["first_name", "last_name", "manager_name", "start_date"]
        a = [{"id": "W1", "first_name": "Ana", "last_name": "Lee", "manager_name": "Rui Diaz", "start_date": "2024-01-08"},
             {"id": "W2", "first_name": "Bo", "last_name": "Kim", "manager_name": "Rui Diaz", "start_date": "2024-02-05"}]
        b = [dict(a[0]), dict(a[1], manager_name="Mo Saleh")]
        diffs = reference_match.compare(a, b, [(c, c) for c in cols], "id", "id")
        self.assertEqual([d["case"] for d in diffs], ["field_differs:manager_name"])
        a = [{"id": "W1", "name": "Ana Lee", "work_state": "Active", "end_date": "2025-01-31"}]
        b = [dict(a[0], work_state="TX")]
        diffs = reference_match.compare(a, b, [("name", "name"), ("work_state", "work_state")], "id", "id",
                                        as_of="2026-06-30")
        self.assertEqual([d["case"] for d in diffs], ["field_differs:work_state"])
        self.assertTrue(all(map(reference_match.is_person_name, ["name", "Full Name", "first_name", "Surname"])))
        self.assertFalse(any(map(reference_match.is_person_name, ["supplier_name", "job_name", "department_name"])))
        self.assertFalse(any(map(reference_match.is_status_name, ["state", "work_state"])))


if __name__ == "__main__":
    unittest.main()
