# Round 2: prototype A2 ("stage")

Thiago picked prototype A (auditorium) as the base on Dec 15, 2026, and wants more prototype rounds before any build plan. This file is his round-2 notes turned into a brief. Everything in BRIEF.md still holds unless this file changes it.

Folder: `seats/prototypes/stage/`. Start from a copy of `auditorium/template.html` (and its `shoot.py`). Build with `python seats/prototypes/build.py stage`. Leave `auditorium/`, `seatmap/` and `houselights/` untouched.

## His notes, and what each means

1. Bigger picture, like C. The hall should be about as big as house lights' hall (C fills roughly 45 to 55% of the first screen at 1440x900 and 1280x800). The auditorium fan was wide and short (about 30%); give it height: a narrower fan angle, a deeper hall, or a horseshoe, as long as it still reads as curved rows around a stage seen from above. Seats can then grow toward 2 to 3 px on desktop. The four file boxes sit in a 2x2 grid of equal boxes, like prototype B (`seatmap/template.html`).

2. Say up front what each file is and what the page does with it. Artifact 2 opens by saying it compares two files by an id and finds the differences; this page needs the same clarity for four files, right under the lede and before the boxes, short:
   - What the page does, one or two sentences: it puts your lists together by position ID and fills a hall with them, so you see how many seats are filled, how many are empty, and who is in line for each empty one.
   - Seats: your positions, one row per seat the budget pays for (position ID, the person in it or blank if empty, status such as open or frozen, optional approval date, group, level). Required.
   - People: your current employees, one row per person, with the position they sit in. Optional; checks that every person has a seat and every seat one person.
   - Candidates: one row per application to an open position, with its stage (applied, screen, interview, offer). Optional; lines people up beside the empty seats.
   - Fills: one row per job approved in the last year, with the approval date and the fill date (blank if still open). Optional; gives time to fill.
   Each box shows its own one-line "what to bring" and the required columns in small type. Keep the words plain and few; "position" may appear next to "seat" here, since this is where a curious visitor learns what to bring.

3. A Run button, then an intake read. The sample still opens mid-use (already run). When a visitor drops their own files, nothing redraws until they press the button (label it plainly, for example "Fill the hall"). After a run, a short intake paragraph reads the numbers back in plain sentences, counts only, no advice or judgement. Example on the sample: "Your files have 31,280 seats and 30,005 people in them, so 1,275 seats are empty. 902 of them are open jobs, 252 are frozen and 121 are waiting for approval. 3,090 candidates are in line for the open jobs: 185 seats have an offer out and 97 have no one yet. Half the jobs approved in the last year were filled within 43 days." Sentences adapt to which files are present.

4. Colors match between the boxes and the picture. Each file has one color, used on its box (border, small swatch or file name) and on its marks in the hall and in the counts: Seats on the empty seats (the lamps of the open jobs belong to the seats file), People on the filled seats, Candidates on the candidate marks, Fills on the time-to-fill chart. A visitor should see which file drew which mark without a legend.

5. The payoff: "Take the count rules with you". The main download is `how_we_count_seats.md` for Claude Code. Its prompt has Claude Code read the four files in the visitor's folder and produce two things: `seat_ledger.csv` (one row per seat: holder, status, zone or level, furthest candidate stage, candidate counts by stage) and `seats_one_pager.pdf` (one page: the hall picture by zone and group, and the time-to-fill chart, plus the counts). Give it enough detail that the PDF looks like the page: colors, the zones, the counts. The seat ledger CSV built in the browser stays as the smaller secondary link. Before the download, the page checks the files and shows a calm notice for anything required that is missing: no seats file; seats without a seat_id or person_id column; candidates without seat_id or stage; fills without approved_date or filled_date; candidates or people pointing to seats not in the seats file (counted, with a masked example). Neutral words ("Not found", "Missing column"), never "error".

6. Three zones by level, the most senior nearest the stage. Use the level column: L5 and up in the front zone, L3-L4 in the middle, L1-L2 at the back (the bands of dashboard #5's time to fill, L5-L6 and L7+ merged). On the sample: 10,326 / 13,339 / 7,615 seats. Separate the zones with cross aisles. Label the zones beside the stage, small, in place (for example "L5 and up", "L3 to L4", "L1 to L2" along the stage edge or at the aisle ends). Clicking a zone label filters the counts like a group does; groups and zones combine; a second click clears. When a visitor's seats file has no level column, the hall is one zone and a short line says a level column splits it by seniority. Map common level words to numbers where obvious (L3, 3, Level 3, Grade 3); anything else goes to the middle zone with a note. People fill from the back zone toward the stage.

7. "Why I built this" illustration: a separate agent is drafting three options. Leave a placeholder spot (an empty figure container of the right size, like artifact 2's climb drawing beside the text) so the chosen drawing drops in later.

8. Background and light colors from C. Take house lights' palette (`houselights/template.html`): the warm charcoal hall, amber lamps on the open jobs, cream candidates, warm stone paper page in light mode, deep warm charcoal in dark mode, and its fonts if they read better. The hall itself stays dark in both modes (house lights down); the page around it follows the mode. Pick the four file colors from this palette so they read on the dark hall and on the paper: for example Seats = amber, People = the filled-seat taupe, Candidates = cream, Fills = a fourth calm tone that works on paper (the chart sits on the page, not in the hall). No forbidden pairings (BRIEF.md).

## Keep

Everything else from prototype A and BRIEF.md: animation with travel (people fill back to front, candidates walk down the aisles and queue beside the seat, Offer touching it), the counts band with Finance and recruiting side by side and the 373 split, the time-to-fill card, Claude's read (hidden when unavailable), the twin card, "Why I built this", the door, the footer, the writing rules, the numbers from the engine (902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%).

Downloads use the existing pattern (`download()` tries `claude.use('downloads')` first, then a plain link); keep it.

The engine may gain a small `zoneOf(level)` helper if useful; if you add one, add its cases to `seats/test/engine.test.mjs` (zones 10,326 / 13,339 / 7,615 on the sample) and run `node --test "seats/test/*.test.mjs"` and `python seats/test_export_sample.py`.
