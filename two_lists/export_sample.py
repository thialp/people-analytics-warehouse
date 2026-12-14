"""
Export the sample pair for the "Do your two lists agree?" page.

    python two_lists/export_sample.py     # writes the two CSVs below, next to this file

    bridgeway_2026-06-30.csv   List A: Bridgeway VMS, one row per worker (key bw_worker_id)
    keystone_2026-06-30.csv    List B: Keystone HR, one row per person and active job record
                               (key: the Bridgeway worker ID Keystone stores)

The close is the June 2026 month-end, read by the 00:00 GMT run on 2026-07-01: the population
Dashboard #4 compares. Each file holds what its own system shows at the close:

  Bridgeway   every worker in int_cw_reconciliation_snapshot that Bridgeway holds (working, or
              ended while Keystone still shows them active), plus every worker with an order
              still open 16 days or more after its last day (int_cw_discrepancy CW04) or billed
              for a month after it (CW11): one extra row per worker, for that order. And the earlier
              engagement of each person who came back under a second ID (CW07), as Bridgeway holds it.
              status is Active while the worker is working or has an order still open, else
              Inactive; cost_center is the one on the latest change Bridgeway sent.
  Keystone    every person in int_cw_reconciliation_snapshot that Keystone holds (the record in
              effect at the close), plus every person whose active job record is on a PID the
              PID ledger shows they left (the comparison behind flag F06), and the person Keystone
              holds for each earlier engagement in the Bridgeway file.
              One row per active job record, so a person with two active records has two rows.

Columns are chosen so each of the dashboard's 9 flags shows as a difference between the files,
and nothing else does: Keystone carries no contract end date or supplier, because a date-only
difference while both systems show the person active, and a supplier spelled another way, are
not flags. Build the warehouse first: python pipeline/run_pipeline.py
"""

from __future__ import annotations

import csv
from pathlib import Path

import duckdb

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DB_PATH = ROOT / "warehouse" / "arcadia.duckdb"
CLOSE = "2026-06-30"
BW_PATH = HERE / f"bridgeway_{CLOSE}.csv"
KS_PATH = HERE / f"keystone_{CLOSE}.csv"
BW_COLUMNS = ["bw_worker_id", "first_name", "last_name", "supplier", "start_date", "end_date", "status", "cost_center"]
KS_COLUMNS = ["person_id", "bw_worker_id", "first_name", "last_name", "start_date", "status", "cost_center", "position_id"]

BW_SQL = """
WITH snap AS (
    SELECT * FROM intermediate.int_cw_reconciliation_snapshot
    WHERE month_end_date = CAST($close AS DATE) AND bw_service_order_id IS NOT NULL
),
held AS (    -- the worker as Bridgeway holds them: working, or ended
    SELECT s.bw_worker_id, s.bw_contract_start_date AS start_date, s.bw_contract_end_date AS end_date,
           CASE WHEN s.bw_working THEN 'Active' ELSE 'Inactive' END AS status,
           s.bw_cost_center_id AS cost_center, 0 AS extra
    FROM snap AS s
),
late_orders AS (    -- an order still open after the last day, or billed for a month after it
    SELECT d.bw_worker_id, d.discrepancy_code, d.service_order_id
    FROM intermediate.int_cw_discrepancy AS d
    WHERE d.month_end_date = CAST($close AS DATE) AND d.discrepancy_code IN ('CW04', 'CW11')
    QUALIFY ROW_NUMBER() OVER (PARTITION BY d.bw_worker_id ORDER BY d.since_date, d.service_order_id) = 1
),
orders_done AS (    -- each worker's last day and cost center, over approved or closed orders
    SELECT o.bw_worker_id, MAX(r.assignment_end_date) AS last_day,
           ARG_MAX(r.cost_center_code, r.assignment_end_date) AS cost_center
    FROM staging.stg_bw_service_order AS o
    JOIN staging.stg_bw_service_order_revision AS r ON r.service_order_id = o.service_order_id AND r.is_current
    WHERE r.status IN ('Approved', 'Closed')
    GROUP BY 1
),
earlier AS (    -- the earlier engagement of a person who came back under a second ID (CW07)
    SELECT e.bw_worker_id, e.original_start_date AS start_date, d.last_day AS end_date,
           'Inactive' AS status, d.cost_center, 2 AS extra
    FROM intermediate.int_cw_discrepancy AS c
    JOIN staging.stg_bw_contingent_worker AS w ON w.bw_worker_id = c.bw_worker_id
    JOIN staging.stg_bw_contingent_worker AS e
      ON e.first_name = w.first_name AND e.last_name = w.last_name AND e.supplier_id = w.supplier_id
     AND e.bw_worker_id <> w.bw_worker_id
    JOIN orders_done AS d ON d.bw_worker_id = e.bw_worker_id AND d.last_day + 1 = w.original_start_date
    WHERE c.month_end_date = CAST($close AS DATE) AND c.discrepancy_code = 'CW07'
      AND e.bw_worker_id NOT IN (SELECT bw_worker_id FROM snap)
),
late AS (
    SELECT l.bw_worker_id, w.original_start_date AS start_date, r.assignment_end_date AS end_date,
           CASE WHEN r.status = 'Approved' THEN 'Active' ELSE 'Inactive' END AS status,
           r.cost_center_code AS cost_center, 1 AS extra
    FROM late_orders AS l
    JOIN staging.stg_bw_contingent_worker AS w USING (bw_worker_id)
    JOIN staging.stg_bw_service_order_revision AS r
      ON r.service_order_id = l.service_order_id
     AND r.effective_start_date <= CAST($close AS DATE) AND r.effective_end_date_filled >= CAST($close AS DATE)
)
SELECT x.bw_worker_id, w.first_name, w.last_name, sp.supplier_name AS supplier,
       CAST(x.start_date AS VARCHAR) AS start_date, COALESCE(CAST(x.end_date AS VARCHAR), '') AS end_date,
       x.status, COALESCE(x.cost_center, '') AS cost_center
FROM (SELECT * FROM held UNION ALL SELECT * FROM late UNION ALL SELECT * FROM earlier) AS x
JOIN staging.stg_bw_contingent_worker AS w USING (bw_worker_id)
LEFT JOIN staging.stg_bw_supplier AS sp ON sp.supplier_id = w.supplier_id
ORDER BY x.bw_worker_id, x.extra
"""

