"""
Export the sample files for the "How many seats can you fill?" page.

    python seats/export_sample.py     # writes the four CSVs below, next to this file

    seats_2026-06-30.csv        One row per employee seat on Jun 30, 2026 (31,280): who sits in it, or
                                whether it is frozen, waiting for approval or hiring now.
    people_2026-06-30.csv       One row per employee in a seat on Jun 30, 2026 (30,005).
    candidates_2026-06-30.csv   One row per applicant on a seat hiring now, at their stage on Jun 30.
                                The warehouse records an applicant's worker ID only once they are
                                hired, so internal applicants carry no current seat in the sample;
                                the page still reads a current_seat_id column from a visitor's file.
    fills_2026-06-30.csv        One row per job approved Jul 1, 2025 to Jun 30, 2026 and not filled the
                                day it was approved (6,182): approval, fill and cancellation dates as
                                known on Jun 30. The page computes time to fill from it.

Scope and rules are dashboard #5's: employee seats only, executive officers (D-901) excluded, report
date Jun 30, 2026. Everything is cut as of that day: a candidate's stage is the last stage dated on or
before it (final_status is never read, because it records what happened later), and an approval,
fill or cancellation dated after it is blank.

Reads the committed raw and mart CSVs, so it needs no warehouse build. Arcadia Systems is fictional;
all data is synthetic.
"""

from __future__ import annotations

import csv
from pathlib import Path

import duckdb

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
RAW, MARTS = ROOT / "data" / "raw", ROOT / "data" / "marts"
AS_OF = "2026-06-30"
EXEC = "D-901"
FILLS_FROM = "2025-07-01"

FILES = {
    "seats": ["seat_id", "person_id", "status", "approved_date", "empty_since", "group", "department",
              "level", "location", "fte", "worker_type"],
    "people": ["person_id", "seat_id", "fte", "start_date", "worker_type"],
    "candidates": ["candidate_id", "seat_id", "stage", "stage_date", "source", "is_internal"],
    "fills": ["job_id", "seat_id", "level", "approved_date", "filled_date", "cancelled_date"],
}

SETUP = """
CREATE TABLE pos AS                      -- each employee seat as it stood on the report date
SELECT position_id, status, department_id, location_id, CAST(job_level AS INT) AS level, fte, worker_type
FROM raw_dim_position
WHERE CAST(effective_start_date AS DATE) <= $d
  AND (effective_end_date IS NULL OR CAST(effective_end_date AS DATE) >= $d)
  AND worker_type = 'Employee' AND status IN ('Filled', 'Open', 'Frozen') AND department_id <> $exec;

CREATE TABLE asg AS                      -- who sits in each seat on the report date
SELECT position_id, worker_id, CAST(start_date AS DATE) AS start_date
FROM raw_fact_position_assignment
WHERE CAST(start_date AS DATE) <= $d AND (end_date IS NULL OR CAST(end_date AS DATE) >= $d)
  AND worker_type = 'Employee';

CREATE TABLE req AS
SELECT requisition_id, position_id, department_id, CAST(job_level AS INT) AS level,
       CAST(opened_date AS DATE) AS opened, CAST(approved_date AS DATE) AS appr,
       CAST(NULLIF(filled_date, '') AS DATE) AS filled, CAST(NULLIF(cancelled_date, '') AS DATE) AS canc
FROM raw_fact_requisition;

CREATE TABLE hiring_now AS               -- dashboard #5's "waiting": approved, not an immediate refill,
SELECT * FROM req                        -- not filled or cancelled by the report date
WHERE department_id <> $exec AND appr <= $d
  AND NOT (filled IS NOT NULL AND filled = appr)
  AND (filled IS NULL OR filled > $d) AND (canc IS NULL OR canc > $d);

CREATE TABLE vac AS                      -- the empty seats, with their open requisition if any
SELECT position_id, status, status_since, vacated_date, open_requisition_id,
       CAST(requisition_approved_date AS DATE) AS ra
FROM mart_vacancy_pool
WHERE month_end_date = $d AND worker_type = 'Employee' AND department_id <> $exec;
"""

