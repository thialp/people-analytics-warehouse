# What shape is your org?

A small web page that draws an organization as a bloom of dots and reads its shape: how many layers it has, how wide the teams are, and which leaders are stretched. It opens on Arcadia Systems, the fictional company in this repository, and it accepts a list of people and their managers from you.

**[Open the page on Claude](https://claude.ai/artifact/EZgCYSJxabMmDqcga5B4DQ)**, on [Thiago Alpoin's Claude profile](https://claude.ai/u/thiagoalpoin).

## In plain language

**What the page does.** Every person is a dot. The top person sits at the center, and each ring is one layer further down. Below the picture are the numbers that describe the shape (people, leaders, layers, the usual number of direct reports, managers with very wide or very narrow teams) and a way to look at any one leader's part of the org. A slider removes managers with small teams as a what-if and shows who moves closer to the top. A button asks Claude to write a short read of the result.

**Using your own file.** Save a list as CSV with one row per person and a column for that person's manager. Click "Use your own file" or drop the file on the page, then say which column holds the person id and which holds the manager id. The optional columns are worker type, department, name and title only. Ids can be text or numbers, and spaces at either end are ignored. The file can use commas, semicolons or tabs between columns. The page reads up to 100,000 rows. Excel files (.xlsx) are not read; save the sheet as CSV first. To see the expected shape, start from `org_roster.csv` in this folder.

**What stays private.** Your file is read and calculated in your browser. The page has no upload and no server. Nothing is stored.

**What is sent to Claude.** Only when you click the button, and only after you agree to it. Claude gets the counts shown on the page and the labels of up to 15 leaders. It never gets rows. For your own file the leaders are called Leader A, Leader B and so on, unless you switch your own labels on. For Arcadia the leader names are synthetic and go as written. The page lists the exact text under "See exactly what is sent". If Claude is not available to you, the page writes a read from fixed rules and says so.

**What is not real.** Arcadia Systems is fictional and all its data is synthetic.

## Technical

### Inputs

`org_roster.csv` is one row per person on 2026-06-30, exported from the warehouse model `intermediate.int_person_month_end` by `export_roster.py` (run after `python pipeline/run_pipeline.py` has built the warehouse).

- Columns: `person_id`, `manager_id`, `worker_type`, `function`, `department`, `country`, `name`, `title`.
- 41,943 rows: 30,005 employees, 11,929 contractors and 9 executive officers (worker type "Executive officer"). The officers are in the file so every manager id resolves and the tree has one top. The page does not count them.
- 41,934 people sit under the CEO once officers are set aside, the same population as dashboard #7.
- Contractors take their manager from the HR profile, as in case study 7. Twelve contractors with no manager that day are left out.
- `name` and `title` are filled only for people who lead someone (3,505 rows).

### Metric definitions

`engine.js` computes the numbers in the browser and in Node. The definitions mirror `sql/02_intermediate/int_leader_org.sql` (worker type "All"):

| Metric | Definition |
| --- | --- |
| People | Everyone below the leader at depth 1 or deeper, executive officers excluded |
| Directs | People at depth 1 |
| Layers below | The deepest depth below the leader |
| Span | A manager's direct reports, officers excluded |
| Median span | Taken over every manager in the leader's organization, the leader included (the median of two middle values is their average, as in DuckDB `MEDIAN`) |
| Managers with 15 or more | Managers whose span is 15 or more |
| Managers with one | Managers whose span is 1 |

For a visitor file everyone in the drawn tree counts as a person, the top person included; rows whose worker type is Executive officer stay out, as in the Arcadia view. A manager is anyone with at least one direct report. Ids are compared as text, spaces at either end ignored, so `0012` and `12` are different people. A person listed as their own manager is treated as a top and named in the notes on the file. When the mapped worker type column holds the value "Executive officer", those rows are left out of the counts as in the Arcadia view, so the sample roster dropped back in shows 41,934 people. People in a reporting loop, and anyone below a loop, are left out of the picture and the counts and are listed in the notes on the file. Several tops each get their own tree.

### Known differences from dashboard #7

- **Managers below.** The engine counts a person as a manager when they have at least one direct report. The warehouse uses the job-history flag `is_people_manager`, which is true for one person (W146207) who has no reports. Above that person the engine's managers-below is one lower than dashboard #7: the CEO shows 3,496 here and 3,497 there. Every other field ties for all 3,506 leader rows in `data/marts/mart_org_node.csv` (the 3,505 people with reports plus W146207).
- **Manager in another department.** The page flags people whose department differs from their manager's. It is a simplified signal and it does not tie to dashboard #7, which checks seven signals on three lines and finds 2,057 people with a gap. The page shows 289 for Arcadia. With no department column mapped, the signal is hidden and the other sections stay.

### Flatten rule

The slider sets a minimum number of direct reports (1 to 8). Any manager below the minimum loses the role: the person stays on as a report of the next manager up, and their own reports move up to that manager. A top person keeps their team and officers are never removed. The pass repeats until no manager is below the minimum. It is iterative, not recursive, so a 100,000-deep chain is safe. At 8, Arcadia loses 199 managers, the layer count stays at 8 and the median span goes from 10 to 11.

### Tests

Run from the repository root:

| Command | What it guards |
| --- | --- |
| `python org_shape/test_export_roster.py` | Roster counts (41,943 rows; 30,005, 11,929 and 9 by type), a single top, every manager id resolves, names only for leaders, no loops, sorted unique ids and filled columns |
| `node --test "org_shape/test/*.test.mjs"` | `engine.test.mjs`: the engine ties to `mart_org_node.csv` for every leader (with the one difference above), CSV quirks (BOM, semicolons, tabs, quoted commas, CRLF, blank rows), ids as text with spaces around them ignored, loops, self-managed tops and several tops, officers left out, neutral labels, speed. `page.test.mjs`: the built page equals its sources, links and sandbox rules, the guarded Claude call, the written copy, the rule-written read, the 100,000-row limit, column guesses, the sample roster dropped back in, the flatten rule, the picture layout, what is sent to Claude, and the ask-button states, a slow answer included |
| `python org_shape/build_artifact.py --check` | `artifact/index.html` is the current build of the template and scripts |

The quoted form of the glob is needed: the directory form of `node --test` fails on Node 22. CI (`.github/workflows/pipeline.yml`) runs the export, the roster tests, a drift check on `org_roster.csv`, the Node tests and the page drift check after the warehouse builds.

### Rebuild

```
python pipeline/run_pipeline.py          # builds the warehouse
python org_shape/export_roster.py        # writes org_shape/org_roster.csv
python org_shape/build_artifact.py       # inlines engine.js and page_logic.js into artifact/index.html
node --test "org_shape/test/*.test.mjs"
```

Edit `artifact/template.html`, `engine.js` or `page_logic.js`, never `artifact/index.html`, which is generated.

### Limits

- The 100,000-row cap counts lines in the file. A file with quoted newlines inside cells has more lines than rows, so it can hit the cap early.
- Files over 64 MB are refused before parsing.
- Fonts load from Google Fonts and fall back to system fonts.

### Publishing files

The page is published from files. These are the five it needs, beside each other:

- `artifact/index.html`
- `artifact/org_roster.csv` (copied from `org_roster.csv` by the build; it is not committed twice)
- `artifact/img/howto4_org_bloom.webp` (How-To #4 on Tableau Public)
- `artifact/img/who_leads_where.webp`
- `artifact/thumb.png` (1200 x 630), the listing thumbnail linked from the page head

The page asks for the `sample` capability so Claude can read the summary; without it the rule-written read shows.

I built the page with Claude Code. The numbers tie to the warehouse through the tests above.
