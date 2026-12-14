# Detail check: "Do your two lists agree?" (build stage, 2026-12-13)

Checked against `docs/superpowers/plans/2026-12-13-two-lists-design.md` ("The page, top to bottom" and "Build notes from the final review") and prototype option I (`recon_proto/i_mix/`). The page was served from `two_lists/artifact/` and driven with Playwright at 1280x800, 1440x900 and 390x844, light and dark (color scheme emulated and `data-theme` set). Screenshots are in `two_lists/test/shots/detail/`. The two test files for the visitor flow are a 9-row List A and an 8-row List B with an `id` column, a stray space, leading zeros, a blank id, a repeated id, a status change, an end date two days apart, a team change and an initial ("D." for "Dara").

## What passed
- Sample counts: tally reads "11,766 pairs close / 407 differences on 383 records"; bins, cards, bar ("407 open, of 407 differences") and md agree. Bins sum to 407.
- Bins: click scrolls to the card (top 16px), highlights the bin and flashes the card; a second click clears it; "Zip again" clears it and replays the zip; "Compare the lists" clears it and replays from the open V.
- Flag all / Accept all set every record and show the filled state; filled state also appears when the last record is set row by row (case 8); Clear selection clears.
- Row toggles: click sets, second click clears. "Show more" pages 25 at a time ("50 of 114 shown"). Hide at top and Hide at bottom both close the list; the bottom one scrolls back to the card top.
- Terminal highlight band spans the full width of the `pre` (505px) on every fresh line, including wrapped long lines.
- Copy: "Copied to your clipboard. 406 differences are still unanswered." Clipboard holds the full md.
- Review footnote is hidden without `window.claude`; with a stub it shows, calls both tools and prints the answer under "Read by Claude".
- Why I built this: climb at 470px, not clipped in either theme; the two h2s line up (both at 96px). Tableau image loads (1400px).
- No console errors in any run. No horizontal overflow at 390.

## Findings

1. **Must fix.** All viewports, light. The key guess picks the wrong column on visitor files. With two files that both have an `id` column, Match on becomes "Last Name and Last Name". With one visitor file and one sample file it becomes "Start and start_date". Every case after that is wrong ("Id differs (2)", keys shown as masked surnames, 9 of 9 records in cases, "1 pairs close"). Expected: a column named id or key, or ending in _id, wins over names and dates; dates should never be offered as a key. Design: "Matching: exact key, then normalised key, then name + start date". Shots: `i1280_light_50_one_file.png`, `i1280_light_52_compare_mid.png`, `i1280_light_54_compare_bins.png`, `i1280_light_55_compare_cards.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. guessKeys never picks a name column or a column that is mostly dates. A pair of key-like names (id, key, number, code, ref, *_id) scores +1, or +2 when the name is the same on both sides. Engine tests cover both reported cases; the 407/383 tie holds. Playwright test_visitor_files_match_on_id.

2. **Must fix.** 390x844, light and dark. When "Show reconciliation.md" is tapped near the top of the cards, the open panel is 826px tall on an 844px screen. It covers every card, and Copy sits at 933 to 977px, below the fold (panel top 194, bottom 1020). The visitor has to scroll the page to reach Copy, and while the panel is open the cards are hidden. Expected: the open panel fits the viewport (scroll inside the terminal) with Copy always visible, as in option I `shot_phone_panel_open.png`, where Copy and its message are on screen. Shots: `p390_light_75_panel_open.png`, `p390_dark_75_panel_open.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. At 390 the open panel is a fixed bottom sheet with max-height 60vh (60svh). The md scrolls inside it, Copy always stays on screen, and the intro line hides while it is open. Playwright test_phone_panel checks the height is at most 60%, Copy is on screen and the pre scrolls, including when opened near the top of the cards.

