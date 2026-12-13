import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const { parseCsv, toObjects, buildOrg } = require('../engine.js');
const P = require('../page_logic.js');

const ARCADIA_MAP = { id: 'person_id', manager: 'manager_id', type: 'worker_type', dept: 'department',
  name: 'name', title: 'title', excludeType: 'Executive officer' };
const html = () => fs.readFileSync(path.join(root, 'org_shape', 'artifact', 'index.html'), 'utf8');

let arcadia;
function loadArcadia() {
  if (!arcadia) {
    const rows = toObjects(parseCsv(fs.readFileSync(path.join(root, 'org_shape', 'org_roster.csv'), 'utf8')));
    arcadia = { rows, org: buildOrg(rows, ARCADIA_MAP) };
  }
  return arcadia;
}
const sentences = (arr) => arr.join(' ').split(/(?<=[.!?])\s+(?=[A-Z0-9])/);

// A small visitor file with no department column: two branches, one wide manager, one with a single report.
function visitorCsv() {
  const lines = ['Employee ID,Reports To,Full Name'];
  lines.push('E1,,Ana Top');
  lines.push('E2,E1,Bo Wide');
  lines.push('E3,E1,Cy Narrow');
  for (let i = 0; i < 16; i++) lines.push(`W${i},E2,Worker ${i}`);
  lines.push('N1,E3,Solo');
  return lines.join('\n');
}

test('index.html is the current build of the template', () => {
  execFileSync('python3', [path.join(root, 'org_shape', 'build_artifact.py'), '--check'], { stdio: 'pipe' });
});

test('page links and sandbox rules', () => {
  const h = html();
  const linkedin = h.match(/linkedin/gi) || [];
  assert.equal(linkedin.length, 1, 'LinkedIn appears once');
  assert.match(h, /<a class="door" href="https:\/\/www\.linkedin\.com\/in\/thiagoalpoin" target="_blank" rel="noopener" aria-label="[^"]+">/);
  assert.ok(!/aria-label="[^"]*linkedin/i.test(h));
  assert.ok(h.includes('https://github.com/thialp/people-analytics-warehouse'));
  assert.ok(h.includes('https://public.tableau.com/app/profile/thialp/viz/WhoLeadsWhereArcadiaSystems/WhoLeadsWhere'));
  assert.ok(!/<iframe/i.test(h));
  assert.ok(!/src="http/i.test(h));
  assert.ok(!/<script[^>]+src=/i.test(h), 'scripts are inline');
  assert.match(h, /<title>What shape is your org\?<\/title>\s*<meta name="claude:search" content="[^"]{40,600}">/);
  assert.ok(h.includes('fetch(\'./org_roster.csv\')'));
  assert.ok(h.includes('img/who_leads_where.webp'));
  assert.ok(fs.existsSync(path.join(root, 'org_shape', 'artifact', 'img', 'who_leads_where.webp')));
  assert.ok(h.includes('img/howto4_org_bloom.webp'));
  assert.ok(fs.existsSync(path.join(root, 'org_shape', 'artifact', 'img', 'howto4_org_bloom.webp')));
  assert.ok(h.includes('github.com/thialp/tableau-how-to/tree/main/04-org-bloom'));
});

test('the Claude call is guarded and never loops', () => {
  const h = html();
  assert.ok(h.includes('typeof window.claude?.use === "function"'));
  assert.ok(h.includes('claude.use("sample")'));
  assert.ok(h.includes('PL.askModeAfterWait(') && h.includes('PL.askModeOnLateSample('));
  assert.ok(h.includes('signal: ctrl.signal') && h.includes('A.ctrl.abort()'));
  assert.ok(h.includes('Written by rules on this page'));
  assert.ok(h.includes('Asking Claude'));
  assert.ok(h.includes('(cut short)'));
  assert.ok(h.includes('PL.askView(') && h.includes('PL.askErrorMode(') && h.includes('PL.askModeAfterLoad('));
  assert.ok(h.includes("modelTier: 'quick'") && h.includes('cache: true'));
  assert.ok(!/setInterval/.test(h));
  assert.ok(!/innerHTML/.test(h), 'values go in with textContent');
});

