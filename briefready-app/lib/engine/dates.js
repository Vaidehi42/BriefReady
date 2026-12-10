/* BriefReady engine · dates.js
 * Best-effort date finder. Not a real date parser: it finds explicit dates in
 * a few common formats, validates them against the calendar, and says whether
 * they are ambiguous (03/04/2027) or missing a year. Relative expressions
 * ("next week") are NOT converted here; checks.js flags them instead.
 */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
  const U = BR.util;

  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = 'january|february|march|april|may|june|july|august|september|october|november|december|sept|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec';

  const reISO = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
  const reNum = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/g;
  const reDMY = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(' + MON + ')\\b(?:,?\\s+(\\d{4})\\b)?', 'gi');
  const reMDY = new RegExp('\\b(' + MON + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*(?:pages?|%|\\d))(?:,?\\s+(\\d{4})\\b)?', 'gi');
  const reMY = new RegExp('\\b(' + MON + ')\\.?,?\\s+(\\d{4})\\b', 'gi');
  const reInMonth = new RegExp('\\b(?:in|by|during|before|until|till|end of|early|mid|late|around)\\s+(' + MON + ')\\b', 'gi');

  function monthIndex(tok) {
    const t = tok.toLowerCase().slice(0, 3);
    return ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(t) + 1;
  }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysIn(m, y) { return [31, isLeap(y || 2024) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function validDay(d, m, y) { return m >= 1 && m <= 12 && d >= 1 && d <= daysIn(m, y); }
  /** 'May' as a month needs a capital letter ("may" is a modal verb). */
  function mayOk(tok) { return tok.toLowerCase() !== 'may' || tok[0] === 'M'; }
  function ymd(y, m, d) { return y * 10000 + m * 100 + d; }
  function fmt(d) {
    const parts = [d.d != null ? String(d.d) : null, MONTH_NAMES[d.m - 1], d.hasYear ? String(d.y) : null];
    return parts.filter(Boolean).join(' ');
  }

  /** Returns [{start,end,kind:'full'|'month', y,m,d,hasYear, ambiguous, invalid, display}] */
  function parse(w) {
    const found = [];
    const take = (s, e) => !found.some((f) => U.overlaps(s, e, f.start, f.end));
    const add = (o) => { if (take(o.start, o.end)) found.push(o); };

    U.each(reISO, w, (m) => {
      const y = +m[1], mo = +m[2], d = +m[3];
      add({ start: m.index, end: m.index + m[0].length, kind: 'full', y, m: mo, d, hasYear: true, ambiguous: false, invalid: !validDay(d, mo, y) });
    });
    U.each(reNum, w, (m) => {
      const a = +m[1], b = +m[2];
      let y = +m[3];
      if (m[3].length === 2) y += 2000;
      let d = a, mo = b, ambiguous = false;
      if (a > 12 && b <= 12) { d = a; mo = b; }
      else if (b > 12 && a <= 12) { d = b; mo = a; }
      else if (a !== b && a <= 12 && b <= 12) { ambiguous = true; }
      add({ start: m.index, end: m.index + m[0].length, kind: 'full', y, m: mo, d, hasYear: true, ambiguous, invalid: !ambiguous && !validDay(d, mo, y) });
    });
    U.each(reDMY, w, (m) => {
      if (!mayOk(m[2])) return;
      const d = +m[1], mo = monthIndex(m[2]);
      const y = m[3] ? +m[3] : null;
      add({ start: m.index, end: m.index + m[0].length, kind: 'full', y, m: mo, d, hasYear: !!m[3], ambiguous: false, invalid: !validDay(d, mo, y) });
    });
    U.each(reMDY, w, (m) => {
      if (!mayOk(m[1])) return;
      const mo = monthIndex(m[1]), d = +m[2];
      const y = m[3] ? +m[3] : null;
      add({ start: m.index, end: m.index + m[0].length, kind: 'full', y, m: mo, d, hasYear: !!m[3], ambiguous: false, invalid: !validDay(d, mo, y) });
    });
    U.each(reMY, w, (m) => {
      if (!mayOk(m[1])) return;
      add({ start: m.index, end: m.index + m[0].length, kind: 'month', y: +m[2], m: monthIndex(m[1]), d: null, hasYear: true, ambiguous: false, invalid: false });
    });
    U.each(reInMonth, w, (m) => {
      if (!mayOk(m[1])) return;
      add({ start: m.index, end: m.index + m[0].length, kind: 'month', y: null, m: monthIndex(m[1]), d: null, hasYear: false, ambiguous: false, invalid: false });
    });

    found.forEach((f) => { f.display = f.invalid || f.ambiguous ? w.slice(f.start, f.end) : fmt(f); });
    return found.sort((a, b) => a.start - b.start);
  }

  /** 'YYYY-MM-DD' -> comparable integer */
  function todayInt(todayStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayStr || '');
    if (!m) {
      const n = new Date();
      return ymd(n.getFullYear(), n.getMonth() + 1, n.getDate());
    }
    return ymd(+m[1], +m[2], +m[3]);
  }

  BR.dates = { parse, todayInt, ymd, daysIn, MONTH_NAMES };
})();