3. **Should fix.** 1280x800, light and dark. "Compare the lists" sits below the fold on first load (Columns compared is at 771px, so the button is under it). The As of row and Columns compared push it down. Option I shows the button in the first view, at about 690px. Expected: the primary button is visible at 1280x800, for example by putting As of and Columns compared on one row or after the button. At 1440x900 it fits. Shots: `d1280_light_02_closed_top.png`, `d1280_dark_02_closed_top.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. As of and Columns compared now share one row inside the Match on area, and the hero spacing is tighter. Compare ends at about 727px at 1280x800. Playwright test_compare_above_the_fold, light and dark.

4. **Should fix.** All viewports. After the visitor picks their own files, the footnote still says "Sample files loaded. Click a box to choose your own file." Expected: the line changes (or hides) once a visitor file is in a box. Design hero item 2. Shots: `i1280_light_50_one_file.png`, `i1280_light_52_compare_mid.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. With one visitor file the footnote reads "Your file is in List A. The other box still holds a sample file." With two it reads "Your two files are loaded. They stay in this browser."

5. **Should fix.** 1280x800 light, also seen at 1440 dark. With small files (9 and 8 rows) the zipper is one row of teeth at the top of an empty column: no V, no visible close, and the right half of the hero is blank. Teeth cap at 14px and fill the full width in one row. Expected: a small file still draws a zipper with height (cap teeth per row, or a minimum row count) so the close reads as option I. Shots: `i1280_light_52_compare_mid.png`, `i1280_light_53_compare_done.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. A file keeps up to 16 rows of teeth (fewer columns), so a 9-row file draws a column with a V and a close. Tested by the canvas height check in test_visitor_files_match_on_id.

6. **Should fix.** 390x844 and 1280x800, light. First load shows an empty hero for about 0.8 to 1.2s (first canvas frame at 801 to 1202ms; the page waits up to 800ms for fonts and then fetches 1.9 MB of CSV). In that time the canvas is the default 150px tall, "Zip again" floats over nothing and the Match on selects are empty and narrow. On the phone the file boxes then jump 312px down (556px to 869px) when the canvas gets its height; on desktop the tally appears and pushes the cards. Expected: reserve the zipper's height from the first paint and keep the controls still. Shot: `p390_light_00_early.png`, `d1280_light_00_early.png`. **Round 2: Not fixed (desktop holds still; at 390 the file boxes still jump from 554px to 827px about 1s after load, because the stage reserves 172px and the zipper draws at 444px; shot round2/p390_light_00_early.png).**
   - Round 2: Fixed in b1b0ee2. The page reserved the height in JavaScript, which ran after the first paint (the inline scripts come at the end of the body). The reserve is now also in CSS on .stage: 444px when the stage is under 520px wide (viewport up to 590px), and clamp(484px, 100vh - 146px, 624px) otherwise. That is the same height budget as zipHeight() + 84. New Playwright test_no_layout_jump_before_the_script_runs serves index.html with its scripts stripped and compares where the file boxes sit with the finished page. It failed on c87b8c6 (phone: 554 vs 827) and passes now.
   - Fixed in 8f2b090. The stage reserves the zipper's height budget before the files load, and the zipper always stays inside that budget. The selects ship with the sample key filled in. Zip again stays hidden until the first layout. There is no 800 ms font wait (the canvas redraws once the fonts are in). The tally and bins reserve their height. Playwright test_no_layout_jump_on_first_load (phone and desk).

7. **Should fix.** All viewports, dark (also weak in light). The bar and legend colours for flagged and not sure are nearly the same: dark #9AA6FF vs #A4A7D0 (1.03:1), light #4352C4 vs #5A6194 (1.1:1). In dark, accepted vs not sure is 1.6:1. With all three in use, the bar reads as two segments. Expected: three segments that can be told apart in both themes. Shots: `m1280_dark_60_bar_mixed.png`, `m1280_light_60_bar_mixed.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The bar order is now flagged, not sure, accepted. Light: #4352C4 / #C3C8EE / #232A63. Dark: #9AA6FF / #454B86 / #E4E6FB. Neighbours contrast at 3.95 and 8.10 in light and 3.56 and 6.53 in dark, and accepted is 8.8 and 9.6 against the track. Zero segments hide and 2px gaps separate the rest. The legend and the Not sure pressed state use the same colours.

