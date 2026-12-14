/* TwoLists decisions: one answer per difference (flag, accepted, not_sure or blank) and the
   reconciliation.md that carries them to Claude Code. Runs in the browser and in Node. Input is the Result
   that TwoLists.compare returns; the person-name rule is read from engine.js (TwoLists.isPersonName), so the
   md names a row with the same columns the engine matched on. */
(function () {
  'use strict';

  var VALUES = { flag: 1, accepted: 1, not_sure: 1 };
  var COLUMNS = ['match_key', 'in_a', 'in_b', 'case', 'decision', '<col>_a', '<col>_b', '<col>_resolved', 'keep', 'duplicate_of'];

  function engine() {
    if (globalThis.TwoLists) return globalThis.TwoLists;
    return require('./engine.js'); // Node: engine.js sits beside this file
  }
  // Keys and values go on one md line: a line break or tab inside a cell becomes a space.
  function oneLine(v) { return String(v).replace(/[\r\n\t]/g, ' '); }

  function unansweredText(n) {
    if (!n || n < 1) return '';
    return n === 1 ? '1 difference is still unanswered.' : n + ' differences are still unanswered.';
  }

  function createDecisions(result) {
    var answers = Object.create(null);
    var byCase = Object.create(null);
    result.differences.forEach(function (d) { (byCase[d.caseId] || (byCase[d.caseId] = [])).push(d); });

    function set(diffId, value) {
      if (value !== null && value !== undefined && !VALUES[value]) throw new Error('Unknown decision: ' + value);
      if (value === null || value === undefined || answers[diffId] === value) delete answers[diffId];
      else answers[diffId] = value;
    }
    function setCase(caseId, value) {
      if (value !== null && value !== undefined && !VALUES[value]) throw new Error('Unknown decision: ' + value);
      (byCase[caseId] || []).forEach(function (d) {
        if (value === null || value === undefined) delete answers[d.id]; else answers[d.id] = value;
      });
    }
    function get(diffId) { return answers[diffId] || null; }
    function caseState(caseId) {
      var s = { flag: 0, accepted: 0, not_sure: 0, blank: 0, filled: null };
      var list = byCase[caseId] || [];
      list.forEach(function (d) { var v = answers[d.id]; if (v) s[v]++; else s.blank++; });
      if (list.length) {
        ['flag', 'accepted', 'not_sure'].forEach(function (v) { if (s[v] === list.length) s.filled = v; });
      }
      return s;
    }
    function totals() {
      var t = { flag: 0, accepted: 0, not_sure: 0, blank: 0, total: result.differences.length };
      result.differences.forEach(function (d) { var v = answers[d.id]; if (v) t[v]++; else t.blank++; });
      return t;
    }

    // The name a record goes by in the md: the real key, or the row when a side has no key.
    function rowText(side, idx, o) {
      var f = side === 'a' ? o.a : o.b, list = side === 'a' ? 'List A' : 'List B';
      var t = 'row ' + (idx + 1) + ' in ' + list;
      if (!f || !f.rows || !f.rows[idx]) return t + ' (no key)';
      var cols = (o.pairs || []).map(function (p) { return side === 'a' ? p.a : p.b; });
      var all = (o.pairs || []);
      function val(re) {
        for (var k = 0; k < all.length; k++) {
          if (re.test(all[k].a)) { var c = f.header.indexOf(cols[k]); return c < 0 ? '' : String(f.rows[idx][c] === undefined ? '' : f.rows[idx][c]).trim(); }
        }
        return '';
      }
      var nameParts = [];
      for (var k = 0; k < all.length; k++) {
        if (engine().isPersonName(all[k].a)) { var c = f.header.indexOf(cols[k]); if (c >= 0 && f.rows[idx][c]) nameParts.push(String(f.rows[idx][c]).trim()); }
      }
      var bits = [];
      if (nameParts.length) bits.push('name "' + oneLine(nameParts.join(' ')) + '"');
      var st = val(/start|begin|hire/i);
      if (st) bits.push('start ' + oneLine(st));
      bits.push('no key');
      return t + ' (' + bits.join(', ') + ')';
    }
    function label(d, o) { return oneLine(rawLabel(d, o)); }
    function rawLabel(d, o) {
      if (d.caseId === 'same_person_two_ids') return (d.keyA || d.keyB) + ' -> ' + d.record;
      var hasA = d.rowA !== null && d.rowA !== undefined, hasB = d.rowB !== null && d.rowB !== undefined;
      var a = d.keyA, b = d.keyB;
      if ((hasA && !a) || (hasB && !b)) {
        var parts = [];
        if (hasA) parts.push(a ? a + ' (List A)' : rowText('a', d.rowA, o));
        if (hasB) parts.push(b ? b + ' (List B)' : rowText('b', d.rowB, o));
        return parts.join(', ');
      }
      if (a && b && a !== b) return a + ' (List A), ' + b + ' (List B)';
      if (d.caseId === 'same_id_twice' && d.side !== 'both') return (a || b) + ' (repeats in List ' + d.side.toUpperCase() + ')';
      return a || b || d.record;
    }
    function detail(d) {
      if (d.field === null || d.field === undefined) return '';
      var s = ' [' + oneLine(d.field) + ']';
      var sides = [];
      if (d.valueA !== null) sides.push('List A "' + oneLine(d.valueA) + '"');
      if (d.valueB !== null) sides.push('List B "' + oneLine(d.valueB) + '"');
      if (sides.length) s += ' ' + sides.join(', ');
      return s;
    }

    // o: {fileA, fileB, keyA, keyB, pairs: [{a, b}], date, asOf, rowsA, rowsB}
    function markdown(o) {
      o = o || {};
      var fa = o.fileA || 'List A', fb = o.fileB || 'List B';
      var pairs = (o.pairs || []).filter(function (p) { return p.a !== o.keyA && p.b !== o.keyB; });
      var cols = pairs.map(function (p) { return p.a === p.b ? p.a : p.a + ' / ' + p.b; });
      var out = [];
      var haveRows = typeof o.rowsA === 'number' && typeof o.rowsB === 'number';
      out.push('# Reconciliation: ' + fa + ' and ' + fb);
      out.push('Written ' + (o.date || '') + ' with "Do your two lists agree?". The files stayed in the browser.');
      out.push('');
      out.push('## Prompt for Claude Code');
      out.push('Read ' + fa + ', ' + fb + ' and this file in the current folder. Leave the two source files as they are. Then:');
      out.push('1. Write combined.csv with one row for each row in the two lists. A row from List A and its partner from List B share one line. Keep every row from both lists. Columns, in this order:');
      out.push('   - match_key: the key after the matching rules, so a pair shares one value. A row with no key and no partner gets "row <n> in List A" or "row <n> in List B", where n counts the data rows of that file from 1.');
      out.push('   - in_a, in_b: true or false');
      out.push('   - case: every case that has a line for this row under "Decisions by case", joined by "; ". It is blank for a clean pair.');
      out.push('   - decision: the decision on each of those lines, joined by "; " in the same order as case. Use flag, accepted, not_sure or blank.');
      out.push('   - for each shared column' + (cols.length ? ' (' + cols.join(', ') + ')' : '') + ': <col>_a, <col>_b and <col>_resolved. <col>_resolved is the shared value when both lists agree. When they differ, it follows the decision on the line for that column. Accepted gives the List A value, or the List B value when List A has none. Flag, not_sure and blank give a blank.');
      out.push('   - keep: true for every row, except the extra row of a repeated id whose "Same id twice" line is accepted, which gets false');
      out.push('   - duplicate_of: for that extra row, the match_key of the row it repeats');
      out.push('   The person filters on keep. No row is deleted.');
      out.push('2. Write discrepancy_report.md: a count per case and decision, every flagged difference with its key and the values on both sides, the not_sure differences as questions for the data owner, and any difference that fits no case below.');
      out.push('3. Check that combined.csv has ' + (haveRows ? o.rowsA + ' rows from List A and ' + o.rowsB + ' rows from List B' : 'every row of List A and of List B') + ', then report the totals.');
      out.push('');
      out.push('## Files');
      out.push('- List A: ' + fa + (typeof o.rowsA === 'number' ? ', ' + o.rowsA + ' rows' : '') + ', key column "' + (o.keyA || '') + '"');
      out.push('- List B: ' + fb + (typeof o.rowsB === 'number' ? ', ' + o.rowsB + ' rows' : '') + ', key column "' + (o.keyB || '') + '"');
      if (pairs.length) {
        out.push('- Shared columns, List A / List B: ' + pairs.map(function (p) { return p.a === p.b ? p.a : p.a + ' / ' + p.b; }).join(', '));
      }
      out.push('');
      out.push('## How to match');
      out.push('Rows are matched in this order, and every rule below applies exactly as written.');
      out.push('1. Key: rows with the same key column value match.');
      out.push('2. Normalised key: remove every space, ignore case, drop leading zeros in each run of digits. Pairs that match only this way are cases of "Id written differently".');
      out.push('3. Name plus start date: a row with a blank or mistyped key, or no partner, is matched on the name and the start date as a second try.');
      out.push('4. Repeated keys: when a key repeats in one list, the row with the latest end date is compared with the other list. The other rows are "Same id twice". A blank end date is open, which counts as the latest.');
      out.push('5. As of date: ' + (o.asOf ? 'a row that says active and has an end date before ' + o.asOf + ' is "Open after its end date".' : 'not set, so the open-after-end check is skipped.'));
      out.push('6. One person under two ids: a second id that starts the day after the first ends, with the same name, is listed as earlier -> later.');
      out.push('Applied to the two files, ' + result.pairsClean + (result.pairsClean === 1 ? ' pair matches' : ' pairs match') + ' on every column. ' +
        result.differences.length + (result.differences.length === 1 ? ' difference on ' : ' differences on ') + result.records + (result.records === 1 ? ' record falls' : ' records fall') +
        ' into ' + result.cases.length + (result.cases.length === 1 ? ' case below.' : ' cases below.'));
      out.push('');
      out.push('## Decisions by case');
      out.push('Each line is one difference. A record can appear under more than one case. A blank decision is written as "blank".');
      result.cases.forEach(function (c, i) {
        out.push('');
        out.push('### ' + (i + 1) + '. ' + c.title + ' (' + c.count + ')');
        var spot = String(c.description || '');
        out.push('How to spot: ' + (/^[A-Z][a-z]/.test(spot) ? spot.charAt(0).toLowerCase() + spot.slice(1) : spot));
        (byCase[c.id] || []).forEach(function (d) {
          out.push('- ' + label(d, o) + detail(d) + ': ' + (answers[d.id] || 'blank'));
        });
      });
      var open = totals().blank;
      if (open) {
        out.push('');
        out.push('## Still blank');
        out.push(open + (open === 1 ? ' difference has' : ' differences have') + ' no decision. Treat them as not_sure in the report.');
      }
      return out.join('\n') + '\n';
    }

    return { set: set, setCase: setCase, get: get, caseState: caseState, totals: totals, markdown: markdown };
  }

  // Line numbers (0-based) of next that are absent from prev. Used to highlight what a click changed.
  function changedLines(prev, next) {
    var a = String(prev || '').split('\n'), b = String(next || '').split('\n');
    var seen = new Map();
    a.forEach(function (l) { seen.set(l, (seen.get(l) || 0) + 1); });
    var out = [];
    b.forEach(function (l, i) {
      var n = seen.get(l) || 0;
      if (n > 0) seen.set(l, n - 1); else out.push(i);
    });
    return out;
  }

  var API = { createDecisions: createDecisions, changedLines: changedLines, unansweredText: unansweredText, COLUMNS: COLUMNS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  globalThis.TwoListsDecisions = API;
})();