test('the copy follows the brief', () => {
  const h = html();
  assert.ok(h.includes('Drop in a list of people and their managers. Your file stays in your browser.'));
  assert.ok(h.includes('>Use your own file<') && h.includes('>Get the sample CSV<'));
  assert.ok(h.includes('the counts on this page and the labels of up to 15 leaders, never the rows of your file'));
  assert.ok(h.includes('Include my labels'));
  assert.ok(h.includes('Arcadia Systems is fictional; all data is synthetic.'));
  assert.ok(h.includes('tests tie the people, layers and span numbers to the dashboard'));
  assert.ok(!h.includes('tests tie each number'));
  assert.ok(h.includes('People closer to the top') && h.includes('Average layers above a person'));
  assert.ok(!h.includes('repeats the step'));
  assert.ok(!h.includes('Loading the roster'));
  assert.ok(!/[‘’“”]/.test(h), 'straight quotes');
});

test('rule-written read: Arcadia', () => {
  const { org } = loadArcadia();
  const s = org.summary({ neutralLabels: false });
  const read = P.ruleRead(s, { source: 'arcadia' });
  assert.equal(read.length, 3);
  assert.equal(sentences(read).length, 3);
  assert.equal(read[0], 'Arcadia has 41,934 people under 3,505 leaders, with 8 layers from the CEO down.');
  assert.equal(read[1], 'The median manager has 10 direct reports; 666 managers have 15 or more, and 7 have one.');
  assert.match(read[2], /^\d[\d,]* people report to a manager in another department, and those lines are the first ones worth a question\.$/);
});

test('rule-written read and standouts: a file with no department column', () => {
  const parsed = parseCsv(visitorCsv());
  const map = P.guessColumns(parsed.header);
  assert.equal(map.id, 'Employee ID'); assert.equal(map.manager, 'Reports To'); assert.equal(map.name, 'Full Name');
  assert.equal(map.dept, '');
  const org = buildOrg(toObjects(parsed), { ...map, countTops: true });
  const s = org.summary({ neutralLabels: false });
  assert.equal(s.flagCounts.otherDept, null);
  const read = P.ruleRead(s, { source: 'file' });
  assert.equal(sentences(read).length, 3);
  assert.equal(read[0], 'Your file has 20 people under 3 leaders, with 2 layers from the top down.');
  assert.equal(read[2], "The widest span is Bo Wide's, with 16 direct reports, and that team is the first one worth a question.");
  const items = P.standoutItems(s, { source: 'file', deepestDepth: 2, deepestCount: 17 });
  const kinds = items.map((i) => i.kind);
  assert.ok(!kinds.includes('otherDept'));
  for (const k of ['widest', 'wide', 'deepest', 'narrow']) assert.ok(kinds.includes(k), k);
  assert.ok(items.length >= 3 && items.length <= 5);
});

test('standouts for Arcadia include the department signal', () => {
  const { org } = loadArcadia();
  const items = P.standoutItems(org.summary({ neutralLabels: false }), { source: 'arcadia', deepestDepth: 8, deepestCount: 5848 });
  assert.equal(items.length, 5);
  assert.ok(items.some((i) => i.kind === 'otherDept'));
  for (const i of items) assert.ok(!/error/i.test(i.text));
});

test('size check stops above 100,000 rows', () => {
  const big = 'id,boss\n' + 'a,b\n'.repeat(100001);
  const r = P.checkSize(big);
  assert.equal(r.ok, false);
  assert.match(r.message, /100,000/);
  assert.equal(P.checkSize('id,boss\n' + 'a,b\n'.repeat(100000) + '\n\n').ok, true);
  assert.match(P.spreadsheetMessage('roster.xlsx'), /Save your sheet as CSV first/);
  assert.equal(P.spreadsheetMessage('roster.csv'), null);
});

test('column guesses', () => {
  const g = P.guessColumns(['person_id', 'manager_id', 'worker_type', 'function', 'department', 'country', 'name', 'title']);
  assert.deepEqual(g, { id: 'person_id', manager: 'manager_id', type: 'worker_type', dept: 'department', name: 'name', title: 'title' });
  const g2 = P.guessColumns(['ID', 'Supervisor ID', 'Dept', 'Job Title']);
  assert.equal(g2.id, 'ID'); assert.equal(g2.manager, 'Supervisor ID'); assert.equal(g2.dept, 'Dept'); assert.equal(g2.title, 'Job Title');
  const g3 = P.guessColumns(['foo', 'bar']);
  assert.equal(g3.id, ''); assert.equal(g3.manager, '');
  const g4 = P.guessColumns(['Employee ID', 'Employee Name', 'Manager Name', 'Manager ID']);
  assert.equal(g4.id, 'Employee ID'); assert.equal(g4.manager, 'Manager ID'); assert.equal(g4.name, 'Employee Name');
  // partial matches: a header holding "name" never wins the id or manager role
  const g5 = P.guessColumns(['Worker Name', 'Worker Code', 'Manager Name', 'Manager Code']);
  assert.equal(g5.manager, 'Manager Code');
  assert.notEqual(g5.id, 'Worker Name');
  const g6 = P.guessColumns(['Guide Name', 'Staff Ident', 'Boss']);
  assert.equal(g6.id, 'Staff Ident'); // "guidename" holds "id" but also "name"
});

