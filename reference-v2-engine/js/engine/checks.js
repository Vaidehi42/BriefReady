/* BriefReady engine · checks.js
 * Deterministic checks that run after extraction:
 *   dates()      explicit dates: valid? ambiguous? missing year? already past?
 *   relative()   "next week", "within 2 weeks": flagged, never converted to a date
 *   vague()      "modern", "ASAP", "some pages": flagged with a reason
 *   hedges()     "maybe", "if possible": confirmed facts inside tentative wording
 *                are downgraded to Unclear
 *   choices()    "WordPress or Shopify": no choice made, so neither is Confirmed
 *   conflicts()  the request contradicts itself
 * Nothing here asks a model anything.
 */
(function () {
  'use strict';
  const BR = (window.BR = window.BR || {});
  const U = BR.util, V = BR.vocab, D = BR.dates;

  const q = (s) => '\u201C' + s + '\u201D';

  function todayDisplay(ctx) {
    const n = ctx.today, y = Math.floor(n / 10000), m = Math.floor((n % 10000) / 100), d = n % 100;
    return d + ' ' + D.MONTH_NAMES[m - 1] + ' ' + y;
  }

  function downgrade(c, reason, opts) {
    c.status = 'Unclear';
    c.field = null;
    c.downgraded = true;
    c.reason = reason;
    if (opts && opts.qkey) c.qkey = opts.qkey;
    if (opts && opts.noQuestion) c.noQuestion = true;
  }

  /* ---------- explicit dates -------------------------------------------- */
  function dates(ctx) {
    D.parse(ctx.w).forEach((d) => {
      if (!ctx.claims.free(d.start, d.end)) return;
      ctx.claims.add(d.start, d.end);
      const raw = ctx.text.slice(d.start, d.end);
      const base = { key: 'date:' + d.start, category: 'Deadline', start: d.start, end: d.end, qkey: 'deadline' };
      const unclear = (text, reason, question) => ctx.add(Object.assign({}, base, { field: null, status: 'Unclear', text, reason, question }));
      if (d.invalid) {
        return unclear('Invalid date: ' + raw, q(raw) + ' is not a real calendar date.', 'You wrote ' + q(raw) + ', which is not a valid date. What date did you mean?');
      }
      if (d.ambiguous) {
        return unclear('Ambiguous date: ' + raw, q(raw) + ' can be read as day/month or month/day.', 'You wrote ' + q(raw) + '. Is that day/month or month/day? Please write it as, for example, 14 March 2027.');
      }
      if (d.kind === 'month' && !d.hasYear) {
        return unclear('Month without year: ' + raw, q(raw) + ' names a month but no year and no day.', 'You wrote ' + q(raw) + '. Which year, and is there an exact day it must be done by?');
      }
      if (d.kind === 'full' && !d.hasYear) {
        return unclear('Date without year: ' + raw, q(raw) + ' has no year, so it cannot be checked against today\u2019s date.', 'You wrote ' + q(raw) + '. Which year do you mean?');
      }
      const val = d.kind === 'month' ? D.ymd(d.y, d.m, D.daysIn(d.m, d.y)) : D.ymd(d.y, d.m, d.d);
      if (val < ctx.today) {
        return unclear('Date in the past: ' + d.display, q(raw) + ' is before today (' + todayDisplay(ctx) + '), so it cannot be the real deadline as written.', 'You wrote ' + q(raw) + ', which has already passed (today is ' + todayDisplay(ctx) + '). What is the correct delivery date?');
      }
      ctx.add(Object.assign({}, base, { field: 'deadline', status: 'Confirmed', text: (d.kind === 'month' ? 'Month stated: ' : 'Date stated: ') + d.display, value: d.display + (d.kind === 'month' ? ' (month only)' : '') }));
    });
  }

  /* ---------- relative deadlines ---------------------------------------- */
  function relative(ctx) {
    const all = [];
    V.RELATIVE.forEach((r) => U.each(r.re, ctx.w, (m) => all.push({ s: m.index, e: m.index + m[0].length, kind: r.kind })));
    all.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
    for (const h of all) {
      if (!ctx.claims.free(h.s, h.e)) continue;
      ctx.claims.add(h.s, h.e);
      const raw = ctx.text.slice(h.s, h.e);
      let reason, question;
      if (h.kind === 'duration') {
        reason = q(raw) + ' is a length of time, not a date; it is not stated when the clock starts.';
        question = 'You wrote ' + q(raw) + '. What is the exact calendar date, and does the time start at approval, payment or when you send the content?';
      } else if (h.kind === 'quarter' || h.kind === 'season' || h.kind === 'event') {
        reason = q(raw) + ' covers a range of weeks, not a specific day.';
        question = 'You wrote ' + q(raw) + '. What is the exact date it must be live by?';
      } else {
        reason = q(raw) + ' depends on the day the message was written, so it points to a different date each day.';
        question = 'You wrote ' + q(raw) + '. What is the exact calendar date, including the year?';
      }
      ctx.add({ key: 'rel:' + h.s, qkey: 'deadline', field: null, status: 'Unclear', category: 'Deadline', text: 'Relative deadline: ' + raw, reason, question, start: h.s, end: h.e });
    }
  }

  /* ---------- vague wording --------------------------------------------- */
  function vague(ctx) {
    const seen = new Set();
    for (const hit of BR.extractor.collect(V.VAGUE, ctx.w)) {
      if (!ctx.claims.free(hit.s, hit.e)) continue;
      ctx.claims.add(hit.s, hit.e);
      const raw = ctx.text.slice(hit.s, hit.e);
      const term = raw.toLowerCase().replace(/\s+/g, ' ');
      const cat = hit.en.cat;
      if (seen.has(cat + term)) continue;
      seen.add(cat + term);
      const pageish = /\bpages?\b/i.test(raw);
      ctx.add({
        key: pageish ? 'pages' : 'vague:' + cat + ':' + term,
        qkey: pageish ? 'pages' : (cat === 'Deadline' ? 'deadline' : cat === 'Budget' ? 'budget' : 'vague:' + cat),
        field: null, status: 'Unclear', category: cat, text: 'Vague: ' + q(raw), reason: V.VAGUE_REASON[cat](raw),
        start: hit.s, end: hit.e, vague: true, vagueCat: cat, term: raw,
        question: pageish ? 'You wrote ' + q(raw) + '. How many pages, and which ones?' : undefined
      });
    }
  }

  /* ---------- hedged / tentative wording -------------------------------- */
  const HEDGE = /\b(?:maybe|perhaps|possibly|probably|potentially|not\s+(?:really\s+)?sure|unsure|undecided|haven'?t\s+decided|have\s+not\s+decided|not\s+decided|tbd|tbc|to\s+be\s+(?:decided|determined|confirmed)|we'?ll\s+see|i\s+think|i\s+guess|might|may\s+(?:also|want|need)|could\s+also|something\s+like|whatever|whichever|ideally|preferably|if\s+(?:possible|needed|necessary|time\s+(?:permits|allows)|budget\s+(?:permits|allows)|we\s+can|you\s+can)|nice\s+to\s+have|optional(?:ly)?|bonus|up\s+to\s+you|your\s+(?:call|choice)|or\s+something(?:\s+(?:like\s+that|similar))?|or\s+similar|or\s+whatever|or\s+so|and\/or)\b/gi;
  const TRAILING = /^(?:if\b|nice|optional|bonus|or\b|and\/or|tbd|tbc|to\s+be|up\s+to|your)/i;

  function hedges(ctx) {
    const w = ctx.w;
    const bound = /[.;\n]/;
    const done = new Set();
    U.each(HEDGE, w, (m) => {
      const hs = m.index, he = hs + m[0].length;
      const trailing = TRAILING.test(m[0]);
      const sent = ctx.sentOf(hs);
      let segS, segE;
      const isBoundary = (ch) => bound.test(ch) || ch === ',';
      if (trailing) {
        let p = hs - 1;
        while (p > sent.start && /\s/.test(w[p])) p--;
        if (w[p] === ',') p--; // "a blog, if possible"
        while (p > sent.start && !isBoundary(w[p])) p--;
        segS = isBoundary(w[p]) ? p + 1 : sent.start;
        segE = he;
      } else {
        segS = hs;
        let p = he;
        while (p < sent.end && !isBoundary(w[p])) p++;
        segE = p;
      }
      if (trailing) {
        // "a blog and online orders if possible": the hedge belongs to the last item only
        const lead = w.slice(segS, hs);
        let lastAnd = -1;
        U.each(/\band\b/gi, lead, (mm) => { lastAnd = mm.index + mm[0].length; });
        if (lastAnd !== -1) segS += lastAnd;
      }
      while (segS < segE && /\s/.test(w[segS])) segS++;
      if (segE <= segS) return;
      const sig = segS + ':' + segE;
      if (done.has(sig)) return;
      done.add(sig);
      const phrase = ctx.text.slice(hs, he);
      const inside = ctx.cands.filter((c) => c.status === 'Confirmed' && c.start != null && c.start >= segS && c.end <= segE && !/^out:/.test(c.key));
      if (inside.length) {
        inside.forEach((c) => downgrade(c, 'The wording is tentative (' + q(phrase) + '), so it is not a firm requirement yet.'));
        return;
      }
      const anyInside = ctx.cands.some((c) => c.start != null && c.start >= segS && c.end <= segE && c.status !== 'Missing');
      if (anyInside) return;
      if (ctx.claims.free(segS, segE) === false && ctx.cands.some((c) => c.start != null && U.overlaps(segS, segE, c.start, c.end))) return;
      if (segE - segS > 150) { segS = Math.max(segS, hs - 40); segE = Math.min(segE, he + 40); }
      ctx.add({ key: 'hedge:' + segS, qkey: 'hedge:' + segS, field: null, status: 'Unclear', category: 'Decision', text: 'Tentative: ' + q(ctx.text.slice(segS, segE).trim()), reason: 'Tentative wording (' + q(phrase) + ') means this has not been decided.', start: segS, end: segE,
        question: 'You wrote ' + q(ctx.text.slice(segS, segE).trim()) + '. Is this a firm requirement, optional, or still undecided?' });
    });
  }

  /* ---------- "A or B": no choice made ---------------------------------- */
  function choices(ctx) {
    const w = ctx.w;
    const confirmed = () => ctx.cands.filter((c) => c.status === 'Confirmed' && c.start != null && !/^out:/.test(c.key));
    U.each(/\bor\b|\band\/or\b|\s\/\s|(?<=[A-Za-z])\/(?=[A-Za-z])/gi, w, (m) => {
      const s = m.index, e = s + m[0].length;
      const list = confirmed();
      const x = list.filter((c) => c.end <= s && s - c.end <= 3 && !/[.;\n]/.test(w.slice(c.end, s))).sort((a, b) => b.end - a.end)[0];
      const y = list.filter((c) => c.start >= e && c.start - e <= 3 && c !== x && !/[.;\n]/.test(w.slice(e, c.start))).sort((a, b) => a.start - b.start)[0];
      if (!x || !y) return;
      // "either" in front of the pair widens the quote
      const pre = /\beither\s+(?:a\s+|an\s+|the\s+)?$/i.exec(w.slice(Math.max(0, x.start - 18), x.start));
      const start = pre ? x.start - pre[0].length : x.start;
      const label = (c) => c.value || c.text;
      const key = 'choice:' + start;
      const qk = key;
      ctx.add({ key, qkey: qk, field: null, status: 'Unclear', category: x.category === 'Technology' ? 'Technology' : 'Decision', text: 'Undecided: ' + label(x) + ' or ' + label(y), reason: 'Two options are offered with \u201Cor\u201D, so no choice has been made.', start, end: y.end,
        question: 'You wrote ' + q(ctx.text.slice(start, y.end)) + '. Which one should it be?' });
      [x, y].forEach((c) => downgrade(c, 'Offered as one of several options (' + q(ctx.text.slice(start, y.end)) + '); no choice has been made.', { qkey: qk, noQuestion: true }));
      // downgraded alternatives are not Confirmed any more: let hasKey checks see the decision
      if (x.key === 'technology' || y.key === 'technology') ctx.techLabels = ctx.techLabels.filter((t) => t !== x.label && t !== y.label);
      if (x.key.indexOf('feature:') === 0) ctx.features.delete(x.value);
      if (y.key.indexOf('feature:') === 0) ctx.features.delete(y.value);
    });
  }

  /* ---------- the request contradicts itself ----------------------------- */
  const CONTENT_NOUNS = /^(?:content|text\/copy|images|videos?|logo|branding|assets|descriptions|translations?|product .*|data)$/;
  function sameDuty(a, b) {
    if (a === b) return true;
    return (a === 'content' && CONTENT_NOUNS.test(b)) || (b === 'content' && CONTENT_NOUNS.test(a));
  }

  function conflicts(ctx) {
    const found = [];
    const add = (topic, a, b, question) => {
      found.push({ topic, a, b });
      [a, b].forEach((x) => { if (x.cand) downgrade(x.cand, 'Conflicts with another statement in the request (' + topic + ').', { qkey: 'conflict:' + topic, noQuestion: true }); });
      ctx.contras.push({ topic, quote_a: ctx.text.slice(a.s, a.e), quote_b: ctx.text.slice(b.s, b.e), start_a: a.s, end_a: a.e, start_b: b.s, end_b: b.e, question });
    };
    const candAt = (s, field) => ctx.cands.find((c) => c.start === s && c.status === 'Confirmed' && (!field || c.field === field));

    // 1. two platforms that exclude each other
    const plats = ctx.cands.filter((c) => c.status === 'Confirmed' && c.platform);
    const distinct = U.uniq(plats.map((c) => c.label));
    if (distinct.length > 1) {
      const a = plats[0], b = plats.find((c) => c.label !== a.label);
      add('Platform', { s: a.start, e: a.end, cand: a }, { s: b.start, e: b.end, cand: b },
        'The request names both ' + a.label + ' and ' + b.label + ', which are different platforms. Which one should be used?');
    }

    // 2. who provides the same thing
    const resp = ctx.resp.slice();
    outer: for (let i = 0; i < resp.length; i++) {
      for (let j = i + 1; j < resp.length; j++) {
        if (resp[i].owner !== resp[j].owner && sameDuty(resp[i].noun, resp[j].noun)) {
          const a = resp[i], b = resp[j];
          add('Responsibility: ' + a.noun, { s: a.s, e: a.e, cand: candAt(a.s) }, { s: b.s, e: b.e, cand: candAt(b.s) },
            'The request says both the ' + a.owner.toLowerCase() + ' and the ' + b.owner.toLowerCase() + ' provide the ' + a.noun + '. Who is responsible?');
          break outer;
        }
      }
    }

    // 3. page count vs. page list
    const named = ctx.pageList ? ctx.pageList.length : ctx.confirmedField('pages').filter((c) => c.namedPage).length;
    if (ctx.pageCount !== null && named > 0 && named !== ctx.pageCount) {
      const posB = ctx.pageListPos || (() => { const c = ctx.confirmedField('pages').find((x) => x.namedPage); return { s: c.start, e: c.end }; })();
      const a = ctx.pageCountPos;
      add('Number of pages', { s: a.s, e: a.e, cand: candAt(a.s, 'pages') }, { s: posB.s, e: posB.e, cand: candAt(posB.s, 'pages') },
        'The request says ' + ctx.pageCount + ' page' + (ctx.pageCount === 1 ? '' : 's') + ' but names ' + named + '. Which is right?');
      // the count and the list can both be wrong: keep both unconfirmed
    }

    // 4. two different budgets
    const buds = ctx.cands.filter((c) => c.key === 'budget' && c.status === 'Confirmed');
    if (buds.length > 1) {
      const norm = (v) => String(v).replace(/[^\d.kK]/g, '').toLowerCase();
      if (norm(buds[0].value) !== norm(buds[1].value)) {
        add('Budget', { s: buds[0].start, e: buds[0].end, cand: buds[0] }, { s: buds[1].start, e: buds[1].end, cand: buds[1] },
          'The request gives two budget figures (' + buds[0].value + ' and ' + buds[1].value + '). Which is the real budget?');
      }
    }

    // 5. a feature that is both wanted and excluded
    ctx.negFeatures.forEach((n) => {
      const pos = ctx.featPos[n.label];
      if (!pos) return;
      const cand = ctx.cands.find((c) => c.key === 'feature:' + n.label && c.status === 'Confirmed');
      if (!cand) return;
      add('Feature: ' + n.label, { s: pos.s, e: pos.e, cand }, { s: n.s, e: n.e, cand: ctx.cands.find((c) => c.key === 'out:' + n.label) },
        'The request both asks for and rules out ' + n.label.toLowerCase() + '. Which is it?');
    });

    // 6. a single page that lists several pages
    const sp = ctx.cands.find((c) => c.key === 'pages' && c.status === 'Confirmed' && /^Single page$/.test(c.text));
    if (sp && named === 0 && /\b(?:multi-?page|\d+[- ]pages?)\b/i.test(ctx.text) === false) { /* nothing to compare */ }
    return found;
  }

  BR.checks = { dates, relative, vague, hedges, choices, conflicts, downgrade };
})();
