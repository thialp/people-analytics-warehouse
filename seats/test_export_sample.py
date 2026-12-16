"""Tests for the seats sample files. Run: python seats/test_export_sample.py

The page must show dashboard #5's numbers on the sample, computed from the four CSVs alone:
902 hiring now; 1,275 empty seats = 902 + 252 frozen + 121 waiting for approval; 3,090 active
candidates, 185 seats with an offer out and 97 with no one yet; a 43-day median wait and 92.1%
filled within 90 days, overall and by level band (check tables section 5).
"""
import csv
import unittest
from collections import Counter
from datetime import date
from pathlib import Path

import export_sample

HERE = Path(__file__).resolve().parent
STAGES = ["Applied", "Screen", "Interview", "Offer"]
BANDS = {"L1-L2": (1, 2), "L3-L4": (3, 4), "L5-L6": (5, 6), "L7+": (7, 99)}


def read(name):
    with open(export_sample.path_for(name), encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def km(rows, as_of=date(2026, 6, 30)):
    """Dashboard #5's time to fill: ten-day periods, a filled job counts through the period it was
    filled, an open or cancelled one through its last fully observed period, at most 21 periods;
    the median is interpolated between the ten-day boundaries around 50%."""
    at_risk, filled = Counter(), Counter()
    for r in rows:
        a = date.fromisoformat(r["approved_date"])
        if r["filled_date"]:
            fk = (date.fromisoformat(r["filled_date"]) - a).days // 10
            n = fk + 1
        else:
            end = date.fromisoformat(r["cancelled_date"]) if r["cancelled_date"] else as_of
            fk, n = None, ((end - a).days + 1) // 10
        for k in range(min(n, 21)):
            at_risk[k] += 1
            filled[k] += k == fk
    s, curve = 1.0, [(0, 0.0)]
    for k in sorted(at_risk):
        s *= 1 - filled[k] / at_risk[k]
        curve.append((k * 10 + 10, 1 - s))
    med = None
    for (d0, v0), (d1, v1) in zip(curve, curve[1:]):
        if v1 >= .5:
            med = d0 + (.5 - v0) / (v1 - v0) * (d1 - d0)
            break
    return med, [v for d, v in curve if d <= 90][-1]


class SampleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        export_sample.main()
        cls.seats, cls.people, cls.cands, cls.fills = (read(n) for n in ("seats", "people", "candidates", "fills"))

    def test_seats(self):
        self.assertEqual(len(self.seats), 31280)
        self.assertEqual(len({r["seat_id"] for r in self.seats}), 31280)
        empty = [r for r in self.seats if not r["person_id"]]
        self.assertEqual(len(self.seats) - len(empty), 30005)
        self.assertEqual(len(empty), 1275)
        hiring = [r for r in empty if r["approved_date"]]
        self.assertEqual(len(hiring), 902)
        self.assertEqual(Counter(r["status"] for r in empty if not r["approved_date"]), {"Frozen": 252, "Open": 121})
        self.assertTrue(all(r["approved_date"] <= export_sample.AS_OF for r in hiring))
        self.assertTrue(all(r["worker_type"] == "Employee" for r in self.seats))
        self.assertEqual(len({r["group"] for r in self.seats}), 8)
        # executive officers (department D-901, Office of the CEO, function Executive) are excluded
        self.assertNotIn("Executive", {r["group"] for r in self.seats})
        self.assertNotIn("Office of the CEO", {r["department"] for r in self.seats})

    def test_people(self):
        # one person per seat and a seat for every person (warehouse tests 42, 43, 45)
        self.assertEqual(len(self.people), 30005)
        seat_of = {r["seat_id"]: r["person_id"] for r in self.seats if r["person_id"]}
        self.assertEqual({r["seat_id"]: r["person_id"] for r in self.people}, seat_of)

    def test_candidates(self):
        hiring = {r["seat_id"] for r in self.seats if r["approved_date"]}
        self.assertTrue(all(r["seat_id"] in hiring for r in self.cands))
        self.assertEqual(Counter(r["stage"] for r in self.cands),
                         {"Applied": 1249, "Screen": 948, "Interview": 708, "Offer": 185, "Rejected": 1224, "Withdrawn": 164})
        self.assertTrue(all(r["stage_date"] <= export_sample.AS_OF for r in self.cands))
        best = {}
        for r in self.cands:
            if r["stage"] in STAGES:
                best[r["seat_id"]] = max(best.get(r["seat_id"], -1), STAGES.index(r["stage"]))
        furthest = Counter(STAGES[best[s]] if s in best else "No one yet" for s in hiring)
        self.assertEqual(furthest, {"No one yet": 97, "Applied": 20, "Screen": 183, "Interview": 417, "Offer": 185})
        self.assertEqual(sum(v for k, v in furthest.items() if k in ("Interview", "Offer")), 602)

    def test_time_to_fill(self):
        self.assertEqual(len(self.fills), 6182)
        med, w90 = km(self.fills)
        self.assertEqual((round(med, 3), round(w90 * 100, 1)), (43.293, 92.1))
        self.assertEqual(round(med), 43)
        expected = {"L1-L2": (35, 97.4), "L3-L4": (44, 94.0), "L5-L6": (57, 81.9), "L7+": (88, 54.5)}
        for band, (lo, hi) in BANDS.items():
            rows = [r for r in self.fills if lo <= int(r["level"][1:]) <= hi]
            med, w90 = km(rows)
            self.assertEqual((round(med), round(w90 * 100, 1)), expected[band], band)


if __name__ == "__main__":
    unittest.main(verbosity=2)
