import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parseCsv, pairColumns, guessKeys, compare } = require('../engine.js');
const { createDecisions, changedLines, unansweredText } = require('../decisions.js');
const read = (n) => fs.readFileSync(path.join(root, n), 'utf8');
const flagMap = JSON.parse(read('flag_map.json'));

const a = parseCsv(read('bridgeway_2026-06-30.csv')), b = parseCsv(read('keystone_2026-06-30.csv'));
const keys = guessKeys(a.header, a.rows, b.header, b.rows);
const pairs = pairColumns(a.header, b.header);
const res = compare(a, b, { ...keys, pairs, asOf: flagMap.as_of });
const meta = { fileA: 'bridgeway_2026-06-30.csv', fileB: 'keystone_2026-06-30.csv', ...keys, pairs,
  date: '2026-12-13', asOf: flagMap.as_of, rowsA: a.rows.length, rowsB: b.rows.length };
const caseOf = (id) => res.cases.find((c) => c.id === id);

test('setCase overwrites', () => {
  const d = createDecisions(res), n = caseOf('status_differs').count;
  d.setCase('status_differs', 'accepted');
  d.setCase('status_differs', 'flag');
  assert.equal(d.caseState('status_differs').flag, n);
  assert.equal(d.totals().flag, n);
  assert.equal(d.totals().accepted, 0);
  d.setCase('status_differs', null);
  assert.equal(d.totals().flag, 0);
});

test('filled state', () => {
  const d = createDecisions(res);
  assert.equal(d.caseState('in_a_only').filled, null);
  d.setCase('in_a_only', 'flag');
  assert.equal(d.caseState('in_a_only').filled, 'flag');
  const one = res.differences.find((x) => x.caseId === 'in_a_only');
  d.set(one.id, 'accepted');
  assert.equal(d.caseState('in_a_only').filled, null);
});

test('toggle clears', () => {
  const d = createDecisions(res), id = res.differences[0].id;
  d.set(id, 'not_sure');
  assert.equal(d.get(id), 'not_sure');
  d.set(id, 'not_sure');
  assert.equal(d.get(id), null);
  d.set(id, 'flag'); d.set(id, null);
  assert.equal(d.get(id), null);
  assert.throws(() => d.set(id, 'maybe'));
});

test('md prompt first', () => {
  const md = createDecisions(res).markdown(meta);
  const lines = md.split('\n');
  assert.match(lines[0], /^# Reconciliation: /);
  assert.equal(lines[3], '## Prompt for Claude Code');
  assert.ok(md.indexOf('## Prompt for Claude Code') < md.indexOf('## Files'));
  assert.ok(md.includes('combined.csv') && md.includes('discrepancy_report.md'));
  for (const c of ['match_key', 'in_a', 'in_b', 'case', 'decision', '<col>_a', '<col>_b', '<col>_resolved', 'keep', 'duplicate_of']) {
    assert.ok(md.includes(c), c);
  }
  assert.ok(md.includes(`${a.rows.length} rows from List A and ${b.rows.length} rows from List B`));
  for (const rule of ['Normalised key', 'Name plus start date', 'latest end date', 'blank end date is open', flagMap.as_of]) {
    assert.ok(md.includes(rule), rule);
  }
});

test('md lists every key', () => {
  const d = createDecisions(res);
  d.setCase('in_b_only', 'flag');
  d.setCase('status_differs', 'not_sure');
  const md = d.markdown(meta);
  const lines = md.split('\n');
  const listed = lines.filter((l) => /: (flag|accepted|not_sure|blank)$/.test(l));
  assert.equal(listed.length, res.differences.length);
  assert.equal(res.differences.length, 407);
  const section = (title) => {
    const i = lines.findIndex((l) => l.startsWith('### ') && l.includes(title));
    let j = i + 1; while (j < lines.length && !lines[j].startsWith('### ') && !lines[j].startsWith('## ')) j++;
    return lines.slice(i, j);
  };
  const bOnly = res.differences.find((x) => x.caseId === 'in_b_only');
  assert.ok(section('In List B only').some((l) => l.startsWith('- ' + bOnly.keyB) && l.endsWith(': flag')));
  assert.ok(section('Status differs').every((l) => !l.startsWith('- ') || l.endsWith(': not_sure')));
  assert.ok(section('In List A only').every((l) => !l.startsWith('- ') || l.endsWith(': blank')));
  const two = res.differences.find((x) => x.caseId === 'same_person_two_ids');
  assert.ok(section('One person under two ids').some((l) => l.startsWith('- ' + (two.keyA || two.keyB) + ' -> ' + two.record)));
});

test('md has real keys', () => {
  const md = createDecisions(res).markdown(meta);
  assert.equal(md.includes('••'), false);
  const aOnly = res.differences.find((x) => x.caseId === 'in_a_only');
  assert.ok(md.includes(aOnly.keyA));
});

test('md records the as-of date and skips the check when it is null', () => {
  const none = compare(a, b, { ...keys, pairs, asOf: null });
  const md = createDecisions(none).markdown({ ...meta, asOf: null });
  assert.ok(md.includes('open-after-end check is skipped'));
  assert.equal(md.includes('Open after its end date ('), false);
});

test('unanswered', () => {
  const d = createDecisions(res);
  assert.equal(d.totals().blank, 407);
  assert.equal(unansweredText(d.totals().blank), '407 records are still unanswered.');
  d.setCase('in_a_only', 'accepted');
  assert.equal(unansweredText(d.totals().blank), (407 - caseOf('in_a_only').count) + ' records are still unanswered.');
  assert.equal(unansweredText(0), '');
  assert.equal(unansweredText(1), '1 record is still unanswered.');
  assert.ok(d.markdown(meta).includes('## Still blank'));
  ['in_b_only', 'same_id_twice', 'id_blank_or_mistyped_name_match', 'same_person_two_ids', 'status_differs', 'field_differs:cost_center', 'same_row:open_after_end']
    .forEach((c) => d.setCase(c, 'flag'));
  assert.equal(d.totals().blank, 0);
  assert.equal(d.markdown(meta).includes('## Still blank'), false);
});

test('changedLines', () => {
  const d = createDecisions(res), before = d.markdown(meta);
  d.setCase('in_b_only', 'flag');
  const after = d.markdown(meta);
  const changed = changedLines(before, after);
  assert.ok(changed.length >= caseOf('in_b_only').count);
  assert.equal(changed.every((i) => after.split('\n')[i].endsWith(': flag') || /^\d+ differences have no decision/.test(after.split('\n')[i])), true);
  assert.deepEqual(changedLines(after, after), []);
});
