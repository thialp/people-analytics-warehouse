# Do your two lists agree?

A small web page that compares two exports that should match, such as an HR list and a vendor list. It zips the two lists together, sorts every difference into a case, lets you decide each difference, and writes one `reconciliation.md` to hand to Claude Code. It opens on two exports of Arcadia Systems, the fictional company in this repository, and it accepts your own two files.

The page is published as a Claude artifact on [Thiago Alpoin's Claude profile](https://claude.ai/u/thiagoalpoin). The link goes in here once the page is public.

## In plain language

What the page does. Each list is one side of a zipper with one tooth per row. Rows that pair up close the zipper, and rows with a difference drop into a bin, one bin per kind of difference. Below the picture, each case lists its differences. For every difference you choose "Flag it", "Accepted" or "Not sure", and you can set a whole case at once. Choosing the same answer again clears it.

Using your own files. Save each list as CSV and click the List A and List B boxes, or drop the files on them. Pick the column that holds the id in each file. The page pairs columns by name, ignoring case, spaces and punctuation, and it knows common alternative names (`contract_end_date` pairs with `end_date`, `Cost Centre` with `cost_center`). You can change any pair or leave a column out. Columns that appear in only one file are ignored. The page reads any of the usual delimiters and files saved from Excel as CSV. Excel files (.xlsx) are not read; save the sheet as CSV first.

What stays private. Your files are read and compared in your browser. The page has no upload and no server, and nothing is stored. The only way out is the optional "Ask Claude to review this page" button. It sends summary counts and masked examples, never rows, and it is hidden where Claude is not available to the page.

What the md does in Claude Code. Click Copy, then paste the text into Claude Code in a folder that holds your two files. The text opens with a prompt that asks Claude Code to build `combined.csv` (a full outer join that keeps every row), `discrepancy_report.md` and a row-count check. Below the prompt come the file names and how the lists are matched. After that, every difference appears with its record id and your decision, grouped by case. The copied text holds the real ids; the page shows them masked.

What is not real. Arcadia Systems, Bridgeway VMS and Keystone HR are fictional, and all the data is synthetic.

## Technical

### The sample

`export_sample.py` reads the warehouse (run `python pipeline/run_pipeline.py` first) and writes the two sample files for the June 2026 close, read by the 00:00 GMT run on 2026-07-01. That is the population compared in [Dashboard #4](https://public.tableau.com/app/profile/thialp/viz/ContingentWorkforceReconciliationArcadiaSystems/Dashboard).

- `bridgeway_2026-06-30.csv` is List A, one row per worker, keyed on `bw_worker_id`.
- `keystone_2026-06-30.csv` is List B, one row per person and active job record, keyed on the Bridgeway worker id that Keystone stores.
- The columns are chosen so each of the dashboard's nine flags shows as a visible difference and nothing else does.
- `flag_map.json` is kept by hand. It holds the as-of date, the dashboard count for each flag, the page cases it appears under and the page count. A test fails unless the page shows 407 differences on 383 records.

### Case rules

`engine.js` runs in the browser and in Node. It pairs columns, matches records and returns differences. `decisions.js` holds the per-difference answers and writes the md.

| Case | Rule |
| --- | --- |
| In List A only, in List B only | The record has rows in one list and none in the other |
| Same id twice | A key with two or more rows in one list (one difference per list) |
| Id written differently | Ids equal after trimming, removing spaces, upper-casing and dropping leading zeros |
| Id blank or mistyped, name matches | Id blank or mistyped, and name and start date match |
| One person under two ids | In a list with start and end dates, two rows with the same name and different keys, one ending the day before the other starts |
| Status differs | The paired status column differs (case and spaces ignored) |
| Date off by a few days | A paired date column differs by 1 to 3 days |
| Date off by more than a few days | A paired date column differs by more than 3 days |
| Other columns differ | Any other paired column differs, or is blank on one side |
| Name written differently | Equal once case, dots and spaces are ignored, "Last, First" turned round, or a letter for a word that starts with it |
| Open after its end date | A paired record says active (Active, Working, Open, Current) with an end date before the as-of date; checked on paired records only |

### Dashboard flags and page cases

Dashboard #4 names flags by what the business sees. The page uses generic case names so it works on any two files, which is why one flag can land in several cases and one case can serve several flags.

| Flag | Dashboard name | Dashboard count | Page case or cases | Page count |
| --- | --- | ---: | --- | ---: |
| F01 | One person, two IDs | 28 | One person under two ids; Status differs | 28 |
| F02 | Bridgeway ID missing or different | 49 | Id blank or mistyped, name matches | 49 |
| F03 | In Bridgeway, not in Keystone | 25 | In List A only | 25 |
| F04 | Order open or billed after the end date | 100 | In List A only; Same id twice; Open after its end date | 100 |
| F05 | Cost center differs | 69 | Other columns differ (cost_center) | 69 |
| F06 | PID still filled after the end date | 48 | In List B only; Status differs | 48 |
| F07 | Two active PID records | 22 | Same id twice | 22 |
| F08 | Working in Bridgeway, ended in Keystone | 54 | Status differs | 54 |
| F09 | Active in Keystone, not working in Bridgeway | 12 | In List B only; Status differs | 12 |
| Total | | 407 | | 407 |

The 407 differences fall on 383 contractors, because a contractor can carry more than one flag.

### Tests

Run from the repository root:

| Command | What it guards |
| --- | --- |
| `python two_lists/test_export_sample.py` | The export: file shapes, the committed CSVs equal a fresh export, and the 407 differences on 383 records tie to `flag_map.json` flag by flag |
| `node --test "two_lists/test/*.test.mjs"` | `engine.test.mjs`: column pairing, CSV quirks (BOM, semicolons, quoted commas, CRLF, blank rows), ids written differently, every case rule, the sample result and speed on two 12,000-row files. `decisions.test.mjs`: answers, group buttons and the written md. `page.test.mjs`: the built page equals its sources, links, sandbox rules, look rules, copy text and the guarded Claude call |
| `python two_lists/build_artifact.py --check` | `artifact/index.html` is the current build of the template and scripts |
| `python two_lists/test/test_page_play.py` | Interaction checks in a real browser (Playwright, Chromium): the zipper, bins, decisions, Copy and layouts. Run locally; CI has no browsers installed |

The quoted glob is needed: the directory form of `node --test` fails on Node 22. CI (`.github/workflows/pipeline.yml`) runs the export, the export tests, drift checks on the two CSVs and `flag_map.json`, the Node tests and the page drift check after the warehouse builds.

### Rebuild

```
python pipeline/run_pipeline.py          # builds the warehouse
python two_lists/export_sample.py        # writes the two sample CSVs
python two_lists/build_artifact.py       # inlines engine.js and decisions.js into artifact/index.html
node --test "two_lists/test/*.test.mjs"
```

Edit `artifact/template.html`, `engine.js` or `decisions.js`, never `artifact/index.html`, which is generated.

### Publishing files

The page is published from files. These are the ones it needs, beside each other:

- `artifact/index.html`
- `artifact/bridgeway_2026-06-30.csv` and `artifact/keystone_2026-06-30.csv` (copied by the build)
- `artifact/img/cw_dashboard.webp`
- `artifact/thumb.png` (1200 x 630), the listing thumbnail linked from the page head

The page asks for the `sample` capability so Claude can review the counts; without it the button is hidden.

I built the page with Claude Code. The numbers tie to the warehouse through the tests above.
