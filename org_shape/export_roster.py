"""
Export the Arcadia Systems roster for the "What shape is your org?" page.

    python org_shape/export_roster.py     # writes org_shape/org_roster.csv

One row per person in the solid-line organization at the report date (2026-06-30), read from
intermediate.int_person_month_end. Employees and contingent workers (called Contractor here)
sit under the CEO; the nine executive officers are included and labelled "Executive officer"
so the page can leave them out of totals. The 12 contingent workers whose manager is not an
employee on that date have no manager in the warehouse and are left out of the file.

Name and title are filled only for people who lead at least one person; everyone else is blank.
Build the warehouse first: python pipeline/run_pipeline.py
"""

from __future__ import annotations

import csv
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "warehouse" / "arcadia.duckdb"
OUT_PATH = Path(__file__).resolve().parent / "org_roster.csv"
AS_OF = "2026-06-30"
COLUMNS = ["person_id", "manager_id", "worker_type", "function", "department", "country", "name", "title"]

SQL = """
WITH p AS (
    SELECT * FROM intermediate.int_person_month_end WHERE month_end_date = CAST(? AS DATE)
),
leaders AS (SELECT DISTINCT manager_worker_id AS person_id FROM p WHERE manager_worker_id IS NOT NULL)
SELECT p.person_id,
       COALESCE(p.manager_worker_id, '')                      AS manager_id,
       CASE WHEN p.is_executive_officer THEN 'Executive officer'
            WHEN p.worker_type = 'Contingent' THEN 'Contractor'
            ELSE p.worker_type END                            AS worker_type,
       COALESCE(p.function_name, '')                          AS function,
       COALESCE(p.department_name, '')                        AS department,
       COALESCE(p.country_code, '')                           AS country,
       CASE WHEN l.person_id IS NULL THEN '' ELSE COALESCE(p.person_name, '') END AS name,
       CASE WHEN l.person_id IS NULL THEN '' ELSE COALESCE(p.job_title, '') END   AS title
FROM p
LEFT JOIN leaders AS l ON l.person_id = p.person_id
WHERE p.manager_worker_id IS NOT NULL OR p.person_id = 'W100001'   -- drops contingent workers with no manager
ORDER BY p.person_id
"""


def export(con) -> list[dict]:
    cur = con.execute(SQL, [AS_OF])
    return [dict(zip(COLUMNS, row)) for row in cur.fetchall()]


def main() -> None:
    con = duckdb.connect(str(DB_PATH), read_only=True)
    rows = export(con)
    con.close()
    with open(OUT_PATH, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    print(f"Wrote {len(rows):,} rows to {OUT_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