test('the sample CSV dropped back in shows the opening count', () => {
  const parsed = parseCsv(fs.readFileSync(path.join(root, 'org_shape', 'org_roster.csv'), 'utf8'));
  const rows = toObjects(parsed);
  const map = P.fileMap(P.guessColumns(parsed.header), rows);
  assert.equal(map.excludeType, 'Executive officer');
  assert.equal(map.countTops, true);
  const visitor = buildOrg(rows, map).summary().totals;
  assert.equal(visitor.people, loadArcadia().org.summary().totals.people);
  assert.equal(visitor.people, 41934);
  // a file with no such value counts every row
  const plain = parseCsv('id,boss,type\nA,,Employee\nB,A,Contractor\n');
  const pm = P.fileMap(P.guessColumns(plain.header), toObjects(plain));
  assert.equal(pm.excludeType, undefined);
  assert.equal(buildOrg(toObjects(plain), pm).summary().totals.people, 2);
});

test('flatten it: as is, then iterative and stable', () => {
  const { org } = loadArcadia();
  const st = org.structure();
  const asIs = P.flatten(st, 1);
  assert.equal(asIs.removedCount, 0);
  assert.equal(asIs.layersBefore, 8);
  assert.equal(asIs.layersAfter, 8);
  assert.equal(asIs.medianAfter, 10);
  assert.equal(asIs.closer, 0);
  // reviewer's Arcadia readouts: managers removed, people closer to the top, average layers above a person
  const want = { 2: [7, 84, 6.34], 4: [21, 4264, 6.23], 6: [71, 10866, 5.96], 8: [199, 14426, 5.79] };
  for (const [m, [removed, closer, mean]] of Object.entries(want)) {
    const r = P.flatten(st, +m);
    assert.equal(r.removedCount, removed, `min ${m} removed`);
    assert.equal(r.closer, closer, `min ${m} closer`);
    assert.equal(r.meanAfter.toFixed(2), mean.toFixed(2), `min ${m} mean`);
    assert.equal(r.meanBefore.toFixed(2), '6.34');
  }
  let prev = 0;
  for (let m = 2; m <= 8; m++) {
    const t0 = performance.now();
    const r = P.flatten(st, m);
    assert.ok(performance.now() - t0 < 2000, `min ${m} fast`); // wide enough for a cold CI runner
    assert.ok(r.removedCount >= prev); prev = r.removedCount;
    assert.ok(r.layersAfter <= 8);
  }
  // chain C -> A(1) -> B(2) -> {x, y}: at a minimum of 3 both A and B go, and A, B, x, y report to C
  const small = buildOrg(toObjects(parseCsv('id,boss\nC,\nA,C\nB,A\nx,B\ny,B\nz,C\n')), { id: 'id', manager: 'boss', countTops: true });
  const r = P.flatten(small.structure(), 3);
  assert.equal(r.removedCount, 2);
  assert.equal(r.layersBefore, 3);
  assert.equal(r.layersAfter, 1);
  assert.equal(r.medianAfter, 5); // C has A, B, x, y, z
  assert.equal(r.closer, 3);       // B, x and y had a removed manager above them
  // a top person with too few reports stays: there is nobody above to take the team
  assert.equal(P.flatten(buildOrg(toObjects(parseCsv('id,boss\nT,\nk,T\n')), { id: 'id', manager: 'boss' }).structure(), 3).removedCount, 0);
});

test('layout keeps every subtree contiguous', () => {
  const { org } = loadArcadia();
  const st = org.structure();
  const L = P.layout(st, null);
  assert.equal(L.order.length, st.placed);
  assert.equal(L.maxDepth, 8);
  const ceo = st.ids.indexOf('W100001');
  assert.equal(L.size[ceo], st.placed);
  for (let i = 0; i < 200; i++) {
    const x = L.order[i * 37];
    const p = st.mgr[x];
    if (p >= 0) assert.ok(L.pos[x] > L.pos[p] && L.pos[x] + L.size[x] <= L.pos[p] + L.size[p]);
  }
  const multi = buildOrg(toObjects(parseCsv('id,boss\nA,\nB,A\nX,\nY,X\n')), { id: 'id', manager: 'boss' });
  const L2 = P.layout(multi.structure(), null);
  assert.equal(L2.depth[multi.structure().ids.indexOf('A')], 1, 'several tops sit one ring out from an empty center');
});

