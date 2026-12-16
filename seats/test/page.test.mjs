// Checks on the built seats page without a browser: the build, the head, the links, the writing rules and
// the intake read-back on the sample and on the visitor fixtures.
//   node --test "seats/test/*.test.mjs"   (after python seats/build_artifact.py)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const seatsDir = path.join(here, '..');
const root = path.join(seatsDir, '..');
const art = path.join(seatsDir, 'artifact');
const html = () => fs.readFileSync(path.join(art, 'index.html'), 'utf8');
const SI = require('../intake.js');

const GITHUB = 'https://github.com/thialp/people-analytics-warehouse/tree/main/seats';
const TABLEAU = 'https://public.tableau.com/app/profile/thialp/viz/SeatstoFillArcadiaSystems/Dashboard';
const CSVS = ['seats', 'people', 'candidates', 'fills'].map((n) => `${n}_2026-06-30.csv`);

// The page's own script: the last inline script (engine.js and intake.js come before it).
const pageScript = (h) => {
  const all = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(all.length, 3, 'engine, intake and page scripts');
  return all[2];
};
// Visible text: markup with scripts, styles, SVGs and tags removed, plus the strings the page script writes.
const markup = (h) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style>[\s\S]*?<\/style>/g, ' ')
  .replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<head>[\s\S]*?<\/head>/, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const quoted = (js) => (js.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g) || []).map((s) => s.slice(1, -1)).join(' | ');
const intakeStrings = () => quoted(fs.readFileSync(path.join(seatsDir, 'intake.js'), 'utf8').split('// ---- the intake:')[1]);
const meta = (h) => h.match(/<meta name="claude:search" content="([^"]*)">/)[1];

test('index.html and the CSV copies are the current build of their sources', () => {
  execFileSync('python3', [path.join(seatsDir, 'build_artifact.py'), '--check'], { stdio: 'pipe' });
  const h = html();
  for (const f of ['engine.js', 'intake.js']) {
    assert.ok(h.includes(fs.readFileSync(path.join(seatsDir, f), 'utf8').trimEnd()), `${f} inlined`);
  }
  assert.ok(h.includes(fs.readFileSync(path.join(art, 'img', 'usher.svg'), 'utf8').trim()), 'usher inlined');
  assert.ok(!/@ENGINE@|@INTAKE@|@WHY_FIGURE@/.test(h), 'no markers left');
  for (const n of CSVS) assert.ok(fs.readFileSync(path.join(art, n)).equals(fs.readFileSync(path.join(seatsDir, n))), n);
});

test('head: search text after the title, thumbnail in the first 8 KB', () => {
  const h = html();
  assert.match(h, /<title>How many seats can you fill\?<\/title>\n<meta name="claude:search" content="[^"]{40,599}">/);
  const m = meta(h), sentences = m.split(/(?<=\.)\s+/);
  assert.ok(sentences.length >= 2 && sentences.length <= 4, `${sentences.length} sentences`);
  assert.ok(!/thiago|alpoin|visa\b/i.test(m), 'no person or employer names');
  for (const w of ['seat map', 'headcount vs positions', 'open jobs']) assert.ok(m.includes(w), w);
  assert.ok(fs.readFileSync(path.join(seatsDir, 'LISTING.md'), 'utf8').includes('\n' + m + '\n'), 'LISTING.md holds the same search text');
  const head = Buffer.from(h).subarray(0, 8192).toString('utf8');
  assert.ok(head.includes('<link rel="artifact-thumbnail" href="thumb.png">'));
  const png = fs.readFileSync(path.join(art, 'thumb.png'));
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

test('links: GitHub seats folder, Tableau Public #5 and the LinkedIn door, all opened safely', () => {
  const h = html();
  assert.equal((h.match(/linkedin/gi) || []).length, 1, 'LinkedIn appears once');
  assert.match(h, /<a class="door" href="https:\/\/www\.linkedin\.com\/in\/thiagoalpoin" target="_blank" rel="noopener" aria-label="A door">/);
  assert.ok(h.includes(`href="${GITHUB}"`));
  assert.ok(h.includes(`href="${TABLEAU}"`));
  for (const m of h.matchAll(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>/g)) {
    assert.ok(/\brel="[^"]*\bnoopener\b/.test(m[0]), `rel=noopener on ${m[1]}`);
    assert.ok(/^https:\/\/(www\.linkedin\.com|github\.com|public\.tableau\.com)\//.test(m[1]), m[1]);
  }
  for (const m of h.matchAll(/(?:href|src)="(https?:[^"]+)"/g)) {
    assert.ok(/^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|www\.linkedin\.com|github\.com|public\.tableau\.com)(\/|$)/.test(m[1]), m[1]);
  }
});