KS_SQL = """
WITH snap AS (
    SELECT ks_record_id FROM intermediate.int_cw_reconciliation_snapshot
    WHERE month_end_date = CAST($close AS DATE) AND ks_exists
),
jobs AS (    -- active job records at the close
    SELECT person_id, position_id, empl_rcd
    FROM staging.stg_ks_cw_job
    WHERE job_status = 'Active' AND effective_start_date <= CAST($close AS DATE)
      AND effective_end_date_filled >= CAST($close AS DATE)
),
left_pid AS (    -- an active job record on a PID the PID ledger no longer gives the person
    SELECT j.person_id FROM jobs AS j
    WHERE NOT EXISTS (SELECT 1 FROM staging.stg_cw_position_assignment AS a
                      WHERE a.worker_id = j.person_id AND a.position_id = j.position_id
                        AND a.start_date <= CAST($close AS DATE) AND a.end_date_filled >= CAST($close AS DATE))
),
earlier AS (    -- the person Keystone holds for each earlier engagement in the Bridgeway file
    SELECT e.bw_worker_id
    FROM intermediate.int_cw_discrepancy AS c
    JOIN staging.stg_bw_contingent_worker AS w ON w.bw_worker_id = c.bw_worker_id
    JOIN staging.stg_bw_contingent_worker AS e
      ON e.first_name = w.first_name AND e.last_name = w.last_name AND e.supplier_id = w.supplier_id
     AND e.bw_worker_id <> w.bw_worker_id
    JOIN (SELECT o.bw_worker_id, MAX(r.assignment_end_date) AS last_day
          FROM staging.stg_bw_service_order AS o
          JOIN staging.stg_bw_service_order_revision AS r ON r.service_order_id = o.service_order_id AND r.is_current
          WHERE r.status IN ('Approved', 'Closed') GROUP BY 1) AS d
      ON d.bw_worker_id = e.bw_worker_id AND d.last_day + 1 = w.original_start_date
    WHERE c.month_end_date = CAST($close AS DATE) AND c.discrepancy_code = 'CW07'
),
records AS (    -- the record in effect: everyone the snapshot holds, anyone holding a PID they left,
                -- and the earlier engagements
    SELECT k.* FROM staging.stg_ks_contingent_worker AS k
    WHERE k.ks_record_id IN (SELECT ks_record_id FROM snap)
       OR (k.bw_worker_id IN (SELECT bw_worker_id FROM earlier) AND k.effective_end_date IS NULL
           AND k.ks_record_id NOT IN (SELECT ks_record_id FROM snap))
       OR (k.person_id IN (SELECT person_id FROM left_pid)
           AND k.effective_start_date <= CAST($close AS DATE) AND k.effective_end_date_filled >= CAST($close AS DATE))
)
SELECT k.person_id, COALESCE(k.bw_worker_id, '') AS bw_worker_id, k.first_name, k.last_name,
       CAST(k.contract_start_date AS VARCHAR) AS start_date, k.status,
       COALESCE(k.cost_center_id, '') AS cost_center, COALESCE(j.position_id, '') AS position_id
FROM records AS k
LEFT JOIN jobs AS j USING (person_id)
ORDER BY k.bw_worker_id = '' OR k.bw_worker_id IS NULL, k.bw_worker_id, k.person_id, j.empl_rcd
"""


def _rows(con, sql: str, columns: list[str]) -> list[dict]:
    cur = con.execute(sql, {"close": CLOSE})
    return [dict(zip(columns, row)) for row in cur.fetchall()]


def export(con) -> tuple[list[dict], list[dict]]:
    """Return (bridgeway_rows, keystone_rows) as lists of dicts of strings."""
    return _rows(con, BW_SQL, BW_COLUMNS), _rows(con, KS_SQL, KS_COLUMNS)


def _write(path: Path, columns: list[str], rows: list[dict]) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=columns, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    print(f"Wrote {len(rows):,} rows to {path.relative_to(ROOT)}")


def main() -> None:
    con = duckdb.connect(str(DB_PATH), read_only=True)
    bw, ks = export(con)
    con.close()
    _write(BW_PATH, BW_COLUMNS, bw)
    _write(KS_PATH, KS_COLUMNS, ks)


if __name__ == "__main__":
    main()
