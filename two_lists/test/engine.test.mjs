import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const { parseCsv, pairColumns, guessKeys, compare, maskKey } = require('../engine.js');

const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const fixture = (n) => read(here, 'fixtures', n);
const tally = (res) => Object.fromEntries(res.cases.map((c) => [c.id, c.count]));
const run = (ta, tb, keyA, keyB, asOf = null) => {
  const a = parseCsv(ta), b = parseCsv(tb);
  return compare(a, b, { keyA, keyB, pairs: pairColumns(a.header, b.header), asOf });
};

// ---- prototype sample: 624 rows against 621, 99 planted records ----

const PLANTED = {
  only_in_a: 'in_a_only', only_in_b: 'in_b_only', key_format: 'id_written_differently',
  key_missing_b: 'id_blank_or_mistyped_name_match', name_format: 'name_written_differently',
  status_differs: 'status_differs', date_drift_small: 'date_off_small', date_drift_large: 'date_off_large',
  duplicate_in_a: 'same_id_twice', duplicate_in_b: 'same_id_twice', field_differs_team: 'field_differs:team'
};

test('prototype sample: every planted record sits in its planted case', () => {
  const a = parseCsv(fixture('list_a.csv')), b = parseCsv(fixture('list_b.csv'));
  assert.deepEqual(guessKeys(a.header, a.rows, b.header, b.rows), { keyA: 'id', keyB: 'id' });
  const res = compare(a, b, { keyA: 'id', keyB: 'id', pairs: pairColumns(a.header, b.header), asOf: null });
  const planted = parseCsv(fixture('answer_key.csv')).rows;
  assert.equal(planted.length, 99);
  const seen = new Map();
  for (const d of res.differences) {
    for (const k of [d.record, d.keyA, d.keyB]) {
      if (!k) continue;
      if (!seen.has(k)) seen.set(k, new Set());
      seen.get(k).add(d.caseId);
    }
  }
  const missing = planted.filter(([id, kind]) => !(seen.get(id) && seen.get(id).has(PLANTED[kind])));
  assert.deepEqual(missing, []);
  assert.equal(res.pairsClean, 540);
});

// ---- Dashboard #4 tie ----

const flagMap = JSON.parse(read(root, 'flag_map.json'));
const sample = () => {
  const a = parseCsv(read(root, 'bridgeway_2026-06-30.csv')), b = parseCsv(read(root, 'keystone_2026-06-30.csv'));
  const keys = guessKeys(a.header, a.rows, b.header, b.rows);
  return { a, b, keys, res: compare(a, b, { ...keys, pairs: pairColumns(a.header, b.header), asOf: flagMap.as_of }) };
};

test('ties to dashboard 4: 407 differences on 383 records with the pinned per-case tally that test_tie checks in Python', () => {
  const { keys, res } = sample();
  assert.deepEqual(keys, { keyA: 'bw_worker_id', keyB: 'bw_worker_id' });
  assert.equal(res.differences.length, 407);
  assert.equal(res.records, 383);
  assert.deepEqual(tally(res), {
    in_a_only: 114, in_b_only: 53, same_id_twice: 32, id_blank_or_mistyped_name_match: 49,
    same_person_two_ids: 27, status_differs: 62, 'field_differs:cost_center': 69, 'same_row:open_after_end': 1
  });
  for (const f of Object.values(flagMap.flags)) assert.equal(f.page_count, f.dashboard_count);
  assert.equal(res.differences.every((d) => d.id), true);
});

test('asOf null skips the open-after-end check; asOfDefault is the newest date in either file', () => {
  const { a, b, keys } = sample();
  const res = compare(a, b, { ...keys, pairs: pairColumns(a.header, b.header), asOf: null });
  assert.equal(res.differences.length, 406);
  assert.equal(res.cases.some((c) => c.id === 'same_row:open_after_end'), false);
  assert.match(res.asOfDefault, /^\d{4}-\d{2}-\d{2}$/);
  const all = [...a.rows, ...b.rows].flat().filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)).sort();
  assert.equal(res.asOfDefault, all[all.length - 1]);
});

