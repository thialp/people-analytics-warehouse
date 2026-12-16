# Why I built this: three drawings

Three options for the figure in "Why I built this" on "How many seats can you fill?". Each one is in the same hand as `two_lists/artifact/img/climb.svg`: the five tool characters reuse its exact shapes and faces, with 1.7 strokes on a canvas about 238 units wide, paper-filled bodies with ink outlines, flat taupe scenery and one amber accent. Every face smiles, and no tool is ranked against another.

Colours come only from the page's CSS variables, with fallbacks: `--ink`, `--paper`, `--lamp` (amber) and `--scene` (falls back to `--support`, the taupe). So one SVG works on the stone paper in light mode and on the charcoal in dark mode. To place one on the page, use the same pattern as `.climbfig`: a figure about 470px wide, `svg{width:100%;height:auto}`. Each SVG scopes its styles to its own root class (`wd1`, `wd2`, `wd3`) and its glow gradient id, so it can be inlined beside the others or beside climb.svg.

## Option 1: The usher (`option_1.svg`)
A small theater seen from the stage. The gear, the script page, the database and three people are already in their seats. The spreadsheet, the oldest tool, works as the usher and shines a flashlight on the one empty seat with its lamp on, and the agent walks up the aisle with its rules file to take it while the script page waves. The idea: every tool keeps its seat and the newest one joins them, learning and progressing, never replacing. Closest to climb.svg in spirit, a sequel with the same cast.

## Option 2: Two counts, one row (`option_2.svg`)
One row of seven seats: four people and three empty seats, two of them with a lamp on (hiring now) and one dark. A Finance ledger walked the row from the left and a recruiting clipboard from the right, and they meet in the middle and shake hands. The ledger's card shows three marks (empty seats) and the clipboard's shows two (open jobs). Both are right, from the same row, which is the page's argument in one picture. No tools from the climb, only the two counters.

## Option 3: The queue (`option_3.svg`)
An aisle of shallow steps runs down from a warmly lit lobby door to one empty seat with its lamp on. Three candidates walk down toward it in a queue, the first one reaching for the seat. Behind them, the database and the script page carry one more seat between them. It mirrors the climb: the climb went up a slope to a flag, this goes down an aisle to a lamp. It tells the candidates' side of the page, and the tools help, never take the seat.

## Files
- `option_1.svg`, `option_2.svg`, `option_3.svg`: the drawings.
- `index.html`: preview, each option beside climb.svg, on light paper and dark charcoal, at 470px. Self-contained (inline SVGs, Google Fonts only).
- `draw.py`: draws the SVGs and the preview. `python seats/prototypes/why_drawings/draw.py`
- `shoot.py`: screenshots the preview at 1440 wide into `shots/` (git-ignored).
