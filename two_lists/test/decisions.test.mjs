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
  date: '2026-12-13', asOf: flagMap.as_of, rowsA: a.rows.length, rowsB: b.rows.length, a, b };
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
  assert.equal(unansweredText(d.totals().blank), '407 differences are still unanswered.');
  d.setCase('in_a_only', 'accepted');
  assert.equal(unansweredText(d.totals().blank), (407 - caseOf('in_a_only').count) + ' differences are still unanswered.');
  assert.equal(unansweredText(0), '');
  assert.equal(unansweredText(1), '1 difference is still unanswered.');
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

test('prompt says how several differences on one row combine', () => {
  const md = createDecisions(res).markdown(meta);
  for (const s of ['one row for each row', 'joined by "; "', 'row <n> in List A', 'List B value when List A has none']) assert.ok(md.includes(s), s);
});

test('blank-key lines name the row, the name and the start date', () => {
  const md = createDecisions(res).markdown(meta);
  const lines = md.split('\n');
  assert.equal(lines.some((l) => l === '- blank key: blank'), false);
  const one = res.differences.find((x) => x.caseId === 'id_blank_or_mistyped_name_match');
  const bl = one.keyB === '' ? 'b' : 'a';
  const idx = bl === 'a' ? one.rowA : one.rowB;
  const line = lines.find((l) => l.startsWith('- ') && l.includes('row ' + (idx + 1) + ' in List ' + bl.toUpperCase() + ' (name "'));
  assert.ok(line && line.includes(', start ') && line.includes(', no key)') && line.endsWith(': blank'), line);
});

test('empty key on one side and on both sides', () => {
  const A = parseCsv('id,name,start_date,status\n,Ann Lee,2026-01-05,Active\nX2,Bo Kim,2026-02-01,Active\n');
  const B = parseCsv('id,name,start_date,status\n,Ann Lee,2026-01-05,Active\n,Cy Roe,2026-03-01,Active\n');
  const p = pairColumns(A.header, B.header);
  const r = compare(A, B, { keyA: 'id', keyB: 'id', pairs: p, asOf: null });
  const md = createDecisions(r).markdown({ fileA: 'a.csv', fileB: 'b.csv', keyA: 'id', keyB: 'id', pairs: p, date: 'd', a: A, b: B });
  assert.ok(md.includes('- row 2 in List B (name "Cy Roe", start 2026-03-01, no key)'));
  assert.ok(md.split('\n').includes('- row 1 in List A (name "Ann Lee", start 2026-01-05, no key), row 1 in List B (name "Ann Lee", start 2026-01-05, no key): blank'));
  assert.ok(md.split('\n').includes('- X2: blank'));
  // without the parsed files the line still names the row
  const md2 = createDecisions(r).markdown({ fileA: 'a.csv', fileB: 'b.csv', keyA: 'id', keyB: 'id', pairs: p, date: 'd' });
  assert.ok(md2.includes('row 2 in List B (no key)'));
});

test('unit is differences in the prompt and the Still blank note', () => {
  const md = createDecisions(res).markdown(meta);
  assert.ok(md.includes('every flagged difference'));
  assert.ok(md.includes('292 differences have no decision') === false);
  assert.ok(/\d+ differences have no decision/.test(md));
  assert.equal(md.includes('flagged record'), false);
});

test('md: line breaks and tabs inside keys and values become spaces, one difference per line', () => {
  const ta = 'id,name,note\n"W\n1","Ana\tLee","two\r\nlines"\n';
  const tb = 'id,name,note\n"W\n1","Ana\tLee","one\tline"\n';
  const pa = parseCsv(ta), pb = parseCsv(tb), pr = pairColumns(pa.header, pb.header);
  const r = compare(pa, pb, { keyA: 'id', keyB: 'id', pairs: pr, asOf: null });
  assert.equal(r.differences.length, 1);
  const md = createDecisions(r).markdown({ keyA: 'id', keyB: 'id', pairs: pr, a: pa, b: pb });
  const line = md.split('\n').find((l) => l.startsWith('- W'));
  assert.equal(line, '- W 1 [note] List A "two  lines", List B "one line": blank');
  assert.equal(/[\r\t]/.test(md), false);
});
