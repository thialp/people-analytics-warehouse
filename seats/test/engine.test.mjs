// Run: node --test "seats/test/*.test.mjs"  (after python seats/export_sample.py)
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const E = require("../engine.js");
const here = new URL("..", import.meta.url).pathname;
const load = (n) => E.parseCSV(readFileSync(`${here}${n}_2026-06-30.csv`, "utf8"));
const seats = load("seats"), cands = load("candidates"), fills = load("fills");

test("the sample: 902 hiring now, 1,275 empty, 3,090 active, 43 days, 92.1%, the bands and the zones", () => {
  const L = E.ledger(seats, cands);
  assert.equal(L.seats, 31280); assert.equal(L.filled, 30005); assert.equal(L.empty, 1275);
  assert.equal(L.hiring, 902); assert.equal(L.frozen, 252); assert.equal(L.waiting, 121);
  assert.equal(L.active, 3090);
  assert.deepEqual(L.stageCounts, { Applied: 1249, Screen: 948, Interview: 708, Offer: 185 });
  assert.deepEqual(L.furthest, { "No one yet": 97, Applied: 20, Screen: 183, Interview: 417, Offer: 185 });

  const t = E.timeToFill(fills);
  assert.equal(t.n, 6182); assert.equal(t.median.toFixed(3), "43.293"); assert.equal((t.within90 * 100).toFixed(1), "92.1");
  const bands = Object.fromEntries(E.byBand(fills).map((b) => [b.band, [Math.round(b.median), +(b.within90 * 100).toFixed(1)]]));
  assert.deepEqual(bands, { "L1-L2": [35, 97.4], "L3-L4": [44, 94.0], "L5-L6": [57, 81.9], "L7+": [88, 54.5] });
  const zones = [0, 0, 0]; for (const s of seats) zones[E.zoneOf(s.level)]++;
  assert.deepEqual(zones, [4527, 12202, 14551]);
  assert.deepEqual(E.ZONES, ["Leaders", "Leads and managers", "Associates, professionals and seniors"]);
  assert.deepEqual(E.ZONE_LEVELS, ["L6 and up", "L4 to L5", "L1 to L3"]);
  for (const [v, z] of [["L3", 2], ["3", 2], ["Level 3", 2], ["Grade 3", 2], ["G3", 2], ["band 4", 1], ["L5", 1], ["L6", 0], ["L10", 0],
    ["Level 7", 0], ["L2", 2], ["1", 2], ["Grade 2", 2], [" l1 ", 2], ["Senior", 2], ["Senior Manager", 0], ["Staff / Manager", 1], ["Manager", 1],
    ["Director", 0], ["Senior Director", 0], ["Vice President", 0], ["SVP", 0], ["Lead", 1], ["Principal / Senior Manager", 0], ["Principal", 0],
    ["Professional", 2], ["Associate", 2], ["TBD", -1], ["Contractor", -1], ["", -1], [null, -1], ["L3a", -1]]) assert.equal(E.zoneOf(v), z, String(v));
});

test("parseCSV: delimiters, BOM, CRLF, quotes, blank lines, empty and header-only files", () => {
  const want = [{ seat_id: "S1", group: "Sales, East", level: "L3" }, { seat_id: "S2", group: "Ops", level: "L5" }];
  assert.deepEqual(E.parseCSV('seat_id,group,level\nS1,"Sales, East",L3\nS2,Ops,L5\n'), want);
  assert.deepEqual(E.parseCSV('seat_id;group;level\r\nS1;Sales, East;L3\r\nS2;Ops;L5\r\n'), want);
  assert.deepEqual(E.parseCSV('seat_id\tgroup\tlevel\nS1\tSales, East\tL3\nS2\tOps\tL5'), want);
  assert.deepEqual(E.parseCSV('\uFEFFseat_id,group,level\r\nS1,"Sales, East",L3\r\n\r\nS2,Ops,L5\r\n\r\n'), want);
  assert.deepEqual(E.parseCSV('seat_id;group;level\nS1;"Sales; East ""A""";L3\n')[0].group, 'Sales; East "A"');
  assert.equal(E.sniff('a,b;c,d\n'), ","); assert.equal(E.sniff('"a,b";c;d\n'), ";"); assert.equal(E.sniff('a\tb\n'), "\t");
  assert.deepEqual(E.parseCSV(""), []);
  assert.deepEqual(E.parseCSV("\uFEFF"), []);
  assert.deepEqual(E.parseCSV("\n\n"), []);
  assert.deepEqual(E.parseCSV("seat_id,status\n"), []);
  assert.deepEqual(E.parseCSV("seat_id,status"), []);
});

test("classify: a status of Filled with no person counts as filled", () => {
  const rows = E.parseCSV("seat_id,status\nS1,Filled\nS2,Filled\nS3,Open\nS4,Approved\nS5,Frozen");
  const L = E.ledger(rows);
  assert.deepEqual([L.filled, L.hiring, L.frozen, L.waiting, L.empty], [2, 1, 1, 1, 3]);
  assert.equal(E.classify({ seat_id: "S", person_id: "", status: "filled" }), "filled");
  assert.equal(E.classify({ seat_id: "S", person_id: "W1", status: "Open" }), "filled");
});

test("timeToFill: rows whose dates do not read are skipped, not counted as NaN", () => {
  const ok = [{ approved_date: "2026-01-01", filled_date: "2026-01-21" }, { approved_date: "2026-01-01", filled_date: "2026-01-31" }];
  const t = E.timeToFill(ok.concat([{ approved_date: "2026-01-01", filled_date: "6/30/2026x" }]), "2026-06-30");
  assert.equal(Math.round(t.median), Math.round(E.timeToFill(ok, "2026-06-30").median));
});

test("200,000 seats and candidates: parse and ledger without a stack overflow", () => {
  const n = 200000, seat = ["seat_id,person_id,status,level"], cand = ["candidate_id,seat_id,stage"];
  for (let i = 0; i < n; i++) seat.push(`S${i},${i % 10 ? "W" + i : ""},${i % 10 ? "Filled" : "Approved"},L${1 + (i % 9)}`);
  for (let i = 0; i < n; i++) cand.push(`C${i},S${(i % (n / 10)) * 10},${E.STAGES[Math.floor(i / (n / 10)) % 4]}`);
  const L = E.ledger(E.parseCSV(seat.join("\n")), E.parseCSV(cand.join("\n")));
  assert.equal(L.seats, n); assert.equal(L.hiring, n / 10); assert.equal(L.active, n);
  assert.equal(L.furthest.Offer, n / 10);
});
