# Seat map prototype

The idea: a ticket-booking seating chart. Each group is one block of rows under a thin stage bar, and each seat is a tiny rounded square. People fill the seats row by row, the empty seats stay hollow, and each open job grows a short ochre column of candidates above it, with the offer on the seat's edge and the applicants at the top.

What is distinctive
- The picture is laid out in device pixels. The layout picks the largest seat pitch that fits the height budget, so seats stay crisp and the hollow rings read at 2x and 3x. Every block reserves only the air its own top-row queues need.
- Four seat states without a legend: solid (filled), a hollow ring (hiring now; with no one yet it stands alone), a faint ring (frozen) and a dotted ring (waiting for approval). Hovering or clicking a seat explains it in place.
- Queues carve a thin aisle through the rows above them. A stage's tone runs from pale (Applied, farthest) to full ochre (Offer, at the seat).
- Motion has three beats: the blocks wipe in empty, a slanted front fills them, then the queues rise in a ripple outward from the stage (about 5.9 s). The canvas uses three pre-rendered layers, so each frame is a few drawImage calls plus about 3,900 fillRects.
- Clicking a label (or any seat in another block) veils the other blocks and filters the counts band. Clicking a seat or its queue pins a card with masked ids by stage. Escape clears the seat first, then the group.

Not sure about
- A queue covers the filled seats right above it (about 2 rows on average). Hollow seats are never hidden, but filled seats behind a column are.
- Hiring seats sit in runs in the sample (consecutive seat ids in one department), so some queues merge into small "bar charts". That is true to the data. Sorting seats inside a block differently would scatter them.
- At 1x DPR the seat is 2 px and a hollow ring is 4 px, so empty seats look like dark dots. It still reads, but it is busier.
- Google Fonts (Fraunces with Instrument Sans) were blocked in this sandbox, so the screenshots show fallback fonts.
- `shoot.py` (screenshots and frame timing) lives in this folder. Move it or drop it as you like.