// ---- Excel quirks ----

test('quirks: BOM, semicolons, quoted commas, CRLF and trailing blank rows read to the same rows', () => {
  const want = { header: ['id', 'name', 'team'], rows: [['1', 'Doe, Jane', 'Eng'], ['2', 'Roe, Rich', 'Ops']] };
  const variants = [
    'id,name,team\n1,"Doe, Jane",Eng\n2,"Roe, Rich",Ops\n',
    '﻿id,name,team\r\n1,"Doe, Jane",Eng\r\n2,"Roe, Rich",Ops\r\n\r\n\r\n',
    'id;name;team\n1;"Doe, Jane";Eng\n2;"Roe, Rich";Ops\n;;\n',
    '﻿id;name;team\r\n1;"Doe, Jane";Eng\r\n2;"Roe, Rich";Ops',
    'id,name,team\n1,"Doe, Jane",Eng\n2,"Roe, Rich",Ops\n,,\n,,\n'
  ];
  for (const text of variants) {
    const p = parseCsv(text);
    assert.deepEqual({ header: p.header, rows: p.rows }, want);
  }
  assert.deepEqual(parseCsv('a,b\n"x ""y"" z",2\n').rows, [['x "y" z', '2']]);
});

// ---- key formats ----

test('key formats: zeros, case and spaces land in id written differently, never in only-in-A plus only-in-B', () => {
  const ta = 'id,name,start_date\nW10158,Ana Lee,2024-01-01\n0012,Bo Kim,2024-02-02\nab-7,Cy Roe,2024-03-03\nQ9,Di Fox,2024-04-04\n';
  const tb = 'id,name,start_date\n  w10158 ,Ana Lee,2024-01-01\n12,Bo Kim,2024-02-02\nAB-7,Cy Roe,2024-03-03\nQ9,Di Fox,2024-04-04\n';
  const res = run(ta, tb, 'id', 'id');
  assert.deepEqual(tally(res), { id_written_differently: 3 });
  assert.equal(res.pairsClean, 1);
});

test('key formats: 10 and 1 stay different people, 007 and 7 do not', () => {
  const res = run('id,name\n10,Ana Lee\n007,Bo Kim\n', 'id,name\n1,Ana Lee\n7,Bo Kim\n', 'id', 'id');
  assert.equal(tally(res).id_written_differently, 1);
  assert.equal(tally(res).in_a_only, 1);
  assert.equal(tally(res).in_b_only, 1);
});

// ---- column pairing ----

test('column pairing: renamed columns pair by normalised name and synonyms, unmatched columns are dropped', () => {
  const pairs = pairColumns(['Worker ID', 'contract_end_date', 'Start Date', 'supplier', 'Cost Centre'],
    ['worker_id', 'end_date', 'startdate', 'region', 'cost_center']);
  assert.deepEqual(pairs, [
    { a: 'Worker ID', b: 'worker_id' }, { a: 'contract_end_date', b: 'end_date' },
    { a: 'Start Date', b: 'startdate' }, { a: 'Cost Centre', b: 'cost_center' }]);
  const res = run('id,contract_end_date,supplier\n1,2025-01-01,X\n', 'id,end_date,region\n1,2025-01-02,Y\n', 'id', 'id');
  assert.deepEqual(tally(res), { date_off_small: 1 });
});

test('column pairing: a pair the visitor sets by hand is used, key columns in pairs are ignored', () => {
  const a = parseCsv('id,team\n1,Sales\n'), b = parseCsv('key,group\n1,Support\n');
  const res = compare(a, b, { keyA: 'id', keyB: 'key', pairs: [{ a: 'id', b: 'key' }, { a: 'team', b: 'group' }], asOf: null });
  assert.deepEqual(tally(res), { 'field_differs:team': 1 });
});

// ---- dates, repeated keys ----

