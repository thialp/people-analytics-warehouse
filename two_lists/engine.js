/* TwoLists engine: reads two CSV exports, pairs their columns, matches the rows and returns every
   difference as a case. No dependencies; runs in the browser and in Node. The rules are the ones in
   two_lists/reference_match.py, which ties to Dashboard #4 (407 differences on 383 contractors). */
(function () {
  'use strict';

  // ---------------------------------------------------------------- CSV

  // Reads Excel and other exports: byte-order mark, comma / semicolon / tab, quoted fields, CRLF,
  // blank rows. Returns {header, rows, duplicateHeaders}; every row is an array of strings.
  function parseCsv(text) {
    text = String(text || '');
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var commas = 0, semis = 0, tabs = 0, inQ = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text.charCodeAt(i);
      if (ch === 34) inQ = !inQ;
      else if (!inQ) {
        if (ch === 10 || ch === 13) break;
        if (ch === 44) commas++;
        else if (ch === 59) semis++;
        else if (ch === 9) tabs++;
      }
    }
    var delim = ',';
    if (semis > commas && semis >= tabs) delim = ';';
    else if (tabs > commas && tabs > semis) delim = '\t';
    var rows = [], row = [], field = '', n = text.length, atFieldStart = true;
    inQ = false;
    for (i = 0; i < n; i++) {
      ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false;
        } else field += ch;
      } else if (ch === '"' && atFieldStart) {
        inQ = true; atFieldStart = false;
      } else if (ch === delim) {
        row.push(field); field = ''; atFieldStart = true;
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = ''; atFieldStart = true;
      } else { field += ch; atFieldStart = false; }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (c) { return c !== ''; }); });
    var raw = rows.length ? rows[0] : [], header = [], used = new Set(), duplicateHeaders = [];
    for (i = 0; i < raw.length; i++) {
      var name = raw[i].trim() === '' ? 'Column ' + (i + 1) : raw[i].trim();
      if (used.has(name)) {
        if (duplicateHeaders.indexOf(name) < 0) duplicateHeaders.push(name);
        var c = 2;
        while (used.has(name + ' (' + c + ')')) c++;
        name = name + ' (' + c + ')';
      }
      used.add(name); header.push(name);
    }
    return { header: header, rows: rows.slice(1), duplicateHeaders: duplicateHeaders };
  }

  // ---------------------------------------------------------------- normalisers

  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function trim(v) { return str(v).trim(); }
  function loose(v) { return trim(v).toLowerCase().replace(/\s+/g, ' '); }
  function normName(v) { return str(v).replace(/\./g, ' ').trim().toLowerCase().replace(/\s+/g, ' '); }
  // Spaces gone, upper case, leading zeros dropped in each run of digits ("0012" -> "12").
  function normKey(v) {
    return str(v).replace(/\s+/g, '').toUpperCase().replace(/\d+/g, function (m) { return m.replace(/^0+(?=\d)/, ''); });
  }

  function nameTokens(v) {
    var s = trim(v).toLowerCase().replace(/\./g, ' ');
    if (s.indexOf(',') >= 0) { var p = s.split(','); s = p.slice(1).join(' ') + ' ' + p[0]; }
    return s.split(/\s+/).filter(Boolean);
  }
  // Same words once case, dots and spaces are ignored, "Last, First" is turned round and a single
  // letter stands for a word that starts with it ("D. Quist", "Dara Quist").
  function nameCompatible(a, b) {
    var x = nameTokens(a), y = nameTokens(b);
    if (x.length !== y.length) return false;
    for (var i = 0; i < x.length; i++) {
      var p = x[i], q = y[i];
      if (p === q) continue;
      if (p.length === 1 && q.indexOf(p) === 0) continue;
      if (q.length === 1 && p.indexOf(q) === 0) continue;
      return false;
    }
    return true;
  }

  // Dates: yyyy-mm-dd or m/d/yyyy. Returns a day number (only differences matter) or null; any other value is text.
  var ISO = /^(\d{4})-(\d{2})-(\d{2})$/, US = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
  function dayNumber(y, m, d) {
    if (y < 1 || m < 1 || m > 12 || d < 1) return null;
    var dim = [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    if (d > dim) return null;
    var yy = m <= 2 ? y - 1 : y, mm = m <= 2 ? m + 9 : m - 3;
    return 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) +
      Math.floor((153 * mm + 2) / 5) + d - 1;
  }
  function parseDate(v) {
    var s = trim(v), m = ISO.exec(s);
    if (m) return dayNumber(+m[1], +m[2], +m[3]);
    m = US.exec(s);
    return m ? dayNumber(+m[3], +m[1], +m[2]) : null;
  }
  function isoOf(day) { // inverse of dayNumber
    for (var y = Math.floor(day / 365.2425) - 1; y <= Math.floor(day / 365.2425) + 2; y++) {
      for (var m = 1; m <= 12; m++) {
        var first = dayNumber(y, m, 1), next = m === 12 ? dayNumber(y + 1, 1, 1) : dayNumber(y, m + 1, 1);
        if (first <= day && day < next) return y + '-' + d2(m) + '-' + d2(day - first + 1);
      }
    }
    return null;
  }
  function d2(n) { return n < 10 ? '0' + n : String(n); }
  var OPEN_END = 1e9;
  // Rank for "latest end": a blank is open-ended and ranks latest, text ranks below every date.
  function endRank(v) {
    var s = trim(v);
    if (s === '') return OPEN_END;
    var d = parseDate(s);
    return d === null ? -1 : d;
  }

  var END_WORDS = { end: 1, ended: 1, ending: 1, finish: 1, finished: 1 };
  // end or finish as a whole word in the column name ("end_date", "Contract End", "endDate");
  // "vendor" and "depend" do not count.
  function isEndName(col) {
    var spaced = str(col).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/);
    for (var i = 0; i < spaced.length; i++) if (spaced[i] && END_WORDS[spaced[i]] === 1) return true;
    return false;
  }

  // ---------------------------------------------------------------- column pairing

  // Names that stand for the same column. Everything is compared after lower case and removing
  // every character that is not a letter or digit.
  var SYNONYMS = [
    ['startdate', 'start', 'begindate', 'begin', 'contractstart', 'contractstartdate', 'startdt', 'datestart', 'assignmentstart', 'assignmentstartdate'],
    ['enddate', 'end', 'finishdate', 'finish', 'contractend', 'contractenddate', 'enddt', 'dateend', 'assignmentend', 'assignmentenddate'],
    ['firstname', 'givenname', 'forename', 'first'],
    ['lastname', 'surname', 'familyname', 'last'],
    ['costcenter', 'costcentre', 'cc', 'costcentercode'],
    ['status', 'workerstatus', 'employmentstatus', 'assignmentstatus']
  ];
  var CANON = (function () {
    var m = {};
    SYNONYMS.forEach(function (g) { g.forEach(function (n) { m[n] = g[0]; }); });
    return m;
  })();
  function canon(name) {
    var n = str(name).toLowerCase().replace(/[^a-z0-9]/g, '');
    return CANON[n] || n;
  }

  // Column roles are read from the whole name, never from a part of it. A person's name is one of these columns
  // (after lower case and removing everything but letters and digits); "manager_name", "supplier_name" and
  // "department_name" are ordinary columns.
  var PERSON_NAMES = { name: 1, fullname: 1, firstname: 1, lastname: 1, workername: 1, employeename: 1, personname: 1 };
  function isPersonName(col) {
    var c = canon(col);
    return c !== '' && PERSON_NAMES[c] === 1;
  }
  function words(col) {
    return str(col).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  }
  // A status column: a status synonym ("status", "WorkerStatus") or "status" as a whole word ("Contract Status").
  // "state" and "work_state" are places, not statuses.
  function isStatusName(col) {
    return canon(col) === 'status' || words(col).indexOf('status') >= 0;
  }

  // Shared columns, in List A order. Each B column pairs once. Columns with no partner are left out.
  function pairColumns(headerA, headerB) {
    var free = {}, pairs = [];
    headerB.forEach(function (h) { var c = canon(h); (free[c] = free[c] || []).push(h); });
    headerA.forEach(function (h) {
      var list = free[canon(h)];
      if (list && list.length && canon(h) !== '') pairs.push({ a: h, b: list.shift() });
    });
    return pairs;
  }

  // A name that reads like a key: id, key, number or code as a whole word ("id", "worker_id", "PersonID",
  // "Employee Number").
  var KEY_WORDS = { id: 1, key: 1, number: 1, num: 1, no: 1, code: 1, ref: 1 };
  function isKeyName(col) {
    var w = words(col);
    return w.length > 0 && KEY_WORDS[w[w.length - 1]] === 1;
  }

  // The column pair to match on. A column holding names or mostly dates is never a key. Among the rest, the
  // score is the share of values the two columns have in common times how rarely a value repeats; a pair of
  // key-like names ("id", "*_id", "key", "number") adds 1, and the same key-like name on both sides adds 1 more,
  // so two files with an id column match on it even when a stray space or a repeat lowers its overlap.
  // Built to stay fast on wide files: each column is read from its first SAMPLE non-blank values, a pair whose
  // less unique column repeats more than half its values is skipped before the sets are compared (it is only
  // tried when no other pair is left), and key-like pairs go first, so once one scores above 1 no other pair
  // can beat it and the rest are not compared.
  var KEY_SAMPLE = 2000;
  function guessKeys(headerA, rowsA, headerB, rowsB) {
    function stats(header, rows) {
      return header.map(function (h, c) {
        var s = new Set(), filled = 0, dates = 0;
        for (var i = 0; i < rows.length && filled < KEY_SAMPLE; i++) {
          var raw = trim(rows[i][c]), v = normKey(raw);
          if (v === '') continue;
          s.add(v); filled++;
          if (parseDate(raw) !== null) dates++;
        }
        var excluded = /name/i.test(h) || (filled > 0 && dates / filled > 0.5);
        return { set: s, uniq: filled ? s.size / filled : 0, excluded: excluded, keyName: isKeyName(h), canon: canon(h) };
      });
    }
    var sa = stats(headerA, rowsA), sb = stats(headerB, rowsB);
    var keyPairs = [], others = [], weak = [];
    for (var i = 0; i < sa.length; i++) {
      for (var j = 0; j < sb.length; j++) {
        var x = sa[i], y = sb[j];
        if (!x.set.size || !y.set.size || x.excluded || y.excluded) continue;
        var p = { i: i, j: j, x: x, y: y };
        if (Math.min(x.uniq, y.uniq) < 0.5) weak.push(p);
        else if (x.keyName && y.keyName) keyPairs.push(p);
        else others.push(p);
      }
    }
    // same key-like name first, then other key-like pairs, each in file order
    keyPairs.sort(function (p, q) {
      return ((q.x.canon === q.y.canon) - (p.x.canon === p.y.canon)) || (p.i - q.i) || (p.j - q.j);
    });
    var best = null, bestScore = 0;
    function score(p) {
      var x = p.x, y = p.y;
      var small = x.set.size <= y.set.size ? x.set : y.set, big = small === x.set ? y.set : x.set, shared = 0;
      small.forEach(function (v) { if (big.has(v)) shared++; });
      var sc = (shared / Math.max(x.set.size, y.set.size)) * Math.min(x.uniq, y.uniq);
      if (x.keyName && y.keyName) sc += 1 + (x.canon === y.canon ? 1 : 0);
      if (Math.min(x.uniq, y.uniq) < 0.5) sc *= 0.25;
      if (sc > bestScore + 1e-12) { bestScore = sc; best = { keyA: headerA[p.i], keyB: headerB[p.j] }; }
    }
    keyPairs.forEach(score);
    // a pair without key-like names scores at most 1
    if (bestScore <= 1 + 1e-12) others.forEach(score);
    if (!best) weak.forEach(score);
    return best || { keyA: null, keyB: null };
  }

  function maskKey(key) {
    var s = str(key);
    if (s === '') return '';
    if (s.length <= 4) return s.charAt(0) + '••';
    return s.slice(0, 2) + '••' + s.slice(-2);
  }

  // ---------------------------------------------------------------- compare

  var ACTIVE = { active: 1, working: 1, open: 1, current: 1 };
  var ORDER = ['in_a_only', 'in_b_only', 'same_id_twice', 'id_written_differently', 'id_blank_or_mistyped_name_match',
    'same_person_two_ids', 'status_differs', 'date_off_small', 'date_off_large', 'field_differs',
    'name_written_differently', 'same_row:open_after_end'];
  var TITLES = {
    in_a_only: 'In List A only', in_b_only: 'In List B only', same_id_twice: 'Same id twice',
    id_written_differently: 'Id written differently', id_blank_or_mistyped_name_match: 'Id blank or mistyped, name matches',
    same_person_two_ids: 'One person under two ids', status_differs: 'Status differs',
    date_off_small: 'Date off by a few days', date_off_large: 'Date off by more than a few days',
    name_written_differently: 'Name written differently', 'same_row:open_after_end': 'Open after its end date'
  };
  var DESCRIPTIONS = {
    in_a_only: 'The record has rows in List A and none in List B.',
    in_b_only: 'The record has rows in List B and none in List A.',
    same_id_twice: 'One id has two or more rows in the same list.',
    id_written_differently: 'The ids are the same once spaces, case and leading zeros are ignored.',
    id_blank_or_mistyped_name_match: 'The id is blank or mistyped in one list. The name and start date match one row in the other.',
    same_person_two_ids: 'One person holds two ids in a list. The second starts the day after the first ends.',
    status_differs: 'The status is different in the two lists.',
    date_off_small: 'The same date is one to three days apart.',
    date_off_large: 'The same date is more than three days apart.',
    name_written_differently: 'The name reads as the same person with another spelling, order or initials.',
    'same_row:open_after_end': 'The row says active and its end date is before the as-of date.'
  };

  function pretty(col) {
    var s = str(col).replace(/[_\-]+/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function caseTitle(id) {
    return id.indexOf('field_differs:') === 0 ? pretty(id.slice(14)) + ' differs' : TITLES[id];
  }
  function caseDescription(id) {
    return id.indexOf('field_differs:') === 0
      ? 'The ' + id.slice(14).replace(/[_\-]+/g, ' ').toLowerCase() + ' is different, or blank in one list.' : DESCRIPTIONS[id];
  }

  function findColumn(header, name) {
    var i = header.indexOf(name);
    if (i < 0) throw new Error('Column not found: ' + name);
    return i;
  }

  // The end column of a file: the first column whose name has end or finish as a whole word and that holds a
  // date in any row, or -1. The page uses it too, so both read the same column.
  function endColumn(header, rows) {
    for (var c = 0; c < header.length; c++) {
      if (!isEndName(header[c])) continue;
      for (var i = 0; i < rows.length; i++) if (parseDate(rows[i][c]) !== null) return c;
    }
    return -1;
  }

  // a, b: parseCsv results. opts: {keyA, keyB, pairs: [{a, b}], asOf: 'yyyy-mm-dd' | m/d/yyyy | null}
  function compare(a, b, opts) {
    var keyAi = findColumn(a.header, opts.keyA), keyBi = findColumn(b.header, opts.keyB);
    var aRows = a.rows, bRows = b.rows;
    var pairs = [];
    (opts.pairs || []).forEach(function (p) {
      if (p.a === opts.keyA || p.b === opts.keyB) return;
      pairs.push({ name: p.a, nameB: p.b, a: findColumn(a.header, p.a), b: findColumn(b.header, p.b) });
    });
    function cellA(i, c) { return str(aRows[i][c]); }
    function cellB(j, c) { return str(bRows[j][c]); }
    var names = pairs.filter(function (p) { return isPersonName(p.name); });
    var starts = pairs.filter(function (p) { return /start|begin|hire/i.test(p.name); });
    var statuses = pairs.filter(function (p) { return isStatusName(p.name); });

    var endA = endColumn(a.header, aRows), endB = endColumn(b.header, bRows);
    var asOfDay = parseDate(opts.asOf);
    var statusP = statuses.length ? statuses[0] : null;

    var sep = '\u0001';
    function nameOfA(i) { return names.map(function (p) { return normName(cellA(i, p.a)); }).join(sep); }
    function nameOfB(j) { return names.map(function (p) { return normName(cellB(j, p.b)); }).join(sep); }
    function sameName(i, j) {
      for (var k = 0; k < names.length; k++) if (!nameCompatible(cellA(i, names[k].a), cellB(j, names[k].b))) return false;
      return true;
    }
    function agree(i, j) {
      var n = 0;
      for (var k = 0; k < pairs.length; k++) if (loose(cellA(i, pairs[k].a)) === loose(cellB(j, pairs[k].b))) n++;
      return n;
    }

    var diffs = [], settled = [];
    function keyOfA(i) { return trim(aRows[i][keyAi]); }
    function keyOfB(j) { return trim(bRows[j][keyBi]); }

    function add(caseId, record, aIdx, bIdx, field, valueA, valueB, sideHint) {
      var side = sideHint || (aIdx.length && bIdx.length ? 'both' : aIdx.length ? 'a' : 'b');
      diffs.push({
        id: '', caseId: caseId, record: record, side: side,
        keyA: aIdx.length ? keyOfA(aIdx[0]) : '', keyB: bIdx.length ? keyOfB(bIdx[0]) : '',
        field: field === undefined ? null : field,
        valueA: valueA === undefined ? null : valueA, valueB: valueB === undefined ? null : valueB,
        rowA: aIdx.length ? aIdx[0] : null, rowB: bIdx.length ? bIdx[0] : null,
        rowsA: aIdx.slice(), rowsB: bIdx.slice()
      });
    }

    function fieldDiffs(record, ia, ib) {
      for (var k = 0; k < pairs.length; k++) {
        var p = pairs[k], ra = cellA(ia, p.a), rb = cellB(ib, p.b), va = ra.trim(), vb = rb.trim();
        if (va === vb) continue;
        var isName = names.indexOf(p) >= 0;
        if (statusP && statuses.indexOf(p) >= 0) {
          if (loose(va) !== loose(vb)) add('status_differs', record, [ia], [ib], p.name, ra, rb);
        } else if (va && vb && parseDate(va) !== null && parseDate(vb) !== null) {
          var da = parseDate(va), db = parseDate(vb);
          if (da === db) continue;
          add(Math.abs(da - db) <= 3 ? 'date_off_small' : 'date_off_large', record, [ia], [ib], p.name, ra, rb);
        } else if (isName && va && vb && nameCompatible(va, vb)) {
          add('name_written_differently', record, [ia], [ib], p.name, ra, rb);
        } else if (loose(va) !== loose(vb)) {
          add('field_differs:' + p.name, record, [ia], [ib], p.name, ra, rb);
        }
      }
    }

    function settle(record, aIdx, bIdx, how) {
      if (aIdx.length > 1) add('same_id_twice', record, aIdx, []);
      if (bIdx.length > 1) add('same_id_twice', record, [], bIdx);
      if (aIdx.length && bIdx.length) {
        // The compared pair: latest end in A, then latest end in B, then most columns agreeing,
        // then file order.
        var bi = -1, bj = -1, r1 = 0, r2 = 0, r3 = 0, i, j;
        for (i = 0; i < aIdx.length; i++) {
          for (j = 0; j < bIdx.length; j++) {
            var x = endA >= 0 ? endRank(aRows[aIdx[i]][endA]) : 0, y = endB >= 0 ? endRank(bRows[bIdx[j]][endB]) : 0;
            var z = (aIdx.length > 1 || bIdx.length > 1) ? agree(aIdx[i], bIdx[j]) : 0;
            if (bi < 0 || x > r1 || (x === r1 && (y > r2 || (y === r2 && z > r3)))) { bi = i; bj = j; r1 = x; r2 = y; r3 = z; }
          }
        }
        var ia = aIdx[bi], ib = bIdx[bj];
        // Keys equal after trimming but written differently on the sheet (a stray space) count too.
        if (!how && str(aRows[ia][keyAi]) !== str(bRows[ib][keyBi])) how = 'id_written_differently';
        if (how) add(how, record, [ia], [ib]);
        fieldDiffs(record, ia, ib);
        if (asOfDay !== null && statusP) {
          var sides = [[0, endA, statusP.a, ia], [1, endB, statusP.b, ib]];
          for (var s = 0; s < 2; s++) {
            var end = sides[s][1], st = sides[s][2], ix = sides[s][3];
            var row = sides[s][0] === 0 ? aRows[ix] : bRows[ix];
            if (end >= 0 && ACTIVE[loose(row[st])] === 1) {
              var ed = parseDate(row[end]);
              if (ed !== null && ed < asOfDay) {
                add('same_row:open_after_end', record, s === 0 ? [ia] : [], s === 1 ? [ib] : [], s === 0 ? a.header[endA] : b.header[endB],
                  s === 0 ? str(row[end]) : null, s === 1 ? str(row[end]) : null, s === 0 ? 'a' : 'b');
              }
            }
          }
        }
        settled.push(record);
      } else if (aIdx.length) add('in_a_only', record, aIdx, []);
      else add('in_b_only', record, [], bIdx);
    }

    function pushMap(m, k, v) { var l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }

    // 1. exact key
    var ga = new Map(), gb = new Map(), poolA = [], poolB = [], i, j, k;
    for (i = 0; i < aRows.length; i++) { k = keyOfA(i); if (k) pushMap(ga, k, i); else poolA.push(i); }
    for (j = 0; j < bRows.length; j++) { k = keyOfB(j); if (k) pushMap(gb, k, j); else poolB.push(j); }
    var leftA = new Map(), leftB = new Map();
    var allKeys = Array.from(new Set(Array.from(ga.keys()).concat(Array.from(gb.keys())))).sort();
    allKeys.forEach(function (key) {
      var aIdx = ga.get(key) || [], bIdx = gb.get(key) || [];
      if (aIdx.length && bIdx.length && names.length) {
        var keepB = bIdx.filter(function (jj) { return aIdx.some(function (ii) { return sameName(ii, jj); }); });
        bIdx.forEach(function (jj) { if (keepB.indexOf(jj) < 0) poolB.push(jj); });
        bIdx = keepB;
        if (!bIdx.length) { leftA.set(key, aIdx); return; }
        var keepA = aIdx.filter(function (ii) { return bIdx.some(function (jj) { return sameName(ii, jj); }); });
        aIdx.forEach(function (ii) { if (keepA.indexOf(ii) < 0) poolA.push(ii); });
        aIdx = keepA;
      }
      if (aIdx.length && bIdx.length) settle(key, aIdx, bIdx, null);
      else if (aIdx.length) leftA.set(key, aIdx);
      else if (bIdx.length) leftB.set(key, bIdx);
    });

    // 2. key written differently
    var na = new Map(), nb = new Map();
    leftA.forEach(function (_, key) { pushMap(na, normKey(key), key); });
    leftB.forEach(function (_, key) { pushMap(nb, normKey(key), key); });
    Array.from(na.keys()).filter(function (nk) { return nb.has(nk); }).sort().forEach(function (nk) {
      var aIdx = [], bIdx = [];
      na.get(nk).forEach(function (key) { aIdx = aIdx.concat(leftA.get(key)); leftA.delete(key); });
      nb.get(nk).forEach(function (key) { bIdx = bIdx.concat(leftB.get(key)); leftB.delete(key); });
      settle(na.get(nk)[0], aIdx, bIdx, 'id_written_differently');
    });

    // 3. name and start date
    var aloneA = poolA.slice(), aloneB = poolB.slice();
    leftA.forEach(function (idx) { if (idx.length === 1) aloneA.push(idx[0]); });
    leftB.forEach(function (idx) { if (idx.length === 1) aloneB.push(idx[0]); });
    var matchedA = new Set(), matchedB = new Set();
    if (names.length && starts.length) {
      var sp = starts[0], fa = new Map(), fb = new Map();
      aloneA.forEach(function (ii) { pushMap(fa, nameOfA(ii) + sep + cellA(ii, sp.a).trim(), ii); });
      aloneB.forEach(function (jj) { pushMap(fb, nameOfB(jj) + sep + cellB(jj, sp.b).trim(), jj); });
      Array.from(fa.keys()).filter(function (f) { return fb.has(f); }).sort().forEach(function (f) {
        if (fa.get(f).length === 1 && fb.get(f).length === 1) {
          var ii = fa.get(f)[0], jj = fb.get(f)[0];
          matchedA.add(ii); matchedB.add(jj);
          settle(keyOfA(ii) || keyOfB(jj), [ii], [jj], 'id_blank_or_mistyped_name_match');
        }
      });
    }

    // 4. alone
    var restA = new Map(), restB = new Map();
    poolA.forEach(function (ii) { if (!matchedA.has(ii)) pushMap(restA, keyOfA(ii) || 'A row ' + (ii + 2), ii); });
    leftA.forEach(function (idx, key) { idx.forEach(function (ii) { if (!matchedA.has(ii)) pushMap(restA, key, ii); }); });
    poolB.forEach(function (jj) { if (!matchedB.has(jj)) pushMap(restB, keyOfB(jj) || 'B row ' + (jj + 2), jj); });
    leftB.forEach(function (idx, key) { idx.forEach(function (jj) { if (!matchedB.has(jj)) pushMap(restB, key, jj); }); });
    Array.from(restA.keys()).sort().forEach(function (key) { settle(key, restA.get(key), [], null); });
    Array.from(restB.keys()).sort().forEach(function (key) { settle(key, [], restB.get(key), null); });

    // one person under two ids, within one list
    [[0, aRows, keyAi, endA, a], [1, bRows, keyBi, endB, b]].forEach(function (cfg) {
      var side = cfg[0], rows = cfg[1], keyIx = cfg[2], end = cfg[3];
      if (end < 0 || !names.length || !starts.length) return;
      var start = side === 0 ? starts[0].a : starts[0].b, byName = new Map();
      for (var r = 0; r < rows.length; r++) {
        if (trim(rows[r][keyIx]) === '') continue;
        var sd = parseDate(rows[r][start]);
        if (sd === null) continue;
        var nm = side === 0 ? nameOfA(r) : nameOfB(r);
        // a blank name (every name column empty) names nobody, so it never joins rows
        if (nm.split(sep).every(function (part) { return part === ''; })) continue;
        var g = byName.get(nm);
        if (!g) { g = { idx: [], byStart: new Map() }; byName.set(nm, g); }
        g.idx.push(r);
        pushMap(g.byStart, sd, r);
      }
      byName.forEach(function (g) {
        var used = new Set(), cursor = new Map();
        g.idx.forEach(function (x) {
          var ed = parseDate(rows[x][end]);
          if (ed === null) return;
          var later = g.byStart.get(ed + 1);
          if (!later) return;
          var c = cursor.get(ed + 1) || 0;
          while (c < later.length && used.has(later[c])) c++;
          cursor.set(ed + 1, c);
          // one-to-one (R9): each later row is used once, the first unused in file order
          for (; c < later.length; c++) {
            var y = later[c];
            if (!used.has(y) && trim(rows[y][keyIx]) !== trim(rows[x][keyIx])) {
              used.add(y);
              add('same_person_two_ids', trim(rows[y][keyIx]), side === 0 ? [x, y] : [], side === 1 ? [x, y] : []);
              break;
            }
          }
        });
      });
    });

    diffs.forEach(function (d, n) { d.id = 'd' + (n + 1); });

    // cases
    var byCase = new Map(), recordSet = new Set();
    diffs.forEach(function (d) { pushMap(byCase, d.caseId, d); recordSet.add(d.record); });
    function orderOf(id) {
      var base = id.indexOf('field_differs:') === 0 ? 'field_differs' : id;
      return ORDER.indexOf(base);
    }
    var fieldRank = {};
    pairs.forEach(function (p, n) { fieldRank['field_differs:' + p.name] = n; });
    var cases = Array.from(byCase.keys()).sort(function (x, y) {
      var o = orderOf(x) - orderOf(y);
      return o !== 0 ? o : (fieldRank[x] || 0) - (fieldRank[y] || 0);
    }).map(function (id) {
      var list = byCase.get(id), c = { id: id, title: caseTitle(id), description: caseDescription(id), count: list.length, example: list[0] };
      var ca = list.filter(function (d) { return d.side === 'a'; }).length, cb = list.filter(function (d) { return d.side === 'b'; }).length;
      if (ca || cb) { c.countA = ca; c.countB = cb; }
      return c;
    });

    // A clean pair is a matched pair with nothing to report on its compared rows. A spare row under
    // the same key (same_id_twice) is reported on its own and does not spoil the pair.
    var dirty = new Set();
    diffs.forEach(function (d) { if (d.caseId !== 'same_id_twice') dirty.add(d.record); });
    var pairsClean = 0;
    settled.forEach(function (rec) { if (!dirty.has(rec)) pairsClean++; });

    return {
      pairsClean: pairsClean, differences: diffs, records: recordSet.size, cases: cases,
      asOfDefault: newestDate(a, b)
    };
  }

  function newestDate(a, b) {
    var best = null;
    [a, b].forEach(function (f) {
      for (var i = 0; i < f.rows.length; i++) {
        var r = f.rows[i];
        for (var c = 0; c < r.length; c++) {
          var v = r[c];
          if (v && v.length >= 8 && v.length <= 10 && v.charCodeAt(0) >= 48 && v.charCodeAt(0) <= 57) {
            var d = parseDate(v);
            if (d !== null && (best === null || d > best)) best = d;
          }
        }
      }
    });
    return best === null ? null : isoOf(best);
  }

  var API = { parseCsv: parseCsv, pairColumns: pairColumns, guessKeys: guessKeys, compare: compare, maskKey: maskKey,
    normKey: normKey, parseDate: parseDate, isPersonName: isPersonName, isStatusName: isStatusName,
    isEndName: isEndName, endColumn: endColumn };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  globalThis.TwoLists = API;
})();
