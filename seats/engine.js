// Seats engine for the "How many seats can you fill?" page. Plain arithmetic on the visitor's rows,
// in the browser; nothing leaves the page. Inlined into artifact/index.html by build_artifact.py and tested by test/engine.test.mjs
// against the same numbers as test_export_sample.py. Arcadia Systems is fictional; all data is synthetic.
(function (root) {
  const STAGES = ["Applied", "Screen", "Interview", "Offer"];
  const BANDS = [["L1-L2", 1, 2], ["L3-L4", 3, 4], ["L5-L6", 5, 6], ["L7+", 7, 99]];

  // The delimiter is sniffed from the first line: the most frequent of comma, semicolon and tab outside quotes
  // (Excel outside the US often saves with semicolons). A byte order mark is dropped; CRLF, quoted delimiters,
  // doubled quotes and blank lines are handled. No rows (an empty or header-only file) gives [].
  function sniff(text) {
    const n = { ",": 0, ";": 0, "\t": 0 }; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') q = !q;
      else if (!q && (ch === "\n" || ch === "\r")) break;
      else if (!q && ch in n) n[ch]++;
    }
    return n[";"] > n[","] && n[";"] >= n["\t"] ? ";" : n["\t"] > n[","] ? "\t" : ",";
  }
  function parseCSV(text) {
    text = String(text == null ? "" : text);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const sep = sniff(text), rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        if (row.length > 1 || row[0].trim() !== "") rows.push(row);
        row = [];
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); if (row.length > 1 || row[0].trim() !== "") rows.push(row); }
    if (!rows.length) return [];
    const head = rows.shift().map((h) => h.trim());
    return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
  }

  // A seat is filled when it has a person_id or its status says Filled (a seats file with a status column
  // and no person column). It is hiring now when it is empty and approved (approved_date filled, or a status
  // the visitor mapped to "Approved"). Empty and not approved: frozen or waiting for approval.
  function classify(seat) {
    const st = (seat.status || "").toLowerCase();
    if (seat.person_id || st === "filled") return "filled";
    if (seat.approved_date || st === "approved") return "hiring";
    if (st === "frozen" || st === "on hold") return "frozen";
    return "waiting";
  }

  function ledger(seats, candidates = []) {
    const kind = new Map(), counts = { filled: 0, hiring: 0, frozen: 0, waiting: 0 };
    for (const s of seats) { const k = classify(s); kind.set(s.seat_id, k); counts[k]++; }
    const stageCounts = Object.fromEntries(STAGES.map((s) => [s, 0]));
    const best = new Map(); let active = 0;
    for (const c of candidates) {
      const i = STAGES.indexOf(c.stage);
      if (i < 0 || kind.get(c.seat_id) !== "hiring") continue;
      active++; stageCounts[c.stage]++;
      best.set(c.seat_id, Math.max(best.has(c.seat_id) ? best.get(c.seat_id) : -1, i));
    }
    const furthest = { "No one yet": 0, Applied: 0, Screen: 0, Interview: 0, Offer: 0 };
    for (const [id, k] of kind) if (k === "hiring") furthest[best.has(id) ? STAGES[best.get(id)] : "No one yet"]++;
    const empty = counts.hiring + counts.frozen + counts.waiting;
    return { seats: seats.length, ...counts, empty, finance: empty, recruiting: counts.hiring,
             active, stageCounts, furthest, best };
  }

  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;

  // Dashboard #5's time to fill: ten-day periods; a filled job counts through the period it was
  // filled, an open or canceled one through its last fully observed period; at most 21 periods;
  // median interpolated between the ten-day boundaries around 50%.
  function timeToFill(fills, asOf = "2026-06-30") {
    const atRisk = new Array(21).fill(0), filled = new Array(21).fill(0), end0 = day(asOf);
    for (const r of fills) {
      const a = day(r.approved_date); let fk = -1, n;
      if (r.filled_date) { fk = Math.floor((day(r.filled_date) - a) / 10); n = fk + 1; }
      else n = Math.floor(((r.cancelled_date && r.cancelled_date < asOf ? day(r.cancelled_date) : end0) - a + 1) / 10);
      if (!(n > 0)) continue;
      for (let k = 0; k < Math.min(n, 21); k++) { atRisk[k]++; if (k === fk) filled[k]++; }
    }
    let s = 1; const curve = [[0, 0]];
    for (let k = 0; k < 21; k++) { if (!atRisk[k]) break; s *= 1 - filled[k] / atRisk[k]; curve.push([k * 10 + 10, 1 - s]); }
    let median = null;
    for (let i = 1; i < curve.length; i++) {
      const [d0, v0] = curve[i - 1], [d1, v1] = curve[i];
      if (v1 >= 0.5) { median = d0 + (0.5 - v0) / (v1 - v0) * (d1 - d0); break; }
    }
    const within90 = curve.filter(([d]) => d <= 90).pop()[1];
    return { median, within90, curve, n: fills.length };
  }

  function byBand(fills, asOf) {
    return BANDS.map(([name, lo, hi]) => {
      const rows = fills.filter((r) => { const l = parseInt(String(r.level).replace(/\D/g, ""), 10); return l >= lo && l <= hi; });
      return { band: name, ...timeToFill(rows, asOf) };
    });
  }

  // Three zones by level for the hall, laid out like a venue: the floor right in front of the stage holds
  // the leaders (L6 and up: Principal / Senior Manager and above), the lower bowl leads and managers
  // (L4 to L5), the upper bowl associates, professionals and seniors (L1 to L3). Names follow Arcadia's
  // level names (data/raw/dim_job_level.csv). A level reads as its number when it has one (L3, 3, Level 3,
  // Grade 3, G3, Band 3), or else by a level word (Manager, Director, Senior, Associate...).
  // zoneOf returns 0, 1 or 2, or -1 when neither reads.
  const ZONES = ["Leaders", "Leads and managers", "Associates, professionals and seniors"];
  const ZONE_LEVELS = ["L6 and up", "L4 to L5", "L1 to L3"];
  // longest phrases first, so "Senior Manager" reads as a manager and "Senior Director" as a director
  const LEVEL_WORDS = [
    [/\b(executive vice president|evp|chief|c-level)\b/, 11], [/\b(senior vice president|svp)\b/, 10],
    [/\b(vice president|vp)\b/, 9], [/\bsenior director\b/, 8], [/\b(director|head)\b/, 7],
    [/\b(senior manager|principal)\b/, 6], [/\b(manager|staff)\b/, 5], [/\blead\b/, 4],
    [/\bsenior\b/, 3], [/\bprofessional\b/, 2], [/\b(associate|junior|entry)\b/, 1]
  ];
  function levelNumber(v) {
    const s = String(v == null ? "" : v);
    const m = /^\s*(?:job\s*|career\s*)?(?:l|lv|lvl|level|grade|g|band|b)?\s*[-_.:#]?\s*(\d{1,2})\s*$/i.exec(s);
    if (m) return +m[1];
    const low = s.toLowerCase();
    for (const [re, n] of LEVEL_WORDS) if (re.test(low)) return n;
    return null;
  }
  function zoneOf(level) {
    const n = levelNumber(level);
    return n === null ? -1 : n >= 6 ? 0 : n >= 4 ? 1 : 2;
  }

  const api = { STAGES, BANDS, ZONES, ZONE_LEVELS, sniff, parseCSV, classify, ledger, timeToFill, byBand, levelNumber, zoneOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SeatsEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