test('dates read as yyyy-mm-dd and m/d/yyyy; a blank end is open-ended and ranks latest (R6)', () => {
  const same = run('id,start_date\n1,2025-03-04\n', 'id,start_date\n1,3/4/2025\n', 'id', 'id');
  assert.equal(same.differences.length, 0);
  const near = run('id,start_date\n1,2025-03-04\n2,2025-03-04\n', 'id,start_date\n1,3/7/2025\n2,3/8/2025\n', 'id', 'id');
  assert.deepEqual(tally(near), { date_off_large: 1, date_off_small: 1 });
  const ta = 'id,end_date,status,cc\n1,2027-03-31,Active,CC-1\n1,,Active,CC-2\n';
  const tb = 'id,status,cc\n1,Active,CC-1\n';
  const res = run(ta, tb, 'id', 'id', '2026-06-30');
  assert.deepEqual(tally(res), { same_id_twice: 1, 'field_differs:cc': 1 });
  assert.equal(res.differences.find((d) => d.caseId === 'field_differs:cc').rowA, 1);
});

test('repeated key: the latest end wins over agreement (R5); agreement then file order break ties', () => {
  const tb = 'id,cc\n1,CC-1\n';
  const late = run('id,end_date,cc\n1,2026-03-31,CC-1\n1,2027-03-31,CC-2\n', tb, 'id', 'id');
  assert.equal(late.differences.find((d) => d.caseId === 'field_differs:cc').rowA, 1);
  const tie = run('id,end_date,cc\n1,2026-03-31,CC-2\n1,2026-03-31,CC-1\n', tb, 'id', 'id');
  assert.deepEqual(tally(tie), { same_id_twice: 1 });
  const order = run('id,cc\n1,CC-2\n1,CC-3\n', tb, 'id', 'id');
  assert.equal(order.differences.find((d) => d.caseId === 'field_differs:cc').rowA, 0);
});

test('end column needs a whole word: vendor and depend are not end columns', () => {
  const ta = 'id,vendor,depend,status\n1,2020-01-01,2020-01-01,Active\n';
  const res = run(ta, 'id,status\n1,Active\n', 'id', 'id', '2026-06-30');
  assert.equal(res.differences.length, 0);
  const late = 'id,status,Contract End\n1,Active,\n2,Active,2020-01-01\n3,Active,2020-01-01\n';
  const res2 = run(late, 'id,status\n1,Active\n2,Active\n3,Ended\n', 'id', 'id', '2026-06-30');
  // the first date sits on row 2 (not in the first rows); row 1 is open-ended and stays quiet
  assert.deepEqual(tally(res2), { status_differs: 1, 'same_row:open_after_end': 2 });
});

test('two rows for one person under two ids are reported once on the later row', () => {
  const ta = 'id,first_name,last_name,start_date,end_date,status\nA1,Ana,Lee,2024-01-01,2024-06-30,Ended\nA2,Ana,Lee,2024-07-01,,Active\n';
  const res = run(ta, 'id,first_name,last_name,start_date,status\nA2,Ana,Lee,2024-07-01,Active\n', 'id', 'id');
  assert.equal(tally(res).same_person_two_ids, 1);
  assert.equal(res.differences.find((d) => d.caseId === 'same_person_two_ids').record, 'A2');
});

// ---- scale ----

