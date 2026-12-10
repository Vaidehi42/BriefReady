/* BriefReady engine · util.js
 * Text helpers shared by every engine module: whitespace/quote-insensitive
 * quote finding (with offsets back into the ORIGINAL text), sentence splitting
 * with offsets, span claiming, number words.
 */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});

  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
  const NUM_WORDS = Object.keys(NUM).join('|');

  function toNumber(tok) {
    const t = String(tok).toLowerCase();
    return NUM[t] !== undefined ? NUM[t] : parseInt(t, 10);
  }

  /** Same-length copy of the text with typographic characters flattened, so
   *  regex offsets on the copy are valid offsets in the original. */
  function work(text) {
    return text
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u00A0/g, ' ');
  }

  /** Lower-case, flatten quotes/dashes, collapse whitespace.
   *  map[i] = index in the original text of norm[i]. */
  function normaliseWithMap(text) {
    let norm = '';
    const map = [];
    let prevSpace = true; // drops leading whitespace
    for (let i = 0; i < text.length; i++) {
      let ch = text[i];
      if (/\s/.test(ch)) {
        if (prevSpace) continue;
        ch = ' ';
        prevSpace = true;
      } else {
        prevSpace = false;
      }
      if (ch === '\u2018' || ch === '\u2019') ch = "'";
      else if (ch === '\u201C' || ch === '\u201D') ch = '"';
      else if (ch === '\u2013' || ch === '\u2014') ch = '-';
      const lower = ch.toLowerCase();
      for (let k = 0; k < lower.length; k++) {
        norm += lower[k];
        map.push(i);
      }
    }
    return { norm, map };
  }

  function normaliseString(s) {
    return normaliseWithMap(String(s)).norm.trim();
  }

  /** Find `quote` inside `original` ignoring case, whitespace and quote style.
   *  Returns {start, end} offsets into the original, or null. */
  function findQuote(original, quote, hintStart, hintEnd) {
    if (typeof quote !== 'string') return null;
    const q = normaliseString(quote);
    if (q.length < 2) return null;
    // 1. trust a position hint when it really contains the quote
    if (Number.isInteger(hintStart) && Number.isInteger(hintEnd) && hintStart >= 0 && hintEnd <= original.length && hintEnd > hintStart) {
      if (normaliseString(original.slice(hintStart, hintEnd)) === q) return { start: hintStart, end: hintEnd };
    }
    // 2. otherwise first exact (normalised) occurrence
    const { norm, map } = normaliseWithMap(original);
    const idx = norm.indexOf(q);
    if (idx === -1) return null;
    const start = map[idx];
    const end = map[idx + q.length - 1] + 1;
    return { start, end };
  }

  /** Split into sentence-like segments with offsets into `text`. */
  function sentences(text) {
    const masked = text
      .replace(/\b(e\.g|i\.e|vs|approx|mr|mrs|ms|dr)\./gi, (m) => m.slice(0, -1) + '\u0001')
      .replace(/\betc\.(?=\s*[a-z,;)])/g, 'etc\u0001')
      .replace(/(\d)\.(\d)/g, '$1\u0001$2');
    const out = [];
    const push = (s, e) => {
      const seg = text.slice(s, e);
      const lead = seg.length - seg.replace(/^\s+/, '').length;
      const trimmed = seg.trim();
      if (!trimmed) return;
      out.push({ start: s + lead, end: s + lead + trimmed.length, text: trimmed });
    };
    const re = /[.!?]+(?=\s|$)|\n+/g;
    let start = 0;
    let m;
    while ((m = re.exec(masked))) {
      const end = m.index + m[0].length;
      push(start, end);
      start = end;
    }
    push(start, masked.length);
    return out;
  }

  function sentenceAt(sents, pos) {
    for (let i = 0; i < sents.length; i++) {
      if (pos >= sents[i].start && pos < sents[i].end + 1) return Object.assign({ index: i }, sents[i]);
    }
    return { index: -1, start: 0, end: 0, text: '' };
  }

  function overlaps(aS, aE, bS, bE) {
    return aS < bE && bS < aE;
  }

  class Claims {
    constructor() { this.list = []; }
    free(s, e) { return !this.list.some((c) => overlaps(s, e, c[0], c[1])); }
    add(s, e) { this.list.push([s, e]); }
  }

  /** Iterate a /g regex safely (resets lastIndex, skips empty matches). */
  function each(re, text, fn) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m[0] === '') { re.lastIndex++; continue; }
      fn(m);
    }
  }

  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function uniq(arr) { return Array.from(new Set(arr)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function clip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '\u2026' : s; }

  BR.util = { NUM, NUM_WORDS, toNumber, work, normaliseString, findQuote, sentences, sentenceAt, overlaps, Claims, each, cap, uniq, esc, clip };
})();