8. **Should fix.** All viewports. On the sample, the "Same id twice" example box says nothing useful: the field line reads "Rows · 2 rows in List B", List A reads "not part of this" and List B reads "2 rows". Keystone has no end date column, so the page falls back to a row count. Expected: show something that tells the two rows apart (status, start date or person_id of each row), so the example reads like option I. Shots: `i1280_light_11_bin_scrolled_card.png`. **Round 2: Verified (the repeated Keystone rows are exact duplicates, so row numbers are the only difference).**
   - Fixed in 8f2b090. The example shows the end date of each row, or else the first column whose values tell the rows apart (for example status), or else the row numbers.

9. **Should fix (confirm with Thiago).** Sample data. The design says the Keystone export has "person_id, stored bw_worker_id, names, supplier, cost center, start, end, status". The built Keystone CSV has no supplier and no end_date (it has position_id instead), so only 5 columns are compared, and "Date off by a few days" and "Date off by more than a few days" never appear on the sample. The 407 still ties. If the change was deliberate for the 407 tie, the design doc should say so; otherwise the export should add the two columns. Shot: `i1280_light_14_columns_compared.png`.
   - Ruled: no change (R15). The sample CSVs stay as they are: the 407/383 tie with Dashboard #4 wins, so no re-export.

10. **Should fix.** All viewports. One state has three names: "open" (bar legend and phone bar), "blank" (card summary "0 blank." and the md) and "unanswered" (Copy message). The group message says "All 114 set to flag it." while the bar says "flagged" and option I said "All 18 records set to flagged." Expected: one word for undecided across bar, card, md and Copy; the message reads "All 114 flagged." or "All 114 set to Flag it." to match the button. Shots: `i1280_light_20_flagall_case1.png`, `i1280_light_28_panel_copied.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The page says "unanswered" everywhere: bar legend, phone bar, card summary and the Copy message. Copy uses unansweredText as fixed by the constraints. The md keeps "blank" because it is the decision value the prompt defines for Claude Code. The group message reads "All 114 set to Flag it." or "set to Accepted.", matching the button.

11. **Should fix.** All viewports. Singular counts: the tally reads "1 pairs close" and the md reads "Applied to the two files, 1 pairs match on every column." Expected: "1 pair closes", "1 pair matches". Shot: `i1280_light_54_compare_bins.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The tally reads "1 pair closes", "1 difference on 1 record". The md reads "1 pair matches", "1 difference on 1 record falls into 1 case".

12. **Should fix.** All viewports. The group message under Flag all / Accept all / Clear selection stays after the visitor changes single rows. After "Clear selection" then a single Flag it, the card shows "1 flagged … 113 blank." above the stale line "All 114 cleared." Expected: clear the message when a row decision changes. Shot: `i1280_light_26_row_flagged.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. Any single-row decision clears the card's group message.

13. **Should fix.** All viewports. With one visitor file and one sample file, the hint reads "Pick both files first." while both boxes show a file name (a_small.csv and keystone_2026-06-30.csv). The Match on selects already switch to the new guess before the second file arrives. Expected: a hint that names the missing step, for example "Choose your List B file too." Shot: `i1280_light_50_one_file.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The hint reads "Pick both files first. Choose your List B file too." (or List A).

14. **Should fix (confirm with Thiago).** All viewports. The design says "Real keys appear only in the copied file; the page masks them." The cards mask keys (BW••14), but the terminal preview on the page shows full keys and, for blank-key rows, full names (`row 11999 in List B (name "Angela Wong", start 2025-10-28, no key)`). Option I's terminal also showed raw ids, so this needs a decision: mask in the preview and keep real values in the copied file, or update the design line. Shot: `m1280_light_62_after_hide_top.png`.
   - Ruled: no change (R16). The terminal preview is the file being copied, so it keeps the real keys and names. Masking stays on cards, bins and everything sent to Claude.

