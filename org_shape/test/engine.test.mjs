import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const { parseCsv, toObjects, buildOrg } = require('../engine.js');

const fixture = (n) => fs.readFileSync(path.join(here, 'fixtures', n), 'utf8');
const ARCADIA_MAP = { id: 'person_id', manager: 'manager_id', type: 'worker_type', group: 'function',
  dept: 'department', name: 'name', title: 'title', excludeType: 'Executive officer' };

function loadArcadia() {
  const rows = toObjects(parseCsv(fs.readFileSync(path.join(root, 'org_shape', 'org_roster.csv'), 'utf8')));
  return { rows, org: buildOrg(rows, ARCADIA_MAP) };
}

// The warehouse flag is_people_manager is set on one person with no reports (W146207, people 0 in the mart).
// The roster has no such flag, so the engine counts managers as people with at least one report. Leaders above
// W146207 therefore show managersBelow one lower than the mart; this is the only difference and it is asserted
// here rather than hidden.
const FLAGGED_WITHOUT_REPORTS = 'W146207';
function ancestorsOf(rows, id) {
  const boss = new Map(rows.map((r) => [r.person_id, r.manager_id]));
  const out = new Set();
  for (let m = boss.get(id); m; m = boss.get(m)) out.add(m);
  return out;
}

function loadMart() {
  const { header, rows } = parseCsv(fs.readFileSync(path.join(root, 'data', 'marts', 'mart_org_node.csv'), 'utf8'));
  const col = Object.fromEntries(header.map((h, i) => [h, i]));
  const out = new Map();
  for (const r of rows) {
    if (r[col.as_of_date] !== '2026-06-30' || r[col.worker_type] !== 'All') continue;
    out.set(r[col.leader_id], {
      people: +r[col.people], directs: +r[col.directs], layersBelow: +r[col.layers_below],
      managersBelow: +r[col.managers_below],
      medianSpan: r[col.median_span] === '' ? null : +r[col.median_span],
      managers15Plus: +r[col.managers_15_plus], managersOneDirect: +r[col.managers_one_direct]
    });
  }
  return out;
}

