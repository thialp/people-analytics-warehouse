"""Tests for the org roster export. Run: python org_shape/test_export_roster.py"""
import unittest
from collections import Counter
from pathlib import Path

import duckdb

import export_roster

DB = Path(__file__).resolve().parent.parent / "warehouse" / "arcadia.duckdb"


class RosterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        con = duckdb.connect(str(DB), read_only=True)
        cls.rows = export_roster.export(con)
        con.close()
        cls.ids = {r["person_id"] for r in cls.rows}

    def test_counts(self):
        self.assertEqual(len(self.rows), 41943)
        self.assertEqual(
            Counter(r["worker_type"] for r in self.rows),
            {"Employee": 30005, "Contractor": 11929, "Executive officer": 9},
        )

    def test_single_top(self):
        tops = [r["person_id"] for r in self.rows if r["manager_id"] == ""]
        self.assertEqual(tops, ["W100001"])

    def test_managers_resolve(self):
        missing = [r["manager_id"] for r in self.rows if r["manager_id"] and r["manager_id"] not in self.ids]
        self.assertEqual(missing, [])

    def test_names_only_for_leaders(self):
        leaders = {r["manager_id"] for r in self.rows if r["manager_id"]}
        for r in self.rows:
            if r["person_id"] in leaders:
                self.assertTrue(r["name"] and r["title"], r["person_id"])
            else:
                self.assertEqual((r["name"], r["title"]), ("", ""), r["person_id"])

    def test_no_loops(self):
        parent = {r["person_id"]: r["manager_id"] for r in self.rows}
        for start in parent:
            seen, cur = set(), start
            while cur:
                self.assertNotIn(cur, seen, f"loop at {start}")
                seen.add(cur)
                cur = parent[cur]

    def test_sorted_unique_and_complete_columns(self):
        ids = [r["person_id"] for r in self.rows]
        self.assertEqual(ids, sorted(ids))
        self.assertEqual(len(ids), len(self.ids))
        for r in self.rows:
            self.assertEqual(list(r), export_roster.COLUMNS)
            self.assertTrue(r["function"] and r["department"] and r["country"])


if __name__ == "__main__":
    unittest.main()
