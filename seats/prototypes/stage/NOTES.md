# Stage (prototype A2)

Prototype A's auditorium, rebuilt to the eight notes in ROUND2.md. It is a dark concert hall seen from above, one dot per seat, sitting on house lights' stone page. Three zones by level run front to back, with the most senior nearest the stage, and each file's color is the color of the marks it draws.

## What changed from A

- **Bigger hall.** The hall takes 8fr of the hero instead of 7.6fr. The stage is a flat-fronted apron, not a half disc, so no space is lost below the seats. The layout solver tries several fan angles and depths and keeps the one with the largest seat pitch. Sizes: 775x677 px at 1440x900 (40% of the screen, 75% of its height), 713x607 at 1280x800 (42%), 343x536 on a 390 phone. Seat pitch is 1.94 / 1.72 / 1.02 px (A had 1.7 / 1.5 / 1.2).
- **Zones.** The seats file's level column sets three bands: L5 and up at the front (10,326), L3 to L4 (13,339), L1 to L2 at the back (7,615). Curved cross aisles separate them. Each band divides its angle by its own group counts, so the radial aisles may step a little at a cross aisle, as in a real hall. On the sample the level mix is nearly the same in every group, so the steps hardly show. People fill from the back band toward the stage.
- **Zone labels** sit outside the right wall, beside their band. On a phone they turn to run along the wall, which needs only about 12 px of width. Clicking a zone label filters the counts, the caption and the time-to-fill card (by the fills file's level). Groups and zones combine, a second click clears, and Escape clears the seat first, then both picks.
- **No level column:** the hall has one zone. The caption and the intake both say that a level column splits it by seniority. Level words are read by `SeatsEngine.zoneOf` (new; tested): L3, 3, Level 3, Grade 3, G3 and Band 3 all read as 3. A level with no number goes to the middle zone, and a notice gives the count and one example.
- **Plain framing.** One paragraph under the privacy line says what the page does. Each of the four equal 2x2 boxes (B's grid) has a chip, the file name, "required" or "optional", one line on what to bring, and the needed columns in small monospace.
- **Run button.** "Fill the hall" works like artifact 2's Compare button. The sample opens already run. A dropped file waits, and its box border darkens, until the visitor presses the button. While a file is waiting, both downloads are disabled with a one-line reason. After each run, the intake paragraph under the button reads the counts back and adapts to the files present. On the sample it is word for word the owner's example, plus one sentence on the zones.
- **Notices** (calm list under the button and again above the download): "Not found" for a missing seats file; "Missing column" for seat_id or person_id in seats, person_id or seat_id in people, seat_id or stage in candidates, approved_date or filled_date in fills; "Not found in the seats file" for candidates or people on unknown seats, counted, with a masked example; "Level not read". A file missing a needed column is left out until it has one, and the card says why.
- **Palette** from C: stone paper and deep warm charcoal; the hall stays dark in both modes (with a faint edge in dark mode). Fonts are C's (Instrument Serif and Instrument Sans).
- **Take-away** retitled "Take the count rules with you". It lists the two things Claude Code builds. The .md prompt now asks for `seat_ledger.csv` (with level and zone columns) and `seats_one_pager.pdf`, with a spec for the PDF: the hall by zone and group, the counts, a zone x group table, the furthest-stage line, the sage curve, and hex colors for every mark. It also adds a "Seats by zone" table and a colors table. The browser CSV keeps all 31,280 rows and gains level and zone.
- **Why I built this** has the usher (why_drawings/option_1.svg) inlined in a 470 px figure, like artifact 2's climb. `--lamp` maps to the Seats amber and `--scene` to `--support`, so the drawing follows light and dark.

## File colors

| File | Color on the hall | Where it shows |
|---|---|---|
| Seats | amber #F4B860 (deep amber #A86A12 as page ink) | every empty seat: a glowing lamp on hiring now, a dim dot on frozen, a dim ring on waiting; the amber rules over the Finance and recruiting counts; "No one yet" in the ladder |
| People | taupe #8E7F6F | the filled seats |
| Candidates | cream #FFF2DA, alpha by stage (Applied 50%, Offer 100%) | the queues; the "Who is in line" card is a dark card like the hall, so cream reads there too |
| Fills | sage #6F7D5E (dark mode #A3B18C) | the time-to-fill curve and its median on the page |

Each box's chip is a tiny drawing of its own mark: a lamp among empty slots, a block of taupe seats, a lamp with three cream dots, a sage curve on paper. That is how a visitor matches file to mark without a legend.

## Measured (Playwright, Chromium; fonts blocked, so the shots show fallbacks)

- Every view loads with no console errors and shows 902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1% and the zones 10,326 / 13,339 / 7,615.
- Frame time: 1.3 to 1.7 ms mean and 3.3 to 3.9 ms p95 on the 390 px page; at most 2.2 ms mean and 6 ms p95 on desktop. The worst single frame in any view was 8.9 ms.
- Group, zone and both together: Technology 11,960 / 463 empty; L5 and up 10,326 / 401; Technology and L5 and up 3,982 / 153 (Finance 153, recruiting 116, 27 frozen + 10 waiting).
- Visitor files in `test_files/`: renamed columns (Position ID, Worker ID, Position Status, Req Approved Date, Function, Job Level), with levels written as 1, Grade 2, L3, Level 4, 5 and Senior; a seats file with no level; candidates with 2 on unknown seats; fills with no filled_date. Nothing redraws before the button (runs stays at 1). The notices read as expected, the intake adapts, and both downloads work: the .md asks for both outputs and the CSV has 600 rows.
- `node --test "seats/test/*.test.mjs"` and `python seats/test_export_sample.py` pass with the engine change.

## Not sure about

- **Engine change.** `zoneOf`, `levelNumber` and `ZONES` were added to `seats/engine.js` (shared by every prototype; nothing existing changed), and their cases were added to `seats/test/engine.test.mjs`.
- **Hall share.** By area the hall is 40 to 42% of the screen on desktop. It takes about three quarters of the height, but the left column still needs about 4fr for the 2x2 boxes. At 1280x800 the boxes start just above the fold.
- **Phone pitch.** 1.02 px, a little under A's 1.2: the cross aisles and the wall labels cost some width. The hall is width-bound; more height did not help.
- **Group labels on desktop.** They step diagonally up the left for the five small groups. This is readable, but busier than C's labels along the front edge.
- **Stage.** Settled in the detail check below: a low platform with a gently curved front.
- **Fills label.** Settled: "the last year" everywhere (see the detail check).
- **The drawing.** Settled: build.py inlines why_drawings/option_1.svg at `<!--@WHY_FIGURE@-->`.
- `shoot.py` here runs every check above. `python seats/prototypes/stage/shoot.py [wide|desk|phone]` writes screenshots, the sample `.md` and the visitor `.md` files to `shots/`.

## Detail check (Dec 15, 2026)

A second agent applied the lead's four decisions, then clicked through every state at 1440x900, 1280x800 and 390x844 in light and dark (prefers-color-scheme and `data-theme` both ways). `shoot.py` now also walks a second click on a group and a zone, one seat of each kind (filled, hiring with candidates, hiring with no one yet, frozen, waiting) with a second click to close it, the hover card, `data-theme` switched both ways, and Play again caught mid-run.

### Lead decisions

1. **"The last year" everywhere.** The time-to-fill card and the .md said "last four quarters"; both now say "the last year", as the Fills box and the intake do.
2. **Stage.** The apron with straight sides is now a low platform with a gently curved front and a faint lit edge, the floor runs up to it (the paper-colored sliver between floor and stage is gone), and "Stage" is 13 px. The stage takes less of the hall radius (0.22 of it on desktop, 0.2 on a phone, was 0.27 / 0.24), and the solver also tries a slightly narrower fan (from 0.56 rad). Hall and seats both grew: 775x716 at 1440 (was 775x677; 43% of the screen), 713x644 at 1280 (was 713x607; 45%), 343x604 on the phone (was 343x536). Seat pitch 2.00 / 1.78 / 0.99 px (was 1.94 / 1.72 / 1.02). The phone gave 0.03 px of pitch to the 24 px label tap areas in item 12, and the phone hall may now be up to 1.75 times its width tall (was 1.6). A fan narrower than 0.56 rad gave more pitch but read as a wedge, so it is not offered.
3. **Box tags on one line.** The chip moved from the title line to the file-name line, beside the file it names, so the title line holds only the name and its tag, with no wrap allowed. The grid is two boxes a row whenever the controls column is at least 336 px (a container query), and one box a row below that (about 900 to 1100 px wide windows, where the column is too narrow for two boxes, and phones under 380 px). Measured: "Candidates optional" needs 139 px and every box has at least 140. Rows stay equal height (`grid-auto-rows:1fr`).
4. **Drawing marker.** template.html holds `<!--@WHY_FIGURE@-->`; build.py inlines `why_drawings/option_1.svg` there when a template has the marker (optional; the other three prototypes still build, and their index.html files were restored afterwards since this check does not change them). The usher renders, tinted, in light and dark.

### Findings and fixes

5. **Filled seats could not be opened.** A click picked any empty seat or candidate within 6 px before a filled seat, so on desktop most clicks on a filled seat opened a nearby lamp (the old test hook clicked a "filled" seat and got an open job). Now the empty seat wins only when it is at most 1.2 seat pitches farther than the nearest filled seat; on touch it still wins outright. All five kinds of seat now open their own card, and a second click closes it.
6. **Text under 13 px.** The box tags (12), column lists (11), zone labels (12.5), the phone ladder labels (12) and the curve's axis text (12 units in a 440 viewBox, about 8 px on a phone) are now 13 px on screen; the curve sizes its text from its drawn width and redraws on resize. A DOM audit finds no visible text under 13 px.
7. **Ladder on the phone.** "Interview" and "Offer" ran together and "No one yet" broke with a wide gap. The phone ladder is three columns over two rows, labels are block with tight leading.
8. **File names cut off.** With the chip beside it the name was ellipsized ("seats_2026-06-30..."). Names now break only after an underscore (seats_ / 2026-06-30.csv), each piece kept whole; a very long piece ends in an ellipsis inside the box.
9. **Chips vanished in dark mode.** The chip's hall-colored plate matched the dark box. It now has the hall's faint edge, and a box with no file dims its chip.
10. **Intake read the sample while new files waited.** After a drop, the paragraph under the button still read back the sample's 31,280 seats. It now hides until Fill the hall runs.
11. **"0 have no one yet."** When every open job has a candidate the intake says "every open job has someone in line."
12. **Tap targets.** Play again was 32 px tall (now 44). The seat ledger link was a 16 px line (now a 44 px row). Group and zone labels were 18 px tall; they are now 26 px on desktop and 24 px on a phone (the WCAG minimum), the most the stacked label columns allow without the labels' hit areas overlapping.
13. **.md prompt.** It told Claude Code to put zone names "at the left end" of each band; the page puts them outside the right wall, so the prompt now says so, and it describes the low stage with a curved front. "Keep every seat, including seats with no group or level." ended in an -ing clause; it is now "Keep every seat; a seat with no group or level stays in."

### Checked and clean

- No console errors in any view; no horizontal scroll (scrollWidth equals the viewport at 1440, 1280 and 390).
- Numbers from the engine on every view: 902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, zones 10,326 / 13,339 / 7,615. Technology with L5 and up: 3,982 seats, 153 empty, 116 open jobs, 27 frozen and 10 waiting. The .md zone table adds up (empty 401 + 561 + 313 = 1,275; hiring now 289 + 397 + 216 = 902). The browser CSV keeps all 31,280 rows; the visitor CSV has 600.
- Text contrast is 4.5:1 or better for every visible text node, on paper and on the dark hall card, in both modes.
- Word scan: no hype words, no "error", "wrong" or "requisition", no curly quotes or dashes, headcount once, no "not X but Y". Headings are sentence case.
- File colors: the amber lamp chip, the taupe seat block, the cream queue and the sage curve each match their marks in the hall and on the time-to-fill card.
- Frame time on the 390 px page: 1.6 to 2.1 ms mean, 3.6 to 5.2 ms p95, worst frame 6 to 12 ms over several runs (one 22 ms outlier in one run, not repeated in the reruns). Desktop up to 2.5 ms mean, 5.5 ms p95.
- `node --test "seats/test/*.test.mjs"` and `python seats/test_export_sample.py` pass.

### Left as is

- **"landscape"** appears once in the .md ("US Letter landscape"); it names the page orientation, not the hype word.
- **Canvas seats have no keyboard path.** Groups, zones, Play again, the boxes and every link take focus with a visible outline; single seats are reached by pointer only, as in artifact 2's picture.
- **"Sample files" link** is an inline link inside a sentence (16 px tall), which tap-target guidance exempts.
- **Drawing labels** (VBA, py, SQL, AI, fx) are part of the usher SVG and render at 9 to 13 px; they belong to the drawing, which another agent owns.