15. **Polish.** 1280x800 and 1440x900, both themes. File names break mid-word in the List A / List B boxes ("bridgeway_2026-06-" / "30.csv") because of `overflow-wrap:anywhere`. Option I fits each name on one line. Expected: one line, with ellipsis if needed. Shots: `d1280_light_02_closed_top.png`, `d1440_dark_02_closed_top.png`. **Round 2: Verified (see new finding N2).**
   - Fixed in 8f2b090. File names stay on one line with an ellipsis, and the full name is in the title attribute.

16. **Polish.** All viewports. Text under 13px: bin sub-label "10 in A, 22 in B" (12px), the "List A" / "List B" labels inside every record row (12px), the terminal title "reconciliation.md" (12px) and the canvas "List A" / "List B" labels (12px). Expected: 13px minimum. Shot: `i1280_light_12_bin_selected.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The bin sub-label, the List A / List B labels in rows, the terminal title and the canvas labels are all 13px.

17. **Polish.** 1280x800 at 1x, both themes. The fresh highlight band shows thin dark lines between consecutive highlighted lines, so a block of fresh lines looks striped. Option I shows one continuous band. On the phone the band's typing animation replays each time the panel opens. Shots: `i1280_light_29_terminal_case5.png`, `p390_light_75_panel_open.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The terminal uses a whole-pixel line height (21px) and an opaque band colour, so there are no stripes. The typing animation is a separate class, removed after 700 ms, so it does not replay when the phone panel opens.

18. **Polish.** All viewports. The diff highlight compares characters, so "Active" vs "Inactive" marks "A" against "Ina". Expected: mark the whole word when the values are single words. Shot: `m1280_light_62_after_hide_top.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. When both values are single words, the whole word is marked.

19. **Polish.** All viewports. In the md, one-sided differences print an empty quoted value (`[end_date] List A "2026-03-31", List B "": accepted`), and in the 505px terminal the decision often wraps onto its own line (`…"Inactive":` / `not_sure`). "How to spot: The record…" starts with a capital after the colon; option I used lower case. Shots: `m1280_light_62_after_hide_top.png`, `m1280_dark_60_bar_mixed.png`. **Round 2: Verified.**
   - Fixed in 8f2b090 in part. A one-sided difference prints only the side that has a value, and "How to spot:" continues in lower case. Not changed: the decision stays at the end of the line, because "- <key> [...]: <decision>" is the line format reconciliation.md defines and the Task 3 tests pin it. Wrapping is a side effect of the 505px preview width.

20. **Polish.** 390x844, both themes. The collapsed bottom bar wraps its count onto two lines ("114 flagged, 293" / "open"). The "Show reconciliation.md" link runs past the panel's inner padding to the border. Once the cards end, the bar sits in the page with square bottom corners. Shots: `p390_light_74_card_flag.png`, `p390_light_77_cards_end.png`. **Round 2: Verified (no wrap, link inside the padding, round corners; see new finding N1).**
   - Fixed in 8f2b090. The bar reads "N flagged, N unanswered" on one line, the toggle reads "Show the file" / "Hide the file" inside the padding, and the bar has round corners when it sits in the page.

21. **Polish.** All viewports. "Show all 1 difference" on case 8. Expected: "Show the difference" or "Show 1 difference". Shot: `p390_light_77_cards_end.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. A case with one difference reads "Show the difference".

22. **Polish.** All viewports. The wording drifts between sections. The heading says "Decide each record" while every count below it is differences. The hero lede says the page "sorts every record that does not pair", but records that pair with a changed field (Status differs, Cost center differs) are sorted too. The twin paragraph says "the same 407 gaps". Expected: one noun for the 407 across the page. **Round 2: Verified.**
   - Fixed in 8f2b090 in part. The lede now reads "sorts every difference it finds into a case" and the twin reads "the same 407 differences". Not changed: the heading "Decide each record" is the design's section title (design item 4), and its lede already speaks of differences.