test('what is sent to Claude', () => {
  const parsed = parseCsv(visitorCsv());
  const map = P.guessColumns(parsed.header);
  const org = buildOrg(toObjects(parsed), { ...map, countTops: true });
  const payload = P.claudePayload(org.summary({ neutralLabels: true }), { source: 'file', deepestDepth: 2, deepestCount: 17 });
  const text = JSON.stringify(payload);
  for (const bad of ['Ana', 'Bo Wide', 'Cy', 'E1', 'E2', 'W1', 'Worker']) assert.ok(!text.includes(bad), `leaked ${bad}`);
  assert.ok(P.labelCount(payload) <= 15);
  const { org: a } = loadArcadia();
  const ap = P.claudePayload(a.summary({ neutralLabels: false }), { source: 'arcadia', deepestDepth: 8, deepestCount: 5848 });
  assert.ok(P.labelCount(ap) <= 15);
  const prompt = P.claudePrompt(ap);
  assert.match(prompt, /4 to 6 short sentences/);
  assert.ok(prompt.includes(JSON.stringify(ap)));
  assert.ok(!prompt.includes('Leader A'), 'the neutral-label line goes only with neutral labels');
  assert.ok(P.claudePrompt(payload, { neutral: true }).includes('"Leader A" stands for a real leader'));
  assert.equal(payload.definitions.people, 'everyone in the file, the top person included', 'plain file: no exclusion named');
  const ex = P.claudePayload(org.summary({ neutralLabels: true }), { source: 'file', deepestDepth: 2, deepestCount: 17, excludeType: 'Executive officer' });
  assert.equal(ex.definitions.people, 'everyone in the file except rows with the worker type Executive officer');
});

test('ask button states', () => {
  for (const code of ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']) {
    assert.equal(P.askErrorMode(code), 'unavailable', code);
  }
  assert.equal(P.askErrorMode('rate_limited'), 'busy');
  assert.equal(P.askErrorMode('network'), 'failed');
  assert.equal(P.askErrorMode(undefined), 'failed');
  assert.deepEqual(P.askView('ready'), { button: 'enabled', rules: false });
  assert.deepEqual(P.askView('asking'), { button: 'disabled', rules: false });
  assert.deepEqual(P.askView('done'), { button: 'hidden', rules: false });
  assert.deepEqual(P.askView('busy'), { button: 'disabled', rules: true });
  assert.deepEqual(P.askView('failed'), { button: 'enabled', rules: true });
  assert.deepEqual(P.askView('unavailable'), { button: 'hidden', rules: true });
  // a new file: unavailable stays for every file, busy stays inside its back-off, the rest start ready
  assert.equal(P.askModeAfterLoad('unavailable', 0, 1000), 'unavailable');
  assert.equal(P.askModeAfterLoad('busy', 61000, 1000), 'busy');
  assert.equal(P.askModeAfterLoad('busy', 500, 1000), 'ready');
  assert.equal(P.askModeAfterLoad('done', 0, 1000), 'ready');
  assert.equal(P.askModeAfterLoad('failed', 0, 1000), 'ready');
});

test('ask: a slow sample function is a retryable failure', () => {
  const fn = () => {};
  assert.equal(P.askModeAfterWait('timeout'), 'failed');
  assert.deepEqual(P.askView(P.askModeAfterWait('timeout')), { button: 'enabled', rules: true });
  assert.equal(P.askModeAfterWait(null), 'unavailable');
  assert.equal(P.askModeAfterWait(fn), 'asking');
  // the function arrives after the timeout
  assert.equal(P.askModeOnLateSample('failed', true, fn), 'ready');
  assert.equal(P.askModeOnLateSample('failed', true, null), 'unavailable');
  // a failure that was not a timeout, or a section that moved on, is left alone
  assert.equal(P.askModeOnLateSample('failed', false, fn), 'failed');
  assert.equal(P.askModeOnLateSample('asking', true, fn), 'asking');
  assert.equal(P.askModeOnLateSample('done', true, null), 'done');
  assert.ok(P.SAMPLE_WAIT_MS > 0);
});
