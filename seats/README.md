# How many seats can you fill?

A small web page that counts seats and people from the same files. Finance counts empty seats and recruiting counts open jobs, and the two numbers differ. The page puts four lists together on `seat_id` and draws a stadium seat map, one dot per seat, so both counts and the gap between them are in one picture. Candidates queue beside each open job. The page writes one `how_we_count_seats.md` to hand to Claude Code. It opens on a sample from Arcadia Systems, the fictional company in this repository, and it accepts your own files.

**[Open the page on Claude](https://claude.ai/artifact/32wx9vgtTo9z54nEbhDVQb)**, on [Thiago Alpoin's Claude profile](https://claude.ai/u/thiagoalpoin).

## In plain language

What the page does. The map is a stadium seen from above, with the stage at the top. Leaders sit on the floor nearest the stage, leads and managers in the lower ring and associates, professionals and seniors in the upper ring. Each group has its own slice of sections. People fill the seats first. The empty seats keep an amber lamp on, and candidates walk in from the tunnels and queue beside the open jobs. Four numbers come after the map: all seats, empty seats, open jobs and candidates in line. A click on a group, a level or a seat narrows the counts to that pick.

The four files. All four join on `seat_id`.

- Seats (required) has one row per seat the budget pays for, filled or empty: `seat_id`, `person_id`, `status`, `group` and `level`.
- People (optional) has one row per employee, with the seat they sit in: `seat_id` and `person_id`.
- Candidates (optional) has one row per application to an open job, with its stage (applied, screen, interview or offer): `seat_id`, `candidate_id` and `stage`.
- Fills (optional) has one row per job approved in the last year, with its approval and fill dates: `approved_date` and `filled_date`, and `seat_id` for picks by group.

The page reads columns by name, ignoring case, spaces and punctuation, and it knows common alternative names (`Position ID` reads as `seat_id`, `Worker ID` as `person_id`). It reads comma, semicolon and tab files, and dates as YYYY-MM-DD or as Excel writes them (6/30/2026). A file that lacks a column it needs is left out, and a short notice says which column is missing. A seat id that appears twice keeps its first row, with a notice. Your files wait until you press "Refresh the hall with my files".

What stays private. Your files are read and counted in your browser. The page has no upload and no server, and nothing is stored. The only way out is the optional "Ask Claude to read this page" button. It sends counts by group, level and stage and a few seats with masked ids (their group, department, level and the month they emptied), never a full row, and it is hidden where Claude is not available to the page.

What the md does in Claude Code. Copy `how_we_count_seats.md` from the page (or download it where downloads work) and save it in the folder with your four files. Open Claude Code there and paste the prompt at the end of the file. It asks Claude Code to read the four files with the page's rules and build `seat_ledger.csv` (one row per seat, with its holder, status, zone and queue) and `seats_one_pager.pdf` (the hall by zone and group, the counts and the time to fill on one page). The md holds this page's numbers and, for your own files, the columns the page matched and the choices you made in its dropdowns, so Claude Code reads the files the same way and can check its counts against the page's. Where downloads work, the page also offers the seat ledger as a CSV straight from the browser.

What is not real. Arcadia Systems is fictional, and all the data is synthetic.

## Technical

### The sample

`export_sample.py` reads the committed raw and mart CSVs (no warehouse build needed) and writes the four sample files for Jun 30, 2026, the report date of [dashboard #5](https://public.tableau.com/app/profile/thialp/viz/SeatstoFillArcadiaSystems/Dashboard).

- The scope is dashboard #5's: employee seats only, with executive officers (department D-901) excluded.
- Everything is cut as of Jun 30, 2026. A candidate's stage is the last stage dated on or before that day. The export never reads `final_status`, because it records what happened later. An approval, fill or cancellation dated after the cut is blank.
- `seats_2026-06-30.csv` has 31,280 seats, `people_2026-06-30.csv` has 30,005 people, `candidates_2026-06-30.csv` has the applicants on seats hiring now, and `fills_2026-06-30.csv` has 6,182 jobs approved from Jul 1, 2025 to Jun 30, 2026 and not filled the day they were approved.

### Counting rules

`engine.js` holds the counts and `intake.js` reads the visitor's columns and writes the read-back under the button. Both run in the browser and in Node.

| Count | Rule |
| --- | --- |
| Filled | The seat has a `person_id`, or its status is Filled; when the seats file has no person column, the people file puts someone on it |
| Hiring now | Empty, with an `approved_date` or a status of Approved |
| Frozen | Empty, with a status of Frozen or On hold |
| Waiting for approval | Empty, and neither hiring now nor frozen |
| Empty seats | Hiring now + frozen + waiting for approval (what Finance sees) |
| Open jobs | Hiring now (what recruiting sees) |
| Candidates in line | Applications at Applied, Screen, Interview or Offer on a seat hiring now; Accepted counts as Offer; rejected, withdrawn, declined and hired are left out |
| Furthest stage | Each seat hiring now counts once, under its candidate who is furthest along, or under "No one yet" |
| Time to fill | Dashboard #5's method: ten-day periods; a filled job counts through the period it was filled, an open or canceled one through its last fully observed period; at most 21 periods; the median is interpolated between the ten-day boundaries around 50% |

Status words and stage names the page does not know get a short dropdown, so the visitor decides how each one reads.

### The page and dashboard #5

| Number | Page | Dashboard #5 | How it ties |
| --- | ---: | ---: | --- |
| Jobs waiting (hiring now) | 902 | 902 | Computed from the seats file; `test_export_sample.py` and `engine.test.mjs` |
| Median time to fill | 43 days | 43 days | Computed from the fills file with the same method |
| Filled within 90 days | 92.1% | 92.1% | Computed from the fills file |
| Median by level band, L1-L2 / L3-L4 / L5-L6 / L7+ | 35 / 44 / 57 / 88 days | 35 / 44 / 57 / 88 days | Reproduced by `byBand` in the engine tests; the page itself shows time to fill by its own three zones |
| Seats filled in the year ahead | 6,891 of 7,672 | 6,891 of 7,672 | Quoted in "Why I built this", not computed by the page |
| Still empty on Jun 30, 2027 | 781 | 781 | Quoted, not computed |

### The three zones

| Zone | Levels | Seats on the sample |
| --- | --- | ---: |
| Leaders | L6 and up | 4,527 |
| Leads and managers | L4 to L5 | 12,202 |
| Associates, professionals and seniors | L1 to L3 | 14,551 |

The zones are the page's own cut by seniority, so they differ from dashboard #5's four level bands. A level reads as its number (L3, 3, Level 3, Grade 3, G3, Band 3) or as a level word (Associate, Senior, Manager, Director and so on; the longest phrase wins). A level the page cannot read goes to leads and managers, and a notice gives the count.

### Tests

Run from the repository root:

| Command | What it guards |
| --- | --- |
| `python seats/export_sample.py` | Writes the four sample CSVs |
| `python seats/test_export_sample.py` | The export: it writes the four files again, then checks their shapes and dashboard #5's numbers from the four CSVs alone (902, 1,275, 3,090, 43 days, 92.1% and the level bands) |
| `node --test "seats/test/*.test.mjs"` | `engine.test.mjs`: the counts, time to fill, the level bands and the zones on the sample, and the CSV reader (semicolons, tabs, a byte order mark, CRLF, quoted commas, empty files, 200,000 rows). `intake.test.mjs`: Excel dates, repeated seat ids, a person on two seats, a status of Filled with no person column, the read-back without zero clauses. `page.test.mjs`: the built page equals its sources, the search text and thumbnail, the links, the writing rules and the intake read-back on the sample and on the visitor fixtures |
| `python seats/build_artifact.py --check` | `artifact/index.html` is the current build |
| `python seats/test/test_page_play.py` | Interaction checks in a real browser (Playwright, Chromium) at 1440, 1280 and 390 px, light and dark: the numbers, picks, seat cards, Play again, reduced motion, the visitor flow with `test/fixtures/` and both downloads. Run locally; CI has no browsers installed |

The quoted glob is needed: the directory form of `node --test` fails on Node 22. CI (`.github/workflows/pipeline.yml`) runs the export tests, a drift check that the committed CSVs equal the fresh export, the Node tests and the page drift check.

### Rebuild

```
python seats/export_sample.py                       # writes the four sample CSVs
python seats/build_artifact.py                      # inlines engine.js, intake.js and the usher into artifact/index.html; copies the CSVs
node --test "seats/test/*.test.mjs"
python seats/test/test_page_play.py                 # local only
python seats/test/test_page_play.py thumb FONTS     # redraws artifact/thumb.png; FONTS is a folder with the Instrument fonts
```

Edit `artifact/template.html`, `engine.js` or `intake.js`, never `artifact/index.html`, which is generated.

### Publishing files

The page is published from files. Run `python seats/build_artifact.py` first: it copies the four CSVs beside `index.html` (the copies are git-ignored). These are the files the page needs, beside each other:

- `artifact/index.html`
- `artifact/seats_2026-06-30.csv`, `artifact/people_2026-06-30.csv`, `artifact/candidates_2026-06-30.csv` and `artifact/fills_2026-06-30.csv` (copied by the build)
- `artifact/img/seats_dashboard.webp`
- `artifact/thumb.png` (1200 x 630), the listing thumbnail linked from the page head

The Copy button works for every visitor. The page asks for the `downloads` capability to save the md and the ledger; in the Claude viewer the two download controls show only when that capability is available (visitors on a shared link don't get it), and outside the viewer they use a plain link. It asks for the `sample` capability so Claude can read the counts; without it the button is hidden.

I built the page with Claude Code. The numbers tie to the warehouse through the tests above.
