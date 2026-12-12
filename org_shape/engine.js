/* OrgShape engine: org tree, leader metrics and flags. No dependencies; runs in the browser and in Node.
   Metric definitions follow sql/02_intermediate/int_leader_org.sql (see the notes beside each metric). */
(function () {
  'use strict';

  // ---------------------------------------------------------------- CSV

  function parseCsv(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    // Delimiter: whichever of , ; or tab is most frequent in the first line outside quotes (ties go to comma).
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
    // Drop blank rows (trailing ones from spreadsheet exports, and stray empty lines).
    rows = rows.filter(function (r) { return r.some(function (c) { return c !== ''; }); });
    // Header names are made unique so no column hides another: a blank name becomes "Column 3",
    // a repeated one "dept (2)". Repeated names are reported so the page can say so.
    var raw = rows.length ? rows[0] : [], header = [], used = new Set(), duplicateHeaders = [];
    for (i = 0; i < raw.length; i++) {
      var name = raw[i].trim() === '' ? 'Column ' + (i + 1) : raw[i];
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

  // Turns parseCsv output into row objects keyed by header name.
  function toObjects(parsed) {
    var h = parsed.header;
    return parsed.rows.map(function (r) {
      var o = {};
      for (var j = 0; j < h.length; j++) o[h[j]] = r[j] === undefined ? '' : r[j];
      return o;
    });
  }

  // ---------------------------------------------------------------- org

  function median(sorted, from, to) { // sorted ascending, slice [from, to)
    var n = to - from;
    if (n === 0) return null;
    var mid = from + (n >> 1);
    return n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; // DuckDB MEDIAN
  }

  function buildOrg(rows, map) {
    var idCol = map.id, mgrCol = map.manager;
    var ids = [], index = new Map(), objs = [];
    var issues = { missingManager: [], loops: [], duplicateIds: [], unplaced: [], blankIds: [], selfManaged: [] };
    var r, id;
    // Ids are compared as text with spaces at either end ignored, so "0012" and "12" stay two people.
    for (r = 0; r < rows.length; r++) {
      id = String(rows[r][idCol] === undefined || rows[r][idCol] === null ? '' : rows[r][idCol]).trim();
      if (id === '') { issues.blankIds.push(r + 1); continue; } // data row number, header not counted
      if (index.has(id)) { issues.duplicateIds.push(id); continue; }
      index.set(id, ids.length); ids.push(id); objs.push(rows[r]);
    }
    var N = ids.length, i;
    var mgr = new Int32Array(N).fill(-1);
    for (i = 0; i < N; i++) {
      var m = objs[i][mgrCol];
      m = m === undefined || m === null ? '' : String(m).trim();
      if (m === '') continue;
      // A person listed as their own manager is treated as a top, with nobody above.
      if (m === ids[i]) { issues.selfManaged.push(ids[i]); continue; }
      var mi = index.get(m);
      if (mi === undefined) issues.missingManager.push(ids[i]);
      else mgr[i] = mi;
    }
    var typeCol = map.type, isOfficer = new Uint8Array(N);
    if (typeCol && map.excludeType !== undefined && map.excludeType !== '') {
      for (i = 0; i < N; i++) if (String(objs[i][typeCol] === undefined ? '' : objs[i][typeCol]).trim() === map.excludeType) isOfficer[i] = 1;
    }
    // children index (CSR)
    var off = new Int32Array(N + 1), kids = new Int32Array(N);
    for (i = 0; i < N; i++) if (mgr[i] >= 0) off[mgr[i] + 1]++;
    for (i = 0; i < N; i++) off[i + 1] += off[i];
    var fill = off.slice(0, N);
    for (i = 0; i < N; i++) if (mgr[i] >= 0) kids[fill[mgr[i]]++] = i;

    // preorder per top; subtree of a node is the contiguous range [pos, pos + size)
    var tops = [], order = new Int32Array(N), pos = new Int32Array(N).fill(-1), depth = new Int32Array(N).fill(-1);
    var stack = new Int32Array(N), sp, cnt = 0, t, v, k;
    for (t = 0; t < N; t++) {
      if (mgr[t] >= 0) continue;
      // a top is a person without a usable manager (blank, their own id, or a manager id that is not in the file)
      tops.push(t);
      sp = 0; stack[sp++] = t; depth[t] = 0;
      while (sp) {
        v = stack[--sp]; pos[v] = cnt; order[cnt++] = v;
        for (k = off[v + 1] - 1; k >= off[v]; k--) { depth[kids[k]] = depth[v] + 1; stack[sp++] = kids[k]; }
      }
    }
    var placed = cnt;
    // anything not reached sits in a loop or hangs below one
    if (placed < N) {
      var state = new Uint8Array(N); // 0 new, 1 on current walk, 2 done
      for (i = 0; i < N; i++) {
        if (pos[i] >= 0 || state[i]) continue;
        var walk = [], u = i;
        while (u >= 0 && pos[u] < 0 && state[u] === 0) { state[u] = 1; walk.push(u); u = mgr[u]; }
        if (u >= 0 && pos[u] < 0 && state[u] === 1) { // closed a new loop: members are walk from u onward
          var at = walk.indexOf(u);
          for (k = at; k < walk.length; k++) { issues.loops.push(ids[walk[k]]); state[walk[k]] = 3; }
          for (k = 0; k < at; k++) { issues.unplaced.push(ids[walk[k]]); }
        } else {
          for (k = 0; k < walk.length; k++) issues.unplaced.push(ids[walk[k]]);
        }
        for (k = 0; k < walk.length; k++) if (state[walk[k]] === 1) state[walk[k]] = 2;
      }
    }

    // bottom-up in reverse preorder: subtree size, height of non-officers below
    var size = new Int32Array(N), H = new Int32Array(N), span = new Int32Array(N), p, c;
    for (k = placed - 1; k >= 0; k--) {
      v = order[k]; size[v] += 1; p = mgr[v];
      if (p >= 0) {
        size[p] += size[v];
        if (!isOfficer[v]) span[p]++;
        c = (!isOfficer[v] || H[v] > 0) ? 1 + H[v] : 0; // officers are walked through, never counted
        if (c > H[p]) H[p] = c;
      }
    }
    // prefix sums along preorder
    var P = new Int32Array(placed + 1), Mp = new Int32Array(placed + 1), Q = new Int32Array(placed + 1);
    var S = new Int32Array(placed), sn = 0;
    for (k = 0; k < placed; k++) {
      v = order[k];
      P[k + 1] = P[k] + (isOfficer[v] ? 0 : 1);
      Mp[k + 1] = Mp[k] + (!isOfficer[v] && span[v] > 0 ? 1 : 0);
      if (span[v] > 0) S[sn++] = span[v];
      Q[k + 1] = sn;
    }

    var cache = new Map();
    function metrics(id) {
      var key = String(id);
      var hit = cache.get(key);
      if (hit) return hit;
      var x = index.get(key), out;
      if (x === undefined || pos[x] < 0) {
        out = { people: 0, directs: 0, layersBelow: 0, managersBelow: 0, medianSpan: null, managers15Plus: 0, managersOneDirect: 0 };
      } else {
        var a = pos[x], b = a + size[x];
        var slice = S.slice(Q[a], Q[b]).sort(); // typed-array sort is numeric
        var n15 = 0, n1 = 0, j;
        for (j = 0; j < slice.length; j++) { if (slice[j] >= 15) n15++; else if (slice[j] === 1) n1++; }
        out = {
          people: P[b] - P[a + 1],
          directs: span[x],
          layersBelow: H[x],
          managersBelow: Mp[b] - Mp[a + 1],
          medianSpan: median(slice, 0, slice.length),
          managers15Plus: n15,
          managersOneDirect: n1
        };
      }
      Object.freeze(out);
      cache.set(key, out);
      return out;
    }

    var leaderIds = [];
    for (k = 0; k < placed; k++) { v = order[k]; if (off[v + 1] > off[v]) leaderIds.push(ids[v]); }

    function depthOf(id) { var x = index.get(String(id)); return x === undefined ? -1 : depth[x]; }

    function labelOf(x) {
      var nm = map.name ? objs[x][map.name] : '';
      return nm ? String(nm) : ids[x];
    }

    var flagCache = null;
    function flags() {
      if (flagCache) return flagCache;
      var wide = [], narrow = [], j, x;
      for (k = 0; k < placed; k++) {
        x = order[k];
        if (span[x] >= 15) wide.push({ id: ids[x], span: span[x] });
        else if (span[x] === 1) narrow.push({ id: ids[x], span: 1 });
      }
      wide.sort(function (a, b) { return b.span - a.span || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
      var cand = [];
      for (k = 0; k < placed; k++) { x = order[k]; if (!isOfficer[x]) cand.push(x); }
      cand.sort(function (a, b) { return depth[b] - depth[a] || (ids[a] < ids[b] ? -1 : ids[a] > ids[b] ? 1 : 0); });
      var deepest = cand.slice(0, 10).map(function (y) { return { id: ids[y], depth: depth[y] }; });
      var otherDept = null;
      if (map.dept && objs.length && Object.prototype.hasOwnProperty.call(objs[0], map.dept)) {
        var per = new Map(), total = 0;
        for (k = 0; k < placed; k++) {
          x = order[k]; j = mgr[x];
          if (j < 0 || isOfficer[x]) continue;
          var d1 = String(objs[x][map.dept] || ''), d2 = String(objs[j][map.dept] || '');
          if (d1 !== '' && d2 !== '' && d1 !== d2) { total++; per.set(ids[j], (per.get(ids[j]) || 0) + 1); }
        }
        var byLeader = [];
        per.forEach(function (cnt2, lid) { byLeader.push({ id: lid, count: cnt2 }); });
        byLeader.sort(function (a, b) { return b.count - a.count || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
        otherDept = { count: total, byLeader: byLeader };
      }
      flagCache = { wide: wide, narrow: narrow, deepest: deepest, otherDept: otherDept };
      return flagCache;
    }

    function summary(opts) {
      var neutral = !opts || opts.neutralLabels !== false;
      var seen = new Map();
      function label(id) {
        if (!neutral) return labelOf(index.get(id));
        if (!seen.has(id)) {
          var n = seen.size, s = '';
          do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
          seen.set(id, 'Leader ' + s);
        }
        return seen.get(id);
      }
      var f = flags(), j, people = 0, layers = 0, allSpans = [];
      for (j = 0; j < tops.length; j++) {
        var tm = metrics(ids[tops[j]]);
        people += tm.people; if (tm.layersBelow > layers) layers = tm.layersBelow;
        // Visitor files count every placed row, the top person included; Arcadia leaves its CEO out.
        if (map.countTops && !isOfficer[tops[j]]) people += 1;
      }
      for (k = 0; k < placed; k++) if (span[order[k]] > 0) allSpans.push(span[order[k]]);
      allSpans.sort(function (a, b) { return a - b; });
      var n15 = f.wide.length, n1 = f.narrow.length;
      var out = {
        totals: {
          people: people, tops: tops.length, leaders: leaderIds.length, layers: layers,
          medianSpan: median(allSpans, 0, allSpans.length), managers15Plus: n15, managersOneDirect: n1,
          issues: { missingManager: issues.missingManager.length, loops: issues.loops.length, duplicateIds: issues.duplicateIds.length,
            unplaced: issues.unplaced.length, blankIds: issues.blankIds.length, selfManaged: issues.selfManaged.length }
        },
        widest: f.wide.slice(0, 5).map(function (e) { return { leader: label(e.id), span: e.span }; }),
        narrowest: f.narrow.slice(0, 5).map(function (e) { return { leader: label(e.id), span: e.span }; }),
        deepest: f.deepest.slice(0, 5).map(function (e) { return { leader: label(e.id), depth: e.depth }; }),
        flagCounts: { wide: f.wide.length, narrow: f.narrow.length, otherDept: f.otherDept ? f.otherDept.count : null },
        otherDeptLeaders: f.otherDept ? f.otherDept.byLeader.slice(0, 5).map(function (e) { return { leader: label(e.id), count: e.count }; }) : null
      };
      return out;
    }

    // The tree as arrays indexed by person (the order of first appearance in the file), for drawing and what-ifs.
    // order holds the placed people in preorder, so a manager always comes before their reports.
    function structure() {
      return { ids: ids, rows: objs, mgr: mgr, isOfficer: isOfficer, span: span, depth: depth,
        order: order.subarray(0, placed), placed: placed };
    }

    return {
      tops: tops.map(function (x) { return ids[x]; }),
      structure: structure,
      labelOf: function (id) { var x = index.get(String(id)); return x === undefined ? String(id) : labelOf(x); },
      issues: issues,
      leaderIds: leaderIds,
      metrics: metrics,
      depthOf: depthOf,
      flags: flags,
      summary: summary
    };
  }

  var API = { parseCsv: parseCsv, toObjects: toObjects, buildOrg: buildOrg };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  globalThis.OrgShape = API;
})();
