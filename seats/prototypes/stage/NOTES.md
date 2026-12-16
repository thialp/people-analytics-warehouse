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


## Round 3 (Dec 15, 2026)

The owner's five notes on the published A2, as the lead read them.

### What changed

1. **Calmer first screen and a bigger hall.** The hero holds only the title, the lede, the privacy line and "what this page does" on the left (3.3fr). The hall takes the rest (8.7fr) and the full height. The four file boxes moved to a new band under the hero, "Bring your own files": one row of four equal boxes from about 1100 px wide, two a row on tablets, one under another on a phone (container queries). Each box keeps its chip, its what-to-bring line and its columns. Under the row sit Fill the hall, the sample line and the notices on the left, and the intake paragraph on the right.

   | Width | Hall | Share of screen | Seat pitch |
   |---|---|---|---|
   | 1440x900 | 864x731 px | 49% | 2.20 px (was 775x716, 43%, 2.00) |
   | 1280x800 | 793x642 px | 50% | 1.94 px (was 713x644, 45%, 1.78) |
   | 390 phone | 343x538 px | | 0.89 px (was 343x604, 0.99) |

2. **Room around the stage.** The stage is narrower than the first row (80% of the fan's angle) and keeps its shallow curved front and lit edge. The floor now runs around its sides and a little below it, with a flat cut 16 px under the stage, so the floor never tapers into a wedge. There is a clear 30 px gap between the stage front and the first row. That gap carries the front zone's name.
3. **Zone names in words.** The zones are Managers and leaders (L5 and up, nearest the stage), Senior and lead (L3 to L4) and Associates and professionals (L1 to L2, at the back). Each name is written on the dark floor, following the curve of the aisle in front of its band. Managers and leaders sits in the gap right at the stage's front edge. The other two names sit in the cross aisles, which are now 24 px wide at the hall's center line. An invisible button over each name takes the click and shows the focus ring. Pressed, a name turns cream with an amber rule under it; on hover it brightens. The L range is in the button's title, the seat card ("Managers and leaders (L5 and up)"), the counts heading, the caption and the intake. The caption always opens with "The closer to the stage, the more senior." The engine has the new names (`ZONES`, plus `ZONE_LEVELS` for the ranges). `levelNumber` now also reads level words, longest phrase first: Associate 1, Professional 2, Senior 3, Lead 4, Staff or Manager 5, Principal or Senior Manager 6, Director or Head 7, Senior Director 8, Vice President or VP 9, Senior Vice President or SVP 10, Executive Vice President, EVP or Chief 11. Seats-file columns named level_name, level_code, job_title or title also count as the level column. The intake, the notices, the .md (words, the zone table with a Levels column, the ledger's zone column, the PDF spec) and the browser CSV all use the names.
4. **One grid.** Every section shares the `.wrap` edges and one gutter (`--cg`, 20 to 36 px). The take-away became 1fr 1fr like the cards and the lower band, so the terminal box's left edge lines up with the time-to-fill card and the twin card. The counts' left-aligned text starts on the same edge.
5. **Three headline numbers.** The counts band shows three equal columns at the same scale: 1,275 empty seats ("What Finance sees"), 902 open jobs ("What recruiting sees") and 3,090 candidates in line ("For the open jobs"). Each has a 3 px rule in its file's color (amber, amber, cream-tan on paper, cream in dark mode) and the matching chip from the file boxes. Under them sit the 373 split line and "By stage: Applied 1,249, Screen 948, Interview 708, Offer 185." The Who is in line card now holds the furthest-stage sentence and the ladder. Without a candidates file the third column reads 0 and says what to add.
6. **Phone width bound.** The phone hall had no width limit of its own (the round-2 wall labels had limited it by accident). It now checks its own width.

### Checked

- Playwright at 1440x900, 1280x800 and 390x844, light and dark: no console errors, no horizontal scroll, every engine number present (902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, zones 10,326 / 13,339 / 7,615). The group, zone, both-together, five seat kinds, Escape, hover, data-theme and Play again checks all pass. Technology with Managers and leaders gives 3,982 seats and 153 empty. The stage is redrawn above the pick veil, so it never dims.
- Visitor files: `seats_renamed.csv` now gives its level as a "Level Name" column, mixing words and numbers (Associate, 2, Senior, Level 4, Staff / Manager, Grade 6, Director, L8, Vice President, SVP). Twelve rows say "TBD". Zones come out 212 / 256 / 132, as from the numbers, and the twelve TBD rows give a "Level not read" notice. The no-level hall has no names, keeps the calm front gap, and its caption says a level column splits it by seniority. Nothing redraws before Fill the hall. Both downloads work, and the .md asks for seat_ledger.csv and seats_one_pager.pdf.
- Frame time on the 390 px page: 2.1 to 2.5 ms mean, 3.9 to 5.2 ms p95, worst frame 8.6 to 11.6 ms. Desktop: up to 2.7 ms mean, 6 ms p95.
- `node --test "seats/test/*.test.mjs"` (with the new level-word cases) and `python seats/test_export_sample.py` pass.

