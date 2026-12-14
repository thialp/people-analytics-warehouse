"""
Python mirror of the page's case rules, used only to prove the sample ties to Dashboard #4.

    compare(a_rows, b_rows, pairs, key_a, key_b) -> list of differences

a_rows, b_rows   lists of dicts (one per CSV row, values as strings)
pairs            [(column_in_a, column_in_b), ...]: the shared columns to compare, key excluded
key_a, key_b     the key column in each list

Each difference is a dict: case, record (the match key the record is known by), a (row indexes
in A), b (row indexes in B). A record can carry several differences.

How rows are matched, in order:
  1. Exact key. A pair whose names disagree (every paired person-name column, see is_person_name, read as the
     same name as described under name_written_differently) is not a match: the row goes on to step 3.
  2. Key written differently (also an exact match whose keys differ only by a space at either end): equal after trimming, removing spaces, upper-casing and dropping
     leading zeros in each run of digits ("0012" and "12", " w10158" and "W10158").
  3. Name and start date: rows still alone, or with a blank key, pair when their names and start
     date match exactly one row on the other side.
  4. Whatever is left is in A only or in B only.

The cases (ids fixed by ruling R1):
  in_a_only, in_b_only        a record with rows in one list only
  same_id_twice               a key with two or more rows in one list (one difference per list)
  id_written_differently      matched in step 2
  id_blank_or_mistyped_name_match   matched in step 3: id blank or mistyped, name and start
                              date match
  status_differs              the paired status column differs (case and spaces ignored)
  date_off_small              a paired date column differs by 1 to 3 days
  date_off_large              ... by more than 3 days
  name_written_differently    a name column that reads as the same name: equal once case, dots and
                              spaces are ignored, "Last, First" turned round, or a letter for a word
                              that starts with it ("D. Quist", "Dara Quist"). The same test decides
                              whether two rows with one key are one record.
  field_differs:<column>      any other paired column differs, or is blank on one side
  same_person_two_ids         one person under two keys: in a list with a start and an end date
                              column, two rows with the same name and different keys, one ending
                              the day before the other starts (counted on the later row's record). Pairs are one to one
                              (R9): an earlier row links to at most one later row, a later row is used
                              once, the first unused in file order. Rows with a blank name never pair.
  same_row:open_after_end     a paired record whose compared row says active (Active, Working,
                              Open, Current) with an end date before the as-of date; skipped when
                              as_of is None (a blank end is open-ended and never before it), and never run on rows in one list only
When a key has several rows in one list, the row with the latest end date is compared (when the
list has an end column; a blank end is open-ended and ranks as the latest, ruling R6); otherwise,
or on a tie, the row that agrees with the other list on the most paired columns, then the first
row. Dates parse as yyyy-mm-dd or m/d/yyyy; any other value is text. The end column is the first
column with end or finish as a whole word in its name that holds a date in any row.
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import date

_ISO = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
_US = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{4})$")


def norm_key(value: str) -> str:
    s = re.sub(r"\s+", "", str(value or "")).upper()
    return re.sub(r"(?<!\d)0+(?=\d)", "", s)


def loose(value: str) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip().lower())


def norm_name(value: str) -> str:
    return re.sub(r"\s+", " ", str(value or "").replace(".", " ").strip().lower())


def parse_date(v):
    """A date from yyyy-mm-dd or m/d/yyyy, else None (anything else is text)."""
    s = str(v or "").strip()
    m = _ISO.match(s)
    parts = (m.group(1), m.group(2), m.group(3)) if m else None
    if not m:
        m = _US.match(s)
        parts = (m.group(3), m.group(1), m.group(2)) if m else None
    if not parts:
        return None
    try:
        return date(int(parts[0]), int(parts[1]), int(parts[2]))
    except ValueError:
        return None


def name_tokens(value: str):
    """Words of a name: lower case, dots as spaces, "Last, First" turned round."""
    s = str(value or "").strip().lower().replace(".", " ")
    if "," in s:
        parts = s.split(",")
        s = " ".join(parts[1:]) + " " + parts[0]
    return s.split()


def name_compatible(a: str, b: str) -> bool:
    """Same words once case, dots and spaces are ignored, "Last, First" is turned round and a
    single letter stands for a word that starts with it ("D. Quist" and "Dara Quist")."""
    x, y = name_tokens(a), name_tokens(b)
    if len(x) != len(y):
        return False
    return all(p == q or (len(p) == 1 and q.startswith(p)) or (len(q) == 1 and p.startswith(q))
               for p, q in zip(x, y))


def _is_date(v: str) -> bool:
    return parse_date(v) is not None


def _days(a: str, b: str) -> int:
    return abs((parse_date(a) - parse_date(b)).days)


OPEN_END = 10 ** 9


def end_rank(value) -> int:
    """Rank of an end value for "latest end": a blank is open-ended and ranks latest (R6),
    a date ranks by its day number, text ranks below every date."""
    s = str(value or "").strip()
    if not s:
        return OPEN_END
    d = parse_date(s)
    return d.toordinal() if d else -1


ACTIVE = {"active", "working", "open", "current"}


_END_WORDS = {"end", "ended", "ending", "finish", "finished"}


def _is_end_name(col: str) -> bool:
    """The column name has end or finish as a whole word ("end_date", "Contract End", "endDate")."""
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", str(col))
    return any(w in _END_WORDS for w in re.split(r"[^A-Za-z0-9]+", spaced.lower()) if w)


def _end_column(rows):
    """The first column whose name says end and that holds a date in any row, or None."""
    if not rows:
        return None
    for col in rows[0]:
        if _is_end_name(col) and any(_is_date(r[col]) for r in rows):
            return col
    return None


# Column roles come from the whole column name, as in engine.js (isPersonName, isStatusName). Names are compared
# after lower case and removing everything but letters and digits; synonyms map to the first name in their group.
_NAME_SYNONYMS = {"givenname": "firstname", "forename": "firstname", "first": "firstname",
                  "surname": "lastname", "familyname": "lastname", "last": "lastname",
                  "workerstatus": "status", "employmentstatus": "status", "assignmentstatus": "status"}
_PERSON_NAMES = {"name", "fullname", "firstname", "lastname", "workername", "employeename", "personname"}


def _canon(col: str) -> str:
    n = re.sub(r"[^a-z0-9]", "", str(col).lower())
    return _NAME_SYNONYMS.get(n, n)


def _words(col: str) -> list:
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", str(col))
    spaced = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", spaced)
    return [w for w in re.split(r"[^a-z0-9]+", spaced.lower()) if w]


def is_person_name(col: str) -> bool:
    """A person's name column: name, full_name, first_name, last_name (and synonyms), worker/employee/person name.
    manager_name, supplier_name and department_name are ordinary columns."""
    return _canon(col) in _PERSON_NAMES


def is_status_name(col: str) -> bool:
    """A status column: a status synonym or "status" as a whole word. state and work_state are not statuses."""
    return _canon(col) == "status" or "status" in _words(col)


def compare(a_rows, b_rows, pairs, key_a, key_b, as_of=None):
    names = [(ca, cb) for ca, cb in pairs if is_person_name(ca)]
    starts = [(ca, cb) for ca, cb in pairs if re.search(r"start|begin|hire", ca, re.I)]
    status = [(ca, cb) for ca, cb in pairs if is_status_name(ca)]

    def name_of(row, side):
        return tuple(norm_name(row[c[side]]) for c in names)

    def same_name(ia, ib):
        return all(name_compatible(a_rows[ia][ca], b_rows[ib][cb]) for ca, cb in names)

    def agree(ia, ib):
        return sum(loose(a_rows[ia][ca]) == loose(b_rows[ib][cb]) for ca, cb in pairs)

    ends = (_end_column(a_rows), _end_column(b_rows))
    status_cols = (status[0][0], status[0][1]) if status else (None, None)
    as_of_date = parse_date(as_of)
    diffs = []

    def add(case, record, a, b):
        diffs.append({"case": case, "record": record, "a": list(a), "b": list(b)})

    def field_diffs(record, ia, ib):
        ra, rb = a_rows[ia], b_rows[ib]
        for ca, cb in pairs:
            va, vb = str(ra[ca]).strip(), str(rb[cb]).strip()
            if va == vb:
                continue
            if (ca, cb) in status:
                if loose(va) != loose(vb):
                    add("status_differs", record, [ia], [ib])
            elif va and vb and _is_date(va) and _is_date(vb):
                if parse_date(va) == parse_date(vb):
                    continue
                add("date_off_small" if _days(va, vb) <= 3 else "date_off_large", record, [ia], [ib])
            elif (ca, cb) in names and va and vb and name_compatible(va, vb):
                add("name_written_differently", record, [ia], [ib])
            elif loose(va) != loose(vb):
                add(f"field_differs:{ca}", record, [ia], [ib])

    def settle(record, a_idx, b_idx, how=None):
        """One record: rows of A and rows of B known by one key."""
        if len(a_idx) > 1:
            add("same_id_twice", record, a_idx, [])
        if len(b_idx) > 1:
            add("same_id_twice", record, [], b_idx)
        if a_idx and b_idx:
            def latest(rows, idx, side):
                end = ends[side]
                return end_rank(rows[idx][end]) if end else 0

            ia, ib = max(((i, j) for i in a_idx for j in b_idx),
                         key=lambda p: (latest(a_rows, p[0], 0), latest(b_rows, p[1], 1), agree(*p), -p[0], -p[1]))
            if not how and str(a_rows[ia][key_a]) != str(b_rows[ib][key_b]):
                how = "id_written_differently"  # equal after trimming, written differently (a stray space)
            if how:
                add(how, record, [ia], [ib])
            field_diffs(record, ia, ib)
            if as_of_date:
                for side, row in ((0, a_rows[ia]), (1, b_rows[ib])):
                    end, st = ends[side], status_cols[side]
                    if end and st and loose(row[st]) in ACTIVE and _is_date(row[end]) and parse_date(row[end]) < as_of_date:
                        add("same_row:open_after_end", record, [ia] if side == 0 else [], [ib] if side == 1 else [])
        elif a_idx:
            add("in_a_only", record, a_idx, [])
        else:
            add("in_b_only", record, [], b_idx)

    # 1. exact key
    ga, gb = defaultdict(list), defaultdict(list)
    pool_a, pool_b = [], []
    for i, r in enumerate(a_rows):
        k = str(r[key_a]).strip()
        (ga[k].append(i) if k else pool_a.append(i))
    for j, r in enumerate(b_rows):
        k = str(r[key_b]).strip()
        (gb[k].append(j) if k else pool_b.append(j))
    left_a, left_b = {}, {}
    for k in sorted(set(ga) | set(gb)):
        a_idx, b_idx = ga.get(k, []), gb.get(k, [])
        if a_idx and b_idx and names:
            keep_b = [j for j in b_idx if any(same_name(i, j) for i in a_idx)]
            pool_b += [j for j in b_idx if j not in keep_b]
            b_idx = keep_b
            if not b_idx:
                left_a[k] = a_idx
                continue
            keep_a = [i for i in a_idx if any(same_name(i, j) for j in b_idx)]
            pool_a += [i for i in a_idx if i not in keep_a]
            a_idx = keep_a
        if a_idx and b_idx:
            settle(k, a_idx, b_idx)
        elif a_idx:
            left_a[k] = a_idx
        elif b_idx:
            left_b[k] = b_idx

    # 2. key written differently
    na, nb = defaultdict(list), defaultdict(list)
    for k, idx in left_a.items():
        na[norm_key(k)].append(k)
    for k, idx in left_b.items():
        nb[norm_key(k)].append(k)
    for nk in sorted(set(na) & set(nb)):
        a_idx = [i for k in na[nk] for i in left_a.pop(k)]
        b_idx = [j for k in nb[nk] for j in left_b.pop(k)]
        settle(na[nk][0], a_idx, b_idx, "id_written_differently")

    # 3. name and start date
    alone_a = pool_a + [i for idx in left_a.values() if len(idx) == 1 for i in idx]
    alone_b = pool_b + [j for idx in left_b.values() if len(idx) == 1 for j in idx]
    matched_a, matched_b = set(), set()
    if names and starts:
        sa, sb = starts[0]

        def fk(row, side, col):
            return name_of(row, side) + (str(row[col]).strip(),)

        fa, fb = defaultdict(list), defaultdict(list)
        for i in alone_a:
            fa[fk(a_rows[i], 0, sa)].append(i)
        for j in alone_b:
            fb[fk(b_rows[j], 1, sb)].append(j)
        for f in sorted(set(fa) & set(fb)):
            if len(fa[f]) == 1 and len(fb[f]) == 1:
                i, j = fa[f][0], fb[f][0]
                matched_a.add(i)
                matched_b.add(j)
                record = str(a_rows[i][key_a]).strip() or str(b_rows[j][key_b]).strip()
                settle(record, [i], [j], "id_blank_or_mistyped_name_match")

    # 4. alone
    rest_a, rest_b = defaultdict(list), defaultdict(list)
    for i in pool_a:
        if i not in matched_a:
            rest_a[str(a_rows[i][key_a]).strip() or f"A row {i + 2}"].append(i)
    for k, idx in left_a.items():
        for i in idx:
            if i not in matched_a:
                rest_a[k].append(i)
    for j in pool_b:
        if j not in matched_b:
            rest_b[str(b_rows[j][key_b]).strip() or f"B row {j + 2}"].append(j)
    for k, idx in left_b.items():
        for j in idx:
            if j not in matched_b:
                rest_b[k].append(j)
    for k in sorted(rest_a):
        settle(k, rest_a[k], [])
    for k in sorted(rest_b):
        settle(k, [], rest_b[k])

    # one person under two keys, within one list
    for side, rows, key in ((0, a_rows, key_a), (1, b_rows, key_b)):
        end = ends[side]
        if not (end and names and starts):
            continue
        start = starts[0][side]
        by_name = defaultdict(list)
        for i, r in enumerate(rows):
            nm = name_of(r, side)
            # a blank name (every name column empty) names nobody, so it never joins rows
            if str(r[key]).strip() and _is_date(r[start]) and any(nm):
                by_name[nm].append(i)
        for idx in by_name.values():
            by_start = defaultdict(list)
            for j in idx:
                by_start[parse_date(rows[j][start]).toordinal()].append(j)
            used = set()
            cursor = defaultdict(int)
            for i in idx:
                if not _is_date(rows[i][end]):
                    continue
                day_after = parse_date(rows[i][end]).toordinal() + 1
                later = by_start.get(day_after, [])
                c = cursor[day_after]
                while c < len(later) and later[c] in used:
                    c += 1
                cursor[day_after] = c
                for j in later[c:]:
                    # one-to-one (R9): each later row is used once, the first unused in file order
                    if j not in used and str(rows[j][key]).strip() != str(rows[i][key]).strip():
                        used.add(j)
                        record = str(rows[j][key]).strip()
                        add("same_person_two_ids", record, [i, j] if side == 0 else [], [i, j] if side == 1 else [])
                        break
    return diffs
