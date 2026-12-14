import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const art = path.join(root, 'two_lists', 'artifact');
const html = () => fs.readFileSync(path.join(art, 'index.html'), 'utf8');

// Page CSS outside the inlined climb illustration (the SVG carries its own fallback colours).
const pageCss = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, '')
  .match(/<style>[\s\S]*?<\/style>/g).join('\n');

// Visible text: markup with scripts, styles, SVGs and tags removed, plus the strings the script writes.
const visible = (h) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style>[\s\S]*?<\/style>/g, ' ')
  .replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const pageScript = (h) => {
  const m = h.match(/\/\* ---- page ---- \*\/([\s\S]*?)<\/script>/);
  assert.ok(m, 'page script marker');
  return m[1];
};
const quoted = (js) => (js.match(/'(?:[^'\\\n]|\\.)*'/g) || []).map((s) => s.slice(1, -1)).join(' | ');

test('index.html is the current build of the template', () => {
  execFileSync('python3', [path.join(root, 'two_lists', 'build_artifact.py'), '--check'], { stdio: 'pipe' });
});

test('links: the door is the only LinkedIn link; GitHub and Tableau are present', () => {
  const h = html();
  assert.equal((h.match(/linkedin/gi) || []).length, 1, 'LinkedIn appears once');
  assert.match(h, /<a class="door" href="https:\/\/www\.linkedin\.com\/in\/thiagoalpoin" target="_blank" rel="noopener" aria-label="A door">/);
  assert.ok(h.includes('https://github.com/thialp/people-analytics-warehouse/tree/main/two_lists'));
  assert.ok(h.includes('https://public.tableau.com/app/profile/thialp/viz/ContingentWorkforceReconciliationArcadiaSystems/Dashboard'));
});

test('sandbox: own files, fonts only, search meta after the title', () => {
  const h = html();
  assert.ok(!/<iframe/i.test(h));
  assert.ok(!/src="http/i.test(h));
  assert.ok(!/<script[^>]+src=/i.test(h), 'scripts are inline');
  for (const m of h.matchAll(/href="(https?:[^"]+)"/g)) {
    assert.ok(/^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|www\.linkedin\.com|github\.com|public\.tableau\.com)(\/|$)/.test(m[1]), m[1]);
  }
  assert.match(h, /<title>Do your two lists agree\?<\/title>\s*<meta name="claude:search" content="[^"]{40,600}">/);
  assert.ok(h.includes("fetch('./bridgeway_2026-06-30.csv')") && h.includes("fetch('./keystone_2026-06-30.csv')"));
  assert.ok(h.includes('src="img/cw_dashboard.webp"'));
  assert.ok(fs.existsSync(path.join(art, 'img', 'cw_dashboard.webp')));
  assert.ok(fs.existsSync(path.join(art, 'img', 'climb.svg')));
  assert.ok(h.includes('viewBox="-2 -21 238 85"'), 'climb inlined');
  assert.ok(!/download=/i.test(h), 'no downloads');
  assert.ok(!/innerHTML/.test(pageScript(h)), 'values go in with textContent');
});

test('the Claude review is guarded, sends counts and masked values only, and never loops', () => {
  const h = html(), js = pageScript(h);
  assert.ok(js.includes('typeof window.claude?.use === "function"'));
  assert.ok(js.includes('claude.use("sample")'));
  assert.ok(/if \(!sample\)/.test(js), 'a null sample hides the block');
  assert.ok(js.includes("'not_granted'") && js.includes("'rate_limited'"));
  assert.ok(js.includes("name: 'get_case_summary'") && js.includes("name: 'get_masked_examples'"));
  assert.ok(js.includes('signal: ctrl.signal'));
  assert.ok(!/setInterval/.test(js));
  const ask = js.slice(js.indexOf('// ---- ask Claude'), js.indexOf('// ---- end ask Claude'));
  assert.ok(!/\.rows\b/.test(ask), 'the review code never reads raw rows');
  const call = ask.slice(ask.indexOf('await sample('), ask.indexOf('});', ask.indexOf('await sample(')));
  assert.ok(call.includes('tools: TOOLS'), 'the sample call passes the page tools');
  assert.ok(!/\bcache\b/.test(call), 'no cache key with tools (R12)');
  assert.ok(!/nameA|nameB|\.name\b/.test(ask), 'no file names in the payload (R13)');
});

test('look: no yellow in the page CSS, terminal panel, palette', () => {
  const css = pageCss(html());
  assert.ok(!/#FFE/i.test(css));
  assert.ok(!/#(F2CF3B|FFD|FFC|FF0|FFFF00|FDE|FCD|FAD)/i.test(css), 'no yellow hex');
  assert.ok(!/\byellow\b/i.test(css));
  for (const c of ['#ECEDF7', '#232A63', '#3B4277', '#5A6194', '#DCDDF7', '#BFC1E3', '#A4A7D0', '#16182A', '#4B5293']) {
    assert.ok(css.toUpperCase().includes(c), c);
  }
});

test('copy: required strings and writing rules', () => {
  const h = html(), text = visible(h) + ' | ' + quoted(pageScript(h));
  for (const s of ['Do your two lists agree?', 'Your files stay in your browser.', 'Sample files', 'Click a box to choose your own file.',
    'Match on', 'As of', 'Columns compared', 'Compare the lists', 'Zip again', 'Decide each record', 'Pick both files first.',
    'Copied to your clipboard.', 'Paste it into Claude Code next to your two files.', 'Flag it', 'Accepted', 'Not sure',
    'Flag all', 'Accept all', 'Clear selection', 'Show more', 'Why I built this', 'Open it on Tableau Public',
    'Ask Claude to review this page', 'Arcadia Systems (a fictional company)', 'same name']) {
    assert.ok(text.includes(s), s);
  }
  for (const bad of ['Real error', 'Normal for us', 'source of truth', 'Source of truth']) assert.ok(!text.includes(bad), bad);
  const banned = /\b(seamless(ly)?|effortless(ly)?|powerful|robust|leverag\w*|unlock\w*|supercharg\w*|game[- ]chang\w*|cutting[- ]edge|delve|elevate|empower\w*|magic(al)?|revolutionar\w*|journey|simply|just)\b/i;
  const hit = text.match(banned);
  assert.equal(hit, null, hit && hit[0]);
  assert.ok(!/[‘’“”]/.test(h), 'straight quotes');
  assert.ok(!/<(b|strong)>[A-Za-z][^<]{20,}<\/(b|strong)>/.test(h), 'no bold in prose');
  assert.ok(!/\p{Extended_Pictographic}/u.test(visible(h)), 'no emoji');
  assert.ok(!/\bnot [a-z]+,? but\b/i.test(text), 'no "not X but Y"');
});
