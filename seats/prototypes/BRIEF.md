# Seat page prototypes: shared brief

Three design prototypes for the third Claude profile artifact, "How many seats can you fill?". All three use the same metaphor, the theater: seats sit in rows by group, people fill them, empty seats stay outlined, and each empty seat that is hiring now has a short queue of candidates beside it, closer to the seat at each later stage. The prototypes differ only in how the rows, the empty seats and the candidate queues read. Thiago will mix and match from his notes, so each one must be a complete, working page.

Arcadia Systems is a fictional company with synthetic data. Nothing on the page may name or resemble any real employer.

## Files you work with

- `seats/prototypes/<your folder>/template.html`: your page. One file: markup, CSS and script. Put `/*@ENGINE@*/` once inside a `<script>` tag; the build inlines `seats/engine.js` there (it defines `window.SeatsEngine`).
- Build: `python seats/prototypes/build.py <your folder>` writes `index.html` and copies beside it `seats_2026-06-30.csv`, `people_2026-06-30.csv`, `candidates_2026-06-30.csv`, `fills_2026-06-30.csv` and `img/seats_dashboard.webp`. The page fetches the CSVs by relative path (`fetch('seats_2026-06-30.csv')`), as the artifact host serves them.
- Engine (read it, don't change it): `SeatsEngine.parseCSV(text)`, `ledger(seats, candidates)` returns `{seats, filled, hiring, frozen, waiting, empty, finance, recruiting, active, stageCounts, furthest, best}`; `timeToFill(fills)` returns `{median, within90, curve, n}`; `byBand(fills)`. `classify(seat)` gives filled, hiring, frozen or waiting.
- Reference for tone, structure, the door, the privacy line, the Claude review block and the footer: `two_lists/artifact/template.html` (artifact 2, live). Reuse its patterns (the `window.claude.use("sample")` capability, hidden when unavailable; the door SVG; the GitHub link). Do not copy its periwinkle palette or its zipper.
- Do not edit anything outside your folder.

## The numbers (sample, as of Jun 30, 2026; all computed on the page by the engine, never typed in)

- 31,280 seats: 30,005 filled, 1,275 empty.
- Empty = 902 hiring now + 252 frozen + 121 waiting for approval.
- Finance count: 1,275 empty seats. Recruiting count: 902 open jobs. Page line: "Finance sees 1,275 empty seats. Recruiting sees 902 open jobs." and a short line that the 373 between them are 252 frozen seats and 121 waiting for approval. Show the two counts side by side (no toggle).
- 3,090 active candidates on the 902 seats (Applied 1,249, Screen 948, Interview 708, Offer 185). Seats hiring now by their furthest candidate: no one yet 97, Applied 20, Screen 183, Interview 417, Offer 185. "Of 902 seats hiring now, 602 have someone at interview or offer; 185 have an offer out; 97 have no one yet."
- Time to fill, from the fills file: median wait 43 days, 92.1% filled within 90 days (jobs approved in the last four quarters). Show it as "Half the jobs approved in the last four quarters were filled within 43 days; 92.1% within 90 days." A small curve or band breakdown is optional. If the visitor has no fills file, the card says what file to add.
- Groups (theater rows or sections): the `group` column, 8 functions on the sample: Technology 11,960 seats, Commercial 8,166, Operations 4,499, Product 2,073, Finance 1,325, People 1,219, Marketing 1,135, Legal & Compliance 903. `department` (31 values) is the finer level if your design wants it.
- Candidate file also holds 1,388 applicants already out (Rejected, Withdrawn). They are not drawn; they can appear in a seat's detail as a count.

## The page (brand formula; keep every part)

1. Header: "Arcadia Systems (a fictional company)" left; the door icon top right linking to `https://www.linkedin.com/in/thiagoalpoin` (aria-label "A door"; never mention it).
2. Hero, two columns about 5fr / 7fr on desktop: left has the title "How many seats can you fill?", the lede ("Headcount counts people. Your budget counts seats. The empty seats, and who you're talking to about them, live in the gap." or a tighter version), the privacy line "Your files stay in your browser." with the lock icon, and the file controls: one required box (Seats) and three optional boxes (People, Candidates, Fills), each a label with file input, accepts drop, shows the loaded file name. The sample is preloaded so the page opens mid-use; a foot line says "Sample files loaded" with "Sample files" linking to `https://github.com/thialp/people-analytics-warehouse/tree/main/seats`. Right: the theater, the hero, 35 to 55% of the first screen at 1440x900 and 1280x800. On a phone the theater stacks under the title and stays legible.
3. The theater (your direction below): one mark per seat (31,280), people as the filled seats, one mark per active candidate (3,090). Canvas. It animates on load with visible travel (people filling seats, then queues forming), finishes in about 4 to 7 seconds, and has a small "Play again" link. It must run smoothly; test it.
4. Counts band under the hero: the Finance and recruiting counts side by side, the split of the 373, the candidate line, time to fill.
5. Clicks: clicking a group (a row label or section) filters the counts and highlights that group in the picture; clicking an empty hiring seat (or its queue) shows its candidates by stage (masked ids like C58••••); clicking a filled seat shows its holder (masked); a second click on the same thing clears. Nothing leads to a blank view. Escape clears.
6. Claude's read: a section "Ask Claude to read this page" using `window.claude.use("sample")` with two page tools (counts by group and stage; a few masked examples of seats with no one yet and seats with an offer out). Hidden when the capability is unavailable. Prompt asks for at most 120 words, plain sentences: where empty seats cluster with nobody in the pipeline, where queues are much longer than elsewhere. Follow artifact 2's pattern (abort, rate limit, no retries).
7. Take-away: "How we count seats" .md as the main download (a button that downloads `how_we_count_seats.md`, with a preview in a small terminal-style box). Content: what a seat, a person, an open job and a candidate are; the Finance and recruiting counts with this file's numbers; the furthest-stage table; time to fill and its rule (ten-day periods, interpolated median); then a prompt for Claude Code that builds `seat_ledger.csv` from the visitor's files in their folder (one row per seat, its holder, status, furthest candidate stage, candidate counts per stage) and checks that rows add up. The seat ledger CSV itself is the smaller secondary link ("Download the seat ledger (CSV)"), built in the browser, every seat kept.
8. Twin card, "The same idea at enterprise scale": the snapshot `img/seats_dashboard.webp` (1400x850) linking to `https://public.tableau.com/app/profile/thialp/viz/SeatstoFillArcadiaSystems/Dashboard`, a button "Open it on Tableau Public", and two or three sentences: Seats to Fill follows Arcadia's seats through the year ahead with 100 simulated futures. It starts from the same 902 jobs waiting today and the same 43-day median wait, and expects about 6,891 seats filled of 7,672 to fill, with 781 still empty on Jun 30, 2027. (The forward year is quoted; the page runs no forecast.)
9. "Why I built this": short, first person, two short paragraphs. Seats versus people is an argument every workforce planner has had; Finance and recruiting both count right, from the same files, and get different numbers; he built a page that counts both at once and shows the queue for each empty seat. Humble, never selling. No illustration needed (one may be proposed only if polished). Then the GitHub link "The code and the sample files are on GitHub" to the seats folder.
10. Footer: "The sample files are synthetic. Arcadia Systems is a fictional company." Small print once somewhere low: "HR systems call a seat a position or PID."

## Visual rules

- Calm: one dominant color, one support, one accent. Text in a deep tone of the background's own hue, never pure black. Light and dark modes both (prefers-color-scheme plus `data-theme`), tested.
- Pick your own palette (each prototype should look distinct from the others and from artifact 2's periwinkle). Forbidden: blue with orange, red with green, navy with teal, any BI color-code look.
- No legends: if a mark needs explaining, redesign it or label it in place.
- Fonts: a serif display face for headings plus a clean sans for text, loaded from Google Fonts (artifact 2 uses Young Serif and Figtree; you may pick another pair).
- Generous air: wide margins, short sections, little text.
- American English. Sentence-case headings.

## Writing rules for every visible word

Use "is" and "has"; plain verbs. No sentence ending in an -ing clause. No "not X but Y" or "Y rather than X". No reflexive groups of three. No hype words (delve, tapestry, testament, pivotal, vibrant, crucial, foster, leverage, enhance, showcase, underscore, multifaceted, robust, landscape). Straight quotes. No emoji. No bold in prose. Neutral labels (never "error", "wrong", "bad"). "Seat" and "person" everywhere; "requisition" never appears (say "open job"); "headcount" at most once or twice. Never "butts in seats".

## Visitor files

Columns detected by name (case, spaces and punctuation ignored, common synonyms: position_id/pid/position → seat_id; worker_id/employee_id/emp_id → person_id; requisition approved date → approved_date; function/department/team → group; stage/status for candidates). Status words: Filled, Open, Frozen, Approved, On hold (map anything else with a short dropdown or treat as waiting). Stages: Applied, Screen, Interview, Offer, plus out stages (Rejected, Withdrawn, Declined, Hired) that are not drawn; unknown stage names get a small mapping control. Only the seats file is required; each optional file unlocks its part and the page says plainly what each missing file would add. With both seats and people, a person whose seat is missing from seats.csv shows as "Not on a seat" and two people on one seat as "Sharing a seat" (the sample has none; that is expected).

## Done means

- `python seats/prototypes/build.py <folder>` builds, and the page served from that folder (python -m http.server) loads the sample with no console errors.
- The page shows 902, 1,275, 252, 121, 3,090, 185, 97, 43 days and 92.1% from the engine.
- Screenshots with Playwright (Chromium is installed; see `two_lists/test/test_page_play.py` for the serve-and-shoot pattern) at 1440x900, 1280x800 and 390x844, light and dark, before and after clicks, into `<folder>/shots/` (git-ignored). Look at them and fix what reads poorly. Measure the animation frame time on the 390 width (aim under 16 ms per frame after load).
- A short `<folder>/NOTES.md`: the idea in two sentences, what is distinctive, anything you weren't sure about.
- Don't commit; the lead commits.
