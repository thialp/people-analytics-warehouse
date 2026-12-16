// The intake on files a visitor might bring: Excel dates, repeated seat ids, a person on two seats, a status of
// Filled with no person column, an accepted offer, and a large candidates file.
//   node --test "seats/test/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SI = require('../intake.js');
const E = require('../engine.js');
const run = (files, opt) => { const F = SI.fromText(Object.fromEntries(Object.entries(files).map(([k, text]) => [k, { name: k + '.csv', text, user: true }]))); return { F, D: SI.prepare(F, opt) }; };

test('toIso reads the dates Excel and HR exports write', () => {
  for (const [v, w] of [['2026-06-30', '2026-06-30'], ['2026-06-30 00:00:00', '2026-06-30'], ['2026-06-30T08:00:00Z', '2026-06-30'],
    ['2026/6/3', '2026-06-03'], ['6/30/2026', '2026-06-30'], ['06/30/2026', '2026-06-30'], ['6/3/26', '2026-06-03'],
    ['30/06/2026', '2026-06-30'], ['30.06.2026', '2026-06-30'], ['46203', '2026-06-30'], ['', '']]) assert.equal(SI.toIso(v), w, v);
  for (const v of ['June 30', '2026-13-01', '2/30/2026', 'n/a', '123']) assert.equal(SI.toIso(v), null, v);
});

test('fills with Excel dates count like ISO ones; dates that do not read are left out and counted', () => {
  const iso = 'seat_id,approved_date,filled_date\nS1,2026-01-01,2026-01-21\nS2,2026-01-01,2026-02-10\nS3,2026-01-01,\n';
  const xl = 'seat_id,approved_date,filled_date\nS1,1/1/2026,1/21/2026\nS2,1/1/2026,2/10/2026\nS3,1/1/2026,\nS4,1/1/2026,soon\n';
  const seats = 'seat_id,person_id\nS1,W1\n';
  const a = run({ seats, fills: iso }, { today: '2026-03-01' }), b = run({ seats, fills: xl }, { today: '2026-03-01' });
  assert.equal(b.D.fills.length, 3);
  assert.deepEqual(b.F.fills.bad, { n: 1, ex: 'soon' });
  assert.equal(b.D.asOf, a.D.asOf);
  assert.equal(b.D.ttf.median, a.D.ttf.median);
  assert.ok(b.D.ttf.median > 0);
  assert.match(SI.text(b.F, b.D), /Half the jobs in the fills file were filled within \d+ days\./);
});

test('a visitor fills file runs to its latest date, never past today; no median says so', () => {
  const { D, F } = run({ seats: 'seat_id\nS1\n', fills: 'approved_date,filled_date,cancelled_date\n2026-01-01,,\n2026-01-01,2026-01-05,\n2026-01-01,,2062-01-01\n2026-01-01,,2026-02-25\n' }, { today: '2026-03-01' });
  assert.equal(D.asOf, '2026-02-25');
  assert.equal(D.ttf.median, null);
  assert.match(SI.text(F, D), /Fewer than half the jobs in the fills file were filled within 210 days\.$/);
});

test('a seat id met twice keeps its first row, and the counts tie', () => {
  const { D } = run({ seats: 'seat_id,person_id,status\nS1,,Approved\nS1,W9,Filled\nS2,,Approved\nS2,,Approved\nS3,W3,Filled\n',
    candidates: 'seat_id,stage\nS1,Offer\nS2,Applied\n' });
  assert.deepEqual(D.dupSeats, { n: 2, ex: 'S1' });
  const L = D.ledger;
  assert.deepEqual([L.seats, L.filled, L.hiring], [3, 1, 2]);
  assert.equal(Object.values(L.furthest).reduce((a, b) => a + b, 0), L.hiring);
});

test('a person on two seats is counted for a notice; both seats stay filled', () => {
  const { D } = run({ seats: 'seat_id,person_id\nS1,W1\nS2,W1\nS3,W3\nS4,\n' });
  assert.deepEqual(D.twoSeats, { n: 1, ex: 'W1' });
  assert.equal(D.ledger.filled, 3);
});

test('status Filled with no person column counts as filled, even when the people file matches no seat', () => {
  const rows = ['Position ID,Position Status'];
  for (let i = 0; i < 60; i++) rows.push(`P${i},${i < 40 ? 'Filled' : i < 50 ? 'Open' : 'Frozen'}`);
  const { F, D } = run({ seats: rows.join('\n'), people: 'person_id,seat_id\nW1,X1\n' });
  assert.deepEqual([D.ledger.filled, D.ledger.waiting, D.ledger.frozen, D.ledger.hiring], [40, 10, 10, 0]);
  assert.equal(SI.text(F, D), 'Your files have 60 seats and 40 people, so 20 seats are empty: 10 are frozen and 10 are waiting for approval. 1 person in the people file is not on a seat.');
});

test('zero clauses drop out of the read-back', () => {
  const { F, D } = run({ seats: 'seat_id,person_id,status\nS1,W1,\nS2,,Approved\n', candidates: 'seat_id,stage\nS2,Applied\n' });
  assert.equal(SI.text(F, D), 'Your files have 2 seats and 1 person, so 1 seat is empty: 1 is an open job. 1 candidate is in line for the open jobs and every open job has someone in line.');
  const r = run({ seats: 'seat_id,status\nS2,Approved\nS3,Approved\n', candidates: 'seat_id,stage\nS2,Rejected\n' });
  assert.equal(SI.text(r.F, r.D), 'Your files have 2 seats, so 2 seats are empty: 2 are open jobs. No one is in line for the open jobs yet.');
  const q = run({ seats: 'seat_id,status\nS2,Approved\nS3,Approved\n', candidates: 'seat_id,stage\nS2,Screen\n' });
  assert.match(SI.text(q.F, q.D), /1 candidate is in line for the open jobs and 1 open job has no one yet\.$/);
});

test('an accepted offer reads as Offer by default; hired is out', () => {
  assert.equal(SI.stageOf('Accepted'), 'Offer');
  assert.equal(SI.stageOf('Hired'), 'Out');
});

test('semicolon and tab files with a BOM read the same as commas', () => {
  const comma = run({ seats: 'seat_id,person_id,status\nS1,W1,Filled\nS2,,Approved\n' }).D.ledger;
  const semi = run({ seats: '﻿seat_id;person_id;status\r\nS1;W1;Filled\r\nS2;;Approved\r\n' }).D.ledger;
  const tab = run({ seats: 'seat_id\tperson_id\tstatus\nS1\tW1\tFilled\nS2\t\tApproved\n' }).D.ledger;
  assert.deepEqual(semi, comma); assert.deepEqual(tab, comma);
  const { F } = run({ seats: '' });
  assert.equal(F.seats.rows.length, 0);
  assert.equal(SI.usable(F, 'seats'), false);
});

test('200,000 candidates on hiring seats prepare without a stack overflow', () => {
  const seats = ['seat_id,status'], cands = ['seat_id,stage'];
  for (let i = 0; i < 1000; i++) seats.push(`S${i},Approved`);
  for (let i = 0; i < 200000; i++) cands.push(`S${i % 1000},${E.STAGES[Math.floor(i / 1000) % 4]}`);
  const { D } = run({ seats: seats.join('\n'), candidates: cands.join('\n') });
  assert.equal(D.ledger.active, 200000);
  assert.equal(D.ledger.furthest.Offer, 1000);
});
