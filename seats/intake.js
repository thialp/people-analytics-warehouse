// Intake for the "How many seats can you fill?" page: reads a visitor's columns by name, puts the four
// files together on seat_id and writes the short read-back under the button. The page inlines it beside
// engine.js; test/page.test.mjs runs it in Node on the sample and on the visitor fixtures. Plain
// arithmetic on rows already in the browser; nothing leaves the page. Arcadia Systems is fictional.
(function (root) {
  const E = typeof module !== "undefined" && module.exports ? require("./engine.js") : root.SeatsEngine;

  // ---- columns, by name (case, spaces and punctuation ignored)
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  const SYN = {
    seat_id: ["seatid", "positionid", "pid", "position", "seat", "positionnumber"],
    person_id: ["personid", "workerid", "employeeid", "empid", "worker", "employee", "person"],
    status: ["status", "seatstatus", "positionstatus"],
    approved_date: ["approveddate", "requisitionapproveddate", "reqapproveddate", "approvaldate", "jobapproveddate", "approved"],
    empty_since: ["emptysince", "vacantsince", "vacancydate"],
    group: ["group", "function", "team", "department"],
    department: ["department", "dept", "subfunction", "subteam"],
    level: ["level", "grade", "joblevel", "band", "careerlevel", "jobgrade", "levelname", "levelcode", "jobtitle", "title"],
    location: ["location", "site", "office"],
    worker_type: ["workertype", "employeetype", "type"],
    start_date: ["startdate", "hiredate", "start"],
    candidate_id: ["candidateid", "applicantid", "candidate", "applicant", "id"],
    stage: ["stage", "candidatestage", "step", "status"],
    job_id: ["jobid", "requisitionid", "reqid", "requisition", "job"],
    filled_date: ["filleddate", "filled", "hireddate", "filldate"],
    cancelled_date: ["cancelleddate", "canceleddate", "cancelled", "canceled", "closeddate"]
  };
  const FIELDS = {
    seats: ["seat_id", "person_id", "status", "approved_date", "empty_since", "group", "department", "level", "location", "worker_type"],
    people: ["person_id", "seat_id", "start_date", "worker_type"],
    candidates: ["candidate_id", "seat_id", "stage"],
    fills: ["job_id", "seat_id", "level", "approved_date", "filled_date", "cancelled_date"]
  };
  // the columns each file needs before the page can use it
  const NEED = { seats: ["seat_id"], people: ["person_id", "seat_id"], candidates: ["seat_id", "stage"], fills: ["approved_date", "filled_date"] };
  function columns(header, kind) {
    const byNorm = new Map(header.map((h) => [norm(h), h])), out = {};
    FIELDS[kind].forEach((f) => { for (const s of SYN[f]) if (byNorm.has(s)) { out[f] = byNorm.get(s); break; } });
    if (kind === "fills" && !out.filled_date && byNorm.has("hiredate")) out.filled_date = byNorm.get("hiredate");
    return out;
  }
  // dates: YYYY-MM-DD (with or without a time), YYYY/MM/DD, M/D/YYYY and MM/DD/YYYY as Excel writes them
  // (day first when the first number is over 12, or with dots: 31.12.2026), two-digit years, and Excel serial
  // day numbers. Returns YYYY-MM-DD, "" for a blank cell, or null when the date does not read.
  const DATES = ["approved_date", "filled_date", "cancelled_date", "empty_since", "start_date"];
  function toIso(v) {
    const s = String(v == null ? "" : v).trim();
    if (!s) return "";
    let m, y, mo, d;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?:[T ].*)?$/.exec(s))) {
      const a = +m[1], b = +m[3]; y = +m[4] + (m[4].length === 2 ? 2000 : 0);
      if (m[2] === "." || a > 12) { d = a; mo = b; } else { mo = a; d = b; }
    } else if (/^\d{5}(\.\d+)?$/.test(s)) {
      const n = Math.floor(+s);
      if (n < 20000 || n > 80000) return null;
      return new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10);
    } else return null;
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const t = new Date(Date.UTC(y, mo - 1, d));
    return t.getUTCMonth() === mo - 1 ? t.toISOString().slice(0, 10) : null;
  }
  // a date that does not read stays as written (a seat with any approved_date is still approved) and its row
  // is marked _bad; the fills leave such rows out of time to fill
  function shape(rows, kind) {
    if (!rows.length) return { rows: [], cols: {}, bad: null };
    const cols = columns(Object.keys(rows[0]), kind);
    let bad = 0, ex = "";
    const out = rows.map((r) => {
      const o = {};
      FIELDS[kind].forEach((f) => { o[f] = cols[f] ? (r[cols[f]] || "").trim() : ""; });
      DATES.forEach((f) => {
        if (!o[f]) return;
        const iso = toIso(o[f]);
        if (iso === null) { if (!o._bad) { bad++; if (!ex) ex = o[f]; } o._bad = 1; } else o[f] = iso;
      });
      return o;
    });
    return { cols, rows: out, bad: bad ? { n: bad, ex } : null };
  }
  // F holds one entry per file kind: { name, rows, cols } after shape(), or null
  const usable = (F, k) => !!F[k] && NEED[k].every((c) => F[k].cols[c]);

  // status words and stage names: the page maps unknown ones through its dropdowns; these are the defaults
  const KNOWN_STATUS = { filled: "Filled", open: "Open", frozen: "Frozen", approved: "Approved", "on hold": "On hold", onhold: "On hold" };
  const OUT = ["rejected", "withdrawn", "declined", "hired"];
  // stage words that read as a known stage by default: an accepted offer is still at Offer until the hire
  const STAGE_WORDS = { accepted: "Offer", "offer accepted": "Offer" };
  function statusOf(raw) {
    const k = raw.toLowerCase().trim();
    if (!k) return "";
    return KNOWN_STATUS[k] || "Open";
  }
  function stageOf(raw) {
    const k = raw.toLowerCase().trim();
    const hit = E.STAGES.find((s) => s.toLowerCase() === k);
    return hit || STAGE_WORDS[k] || "Out";
  }

  // ---- the four files put together on seat_id: the ledger, time to fill and the people check
  function prepare(F, opt = {}) {
    const st = opt.statusOf || statusOf, sg = opt.stageOf || stageOf;
    // a seat id met twice keeps its first row; the rest are counted for a notice
    const seen = new Set(), seats = []; let dup = 0, dupEx = "";
    F.seats.rows.forEach((s) => {
      if (seen.has(s.seat_id)) { dup++; if (!dupEx) dupEx = s.seat_id; return; }
      seen.add(s.seat_id); seats.push({ ...s, group: s.group || "All seats", status: st(s.status) });
    });
    const people = usable(F, "people") ? F.people.rows : [];
    // a seats file without a person column takes the person from the people file
    if (!F.seats.cols.person_id && people.length) {
      const bySeat = new Map(); people.forEach((p) => { if (p.seat_id && !bySeat.has(p.seat_id)) bySeat.set(p.seat_id, p.person_id); });
      seats.forEach((s) => { s.person_id = bySeat.get(s.seat_id) || ""; });
    }
    // a person on more than one seat (each of those seats still counts as filled)
    const onSeats = new Map(); seats.forEach((s) => { if (s.person_id) onSeats.set(s.person_id, (onSeats.get(s.person_id) || 0) + 1); });
    let two = 0, twoEx = ""; onSeats.forEach((c, id) => { if (c > 1) { two++; if (!twoEx) twoEx = id; } });
    const allCands = usable(F, "candidates") ? F.candidates.rows.map((c) => ({ ...c, stage: sg(c.stage) })) : [];
    const cands = allCands.filter((c) => c.stage !== "Out");
    const ledger = E.ledger(seats, cands);
    let fills = [], asOf = "2026-06-30";
    if (usable(F, "fills")) {
      fills = F.fills.rows.filter((r) => !r._bad && /^\d{4}-\d{2}-\d{2}$/.test(r.approved_date));
      // a visitor's fills run to their latest date, but never past today (a typo such as 2062 would stretch
      // every open job)
      if (F.fills.user && fills.length) {
        const today = opt.today || new Date().toISOString().slice(0, 10);
        asOf = fills.reduce((m, r) => [r.approved_date, r.filled_date, r.cancelled_date].reduce((a, d) => (d && d > a && d <= today ? d : a), m), "0000");
        if (asOf === "0000") asOf = today;
      }
    }
    let pplNote = null;
    if (usable(F, "people")) {
      const ids = new Set(seats.map((s) => s.seat_id)), seen = new Map(); let off = 0;
      people.forEach((p) => { if (!p.seat_id || !ids.has(p.seat_id)) off++; else seen.set(p.seat_id, (seen.get(p.seat_id) || 0) + 1); });
      let shared = 0; seen.forEach((c) => { if (c > 1) shared++; });
      pplNote = { n: people.length, off, shared, byId: new Map(people.map((p) => [p.person_id, p])) };
    }
    const ttf = fills.length ? E.timeToFill(fills, asOf) : null;
    return { seats, people, allCands, cands, ledger, fills, asOf, pplNote, ttf,
             dupSeats: dup ? { n: dup, ex: dupEx } : null, twoSeats: two ? { n: two, ex: twoEx } : null };
  }

  // ---- the intake: a short read-back in plain sentences, every number from the files loaded; a sentence
  // drops out when its file is missing
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const plural = (n, one, many) => fmt(n) + " " + (n === 1 ? one : many);
  // "a, b and c" from the clauses that are not empty (a clause with a count of 0 drops out)
  const list = (xs) => { xs = xs.filter(Boolean); return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]; };
  // what the fills file covers: the sample's last year, or a visitor's file as it is
  const fillsWhat = (F) => (F.fills && F.fills.user ? "in the fills file" : "approved in the last year");
  function text(F, D) {
    const L = D.ledger, s = [], are = (n) => (n === 1 ? "is" : "are");
    let a = "Your files have " + plural(L.seats, "seat", "seats") + (L.filled || usable(F, "people") || F.seats.cols.person_id ? " and " + plural(L.filled, "person", "people") : "") + ", so ";
    if (!L.empty) a += "every seat is filled.";
    else a += plural(L.empty, "seat is", "seats are") + " empty: " + list([
      L.hiring && fmt(L.hiring) + " " + are(L.hiring) + (L.hiring === 1 ? " an open job" : " open jobs"),
      L.frozen && fmt(L.frozen) + " " + are(L.frozen) + " frozen",
      L.waiting && fmt(L.waiting) + " " + are(L.waiting) + " waiting for approval"]) + ".";
    s.push(a);
    if (usable(F, "candidates") && L.hiring) {
      const f = L.furthest, none = f["No one yet"];
      if (!L.active) s.push("No one is in line for the open jobs yet.");
      else {
        const tail = [f.Offer && plural(f.Offer, "seat has", "seats have") + " an offer out",
          none ? (f.Offer ? fmt(none) + " " + (none === 1 ? "has" : "have") : plural(none, "open job has", "open jobs have")) + " no one yet" : "every open job has someone in line"].filter(Boolean);
        s.push(plural(L.active, "candidate is", "candidates are") + " in line for the open jobs" + (tail.length > 1 ? ", " : " and ") + list(tail) + ".");
      }
    }
    if (D.ttf) {
      if (D.ttf.median !== null) s.push("Half the jobs " + fillsWhat(F) + " were filled within " + Math.round(D.ttf.median) + " days.");
      else s.push("Fewer than half the jobs " + fillsWhat(F) + " were filled within 210 days.");
    }
    const pn = D.pplNote;
    if (pn && (pn.off || pn.shared)) s.push(list([
      pn.off && plural(pn.off, "person in the people file is", "people in the people file are") + " not on a seat",
      pn.shared && plural(pn.shared, "seat is", "seats are") + " shared"]) + ".");
    return s.join(" ");
  }

  // the files as plain text, read and put together in one step (Node tests; the page reads files one by one)
  function fromText(files) {
    const F = { seats: null, people: null, candidates: null, fills: null };
    for (const [k, v] of Object.entries(files)) {
      if (!v) continue;
      const sh = shape(E.parseCSV(v.text), k);
      F[k] = { name: v.name, rows: sh.rows, cols: sh.cols, bad: sh.bad, user: !!v.user };
    }
    return F;
  }

  const api = { norm, SYN, FIELDS, NEED, KNOWN_STATUS, OUT, STAGE_WORDS, DATES, toIso, list, fillsWhat, columns, shape, usable, statusOf, stageOf, prepare, text, fromText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SeatsIntake = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