SEATS_SQL = """
SELECT p.position_id AS seat_id, COALESCE(a.worker_id, '') AS person_id,
       CASE WHEN a.worker_id IS NOT NULL THEN 'Filled' ELSE v.status END AS status,
       CASE WHEN h.requisition_id IS NOT NULL THEN CAST(v.ra AS VARCHAR) ELSE '' END AS approved_date,
       CASE WHEN a.worker_id IS NULL THEN CAST(COALESCE(v.vacated_date, v.status_since) AS VARCHAR) ELSE '' END AS empty_since,
       dep.function AS "group", dep.department_name AS department, 'L' || p.level AS level,
       loc.office_name AS location, CAST(p.fte AS VARCHAR) AS fte, p.worker_type
FROM pos AS p
LEFT JOIN asg AS a USING (position_id)
LEFT JOIN vac AS v USING (position_id)
LEFT JOIN hiring_now AS h ON h.requisition_id = v.open_requisition_id
JOIN raw_dim_department AS dep ON dep.department_id = p.department_id
JOIN raw_dim_location AS loc ON loc.location_id = p.location_id
ORDER BY dep.function, dep.department_name, p.position_id
"""

PEOPLE_SQL = """
SELECT a.worker_id AS person_id, a.position_id AS seat_id, CAST(p.fte AS VARCHAR) AS fte,
       CAST(a.start_date AS VARCHAR) AS start_date, p.worker_type
FROM asg AS a JOIN pos AS p USING (position_id)
ORDER BY a.worker_id
"""

CANDIDATES_SQL = """
WITH e AS (
    SELECT candidate_id, stage, CAST(stage_order AS INT) AS so, CAST(stage_date AS DATE) AS sd
    FROM raw_fact_candidate_stage_event WHERE CAST(stage_date AS DATE) <= $d
),
last AS (SELECT candidate_id, ARG_MAX(stage, so) AS stage, ARG_MAX(sd, so) AS sd FROM e GROUP BY 1)
SELECT k.candidate_id, h.position_id AS seat_id, l.stage, CAST(l.sd AS VARCHAR) AS stage_date,
       k.candidate_source AS source, LOWER(k.is_internal) AS is_internal
FROM raw_dim_candidate AS k
JOIN last AS l USING (candidate_id)
JOIN hiring_now AS h USING (requisition_id)
ORDER BY h.position_id, k.candidate_id
"""

FILLS_SQL = """
SELECT requisition_id AS job_id, position_id AS seat_id, 'L' || level AS level,
       CAST(appr AS VARCHAR) AS approved_date,
       CASE WHEN filled <= $d THEN CAST(filled AS VARCHAR) ELSE '' END AS filled_date,
       CASE WHEN canc <= $d AND (filled IS NULL OR filled > $d) THEN CAST(canc AS VARCHAR) ELSE '' END AS cancelled_date
FROM req
WHERE department_id <> $exec AND appr BETWEEN CAST($f AS DATE) AND $d
  AND NOT (filled IS NOT NULL AND filled = appr)
ORDER BY appr, requisition_id
"""


def connect() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect()
    for t in ("dim_position", "fact_position_assignment", "fact_requisition", "dim_candidate",
              "fact_candidate_stage_event", "dim_department", "dim_location"):
        c.execute(f"CREATE VIEW raw_{t} AS SELECT * FROM read_csv('{RAW / (t + '.csv')}', header=true, all_varchar=true)")
    c.execute(f"CREATE VIEW mart_vacancy_pool AS SELECT * FROM read_csv('{MARTS / 'mart_vacancy_pool.csv'}', header=true)")
    params = {"d": AS_OF, "exec": EXEC}
    for stmt in SETUP.split(";"):
        if stmt.strip():
            c.execute(stmt.replace("$d", f"DATE '{AS_OF}'"), {k: v for k, v in params.items() if k != "d" and f"${k}" in stmt})
    return c


def _rows(c, sql: str, columns: list[str]) -> list[dict]:
    sql = sql.replace("$d", f"DATE '{AS_OF}'")
    args = {k: v for k, v in {"exec": EXEC, "f": FILLS_FROM}.items() if f"${k}" in sql}
    return [dict(zip(columns, ["" if v is None else str(v) for v in row])) for row in c.execute(sql, args).fetchall()]


def export(c=None) -> dict[str, list[dict]]:
    c = c or connect()
    return {
        "seats": _rows(c, SEATS_SQL, FILES["seats"]),
        "people": _rows(c, PEOPLE_SQL, FILES["people"]),
        "candidates": _rows(c, CANDIDATES_SQL, FILES["candidates"]),
        "fills": _rows(c, FILLS_SQL, FILES["fills"]),
    }


def path_for(name: str) -> Path:
    return HERE / f"{name}_{AS_OF}.csv"


def main() -> None:
    out = export()
    for name, rows in out.items():
        with open(path_for(name), "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=FILES[name], lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
        print(f"Wrote {len(rows):,} rows to {path_for(name).relative_to(ROOT)}")


if __name__ == "__main__":
    main()