test('ties to dashboard #7', () => {
  const { rows, org } = loadArcadia();
  const mart = loadMart();
  const above = ancestorsOf(rows, FLAGGED_WITHOUT_REPORTS);
  assert.ok(above.has('W100001'));
  assert.deepEqual(org.tops, ['W100001']);

  const expect = {
    W100001: { people: 41934, layersBelow: 8, managersBelow: 3496, medianSpan: 10, managers15Plus: 666, managersOneDirect: 7 },
    W100002: { people: 19134, directs: 2, layersBelow: 7, medianSpan: 13, managers15Plus: 493 },
    W100010: { people: 13248, directs: 12, layersBelow: 6, medianSpan: 12, managers15Plus: 317 },
    W100004: { people: 8270, medianSpan: 9, managers15Plus: 4, managersOneDirect: 7 }
  };
  for (const [id, want] of Object.entries(expect)) {
    const got = org.metrics(id);
    for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${id}.${k}`);
  }

  // every leader in the mart, field by field
  const fields = ['people', 'directs', 'layersBelow', 'managersBelow', 'medianSpan', 'managers15Plus', 'managersOneDirect'];
  let compared = 0;
  for (const [id, want] of mart) {
    const got = org.metrics(id);
    for (const f of fields) {
      if (f === 'medianSpan' && want.people === 0) continue; // no managers in an empty org to take a median over
      const expected = f === 'managersBelow' && above.has(id) ? want[f] - 1 : want[f];
      assert.equal(got[f], expected, `${id}.${f}`);
    }
    compared++;
  }
  assert.ok(compared >= 3505, `compared ${compared} leaders`);

  // 20 random leaders again, by name in the failure message
  const ids = [...mart.keys()];
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 20; i++) {
    const id = ids[Math.floor(rnd() * ids.length)];
    const want = { ...mart.get(id) };
    if (above.has(id)) want.managersBelow -= 1;
    if (want.people === 0) want.medianSpan = org.metrics(id).medianSpan;
    assert.deepEqual(org.metrics(id), want, `random ${id}`);
  }
  assert.equal(org.leaderIds.length, 3505);
});

test('csv quirks', () => {
  const semi = parseCsv(fixture('quirks_semicolon.csv'));
  assert.deepEqual(semi.header, ['id', 'boss', 'dept', 'name']);
  assert.deepEqual(semi.rows, [['1', '', 'Eng', 'Doe; Jane'], ['2', '1', 'Eng', 'Roe, Rich'], ['3', '1', 'Ops', 'Say "hi"']]);

  const comma = parseCsv(fixture('quirks_comma.csv'));
  assert.deepEqual(comma.header, ['id', 'boss', 'name']);
  assert.deepEqual(comma.rows, [['1', '', 'Doe, Jane'], ['2', '1', 'Roe, Rich']]);

  assert.deepEqual(parseCsv('a,b\n1,2').rows, [['1', '2']]);          // no final newline
  assert.deepEqual(parseCsv('a,b\r1,2\r').rows, [['1', '2']]);        // bare CR
  assert.deepEqual(parseCsv('a,b\n"x\ny",2\n').rows, [['x\ny', '2']]); // newline inside quotes
});

test('ids as strings', () => {
  const org = buildOrg(toObjects(parseCsv(fixture('ids_as_strings.csv'))), { id: 'id', manager: 'boss' });
  assert.deepEqual(org.tops, ['12']);
  assert.equal(org.metrics('12').directs, 2);       // "0012" and "8"
  assert.equal(org.metrics('0012').directs, 1);     // "7"
  assert.equal(org.metrics('12').people, 4 - 1);
  assert.equal(org.depthOf('7'), 2);
  assert.deepEqual(org.issues.duplicateIds, []);
});

test('loops and several tops', () => {
  const rows = toObjects(parseCsv(fixture('loops_and_tops.csv')));
  const t0 = performance.now();
  const org = buildOrg(rows, { id: 'id', manager: 'boss', name: 'name' });
  org.summary({ neutralLabels: true });
  assert.ok(performance.now() - t0 < 5000); // a hang check, wide enough for a cold CI runner
  // S1 lists itself as its manager and M1's manager is not in the file, so both are tops
  assert.deepEqual(org.tops, ['T1', 'T2', 'S1', 'M1']);
  assert.deepEqual(org.issues.missingManager, ['M1']);
  assert.deepEqual(org.issues.selfManaged, ['S1']);
  assert.deepEqual([...org.issues.loops].sort(), ['L1', 'L2', 'L3']);
  assert.deepEqual(org.issues.unplaced, ['H1']);
  assert.equal(org.metrics('T1').people, 3);
  assert.equal(org.metrics('T1').layersBelow, 2);
  assert.equal(org.metrics('T2').people, 1);
  assert.equal(org.depthOf('L1'), -1);
  assert.deepEqual(org.leaderIds.sort(), ['A1', 'T1', 'T2']);
});

test('officers are walked through and not counted', () => {
  const rows = [
    { id: 'C', m: '', t: 'Employee' },
    { id: 'O', m: 'C', t: 'Executive officer' },
    { id: 'X', m: 'O', t: 'Employee' },
    { id: 'Y', m: 'X', t: 'Employee' },
    { id: 'Z', m: 'C', t: 'Employee' }
  ];
  const org = buildOrg(rows, { id: 'id', manager: 'm', type: 't', excludeType: 'Executive officer' });
  assert.deepEqual(org.metrics('C'), { people: 3, directs: 1, layersBelow: 3, managersBelow: 1, medianSpan: 1, managers15Plus: 0, managersOneDirect: 3 });
  assert.equal(org.metrics('O').people, 2);
  assert.equal(org.metrics('O').directs, 1);
});

test('summary neutral labels', () => {
  const csv = 'id,boss,name,dept\n' +
    'p0,,Zebulon Quux,A\n' + 'p1,p0,Ludmilla Frost,B\n' + 'p2,p1,Ignatius Pike,B\n' + 'p3,p1,Odalys Marsh,C\n';
  const org = buildOrg(toObjects(parseCsv(csv)), { id: 'id', manager: 'boss', name: 'name', dept: 'dept' });
  const neutral = JSON.stringify(org.summary({ neutralLabels: true }));
  for (const bad of ['Zebulon', 'Quux', 'Ludmilla', 'Ignatius', 'Odalys', 'p0', 'p1', 'p2', 'p3']) {
    assert.ok(!neutral.includes(bad), `leaked ${bad}`);
  }
  assert.ok(neutral.includes('Leader A'));
  const named = JSON.stringify(org.summary({ neutralLabels: false }));
  assert.ok(named.includes('Ludmilla Frost'));
  assert.deepEqual(org.flags().otherDept, { count: 2, byLeader: [{ id: 'p1', count: 1 }, { id: 'p0', count: 1 }].sort((a, b) => a.id < b.id ? -1 : 1) });
  const noDept = buildOrg(toObjects(parseCsv(csv)), { id: 'id', manager: 'boss', name: 'name' });
  assert.equal(noDept.flags().otherDept, null);
  assert.equal(noDept.summary({ neutralLabels: true }).flagCounts.otherDept, null);
});

test('performance', () => {
  const text = fs.readFileSync(path.join(root, 'org_shape', 'org_roster.csv'), 'utf8');
  const t0 = performance.now();
  const rows = toObjects(parseCsv(text));
  assert.equal(rows.length, 41943);
  const org = buildOrg(rows, ARCADIA_MAP);
  for (const id of org.leaderIds) org.metrics(id);
  org.flags(); org.summary({ neutralLabels: false });
  const ms = performance.now() - t0;
  assert.ok(ms < 15000, `took ${ms.toFixed(0)} ms`);
});

test('blank ids and duplicate headers are reported', () => {
  const parsed = parseCsv('id,boss,dept,dept,\n1,,A,B,x\n,1,A,A,y\n2,1,A,A,z\n');
  assert.deepEqual(parsed.header, ['id', 'boss', 'dept', 'dept (2)', 'Column 5']);
  assert.deepEqual(parsed.duplicateHeaders, ['dept']);
  const rows = toObjects(parsed);
  assert.equal(rows[0]['dept (2)'], 'B');
  const org = buildOrg(rows, { id: 'id', manager: 'boss' });
  assert.deepEqual(org.issues.blankIds, [2]);               // data row 2 has no id
  const t = org.summary().totals;
  assert.equal(t.issues.blankIds, 1);
  assert.equal(t.issues.unplaced, 0);
  assert.deepEqual(parseCsv('a,b\n1,2').duplicateHeaders, []);
});

test('visitor totals count the top person when asked', () => {
  const csv = 'id,boss\nA,\nB,A\nC,B\nX,\nY,X\n';
  const rows = toObjects(parseCsv(csv));
  assert.equal(buildOrg(rows, { id: 'id', manager: 'boss' }).summary().totals.people, 3);
  assert.equal(buildOrg(rows, { id: 'id', manager: 'boss', countTops: true }).summary().totals.people, 5);
  const { org } = loadArcadia();
  assert.equal(org.summary().totals.people, 41934); // Arcadia keeps the CEO and officers out
});

test('structure exposes the tree for drawing', () => {
  const rows = toObjects(parseCsv(fixture('loops_and_tops.csv')));
  const org = buildOrg(rows, { id: 'id', manager: 'boss', name: 'name' });
  const s = org.structure();
  assert.equal(s.ids.length, s.mgr.length);
  assert.equal(s.order.length, s.placed);
  const seen = new Set();
  for (const x of s.order) { if (s.mgr[x] >= 0) assert.ok(seen.has(s.mgr[x]), 'parent before child'); seen.add(x); }
  assert.equal(s.placed, s.ids.length - org.issues.loops.length - org.issues.unplaced.length);
  assert.ok(Object.isFrozen(org.metrics('T1')));
  assert.equal(org.labelOf('T1'), rows.find((r) => r.id === 'T1').name || 'T1');
});

test('a person listed as their own manager is a top', () => {
  const rows = toObjects(parseCsv(fixture('self_managed_top.csv')));
  const org = buildOrg(rows, { id: 'id', manager: 'manager', countTops: true });
  assert.deepEqual(org.tops, ['1']);
  assert.deepEqual(org.issues.selfManaged, ['1']);
  assert.deepEqual(org.issues.loops, []);
  const t = org.summary().totals;
  assert.equal(t.tops, 1);
  assert.equal(t.people, 2);
  assert.equal(t.issues.selfManaged, 1);
  assert.equal(org.metrics('1').directs, 1);
});

test('spaces around ids are ignored', () => {
  const parsed = parseCsv(fixture('spaces_around_ids.csv'));
  const manager = parsed.header[1]; // " manager", as written in the file
  const org = buildOrg(toObjects(parsed), { id: 'id', manager, countTops: true });
  assert.deepEqual(org.tops, ['1']);
  assert.deepEqual(org.issues.missingManager, []);
  assert.equal(org.summary().totals.people, 3);
  assert.equal(org.depthOf('3'), 2);
  // trimming never merges ids that differ in their characters
  const zeros = buildOrg(toObjects(parseCsv('id,boss\n12,\n 0012 ,12\n')), { id: 'id', manager: 'boss' });
  assert.equal(zeros.metrics('12').directs, 1);
  assert.equal(zeros.depthOf('0012'), 1);
});

test('tab-separated files', () => {
  const tsv = parseCsv(fixture('tab_separated.tsv'));
  assert.deepEqual(tsv.header, ['id', 'boss', 'name']);
  assert.deepEqual(tsv.rows, [['1', '', 'Doe, Jane'], ['2', '1', 'Roe; Rich']]);
  assert.deepEqual(parseCsv('a\tb\tc,d\n1\t2\t3,4\n').header, ['a', 'b', 'c,d']); // more tabs than commas
  assert.deepEqual(parseCsv('a,b\tc\n1,2\n').header, ['a', 'b\tc']); // a comma header with a stray tab stays comma
});