23. **Polish.** Visitor files. "Same id twice" shows "1 in A, 0 in B" (drop the zero side). The field case description capitalises the column mid-sentence ("The Team is different, or blank in one list."). Shot: `i1280_light_54_compare_bins.png`, `i1280_light_55_compare_cards.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The zero side is dropped ("1 in A"). The field-case description lower-cases the column (engine: "The team is different, or blank in one list.").

24. **Polish.** 390x844, both themes. The Match on selects truncate the sample key to "bw_worker…" on both sides. Expected: the full key name, for example by stacking the two selects. Shot: `p390_dark_72_bins.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. At 520px and below the two selects stack at full width, so the full key name shows.

25. **Polish.** Dark, all viewports. The header door reads as a light blob: frame filled with --support and panel filled with --ink, both light in dark mode, so the door shape and the hover swing are hard to see. Shots: `i1440_dark_41_door_hover.png`, `d1440_dark_02_closed_top.png`. **Round 2: Verified.**
   - Fixed in 8f2b090. The door uses its own colours: in light the frame is #9AA2D8 and the leaf #3B4277 (as before); in dark the frame is #2B2B3A and the leaf #7880B8, so the shape and the swing read against the dark field.


## Round 2 (after 8f2b090 and c87b8c6)

Rebuilt with `two_lists/build_artifact.py` and checked again at 1280x800, 1440x900 and 390x844, light and dark. The screenshots are in `two_lists/test/shots/detail/round2/`. #9 and #14 were ruled no change and were skipped. Sample counts still read 407 differences on 383 records. No console errors, and no horizontal overflow at 390. The key guess picks `id`/`id` on the test files and `id`/`person_id` with one visitor file. The phone sheet is 506px tall with Copy on screen at 757 to 801px. Compare ends at 727px at 1280x800. The three bar colours are distinct in both themes.

New findings:

N1. **Polish.** 390x844, light and dark. The collapsed bottom bar now cuts the count to "114 flagged, 293 unanswer…" beside "Show the file". Expected: the full count, for example "114 flagged, 293 to go" or a smaller toggle label. Shots: `round2/p390_light_74_card_flag.png`, `round2/p390_dark_77_cards_end.png`.
   - Fixed in b1b0ee2. The collapsed text reads "114 flagged · 293 open" and fits at 360 and 390 beside "Show the file". test_phone_panel checks it fits.

N2. **Polish.** All viewports. The ellipsis on file names cuts off the date, which is the useful part of the sample names: "bridgeway_2026-06-3…" at 1280 and "bridgeway_2026-0…" at 390. Expected: keep the end of the name visible (a middle ellipsis, or a smaller font size). Shots: `round2/d1280_light_02_closed_top.png`, `round2/p390_dark_71_scroll1.png`.
   - Fixed in b1b0ee2. File names are cut in the middle and keep the part from the last underscore ("bridg…_2026-06-30.csv" at 1280, "br…_2026-06-30.csv" at 390). If even that does not fit, the end shortens from the left ("br…26-06-30.csv" at 360). The full name is in the title. It refits after fonts load and on resize. test_phone_panel checks it ends with "06-30.csv" and does not overflow.

N3. **Polish.** 390x844. With the Copy message showing, the open sheet leaves the terminal about 3 lines tall, so the preview shows little of the file. Shot: `round2/p390_light_76_panel_copied.png`.
   - Fixed in b1b0ee2. On the phone sheet the terminal has a minimum of 24vh (40% of the 60vh sheet). The Copy message sits beside Copy at 13px, the duplicate "N of 407 decided" line hides while the sheet is open, and the paste line stays under them. Measured share with the message shown: 52% at 360 and 58% at 390. test_phone_panel checks it is at least 40%.
