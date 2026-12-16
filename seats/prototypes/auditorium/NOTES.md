# Auditorium prototype

The idea: the company is a concert hall seen from above. Every seat (31,280) is a dot on a curved row, the eight groups are wedge sections split by radial aisles with Technology in the center, people fill the hall from the back rows toward the stage, and the candidates walk down the aisles to queue beside each empty seat that is hiring now, Offer touching the seat and Applied farthest away.

## What is distinctive

- Real scale reads as texture: one dot per seat, wedge width in proportion to the group's seats. The hall shape (fan angle) is chosen per screen to give the largest seat pitch that fits: about 1.7 px on 1440x900, 1.5 px on 1280x800, 1.2 px on a 390 phone.
- A queue runs along the row toward the nearer aisle (the aisle the candidates came down); long queues spill up the aisle. Stage reads by position and a gold ramp (Applied lightest).
- Empty seats are holes: hiring now has a crisp ring, frozen a pale filled dot, waiting for approval a pale ring. Hover names them in place; no legend.
- Section names sit outside the back wall. On a phone they stack in the top corners and reach their section by hairline rails that run down a gutter and along the back wall; lower names take outer rails so no two lines cross.
- A caption under the stage counts along during the motion ("30,005 people take their seats", then "3,090 candidates walk in for 902 open jobs").
- Performance: static layers pre-rendered; seated people are drawn once into a progress layer; only people still walking and candidates in transit are drawn per frame. Measured on a 390 px page: 1.8 ms mean, 4.4 ms p95 per frame.

## Not sure about

- Desktop seat pitch is 1.5 to 1.7 px, under the 2 to 3 px the brief expected; at 31,280 seats in a 7.6fr column the fan cannot get larger without a wider column.
- The queues are visually strong (about 3,000 gold dots); they read as short gold dashes toward the aisles. A quieter version could shorten the drawn queue to four dots plus a count.
- Section labels for the small groups (Legal & Compliance, People, Finance) sit a little away from their wedge on desktop, with a short leader.
- `shoot.py` in this folder is the screenshot and frame-time script (fonts are blocked in the sandbox, so shots use fallback fonts).
