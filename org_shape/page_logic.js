/* Pure helpers for the org shape page: file checks, column guesses, the picture's layout, the "Flatten it"
   what-if, the "What stands out" items, the rule-written read and what is sent to Claude.
   No DOM; runs in the browser (inlined by build_artifact.py) and in Node for the tests. */
(function () {
  'use strict';

  var MAX_ROWS = 100000;
  var fmt = new Intl.NumberFormat('en-US');
  function num(n) { return fmt.format(n); }
  function dec(n) { return n === null || n === undefined ? '-' : Number.isInteger(n) ? num(n) : n.toFixed(1); }
  function count(n, one, many) { return num(n) + ' ' + (n === 1 ? one : many); }

  // ---------------------------------------------------------------- files

  // Counts rows with content before the file is parsed, so a huge file stops early with a clear message.
  function checkSize(text) {
    var lines = 0, content = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text.charCodeAt(i);
      if (c === 10 || c === 13) { if (content) lines++; content = false; }
      else if (!content && c !== 32 && c !== 9 && c !== 44 && c !== 59) content = true;
    }
    if (content) lines++;
    var rows = Math.max(0, lines - 1);
    if (rows > MAX_ROWS) {
      return { ok: false, rows: rows, message: 'This file has ' + num(rows) + ' rows. The page reads up to ' + num(MAX_ROWS) +
        ' rows, so keep the rows you need and drop it in again.' };
    }
    return { ok: true, rows: rows };
  }

  function spreadsheetMessage(name) {
    return /\.(xlsx|xlsm|xls|ods|numbers)$/i.test(name || '')
      ? 'This page reads CSV files. Save your sheet as CSV first, then drop it in again.' : null;
  }

  var GUESS = {
    manager: { exact: ['managerid', 'manager', 'supervisorid', 'supervisor', 'reportsto', 'reportstoid', 'bossid', 'boss',
      'linemanagerid', 'linemanager', 'managerpersonid', 'manageremployeeid', 'mgrid', 'mgr'],
      part: ['manager', 'supervisor', 'reportsto', 'boss'] },
    id: { exact: ['personid', 'id', 'employeeid', 'empid', 'workerid', 'employeenumber', 'employeeno', 'staffid', 'userid',
      'person', 'employee', 'worker'], part: ['id'] },
    type: { exact: ['workertype', 'type', 'employeetype', 'employmenttype', 'workerkind', 'workercategory'], part: ['workertype'] },
    dept: { exact: ['department', 'dept', 'departmentname', 'deptname'], part: ['department', 'dept'] },
    name: { exact: ['name', 'fullname', 'employeename', 'personname', 'displayname', 'workername', 'leadername'], part: ['fullname'] },
    title: { exact: ['title', 'jobtitle', 'positiontitle', 'position', 'role', 'jobname'], part: ['title'] }
  };

  // Guesses which header is which by its name; an empty string means no guess. One header fills one role.
  // A partial match that holds "name" never wins the id or manager role, so "Manager Name" is not taken for "Manager ID".
  function guessColumns(header) {
    var norm = header.map(function (h) { return String(h).toLowerCase().replace(/[^a-z0-9]/g, ''); });
    var used = new Set(), out = {};
    ['manager', 'id', 'type', 'dept', 'name', 'title'].forEach(function (role) {
      var g = GUESS[role], pick = -1, i, j;
      for (j = 0; j < g.exact.length && pick < 0; j++) {
        for (i = 0; i < norm.length; i++) if (!used.has(i) && norm[i] === g.exact[j]) { pick = i; break; }
      }
      for (j = 0; j < g.part.length && pick < 0; j++) {
        for (i = 0; i < norm.length; i++) {
          if (used.has(i) || norm[i].indexOf(g.part[j]) < 0) continue;
          if ((role === 'id' || role === 'manager') && norm[i].indexOf('name') >= 0) continue;
          pick = i; break;
        }
      }
      if (pick >= 0) used.add(pick);
      out[role] = pick >= 0 ? header[pick] : '';
    });
    return { id: out.id, manager: out.manager, type: out.type, dept: out.dept, name: out.name, title: out.title };
  }

  // The engine map for a visitor file. Every row counts, the top person included. When the worker type column holds
  // the value "Executive officer", as the sample roster does, those rows are left out the way the opening view leaves
  // them out, so the sample CSV dropped back in shows the same people count.
  var OFFICER = 'Executive officer';
  function fileMap(m, rows) {
    var map = { id: m.id, manager: m.manager, type: m.type, dept: m.dept, name: m.name, title: m.title, countTops: true };
    if (m.type) {
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][m.type] === undefined ? '' : rows[i][m.type]).trim() === OFFICER) { map.excludeType = OFFICER; break; }
      }
    }
    return map;
  }

  // ---------------------------------------------------------------- picture layout

  // Preorder of the placed people with each manager's reports sorted by group, then id, so groups form calm bands.
  // Every subtree is the contiguous range [pos, pos + size). center is the middle of that range from 0 to 1.
  // With several tops, depth starts at 1 so the tops sit on the first ring around an empty center.
  function layout(st, groupOf) {
    var N = st.ids.length, placed = st.placed, i, k, v;
    var inTree = new Uint8Array(N);
    for (k = 0; k < placed; k++) inTree[st.order[k]] = 1;
    var tops = [];
    var off = new Int32Array(N + 1), kids = new Int32Array(N);
    for (i = 0; i < N; i++) { if (!inTree[i]) continue; if (st.mgr[i] >= 0) off[st.mgr[i] + 1]++; else tops.push(i); }
    for (i = 0; i < N; i++) off[i + 1] += off[i];
    var fill = off.slice(0, N);
    for (k = 0; k < placed; k++) { v = st.order[k]; if (st.mgr[v] >= 0) kids[fill[st.mgr[v]]++] = v; }
    var key = groupOf ? new Array(N) : null;
    if (key) for (i = 0; i < N; i++) key[i] = inTree[i] ? String(groupOf(i) || '') : '';
    function cmp(a, b) {
      if (key && key[a] !== key[b]) return key[a] < key[b] ? -1 : 1;
      return st.ids[a] < st.ids[b] ? -1 : st.ids[a] > st.ids[b] ? 1 : 0;
    }
    for (i = 0; i < N; i++) {
      if (off[i + 1] - off[i] > 1) {
        var part = Array.prototype.slice.call(kids.subarray(off[i], off[i + 1])).sort(cmp);
        for (k = 0; k < part.length; k++) kids[off[i] + k] = part[k];
      }
    }
    var base = tops.length > 1 ? 1 : 0;
    var order = new Int32Array(placed), pos = new Int32Array(N).fill(-1), depth = new Int32Array(N), size = new Int32Array(N);
    var stack = new Int32Array(N), sp = 0, cnt = 0;
    for (k = tops.length - 1; k >= 0; k--) { stack[sp++] = tops[k]; depth[tops[k]] = base; }
    while (sp) {
      v = stack[--sp]; pos[v] = cnt; order[cnt++] = v;
      for (k = off[v + 1] - 1; k >= off[v]; k--) { depth[kids[k]] = depth[v] + 1; stack[sp++] = kids[k]; }
    }
    for (k = placed - 1; k >= 0; k--) { v = order[k]; size[v] += 1; if (st.mgr[v] >= 0) size[st.mgr[v]] += size[v]; }
    var center = new Float32Array(N), maxDepth = 0, perDepth = [];
    for (k = 0; k < placed; k++) {
      v = order[k];
      center[v] = (pos[v] + size[v] / 2) / placed;
      if (depth[v] > maxDepth) maxDepth = depth[v];
      perDepth[depth[v]] = (perDepth[depth[v]] || 0) + 1;
    }
    for (i = 0; i <= maxDepth; i++) perDepth[i] = perDepth[i] || 0;
    return { order: order, pos: pos, depth: depth, size: size, center: center, maxDepth: maxDepth, perDepth: perDepth, tops: tops, base: base };
  }

  // ---------------------------------------------------------------- flatten it

  function medianOf(values) {
    if (!values.length) return null;
    values.sort(function (a, b) { return a - b; });
    var m = values.length >> 1;
    return values.length % 2 ? values[m] : (values[m - 1] + values[m]) / 2;
  }

  // Rule: a manager with fewer direct reports than minSpan loses the manager role; their reports move up to the
  // next manager above who keeps the role, and they stay on as a direct report of that manager. A top person has
  // nobody above and keeps their team. Executive officers are never removed. Spans only grow when teams move up,
  // so one pass settles it; the loop checks that and stops.
  // Readouts: people closer to the top (anyone with a removed manager somewhere above them) and the average
  // number of layers above a person, before and after (officers aside).
  function flatten(st, minSpan) {
    var N = st.ids.length, order = st.order, placed = st.placed, k, x, b;
    var boss = Int32Array.from(st.mgr), removed = new Uint8Array(N), now = new Uint8Array(N);
    var cnt = new Int32Array(N), removedCount = 0, guard = 0;
    function spans() {
      cnt.fill(0);
      for (k = 0; k < placed; k++) { x = order[k]; b = boss[x]; if (b >= 0 && !st.isOfficer[x]) cnt[b]++; }
    }
    function layers(of) {
      var d = new Int32Array(N), max = 0, sum = 0, n = 0;
      for (k = 0; k < placed; k++) {
        x = order[k]; b = of[x];
        d[x] = b >= 0 ? d[b] + 1 : 0;
        if (!st.isOfficer[x]) { if (d[x] > max) max = d[x]; sum += d[x]; n++; }
      }
      return { max: max, mean: n ? sum / n : 0 };
    }
    var before = layers(st.mgr);
    for (;;) {
      spans();
      var changed = false;
      now.fill(0);
      if (minSpan > 1) {
        for (k = 0; k < placed; k++) {
          x = order[k];
          if (!removed[x] && !st.isOfficer[x] && boss[x] >= 0 && cnt[x] > 0 && cnt[x] < minSpan) {
            removed[x] = 1; now[x] = 1; removedCount++; changed = true;
          }
        }
      }
      if (!changed || ++guard > N) break;
      // preorder: a manager's own boss is settled before their reports move, so a chain of removals collapses at once
      for (k = 0; k < placed; k++) { x = order[k]; b = boss[x]; if (b >= 0 && now[b]) boss[x] = boss[b]; }
    }
    var vals = [], up = new Uint8Array(N), closer = 0;
    for (k = 0; k < placed; k++) {
      x = order[k];
      if (cnt[x] > 0) vals.push(cnt[x]);
      b = st.mgr[x];
      if (b >= 0 && (removed[b] || up[b])) { up[x] = 1; if (!st.isOfficer[x]) closer++; }
    }
    var after = layers(boss);
    return { removed: removed, removedCount: removedCount, closer: closer,
      layersBefore: before.max, layersAfter: after.max, meanBefore: before.mean, meanAfter: after.mean, medianAfter: medianOf(vals) };
  }

  // ---------------------------------------------------------------- words

  function words(ctx) {
    var arcadia = ctx && ctx.source === 'arcadia';
    return { subject: arcadia ? 'Arcadia' : 'Your file', top: arcadia ? 'the CEO' : 'the top', where: arcadia ? 'in the company' : 'in the file' };
  }
  function widestOf(s, ctx) { return (ctx && ctx.widest) || (s.widest && s.widest[0]) || null; }

  // Three to five plain items for "What stands out". kind tells the page which part of the picture to light.
  function standoutItems(s, ctx) {
    var w = words(ctx), t = s.totals, out = [], wd = widestOf(s, ctx);
    if (wd) out.push({ kind: 'widest', text: wd.leader + ' has ' + count(wd.span, 'direct report', 'direct reports') + ', the widest span ' + w.where + '.' });
    if (t.managers15Plus > 0) out.push({ kind: 'wide', text: t.managers15Plus === 1 ? '1 manager has 15 or more direct reports.' : num(t.managers15Plus) + ' managers have 15 or more direct reports.' });
    if (ctx && ctx.deepestCount > 0 && ctx.deepestDepth > 0) {
      out.push({ kind: 'deepest', text: (ctx.deepestCount === 1 ? '1 person sits ' : num(ctx.deepestCount) + ' people sit ') +
        count(ctx.deepestDepth, 'layer', 'layers') + ' below ' + w.top + ', the deepest level.' });
    }
    if (s.flagCounts.otherDept) out.push({ kind: 'otherDept', text: (s.flagCounts.otherDept === 1 ? '1 person reports' : num(s.flagCounts.otherDept) + ' people report') + ' to a manager in another department.' });
    if (t.managersOneDirect > 0) out.push({ kind: 'narrow', text: t.managersOneDirect === 1 ? '1 manager has a single direct report.' : num(t.managersOneDirect) + ' managers have a single direct report.' });
    return out.slice(0, 5);
  }

  // The read the page writes by itself when Claude is not available: always three sentences.
  function ruleRead(s, ctx) {
    var w = words(ctx), t = s.totals;
    var trees = t.tops > 1 ? ' in ' + num(t.tops) + ' separate trees' : '';
    var s1 = w.subject + ' has ' + count(t.people, 'person', 'people') + trees + ' under ' + count(t.leaders, 'leader', 'leaders') +
      ', with ' + count(t.layers, 'layer', 'layers') + ' from ' + w.top + ' down.';
    var wide = t.managers15Plus === 0 ? 'no manager has 15 or more' : t.managers15Plus === 1 ? '1 manager has 15 or more' : num(t.managers15Plus) + ' managers have 15 or more';
    var one = t.managersOneDirect === 0 ? 'none has one' : num(t.managersOneDirect) + (t.managersOneDirect === 1 ? ' has one' : ' have one');
    var s2 = t.medianSpan === null
      ? 'Nobody in ' + (w.subject === 'Arcadia' ? 'Arcadia' : 'the file') + ' has a direct report yet.'
      : 'The median manager has ' + count(t.medianSpan, 'direct report', 'direct reports') + '; ' + wide + ', and ' + one + '.';
    var s3, wd = widestOf(s, ctx);
    if (s.flagCounts.otherDept) {
      s3 = (s.flagCounts.otherDept === 1 ? '1 person reports' : num(s.flagCounts.otherDept) + ' people report') +
        ' to a manager in another department, and those lines are the first ones worth a question.';
    } else if (wd) {
      s3 = 'The widest span is ' + wd.leader + "'s, with " + count(wd.span, 'direct report', 'direct reports') + ', and that team is the first one worth a question.';
    } else {
      s3 = 'The deepest chain runs ' + count(t.layers, 'layer', 'layers') + ' down, and that branch is the first one worth a question.';
    }
    return [s1, s2, s3];
  }

  // ---------------------------------------------------------------- Claude

  // Only counts and up to 15 leader labels: 5 widest, 5 with one report, 5 with the most people in another department.
  function claudePayload(s, ctx) {
    var t = s.totals, arcadia = ctx && ctx.source === 'arcadia';
    var out = {
      source: arcadia ? 'Arcadia Systems, a fictional company with synthetic data, on Jun 30, 2026' : 'a file of people and managers that a visitor dropped into the page',
      totals: {
        people: t.people, leaders: t.leaders, layersFromTop: t.layers, separateTrees: t.tops,
        medianSpan: t.medianSpan, managersWith15OrMoreDirectReports: t.managers15Plus, managersWithOneDirectReport: t.managersOneDirect
      },
      deepestLevel: { layersBelowTop: (ctx && ctx.deepestDepth) || t.layers, people: (ctx && ctx.deepestCount) || null },
      widestSpans: s.widest.slice(0, 5),
      managersWithOneDirectReport: s.narrowest.slice(0, 5)
    };
    if (s.flagCounts.otherDept !== null) {
      out.managerInAnotherDepartment = { people: s.flagCounts.otherDept, leadersWithMost: (s.otherDeptLeaders || []).slice(0, 5) };
    }
    out.definitions = {
      people: arcadia ? 'everyone below the CEO, executive officers aside' : (ctx && ctx.excludeType ? 'everyone in the file except rows with the worker type ' + ctx.excludeType : 'everyone in the file, the top person included'),
      leaders: 'people with at least one direct report',
      span: 'the number of direct reports a manager has',
      managerInAnotherDepartment: 'a simplified signal: the person and their manager have different department values'
    };
    return out;
  }

  function labelCount(payload) {
    var seen = new Set();
    [payload.widestSpans, payload.managersWithOneDirectReport, payload.managerInAnotherDepartment && payload.managerInAnotherDepartment.leadersWithMost]
      .forEach(function (list) { (list || []).forEach(function (e) { seen.add(e.leader); }); });
    return seen.size;
  }

  // ---------------------------------------------------------------- the ask button

  // A refusal that will not change on a second click puts the section in the "unavailable" state for good.
  var UNAVAILABLE = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];
  function askErrorMode(code) {
    if (UNAVAILABLE.indexOf(code) >= 0) return 'unavailable';
    if (code === 'rate_limited') return 'busy';
    return 'failed';
  }
  // What the section shows in each state. ready: the button only. asking: button off, Claude's text streams in.
  // done: Claude's read, button hidden. busy: rule read, button off until the back-off ends. failed: rule read,
  // button on. unavailable: rule read for every file, no button.
  function askView(mode) {
    switch (mode) {
      case 'asking': return { button: 'disabled', rules: false };
      case 'done': return { button: 'hidden', rules: false };
      case 'busy': return { button: 'disabled', rules: true };
      case 'failed': return { button: 'enabled', rules: true };
      case 'unavailable': return { button: 'hidden', rules: true };
      default: return { button: 'enabled', rules: false };
    }
  }
  // The state a new file starts in: unavailable stays, busy stays until its back-off ends, anything else is ready.
  function askModeAfterLoad(mode, busyUntil, now) {
    if (mode === 'unavailable') return 'unavailable';
    if (mode === 'busy' && busyUntil > now) return 'busy';
    return 'ready';
  }

  // How long the page waits for the sample function before it shows the rule-written read and keeps the button.
  var SAMPLE_WAIT_MS = 10000;
  // The state after that wait. A function means ask now. null means Claude is not offered in this view. A wait that
  // ran out is a failure the visitor can retry, since the function can still arrive.
  function askModeAfterWait(outcome) {
    if (outcome === 'timeout') return 'failed';
    if (typeof outcome === 'function') return 'asking';
    return 'unavailable';
  }
  // When the sample function settles after a timeout: a section still showing that timeout goes back to ready if a
  // function arrived, or to unavailable on null. Any other state stays as it is.
  function askModeOnLateSample(mode, timedOut, sample) {
    if (mode !== 'failed' || !timedOut) return mode;
    return typeof sample === 'function' ? 'ready' : 'unavailable';
  }

  function claudePrompt(payload, opts) {
    return [
      'You read the shape of an organization from counts that a web page computed. The data is below as JSON.',
      'Write 4 to 6 short sentences in plain words for a curious reader.',
      'Say where the org is deepest, which leaders look stretched (many direct reports) or narrow (one direct report), and what a reader could ask next.',
      'Use only the numbers given and say nothing you cannot see in them. Give no advice about any individual person.',
      'Plain text only: no lists, no headings, no emoji, no hype words, straight quotes. Prefer "is" and "has". Do not end a sentence with an -ing clause.',
    ].concat(opts && opts.neutral ? ['A label such as "Leader A" stands for a real leader whose name stays private; use it as written.'] : [], [
      '',
      'Data: ' + JSON.stringify(payload)
    ]).join('\n');
  }

  var API = {
    MAX_ROWS: MAX_ROWS, num: num, dec: dec, checkSize: checkSize, spreadsheetMessage: spreadsheetMessage, guessColumns: guessColumns, fileMap: fileMap,
    layout: layout, flatten: flatten, standoutItems: standoutItems, ruleRead: ruleRead,
    claudePayload: claudePayload, labelCount: labelCount, claudePrompt: claudePrompt,
    askErrorMode: askErrorMode, askView: askView, askModeAfterLoad: askModeAfterLoad,
    SAMPLE_WAIT_MS: SAMPLE_WAIT_MS, askModeAfterWait: askModeAfterWait, askModeOnLateSample: askModeOnLateSample
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  globalThis.PageLogic = API;
})();
