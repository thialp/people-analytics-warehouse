"""
Artifact 3 ("How many seats can you fill?") spikes, run before any design.
Reads the committed raw and mart CSVs; report date and exclusions as dashboard #5.
Arcadia Systems is fictional; all data is synthetic.

    python seats/spike.py
"""
from pathlib import Path
import duckdb

ROOT = Path(__file__).resolve().parents[1]
RAW, M = ROOT / "data" / "raw", ROOT / "data" / "marts"
D, EXEC = "2026-06-30", "D-901"
c = duckdb.connect()
for t in ("fact_requisition", "dim_candidate", "fact_candidate_stage_event", "ref_report_quarter"):
    c.execute(f"CREATE VIEW {t} AS SELECT * FROM read_csv('{RAW / (t + '.csv')}', header=true, all_varchar=true)")
for t in ("mart_vacancy_pool", "mart_pid_month_end", "mart_fill_survival"):
    c.execute(f"CREATE VIEW {t} AS SELECT * FROM read_csv('{M / (t + '.csv')}', header=true)")

c.execute(f"""CREATE TABLE req AS SELECT requisition_id, position_id, req_type, department_id, CAST(job_level AS INT) grade,
    CAST(approved_date AS DATE) appr, CAST(NULLIF(filled_date,'') AS DATE) filled, CAST(NULLIF(cancelled_date,'') AS DATE) canc
    FROM fact_requisition""")
c.execute(f"""CREATE TABLE waiting AS SELECT * FROM req WHERE department_id <> '{EXEC}' AND appr <= DATE '{D}'
    AND NOT (filled IS NOT NULL AND filled = appr) AND (filled IS NULL OR filled > DATE '{D}')
    AND (canc IS NULL OR canc > DATE '{D}')""")

print("1. Hiring now (approved, waiting on", D, "executives excluded):", c.sql("SELECT COUNT(*) FROM waiting").fetchone()[0], " target 902")

print("\n2. Seats on", D, "(employee)")
print(c.sql(f"""SELECT pid_kind, SUM(pids) FILTER (WHERE department_id <> '{EXEC}') AS no_exec, SUM(pids) AS with_exec
    FROM mart_pid_month_end WHERE month_end_date = DATE '{D}' AND worker_type = 'Employee' GROUP BY 1 ORDER BY 1"""))
c.execute(f"""CREATE TABLE vac AS SELECT v.*, w.requisition_id IS NOT NULL AS is_waiting, w2.requisition_id AS any_req,
    CAST(v.requisition_approved_date AS DATE) AS ra
    FROM mart_vacancy_pool v
    LEFT JOIN waiting w ON w.requisition_id = v.open_requisition_id
    LEFT JOIN req w2 ON w2.requisition_id = v.open_requisition_id
    WHERE v.month_end_date = DATE '{D}' AND v.worker_type = 'Employee'""")
print(c.sql(f"""SELECT department_id = '{EXEC}' AS exec, status, vacated_by = 'Never filled' AS new_pid,
    open_requisition_id IS NOT NULL AS has_req, ra <= DATE '{D}' AS req_approved, is_waiting, COUNT(*) n
    FROM vac GROUP BY ALL ORDER BY ALL"""))
print("Waiting requisitions whose seat is not an empty seat in the vacancy pool:",
      c.sql("SELECT COUNT(*) FROM waiting w WHERE NOT EXISTS (SELECT 1 FROM vac v WHERE v.open_requisition_id = w.requisition_id)").fetchone()[0])

print("\n3. Candidates on the waiting seats, as of", D)
c.execute(f"""CREATE TABLE cand AS
    WITH e AS (SELECT candidate_id, stage, CAST(stage_order AS INT) so, CAST(stage_date AS DATE) sd FROM fact_candidate_stage_event
               WHERE CAST(stage_date AS DATE) <= DATE '{D}'),
         last AS (SELECT candidate_id, ARG_MAX(stage, so) stage FROM e GROUP BY 1)
    SELECT k.candidate_id, k.requisition_id, k.is_internal, l.stage FROM dim_candidate k JOIN last l USING (candidate_id)
    JOIN waiting w USING (requisition_id)""")
print(c.sql("SELECT stage, COUNT(*) candidates FROM cand GROUP BY 1 ORDER BY 2 DESC"))
c.execute("""CREATE TABLE furthest AS SELECT w.requisition_id,
    MAX(CASE k.stage WHEN 'Applied' THEN 1 WHEN 'Screen' THEN 2 WHEN 'Interview' THEN 3 WHEN 'Offer' THEN 4 END) AS f
    FROM waiting w LEFT JOIN cand k USING (requisition_id) GROUP BY 1""")