test('scale: two 12,000-row files compare in under a second', () => {
  const first = ['Ana', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'], last = ['Lee', 'Kim', 'Roe', 'Fox', 'Ash', 'Nye'];
  const rowA = [], rowB = [];
  for (let i = 0; i < 12000; i++) {
    const id = 'W' + String(100000 + i);
    const nm = first[i % 6] + ' ' + last[(i >> 3) % 6] + i;
    const day = '2024-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + (i % 27)).padStart(2, '0');
    rowA.push([id, nm, day, i % 7 === 0 ? 'Ended' : 'Active', 'CC-' + (i % 40)].join(','));
    // every 10th row differs in some way
    const bid = i % 50 === 0 ? ' ' + id.toLowerCase() : id;
    const status = i % 10 === 0 ? 'Active' : (i % 7 === 0 ? 'Ended' : 'Active');
    rowB.push([bid, nm, i % 90 === 1 ? '2024-12-31' : day, status, 'CC-' + (i % 40)].join(','));
  }
  const head = 'id,name,start_date,status,cost_center\n';
  const ta = head + rowA.join('\n') + '\n', tb = head + rowB.reverse().join('\r\n') + '\r\n';
  const t0 = performance.now();
  const res = run(ta, tb, 'id', 'id', '2026-06-30');
  const ms = performance.now() - t0;
  console.log(`scale: 12,000 + 12,000 rows, parse and compare ${ms.toFixed(0)} ms, ${res.differences.length} differences`);
  assert.ok(ms < 1000, `took ${ms} ms`);
  assert.ok(res.differences.length > 500);
  assert.equal(res.cases.some((c) => c.id === 'in_a_only'), false);
});

test('scale: 12,000 rows with a blank name, a start and an end column compare in under a second', () => {
  const ra = [], rb = [];
  for (let i = 0; i < 12000; i++) {
    const day = '2024-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + (i % 27)).padStart(2, '0');
    ra.push(['W' + (100000 + i), '', day, day, 'Active'].join(','));
    rb.push(['W' + (100000 + i), '', day, 'Active'].join(','));
  }
  const ta = 'id,name,start_date,end_date,status\n' + ra.join('\n') + '\n', tb = 'id,name,start_date,status\n' + rb.join('\n') + '\n';
  const t0 = performance.now();
  const res = run(ta, tb, 'id', 'id', '2026-06-30');
  const ms = performance.now() - t0;
  console.log(`scale blank names: ${ms.toFixed(0)} ms, ${res.differences.length} differences`);
  assert.ok(ms < 1000, `took ${ms} ms`);
  assert.equal(res.cases.some((c) => c.id === 'same_person_two_ids'), false);
});

test('scale: 12,000 rows named N/A with starts over 30 days and end = start - 1 pair one to one (R9)', () => {
  const rows = [];
  for (let i = 0; i < 12000; i++) {
    const d = (i % 30) + 1;
    const dd = (n) => '2025-01-' + String(n).padStart(2, '0');
    rows.push(['W' + (100000 + i), 'N/A', d === 1 ? '2024-12-31' : dd(d), d === 1 ? '2024-12-30' : dd(d - 1), 'Active'].join(','));
  }
  const ta = 'id,name,start_date,end_date,status\n' + rows.join('\n') + '\n';
  const tb = 'id,name,start_date,status\nW100000,N/A,2025-01-02,Active\n';
  const t0 = performance.now();
  const res = run(ta, tb, 'id', 'id', null);
  const ms = performance.now() - t0;
  const n = res.differences.filter((d) => d.caseId === 'same_person_two_ids');
  console.log(`scale N/A: ${ms.toFixed(0)} ms, ${n.length} same_person_two_ids`);
  assert.ok(ms < 1000, `took ${ms} ms`);
  assert.ok(n.length > 0 && n.length <= 12000);
  const later = n.map((d) => d.rowsA[1]);
  assert.equal(new Set(later).size, later.length);
  assert.equal(new Set(n.map((d) => d.rowsA[0])).size, n.length);
});

test('same person two ids pairs one to one: a later row is used once, the first unused in file order', () => {
  const ta = 'id,name,start_date,end_date\nA1,Ana Lee,2024-01-01,2024-06-30\nA2,Ana Lee,2024-01-01,2024-06-30\nA3,Ana Lee,2024-07-01,\nA4,Ana Lee,2024-07-01,\n';
  const res = run(ta, 'id,name,start_date\nA3,Ana Lee,2024-07-01\n', 'id', 'id');
  const n = res.differences.filter((d) => d.caseId === 'same_person_two_ids').map((d) => d.rowsA);
  assert.deepEqual(n, [[0, 2], [1, 3]]);
});

// ---- mask, guess keys ----

test('mask: first two characters, two dots, last two', () => {
  assert.equal(maskKey('W10158'), 'W1••58');
  assert.equal(maskKey('BW00010353'), 'BW••53');
  assert.equal(maskKey(''), '');
  assert.equal(maskKey('ab'), 'a••');
});

test('guessKeys picks the column pair that shares the most values and identifies rows', () => {
  const a = parseCsv('team,worker,name\nX,0012,Ana\nX,0013,Bo\nY,0014,Cy\nY,0015,Di\n');
  const b = parseCsv('name,team,ref\nAna,X,12\nBo,X,13\nCy,Y,14\nDi,Y,15\n');
  assert.deepEqual(guessKeys(a.header, a.rows, b.header, b.rows), { keyA: 'worker', keyB: 'ref' });
  assert.deepEqual(guessKeys(['a'], [['1']], ['b'], [['2']]), { keyA: null, keyB: null });
});

// ---- key guess on visitor files (detail check, finding 1) ----

const VISITOR_A = [
  'id,First Name,Last Name,Team,Start,End,Status',
  'W10158,Ana,Silva,Ops,2026-01-05,2026-12-31,Active',
  '0012,Bo,Lund,Ops,2026-02-01,2026-12-31,Active',
  'W10160,Cy,Moreau,Sales,2026-01-12,2026-12-31,Active',
  'W10161,Dara,Quist,Sales,2026-03-02,2026-12-31,Active',
  'W10162,Eli,Novak,Ops,2026-01-19,2026-06-30,Active',
  'W10163,Fay,Okafor,Sales,2026-02-16,2026-12-31,Active',
  'W10163,Fay,Okafor,Sales,2026-02-16,2026-03-31,Inactive',
  'W10165,Gus,Reyes,Ops,2026-04-06,2026-12-31,Active',
  ',Hana,Ito,Ops,2026-05-04,2026-12-31,Active'
].join('\n');
const VISITOR_B = [
  'id,First Name,Last Name,Team,Start,End,Status',
  ' W10158,Ana,Silva,Ops,2026-01-05,2026-12-31,Active',
  '12,Bo,Lund,Ops,2026-02-01,2026-12-31,Active',
  'W10160,Cy,Moreau,Ops,2026-01-12,2026-12-31,Active',
  'W10161,D.,Quist,Sales,2026-03-02,2026-12-31,Active',
  'W10162,Eli,Novak,Ops,2026-01-19,2026-07-02,Active',
  'W10163,Fay,Okafor,Sales,2026-02-16,2026-12-31,Inactive',
  'W10166,Ivo,Petrov,Ops,2026-05-11,2026-12-31,Active',
  'W10167,Hana,Ito,Ops,2026-05-04,2026-12-31,Active'
].join('\n');

test('guessKeys: two visitor files with an id column match on id, never a name', () => {
  const a = parseCsv(VISITOR_A), b = parseCsv(VISITOR_B);
  assert.deepEqual(guessKeys(a.header, a.rows, b.header, b.rows), { keyA: 'id', keyB: 'id' });
});

test('guessKeys: a visitor file against the sample never picks a date or a name column', () => {
  const a = parseCsv(VISITOR_A), b = parseCsv(read(root, 'keystone_2026-06-30.csv'));
  const g = guessKeys(a.header, a.rows, b.header, b.rows);
  assert.equal(g.keyA, 'id');
  assert.ok(['person_id', 'bw_worker_id', 'position_id'].includes(g.keyB), g.keyB);
  const s = parseCsv(read(root, 'bridgeway_2026-06-30.csv'));
  const g2 = guessKeys(s.header, s.rows, a.header, a.rows);
  assert.equal(g2.keyA, 'bw_worker_id');
  assert.equal(g2.keyB, 'id');
});

test('guessKeys: key-like names', () => {
  const a = parseCsv('Employee Number,Name,Hired\n1,Ana,2026-01-01\n2,Bo,2026-01-02\n');
  const b = parseCsv('EmployeeID,Full Name,Hired\n1,Ana,2026-01-01\n2,Bo,2026-01-02\n');
  assert.deepEqual(guessKeys(a.header, a.rows, b.header, b.rows), { keyA: 'Employee Number', keyB: 'EmployeeID' });
});

// ---- column roles come from whole column names

const csv = (rows) => rows.map((r) => r.join(',')).join('\n') + '\n';

test('roles: a changed manager_name is a field difference, never in A only plus in B only', () => {
  const head = ['id', 'first_name', 'last_name', 'manager_name', 'start_date'];
  const ta = csv([head, ['W1', 'Ana', 'Lee', 'Rui Diaz', '2024-01-08'], ['W2', 'Bo', 'Kim', 'Rui Diaz', '2024-02-05']]);
  const tb = csv([head, ['W1', 'Ana', 'Lee', 'Rui Diaz', '2024-01-08'], ['W2', 'Bo', 'Kim', 'Mo Saleh', '2024-02-05']]);
  const res = run(ta, tb, 'id', 'id');
  assert.deepEqual(res.differences.map((d) => d.caseId), ['field_differs:manager_name']);
  assert.equal(res.pairsClean, 1);
});

test('roles: id, name, supplier_name: a changed supplier is a field difference; the person name still matches', () => {
  const head = ['id', 'name', 'supplier_name'];
  const ta = csv([head, ['W1', 'Ana Lee', 'Foxx Staffing'], ['W2', 'Bo Kim', 'Acme']]);
  const tb = csv([head, ['W1', 'Ana Lee', 'Northwind'], ['W2', 'B. Kim', 'Acme']]);
  const res = run(ta, tb, 'id', 'id');
  assert.deepEqual(res.differences.map((d) => d.caseId).sort(), ['field_differs:supplier_name', 'name_written_differently']);
});

test('roles: a work_state column is a place, not a status', () => {
  const head = ['id', 'name', 'work_state', 'end_date'];
  const ta = csv([head, ['W1', 'Ana Lee', 'Active', '2025-01-31']]);
  const tb = csv([head, ['W1', 'Ana Lee', 'TX', '2025-01-31']]);
  const res = run(ta, tb, 'id', 'id', '2026-06-30');
  assert.deepEqual(res.differences.map((d) => d.caseId), ['field_differs:work_state']);
  const { isPersonName, isStatusName } = require('../engine.js');
  assert.deepEqual(['name', 'Full Name', 'first_name', 'Surname', 'WorkerName', 'manager_name', 'supplier_name', 'job_name', 'department_name']
    .filter(isPersonName), ['name', 'Full Name', 'first_name', 'Surname', 'WorkerName']);
  assert.deepEqual(['status', 'Worker Status', 'employmentStatus', 'state', 'work_state', 'State Code'].filter(isStatusName),
    ['status', 'Worker Status', 'employmentStatus']);
});

test('guessKeys: two 80-column 12,000-row files finish in under 500 ms and still pick the id pair', () => {
  const head = [];
  for (let c = 0; c < 80; c++) head.push(c === 37 ? 'worker_id' : 'col' + c);
  const make = (shift) => {
    const rows = [];
    for (let i = 0; i < 12000; i++) {
      const r = [];
      for (let c = 0; c < 80; c++) {
        if (c === 37) r.push('W' + String(100000 + ((i + shift) % 12000)));
        else if (c % 2) r.push('v' + c + '_' + ((i * 7919 + c) % 100003)); // unique-ish text
        else r.push('g' + (i % 9)); // repeats: skipped before the sets are compared
      }
      rows.push(r);
    }
    return rows;
  };
  const rowsA = make(0), rowsB = make(5000);
  const t0 = performance.now();
  const g = guessKeys(head, rowsA, head, rowsB);
  const ms = performance.now() - t0;
  console.log(`guessKeys: 80 x 12,000 against 80 x 12,000 in ${ms.toFixed(0)} ms`);
  assert.deepEqual(g, { keyA: 'worker_id', keyB: 'worker_id' });
  assert.ok(ms < 500, `took ${ms} ms`);
});