### Not sure about

- **Phone pitch** fell to 0.89 px. The front name needs about 160 px of arc in the gap before the first row, so on a phone the stage takes a bigger share of the hall radius. A shorter front name on phones, or the name on two lines, would win back about 0.1 px.
- **Cross aisles** carrying names are wide dark bands. They read as clear tiers, but are heavier than the radial aisles.
- **The phone group-name stack** (rails from round 2) still takes about 200 px above the hall.
- **Level words** such as "Senior" now read as L3. A visitor whose "Senior" means something else gets no notice, because the word reads.

## Detail check, round 3 (Dec 15, 2026)

Clicked through every state at 1440x900, 1280x800 and 390x844, light and dark (prefers-color-scheme and `data-theme` both ways): load, mid-run, done, Play again, every group and zone, both together, a second click to clear, Escape, all five seat kinds with a second click, hover, the visitor flow with `test_files/`, both downloads (the .md read in full) and the ledger CSV.

### The lead's four points

1. **Who is in line was half empty.** The dark card now ends with a small table, one row per group: open jobs, candidates in line per open job and seats with no one yet (amber when above 0). The rows add to 902 open jobs and 97 with no one yet. The time-to-fill card gained a matching table, one row per level: half filled within (57 / 44 / 35 days on the sample) and filled within 90 days (81.7% / 94.0% / 97.4%), plus one line on what it counts ("Counted from 6,182 jobs approved in the last year, 902 of them still open or cancelled."). The two cards are the same height (492 px at 1440 and 1280), and their content ends within 35 px of each other. Both tables follow the picks: the group table counts inside the picked level and marks the picked group (the others dim); the level table counts inside the picked group and marks the picked level.
2. **People check moved.** "Each of the 30,005 people in the people file sits on one seat." (or the Not on a seat / Sharing a seat counts, or "Add a people file...") now sits in the counts band, under the 373 split and the stage line. The time-to-fill card is only about time to fill.
3. **Phone hall labels.** Group names and zone names read and do not collide. One fix: the round-2 change to the leader rule drew a stray diagonal line from "Technology" to the back wall on the phone; it is gone.
4. **Top-left labels.** Legal & Compliance sat on the hall's back corner, and People and Finance had 4 px leader stubs. On desktop, a side label now steps outward until every point of its box is 5 px clear of the floor, and every side label gets a thin leader line from its section's back wall to the label's edge, so the left and right stacks read the same. This takes width from the hall: seat pitch is 2.07 px at 1440 (was 2.20) and 1.83 at 1280 (was 1.94).

### Other findings and fixes

5. **Filled seats opened a lamp again.** With the 2.2 px pitch, a click on a filled seat opened the nearest lamp: an empty seat won if it was within 1.2 seat pitches of the filled one. The mouse rule is now half a pitch (touch still prefers empty seats). The test hook now checks the rounded spot and its eight half-pixel neighbors. On the phone, shoot.py taps (a touch context) instead of clicking with a mouse. All five seat kinds open their own card in every view, and a second tap or click closes it.
6. **Caption below the fold at 1440.** After item 4 the hall grew to 760 px and pushed "31,280 seats, 1,275 empty." under the first screen. The desktop hall height now leaves room for both caption lines (the caption ends at 899 px of 900).
7. **Candidates queued off the floor.** A queue that ran up its aisle past the back wall spilled outside the hall (visible on the 600-seat visitor files, where seats are big). Queues now turn toward the stage at the back wall. A queue never runs along the hall's outer walls: the first and last sections queue toward their inner aisle.
8. **.md level words.** The list left out Junior/Entry (1), Head (7), VP and SVP, and Executive Vice President, EVP or Chief (11), which the engine reads. It now lists them all and says the longest phrase wins. The time-to-fill section gains the by-level table, and the PDF spec asks for both new tables. Long prompt lines are rewrapped.

### Checked and clean