print(c.sql("""SELECT COALESCE(['Applied','Screen','Interview','Offer'][f], 'No one yet') furthest_active_stage, COUNT(*) seats
    FROM furthest GROUP BY 1 ORDER BY ANY_VALUE(COALESCE(f,0))"""))
print("Active candidates (Applied to Offer):", c.sql("SELECT COUNT(*) FROM cand WHERE stage IN ('Applied','Screen','Interview','Offer')").fetchone()[0])

print("\n4. Time to fill, Kaplan-Meier over the last four quarters (from mart_fill_survival, the #5 method)")
def km(band=None):
    b = f"AND level_band = '{band}'" if band else ""
    rows = c.sql(f"SELECT days_to, SUM(at_risk), SUM(filled) FROM mart_fill_survival WHERE cohort_quarter_offset >= -3 "
                 f"AND department_id <> '{EXEC}' {b} GROUP BY 1 ORDER BY 1").fetchall()
    s, out = 1.0, [(0, 0.0)]
    for d, r, f in rows:
        s *= 1 - f / r if r else 1
        out.append((d + 1, 1 - s))
    prev, med = out[0], None
    for d, v in out[1:]:
        if v >= .5:
            med = prev[0] + (.5 - prev[1]) / (v - prev[1]) * (d - prev[0]); break
        prev = (d, v)
    w90 = [v for d, v in out if d <= 90][-1]
    return med, w90
for band in (None, "L1-L2", "L3-L4", "L5-L6", "L7+"):
    med, w90 = km(band)
    print(f"  {band or 'All levels':10} median {med:.0f} days ({med:.3f}), within 90 days {w90*100:.1f}%")

print("\n5. Fills file for the browser: requisitions approved in the last four quarters, not immediate")
c.execute(f"""CREATE TABLE fills AS SELECT requisition_id, position_id, grade, appr,
    CASE WHEN filled <= DATE '{D}' THEN filled END AS filled_on,
    CASE WHEN canc <= DATE '{D}' AND (filled IS NULL OR filled > DATE '{D}') THEN canc END AS cancelled_on
    FROM req WHERE department_id <> '{EXEC}' AND appr BETWEEN DATE '2025-07-01' AND DATE '{D}' AND NOT (filled IS NOT NULL AND filled = appr)""")
print("  rows:", c.sql("SELECT COUNT(*) FROM fills").fetchone()[0])
def km_rows(band=None):
    # rebuild from row-level dates exactly as forecast/fill_model.person_periods + survival do (10-day periods, k < 21)
    b = f"AND CASE WHEN grade<=2 THEN 'L1-L2' WHEN grade<=4 THEN 'L3-L4' WHEN grade<=6 THEN 'L5-L6' ELSE 'L7+' END = '{band}'" if band else ""
    rows = c.sql(f"""WITH r AS (SELECT *, filled_on IS NOT NULL AS f,
            CASE WHEN filled_on IS NOT NULL THEN DATE_DIFF('day', appr, filled_on) // 10 + 1
                 ELSE (DATE_DIFF('day', appr, COALESCE(cancelled_on, DATE '{D}')) + 1) // 10 END AS n,
            DATE_DIFF('day', appr, filled_on) // 10 AS fk FROM fills WHERE TRUE {b}),
        p AS (SELECT k, CASE WHEN f AND k = fk THEN 1 ELSE 0 END AS hit FROM r, range(n) t(k) WHERE k < 21)
        SELECT k * 10 + 9, COUNT(*), SUM(hit) FROM p GROUP BY 1 ORDER BY 1""").fetchall()
    s, out = 1.0, [(0, 0.0)]
    for d, r, f in rows:
        s *= 1 - f / r
        out.append((d + 1, 1 - s))
    prev = out[0]
    for d, v in out[1:]:
        if v >= .5:
            med = prev[0] + (.5 - prev[1]) / (v - prev[1]) * (d - prev[0]); break
        prev = (d, v)
    return med, [v for d, v in out if d <= 90][-1]
for band in (None, "L1-L2", "L3-L4", "L5-L6", "L7+"):
    med, w90 = km_rows(band)
    print(f"  from the file {band or 'All levels':10} median {med:.0f} days ({med:.3f}), within 90 days {w90*100:.1f}%")
