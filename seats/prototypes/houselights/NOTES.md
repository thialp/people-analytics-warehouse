# House lights

The theater seen from the stage: 31,280 seats in straight rows that narrow toward the back, the 8 groups as sections split by two inner aisles (plus the wall aisles). The lit hall fills with people from the aisles inward while the house lights dim; the 902 seats hiring now keep an amber lamp on, and the 3,090 candidates walk in from the lobby doors at the back corners, down the aisles, and stop by stage: Applied far back up the aisle, Screen at the row's end, Interview in the row beside the seat, Offer on the seat.

What is distinctive
- Rows are deeper than a seat is wide, so the hall reads as rows of seats at real scale; seats keep department bands inside each section, shuffled within the band.
- Loneliness reads without a legend: 602 lamps have a cream mark right beside them (Interview or Offer); the 97 with no one yet are lamps with nobody near.
- Frozen and waiting seats are dark gaps in the rows (an outline when the mark is big enough), explained by hover or click.
- Frame budget: lit hall, dark hall and lamps are pre-rendered canvases cross-faded with drawImage; people are drawn incrementally into both halls; candidates are one fillRect each.
- Section names sit on lines under the front edge, placed by a small search so straight ticks never cross a name.

Not sure about
- Interview steps into the row (beside the seat) rather than waiting in the aisle; that is what makes the 97 lonely lamps visible. Easy to move back to the aisle.
- The finished hall is dark in light mode too (the house lights are down); the page around it stays stone paper.
- Hover notes explain marks; there is no persistent caption on the canvas. One quiet in-place label (for one lonely lamp) could help a screenshot read cold.
- `shoot.py` here is the screenshot and frame-time script (Playwright).