test('files and capabilities: relative CSVs, local images, downloads then a plain link, the sample capability', () => {
  const h = html(), js = pageScript(h);
  for (const n of CSVS) assert.ok(js.includes(`'${n}'`), n);
  assert.ok(!/<iframe/i.test(h) && !/<script[^>]+src=/i.test(h), 'scripts are inline');
  assert.ok(h.includes('src="img/seats_dashboard.webp"') && fs.existsSync(path.join(art, 'img', 'seats_dashboard.webp')));
  assert.ok(js.includes("window.claude.use('downloads')"));
  assert.ok(js.includes("window.claude.use('sample')"));
  assert.ok(js.includes("typeof window.claude?.use === 'function'"), 'capabilities are guarded');
  assert.ok(js.includes("matchMedia('(prefers-reduced-motion: reduce)')") && /if \(reduce \|\| !G\) \{ finish\(\); return; \}/.test(js), 'reduced motion ends on the last frame');
});

test('writing rules on all visible text', () => {
  const h = html();
  const text = markup(h) + ' | ' + quoted(pageScript(h)) + ' | ' + intakeStrings() + ' | ' + meta(h);
  for (const s of ['How many seats can you fill?', 'Your files stay in your browser.', 'Why I built this', 'Open it on Tableau Public',
    'Sample files are on GitHub', 'The sample files are synthetic. Arcadia Systems is a fictional company.']) assert.ok(text.includes(s), s);
  const banned = /\b(errors?|wrong|requisitions?|butts?|delve|tapestry|testament|pivotal|vibrant|crucial|foster\w*|leverag\w*|enhanc\w*|showcas\w*|underscor\w*|multifaceted|robust|landscapes?)\b/gi;
  const hits = [...text.replace(/US Letter landscape/g, '').matchAll(banned)].map((m) => m[0]);
  assert.deepEqual(hits, []);
  assert.equal((text.match(/US Letter landscape/g) || []).length, 1, '"landscape" only as the PDF page orientation');
  assert.ok(!/[‘’“”–—]/.test(text), 'straight quotes, no long dashes');
  assert.ok(!/\p{Extended_Pictographic}/u.test(markup(h)), 'no emoji');
});

// ---- the intake read-back
const fixture = (n) => ({ name: n, text: fs.readFileSync(path.join(here, 'fixtures', n), 'utf8'), user: true });
const sampleFile = (n) => ({ name: n, text: fs.readFileSync(path.join(seatsDir, n), 'utf8'), user: false });
const intake = (files) => { const F = SI.fromText(files); return SI.text(F, SI.prepare(F)); };

test('intake on the sample', () => {
  const [seats, people, candidates, fills] = CSVS.map(sampleFile);
  assert.equal(intake({ seats, people, candidates, fills }),
    'Your files have 31,280 seats and 30,005 people, so 1,275 seats are empty: 902 are open jobs, 252 are frozen and 121 are waiting for approval. ' +
    '3,090 candidates are in line for the open jobs, 185 seats have an offer out and 97 have no one yet. ' +
    'Half the jobs approved in the last year were filled within 43 days.');
  assert.equal(intake({ seats }), 'Your files have 31,280 seats and 30,005 people, so 1,275 seats are empty: 902 are open jobs, 252 are frozen and 121 are waiting for approval.');
});

test('intake on the visitor fixtures', () => {
  const candidates = fixture('candidates_orphan.csv'), fills = fixture('fills_nofilled.csv');
  // renamed columns; fills has no filled_date, so no time sentence
  assert.equal(intake({ seats: fixture('seats_renamed.csv'), candidates, fills }),
    'Your files have 600 seats and 580 people, so 20 seats are empty: 15 are open jobs, 4 are frozen and 1 is waiting for approval. ' +
    '59 candidates are in line for the open jobs, 4 seats have an offer out and every open job has someone in line.');
  assert.equal(intake({ seats: fixture('seats_nolevel.csv'), candidates, fills }),
    'Your files have 600 seats and 580 people, so 20 seats are empty: 15 are open jobs, 4 are frozen and 1 is waiting for approval. ' +
    '59 candidates are in line for the open jobs, 4 seats have an offer out and every open job has someone in line.');
  // a people file that does not line up adds a short fourth sentence
  const people = { name: 'people.csv', user: true, text: 'Worker ID,Position ID\nW1,P218028\nW2,P218028\nW3,P999999\n' };
  assert.match(intake({ seats: fixture('seats_nolevel.csv'), people }), / 1 person in the people file is not on a seat, and 1 seat is shared\.$/);
  // what each fixture lacks
  const F = SI.fromText({ seats: fixture('seats_renamed.csv'), candidates, fills });
  assert.deepEqual([SI.usable(F, 'seats'), SI.usable(F, 'candidates'), SI.usable(F, 'fills')], [true, true, false]);
  assert.equal(F.seats.cols.level, 'Level Name');
  assert.equal(F.candidates.cols.seat_id, 'position_id');
});