- No console errors; no horizontal scroll at 1440, 1280 or 390. Every engine number shows: 902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, zones 10,326 / 13,339 / 7,615. Technology with Managers and leaders: 3,982 seats, 153 empty.
- No visible text under 13 px. Text contrast passes on paper, on the dark cards and in the hall. The only flagged items are the three invisible zone buttons over the canvas: their names are drawn on the canvas, so the audit's reading of the buttons' own text color does not apply.
- Word scan: no hype words, "error", "wrong" or "requisition"; straight quotes; headcount once. "landscape" is the PDF page orientation.
- Visitor flow: nothing redraws before Fill the hall; the intake waits with the hall; notices read as before ("Level not read" for the twelve TBD rows); zones 212 / 256 / 132; CSV 600 rows; the .md asks for both outputs.
- Frame time on the 390 px page: 2.3 to 2.7 ms mean, 4.9 to 5.3 ms p95, worst frame 9 to 10.5 ms. Desktop up to 2.7 ms mean, 6.6 ms p95 (one 21.5 ms frame in one 1440 run).
- `node --test "seats/test/*.test.mjs"` and `python seats/test_export_sample.py` pass.

### Left for the owner

- **Phone pitch** is still 0.89 px (the builder's note stands: the front zone name needs the arc in front of the first row).
- **Phone group-name stack** still takes about 200 px above the hall.
- **Hall width versus labels on desktop.** Clean leaders cost about 0.12 px of pitch at 1440. Shorter group names, or labels inside the back rows, would win it back.
- **Canvas seats** have no keyboard path; groups, zones, boxes and links do.

## Round 4 (Dec 16, 2026)

The owner asked for a new level cut and for the hall to become a venue seat map, the kind a ticket site shows, with no brand or copied artwork.

### What changed

1. **New level cut.**
   - The zones are now Leaders (L6 and up, Principal / Senior Manager and above, 4,527 seats), Leads and managers (L4 to L5, 12,202) and Associates, professionals and seniors (L1 to L3, 14,551).
   - In `seats/engine.js`, `ZONES`, `ZONE_LEVELS` and `zoneOf` changed: Principal and Senior Manager read as zone 0, and Staff / Manager, Manager and Lead as zone 1.
   - `seats/test/engine.test.mjs` checks 4,527 / 12,202 / 14,551 and the new word cases. Both test suites pass.
   - The intake, notices, seat card, caption, counts heading, by-level time-to-fill table, `.md` (words, zone table, ledger zone column, PDF spec), ledger CSV and Claude's tools all follow the new zones. A level the page cannot read goes to Leads and managers, in the lower bowl.
2. **The hall is a venue map (second pass, after the lead's review).**
   - **Building:** a U with straight sides and a round back. The stage spans the open end at the top (the full width inside the walls), with nothing beside it but the walls.
   - **Floor (Leaders):** a rectangle in front of the stage, a grid of similar, nearly square sections in three or four rows, filled column by column from the stage's left. Each group gets at least one section; a part-full section spreads its seats evenly over the block, so there are no slivers.
   - **Bowls:** the lower bowl (Leads and managers) is one ring of constant depth around the floor on three sides; the upper bowl (Associates, professionals and seniors) is a second ring outside it. Ring depths come from the seat counts at one pitch, so the upper ring is the deepest and outermost. The bowls' straight sides may run up to 110 px past the floor's front, beside an open pit under the stage; the solver uses this to make the venue taller and closer to square.
   - **Concourses:** one constant width (30 px on desktop, 25 on a phone) separates floor, lower and upper.
   - **Sections:** about 74 px of row length each (50 on a phone), at least 1.5 per group: rectangles on the sides, wedges on the curve, thin aisles between them, wider aisles at group boundaries. Each group gets a run whose section count follows its seats (at least one), in the same clockwise order in every zone, so a group reads as a wedge from the floor outward (Technology: the centre floor column, the back of the lower bowl, the back of the upper bowl). A small group's single section is kept at no less than 80% of a standard one.
   - **A layout bug fixed on the way:** each ring ended about one aisle per section short of the stage on the right side, which made the map lopsided. Both sides now end level.
3. **Labels.** "Stage" on the stage. "Floor · Leaders" sits in front of the floor; "Lower bowl · Leads and managers" in the back concourse and "Upper bowl · Associates, professionals and seniors" in the back walkway, each on one line on desktop. On a phone the lower one reads "Leads and managers" (the concourse is too narrow for the full line) and the upper one wraps in the walkway. On desktop, group names sit outside the building at the middle of each group's upper-bowl run, with a short leader; names longer than 12 characters wrap. On a phone they sit on the upper ring itself, horizontal, in light text with a dark halo, never turned sideways. The caption keeps "The closer to the stage, the more senior."
4. **Marks and motion.**
   - **Marks:** every seat is one dot inside its section. Filled seats are taupe; empty seats are amber, with lamps on the open jobs. Candidates are cream and queue along the seat's row toward the nearer aisle, Offer nearest the seat, then turn into the aisle.
   - **People:** they fill from the outer rows of the upper bowl, through the lower bowl, to the floor.
   - **Candidates:** floor candidates walk in from a side tunnel along the gap under the stage, then down their aisle. The others walk in from the tunnels, marked as faint dots in the outer wall at each upper-bowl aisle, along the aisle to their row, then along the row. Floor candidates come up from the back wall through a tunnel at their floor aisle.
5. **Clicks.**
   - Group names, zone names and seats work as before, and Escape and second clicks clear.
   - A click on a section's floor, between seats, picks its group and zone together; a second click clears both.
   - The veil dims every section outside the pick, and the stage stays lit.

### Sizes

| View | Hall | Share of screen | Seat pitch |
|---|---|---|---|
| 1440x900 | 903x673 px | 47% | 2.21 px |
| 1280x800 | 829x527 px | 43% | 1.58 px |
| 390 phone | 343x402 px | 42% | 0.93 px |

The map is width-bound on desktop (the side group names take about 230 px).

### Checked

- Playwright at 1440, 1280 and 390, light and dark: no console errors, no horizontal scroll, every engine number present (902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, 4,527 / 12,202 / 14,551).
- Clicks: group, zone, both (Technology on the floor: 1,737 seats, 62 empty), second clicks, Escape, the five seat kinds, hover, data-theme and Play again.
- Visitor files: zones 88 / 250 / 262, and nothing redraws before Fill the hall. The small 600-seat file fits no tidy plan, so it falls back to a looser one (larger seats); this crash is fixed. Both downloads work, and the .md's PDF spec describes the U, the floor grid and the constant concourses.
- Frame time on the 390 px page: 1.3 to 1.6 ms mean, worst frame 5.9 ms. Desktop: up to 2.5 ms mean, worst 11.2 ms.
- Both test suites pass.

### Not sure about

- **1280 is at 43%:** the side group names and the constant concourses bind the width. Names inside the upper ring on desktop too, as on the phone, would add about 0.3 px of pitch.
- **The pit under the stage:** the bowls' sides run past the floor's front, leaving an open area between the stage and the floor. It makes the venue taller but is about 100 px of dark floor on desktop.
- **Floor density:** floor sections are equal blocks, so a small group's section (Legal & Compliance, 107 leaders) is visibly sparser than Technology's.
- **Phone:** labels on the ring cover a few seats, and the upper-bowl sign takes three lines.

## Detail check, round 4 (Dec 16, 2026)

Checked at 1440x900, 1280x800 and 390x844, light and dark (prefers-color-scheme and `data-theme` both ways). I clicked through every state, ran the visitor flow with `test_files/`, read the full .md and checked the ledger CSV.

### Lead decisions

1. **No pit.**
   - The floor sits right under the stage, with one concourse gap that holds "Floor · Leaders".
   - Both bowls run up to the stage, so their straight sides end level with it.
   - The freed height went to the floor. It is now laid out as columns of seats: two to four columns, and each group's section is exactly as tall as its seats need. A group continues at the top of the next column only when both parts have at least three rows.
   - The floor may now be up to 2.5 times as tall as it is wide (was about square). The building got taller and narrower, and seat pitch went up:

   | View | Before | After |
   |---|---|---|
   | 1440 | 903x673, 2.21 px | 903x700, 2.42 px |
   | 1280 | 829x527, 1.58 px | 829x641, 2.10 px |

   - A plan where one floor column ends well short of the others is rejected, so the floor has no dark patch.
   - Floor candidates now enter by the stage and come down the concourse beside the floor. Before, they crossed the bowls from the outer wall.
2. **Phone labels.**
   - Group names no longer sit on the ring. They sit in two centered rows under the building, in the venue's clockwise order (Legal & Compliance, People, Finance, Product / Operations, Technology, Commercial, Marketing). Each is a 24 px-tall button, and a tap lights the group's wedge.
   - Every zone sign is at most two lines. Where the one-line form does not fit, the sign is "Upper bowl" in 14 px semibold over the zone name in 13 px.
   - The walkway behind the upper bowl is now sized so the sign clears the ring's corners and sits inside the building's round back.
   - The lower-bowl sign reads "Leads and managers" wherever the back concourse is too short for "Lower bowl · Leads and managers": on the phone, and at 1280 and 1440 with the taller floor.
3. **Desktop side labels on one line.** No group name wraps anymore. "Legal & Compliance" is one line at 1440 and 1280.
4. **Wedges and small groups.**
   - The first floor column fills from the stage down; the other columns fill from the back up. Picked groups now read as wedges:
     - Legal & Compliance: floor top-left, bowls top-left.
     - Operations: floor bottom-left, bowls back-left.
     - Technology: middle floor column, back of both bowls.
     - Marketing: floor top-right, bowls top-right.
   - Before, Marketing's floor seats sat at the bottom right, under the other groups.
   - Small groups' floor sections are full blocks sized to their seats (Legal & Compliance is a short block of full rows), so none looks empty.

### Other findings and fixes

5. **Phone seat card covered the seat.** The card was clamped back up over the tapped seat, so a second tap hit the card. When there is no room beside the seat, the card now goes above or below it and may hang past the hall. All five seat kinds open on tap and close on a second tap.
6. **.md PDF spec.** It still described the floor as a grid of similar sections in front of the stage. It now describes the floor columns, the floor one concourse below the stage, and the bowls ending level with the stage. Zone names and ranges match the new cut everywhere: Leaders L6 and up 4,527; Leads and managers L4 to L5 12,202; Associates, professionals and seniors L1 to L3 14,551. The by-level time to fill is 63 / 51 / 37 days.

### Checked and clean

- No console errors and no horizontal scroll.
- Every engine number shows: 902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, zones 4,527 / 12,202 / 14,551. Technology with Leaders: 1,737 seats, 62 empty.
- No text under 13 px. The word scan is clean ("landscape" is the PDF page orientation).
- Visitor files: zones 88 / 250 / 262, nothing redraws before Fill the hall, the CSV has 600 rows, and the .md asks for both outputs.
- Frame time on the 390 px page: 1.3 to 2.1 ms mean, worst frame 4.3 to 10.5 ms. Desktop is at most 2.6 ms mean; the worst frame was 16.2 ms, once.

### Left for the owner

- **Phone pitch is 0.79 px** (was 0.93 with the pit). The open pit had been what made the phone hall taller; a taller floor does not help on a 343 px-wide U.
- **Group names on the phone are not in place.** They are a row under the map, and the lit wedge shows where a group sits. A leader line from each name would cross the building.
- **The lower-bowl sign is the zone name alone** wherever the back concourse is short ("Leads and managers"). That covers the phone and both desktop widths. A wider concourse would fit "Lower bowl · Leads and managers" but costs pitch.
- **The 600-seat visitor file uses the looser fallback plan.** It is readable but less tidy: the curved sections are uneven, and queues run into the concourses.

## Round 5 (Dec 16, 2026)

The owner's last notes before the final concept, with his reference seat maps (stage shape and zoning only; nothing copied).

### What changed

1. **Concert stage with a runway.** The U arena and both rings stay. The main stage spans the top. A runway runs from its middle down the floor and ends in a diamond B-stage at about 60% of the floor's depth. "Stage" is the only text on it. The floor (Leaders) is now two columns of sections, one on each side of the runway and B-stage (a 50 px channel on desktop, 28 on a phone). The groups keep their clockwise order: left column from the stage down, right column from the back up, so picking Technology lights the blocks beside the B-stage and the back of both bowls. Floor queues head for the outer aisle, never into the runway. The stage, runway and B-stage stay lit under a pick.
2. **Zone labels are level names only:** "Leaders" in the concourse behind the floor, "Leads and managers" behind the lower bowl, "Associates, professionals and seniors" behind the upper bowl. Nothing sits under the map: the caption and the counts line are gone. A pick shows in the counts band's heading ("Technology, Leaders (L6 and up)"). The pointer turns to a hand over any seat or section, and the seat card opens on click.
3. **Four headline numbers** right after the hero: 31,280 seats (taupe rule), 1,275 empty seats and 902 open jobs (amber), 3,090 candidates in line (cream), with the 373 split and the stage line under them. They sit 2x2 on a phone. The cards (Who is in line, How long a seat waits) and the people line moved below the file band.
4. **File boxes like artifact 2,** on the same four-column grid as the numbers. Each box holds only the label (Seats required, People / Candidates / Fills optional) and the file name, dashed, to click or drop on. Under each box sit its chip, the approved what-to-bring line and its columns, with the join keys in the amber key style: seat_id in all four, and person_id on Seats and People. One line under the heading says "The four files join on seat_id." On a phone the boxes stack, each with its text.
5. **Button:** "Refresh the hall with my files". It is grey until a visitor picks a file of their own, with "The hall shows the sample files until you pick one of your own." After a run, the intake paragraph and the notices work as before.
6. **Footer:** only "The sample files are synthetic. Arcadia Systems is a fictional company."
- The .md's PDF spec describes the runway, the B-stage, the floor on both sides, the level-name labels, nothing under the map and four numbers.

### Sizes

| View | Hall | Share of screen | Seat pitch |
|---|---|---|---|
| 1440x900 | 903x711 px | 50% | 2.47 px |
| 1280x800 | 829x608 px | 49% | 2.01 px |
| 390 phone | 343x344 px | | 0.77 px |

### Checked

- Playwright at 1440, 1280 and 390, light and dark: no console errors, no horizontal scroll, every engine number present (zones 4,527 / 12,202 / 14,551).
- Clicks: group, zone and both (Technology with Leaders: 1,737 seats, 62 empty), second clicks, Escape, the five seat kinds, hover and Play again.
- Visitor flow: the button is disabled at the start with the sample hint and enabled after the first pick. Nothing redraws before the press; zones come out 88 / 250 / 262, with the notices; both downloads work, the .md asks for both outputs and the CSV has 600 rows.
- Phone frame time: 1.5 to 1.6 ms mean, worst frame 14 ms in one run. Both test suites pass.

### Not sure about

- **The phone hall** is small (343x344, 0.77 px pitch). Its floor is short, so the small groups' floor blocks are one or two rows. The phone group names are still a row under the building (from the round-4 detail check). The owner said nothing under the map; that row might be what he meant to remove.
- **The B-stage** sits inside the runway channel rather than notching into the floor blocks as in his screenshot; the blocks beside it stop at the channel's edge.
- **The right floor column** fills from the back, so its top (by the stage) can be shorter than the left one's.
- **The candidates column** reads 0 without a candidates file; the 373 line stays.

## Detail check, round 5 (Dec 16, 2026)

Checked every state at 1440x900, 1280x800 and 390x844 in light and dark, switching both ways. Also ran the visitor flow with `test_files/` and both downloads, and read the full .md.

### Lead findings

1. **Floor columns mirror each other.** The two columns beside the runway are now built together.
   - The left column holds the first groups, from the stage down. The right column holds the last groups, from the back up (Technology, Commercial, Marketing; round 5 had Marketing in the middle).
   - The group at the turn (Technology) is split across the backs of both columns. The split row is chosen to make the two columns closest in height. The shorter column then opens its gaps a little, or stretches its single block, so both tops sit just below the stage and both bottoms are level.
   - Each group is one block of full rows, and both columns have the same width. A plan whose gaps would open past about three normal gaps is rejected.
   - Picked groups read as one wedge from the floor outward: Legal & Compliance top-left; Operations bottom-left plus the bowls' back-left; Technology the back of both floor columns plus the back of the bowls; Marketing top-right.
   - The B-stage stays in the runway channel and does not overlap any seat.
2. **Level names only.** The intake now says "4,527 seats are for leaders (L6 and up), 12,202 for leads and managers (L4 to L5) and 14,551 for associates, professionals and seniors (L1 to L3)". I also removed "floor" and "bowl" from:
   - the "Level not read" notice,
   - the hall's aria-label,
   - the page description,
   - the .md's Words section.

   The .md's colors table says "Hall background". Only the .md's PDF layout spec still describes the floor and bowls.
3. **Nothing under the phone map.** The group-name rows are gone; the hall ends at the building.
   - On a phone a group is lit in two ways. A tap between seats lights the whole wedge. Each seat card also has a 44 px "Light up Technology" button, which becomes "Show all groups" once the group is lit.
   - The picked group's name shows in the counts heading right under the hall ("Operations · Show all seats"). Escape or a second tap clears it.
   - The group names stay in the page as buttons for keyboard and screen-reader users. They are out of sight until focused, then show over the hall's top-left corner.
4. **Numbers line up and highlights are consistent.**
   - At 1440, 1280, 1100, 1000 and 900 px, the four headline numbers and their rules start at exactly the four file boxes' left edges, with the same widths (280 px at 1440, 257 at 1280).
   - The join highlight now marks seat_id only, first in every list: "seat_id, person_id, status, group, level"; "seat_id, person_id"; "seat_id, candidate_id, stage"; "seat_id, approved_date, filled_date". Round 5 had also highlighted person_id on two boxes, and seat_id sat in a different place on People and Candidates.

### Other findings and fixes

5. **The highlighted key rendered at 12 px** (0.92em of 13 px) in every column list. It is now at least 13 px.
6. **The .md's PDF spec** said the frozen-and-waiting line sits "between the first two" of the four numbers. Now that the seats count comes first, it says the line covers the gap between empty seats and open jobs. The floor description now matches the mirrored columns.
7. **shoot.py** clicks the phone's hidden group buttons by dispatching the click. A visitor's tap path (seat card, then "Light up") was checked separately.

### Checked and clean

- No console errors and no horizontal scroll. Every engine number shows: 902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, zones 4,527 / 12,202 / 14,551. Technology with Leaders: 1,737 seats, 62 empty.
- All five seat kinds open and close on click or tap.
- Visitor flow: the button is grey until a pick and nothing redraws before the press. Zones come out 88 / 250 / 262, the CSV has 600 rows, and the .md asks for both outputs.
- No visible text under 13 px. The word scan is clean ("landscape" is the page orientation).
- Phone frame time: 1.1 to 1.2 ms mean, worst frame 4 to 10.5 ms. Desktop: at most 1.9 ms mean.

### Left for the owner

- **The phone hall is small:** 343x282 px with 0.77 px seat pitch. Without the name rows it is shorter, so it reads as a picture more than a map to tap seat by seat. Group picks come through the seat card or a tap between seats.
- **The right floor column's Technology block** is tall and narrow at 1280 (both columns are 1 column of blocks by design). More floor width would make blocks squarer but shrink every seat.

## Round 6 (Dec 16, 2026)

The owner's final adjustments before production, with a real stadium concert map as the reference for proportions and layout (no brand, numbers or artwork copied).

### What changed

1. **Full stadium, stage at the top.**
   - **Building:** a rectangle with round corners that follow the rings.
   - **Main stage:** sits inside the field at the top. It is about three quarters of the floor's width and a third of its depth (sw = 0.74 x floor width, sh = 0.34 x floor depth, 56 to 140 px on desktop). The runway runs down the floor to the diamond B-stage and ends in a short bar (the T). The Leaders floor columns sit on both sides of the runway.
   - **Rings:** both now wrap all four sides, including beside and behind the stage. A ring is a closed loop measured from the top of the left side; positions wrap, so sections can sit anywhere on the loop.
   - **Ring size:** each ring is sized so its file fills about 72% of it. Its seats run from the back, centered behind the floor, toward the stage in the same group wedge order. The rest of the loop is empty capacity: sections drawn in a quieter fill (--cap) with faint seat marks (--cap-dot). These are not clickable, and they are not in the hit grid or the section picks.
   - **Capacity on the sample:** 40,772 seats for 31,280 (1.30x), floor full. The grey sections are the ones beside and behind the stage. A bigger file extends the used arc toward the stage before the ring has to grow.
   - **Seniority still reads at once:** Leaders sit right under the stage, the rings come after, and the grey is at the far end around the stage, away from the filled back.
2. **Crisp at every DPR.** The building's rectangle, the stage, runway, B-stage and bar are placed on whole device pixels. The lit stage edge is one device pixel wide and centered on one. Section outlines are one device pixel. "Stage" is 14 px semibold. Checked at DPR 1 and 2 (shots/stage_dpr1.png, stage_dpr2.png) and 3 on the phone.
3. **Who is in line is a light card,** like How long a seat waits; only the terminal box stays dark.
   - The ladder became the column heads of one table: Group | Open jobs | No one yet | Applied | Screen | Interview | Offer.
   - The totals (902 / 97 / 20 / 183 / 417 / 185) are large figures right above their columns.
   - Rows are seats hiring now by their furthest candidate, per group, inside a picked level, with the picked group marked.
   - On a phone the table scrolls sideways inside the card, with the Group column fixed.
4. **No lines under the four numbers.** The intake is now a short read-back of two or three sentences, every number from the files loaded. On the sample it reads word for word like the owner's example. Sentences drop out with their file: no candidates means no candidate sentence, no fills (or no filled_date) means no time sentence. A people-file mismatch adds a short fourth sentence.
   - The intake has no zone sentence, even with levels, to match the example. The old "a level column splits it by seniority" hint is now a calm notice when the seats file has no level column.
   - shoot.py has an intake test: it recomputes the expected text from the visitor test files in Python and checks it matches exactly (both widths: match).
5. **GitHub link.** Under the button: "Sample files are on GitHub" links to the seats folder. The old "Sample files loaded." line is merged away, since the button's hint already says the hall shows the sample files. After a visitor's pick, "Your files are loaded. They stay in this browser." comes first.
- **.md PDF spec:** full stadium, empty capacity, the light queue table with its totals as column heads.

### Sizes

| View | Hall | Share of screen | Seat pitch |
|---|---|---|---|
| 1440x900 | 903x750 px | 52% | 2.21 px |
| 1280x800 | 829x650 px | 53% | 1.83 px |
| 390 phone | 343x439 px | | 1.07 px (was 0.77) |

### Checked

- Playwright at 1440, 1280 and 390, light and dark: no console errors, no horizontal scroll, every engine number present (902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, 4,527 / 12,202 / 14,551).
- Clicks: group, zone and both (Technology with Leaders: 1,737 seats, 62 empty), second clicks, Escape, the five seat kinds, hover, data-theme and Play again.
- Visitor flow: the button is grey at the start and enabled after a pick, and nothing redraws before the press. Zones come out 88 / 250 / 262, the intake matches the computed text, both downloads work, and the CSV has 600 rows.
- Phone frame time: 1.1 to 1.3 ms mean, worst 3.5 ms. Desktop up to 1.6 ms mean, worst 9.1 ms.
- Both test suites pass.

### Not sure about

- **The 600-seat visitor file** still uses the looser fallback plan. It is readable, with large seats, grey capacity at the stage end and a few queues standing in the aisles.
- **Thin floor blocks:** the small groups' floor blocks in the left column are one or two rows. This was already so; it follows from mirrored columns with Technology split.
- **Capacity target:** the venue holds about 30% more seats than the file (USE = 0.72 per ring). A lower USE shows more grey.

## Detail check, round 6 (Dec 16, 2026)

Checked at 1440x900, 1280x800 and 390x844, in light and dark (prefers-color-scheme and `data-theme`). Covered:
- DPR 1, 2 and 3.
- The visitor flow, where the intake matches the text computed from the test files.
- Both downloads.
- Every click state.

### Lead findings

1. **Stage against the top of the field, large.**
   - The stage top now sits 6 px (4 on a phone) under the lower ring's inner edge, so the dark band above it is gone.
   - It is 70% of the field's width (the floor plus the concourses beside it), capped at the floor's width. Its depth is 0.42 of its width: 194x81 px at 1440, was 160x62.
   - The runway, diamond and end bar run down from it into the Leaders floor, which fills the field below and beside the runway.
   - Seat pitch rose slightly: 2.27 px at 1440 (was 2.21), 1.88 at 1280 (was 1.83). On the phone it is 1.04 (was 1.07), with the hall 343x416.
   - The end bar is now kept inside the floor's back edge; on the 600-seat file it touched the "Leaders" name.
2. **Side labels point at their groups.**
   - A new hook (`leaderHits`) walks inward from each leader line's start to the first live section it meets.
   - All eight land on their own group at 1440 and 1280. Technology, which sits only at the back, keeps its label at the bottom.
3. **Grey capacity sections.**
   - They use the same outline as live sections, with a quieter fill and faint seat marks.
   - Hovering one shows a default cursor and no tip. Clicking one opens no card and picks nothing.
   - Every section's corner had a small tick: `arcTo` doubled back where the arc points sat closer to the corner than its radius. The tick showed on grey sections most. `roundPoly` now drops those in-between points, so the corners are clean.
4. **Stage crispness after the change.** At DPR 1, 2 and 3 (and 3 on the phone), the stage, runway, diamond, bar and lit front edge stay sharp; "Stage" is 14 px semibold.

### Other findings and fixes

5. **The phone queue table looked cut off.** It scrolls sideways, but nothing said so, and a half letter of "Applied" showed at the edge.
   - The right edge now fades while more columns sit past it.
   - A line under the table reads "Swipe the table to see every stage."
   - Group names wrap at 88 px so three columns show at once.
   - The last column has 6 px of right padding, so "185" and "Offer" no longer touch the edge.
6. **Amber text contrast in light mode.** The highlighted seat_id and the "No one yet" figures measured 3.8:1 on the key fill and 4.1:1 on paper. They now use a new `--seats-text` (#945E0F, 4.6 to 5:1). Dark mode keeps #E8AE58. The amber rules and lamps are unchanged.

### Checked and clean

- No console errors and no horizontal scroll.
- Every engine number shows: 902, 1,275, 252, 121, 3,090, 185, 97, 43 days, 92.1%, zones 4,527 / 12,202 / 14,551. Technology with Leaders: 1,737 seats, 62 empty. Capacity is 40,888 seats.
- All five seat kinds open and close.
- Visitor intake equals the expected text at both widths; the CSV has 600 rows, and the .md asks for both outputs.
- No text under 13 px. The word scan is clean ("landscape" is the page orientation).
- Phone frame time: 1.4 to 1.7 ms mean, worst frame 5.3 to 6.9 ms. Desktop: at most 1.9 ms mean, worst 10.7 ms.
- Both test suites pass.

### Left for the owner

- **The 600-seat visitor file** still uses the looser plan. It is readable, but a few queues stand in the aisles.
- **Beside the stage,** a strip of dark field about 40 px wide remains on each side, as on the reference map. Floor blocks beside the stage would fill it but break the mirrored columns.
