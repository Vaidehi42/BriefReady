/* BriefReady engine · checks.js */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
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

  function dates(ctx) {
    D.parse(ctx.w).forEach((d) => {
      if (!ctx.claims.free(d.start, d.end)) return;
      if (ctx.inMetadata && ctx.inMetadata(d.start)) return;
      ctx.claims.add(d.start, d.end);
      const raw = ctx.text.slice(d.start, d.end);
      const sent = ctx.sentOf(d.start);
      const contextText = ctx.text.slice(sent.start, sent.end);
      const beforeDate = ctx.text.slice(Math.max(sent.start, d.start - 24), d.start);
      const kind = /\b(?:document|brief|dated|version\s*\d|v\d+(?:\.\d+)?|prepared\s+on|issued\s+on|created\s+on|updated\s+on|fictional\s+test\s+data|test\s+data)\b|\bsource\s*\d+\s*[\u00b7:|-]/i.test(contextText)
        ? 'document'
        : /\b(?:email\s+(?:was\s+)?(?:sent|dated|received)|message\s+(?:was\s+)?(?:sent|dated)|sent\s+on|received\s+on)\b/i.test(contextText)
          ? 'email'
          : /\b(?:meeting|call|workshop|interview|kick-?off|appointment|demo|review\s+meeting|discussion)\b/i.test(contextText)
            ? 'meeting'
            : /\b(?:deadline|deliver(?:y|ed)?|launch|go[\s-]?live|due|complete(?:d)?\s+by|finish(?:ed)?\s+by|submit(?:ted)?\s+by|handover|milestone|must\s+be\s+(?:live|delivered|completed|ready))\b/i.test(contextText) || /\bby\s*$/i.test(beforeDate)
              ? 'deadline'
              : 'mentioned';
      const base = { key: 'date:' + d.start, category: kind === 'deadline' ? 'Deadline' : 'Reference', start: d.start, end: d.end, qkey: kind === 'deadline' ? 'deadline' : undefined };
      const unclear = (text, reason, question) => ctx.add(Object.assign({}, base, { field: null, status: 'Unclear', text, reason, question }));
      const label = kind === 'document' ? 'Document date: ' : kind === 'email' ? 'Email timestamp: ' : kind === 'meeting' ? 'Meeting date: ' : 'Date mentioned: ';
      if (kind !== 'deadline' && kind !== 'mentioned') {
        if (d.invalid || d.ambiguous) return;
        if (d.kind === 'month' && !d.hasYear) return ctx.add(Object.assign({}, base, { field: null, status: 'Confirmed', text: label + raw }));
        if (d.kind === 'full' && !d.hasYear) return ctx.add(Object.assign({}, base, { field: null, status: 'Confirmed', text: label + raw }));
        return ctx.add(Object.assign({}, base, { field: null, status: 'Confirmed', text: label + d.display, value: d.display }));
      }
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
      if (kind === 'mentioned') {
        return ctx.add(Object.assign({}, base, { field: null, status: 'Confirmed', text: label + d.display, value: d.display }));
      }
      if (val < ctx.today) {
        return unclear('Date in the past: ' + d.display, q(raw) + ' is before today (' + todayDisplay(ctx) + '), so it cannot be the real deadline as written.', 'You wrote ' + q(raw) + ', which has already passed (today is ' + todayDisplay(ctx) + '). What is the correct delivery date?');
      }
      ctx.add(Object.assign({}, base, { field: 'deadline', status: 'Confirmed', text: (d.kind === 'month' ? 'Month stated: ' : 'Date stated: ') + d.display, value: d.display + (d.kind === 'month' ? ' (month only)' : '') }));
    });
  }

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
        if (w[p] === ',') p--;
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

  function choices(ctx) {
    const w = ctx.w;
    const confirmed = () => ctx.cands.filter((c) => c.status === 'Confirmed' && c.start != null && !/^out:/.test(c.key));
    U.each(/\bor\b|\band\/or\b|\s\/\s|(?<=[A-Za-z])\/(?=[A-Za-z])/gi, w, (m) => {
      const s = m.index, e = s + m[0].length;
      const list = confirmed();
      const x = list.filter((c) => c.end <= s && s - c.end <= 3 && !/[.;\n]/.test(w.slice(c.end, s))).sort((a, b) => b.end - a.end)[0];
      const y = list.filter((c) => c.start >= e && c.start - e <= 3 && c !== x && !/[.;\n]/.test(w.slice(e, c.start))).sort((a, b) => a.start - b.start)[0];
      if (!x || !y) return;
      const pre = /\beither\s+(?:a\s+|an\s+|the\s+)?$/i.exec(w.slice(Math.max(0, x.start - 18), x.start));
      const start = pre ? x.start - pre[0].length : x.start;
      const label = (c) => c.value || c.text;
      const key = 'choice:' + start;
      const qk = key;
      ctx.add({ key, qkey: qk, field: null, status: 'Unclear', category: x.category === 'Technology' ? 'Technology' : 'Decision', text: 'Undecided: ' + label(x) + ' or ' + label(y), reason: 'Two options are offered with \u201Cor\u201D, so no choice has been made.', start, end: y.end,
        question: 'You wrote ' + q(ctx.text.slice(start, y.end)) + '. Which one should it be?' });
      [x, y].forEach((c) => downgrade(c, 'Offered as one of several options (' + q(ctx.text.slice(start, y.end)) + '); no choice has been made.', { qkey: qk, noQuestion: true }));
      if (x.key === 'technology' || y.key === 'technology') ctx.techLabels = ctx.techLabels.filter((t) => t !== x.label && t !== y.label);
      if (x.key.indexOf('feature:') === 0) ctx.features.delete(x.value);
      if (y.key.indexOf('feature:') === 0) ctx.features.delete(y.value);
    });
  }

  const CONTENT_NOUNS = /^(?:content|text\/copy|images|videos?|logo|branding|assets|descriptions|translations?|product .*|data)$/;
  function sameDuty(a, b) {
    if (a === b) return true;
    return (a === 'content' && CONTENT_NOUNS.test(b)) || (b === 'content' && CONTENT_NOUNS.test(a));
  }

  function conflicts(ctx) {
    const found = [];
    const SUPERSEDE = /\b(?:update:|clarification:|please\s+ignore|instead(?:\s+of)?|we\s+now\s+(?:want|need)|no\s+longer|supersede(?:s|d)?|changed\s+to|replacing)\b/i;
    const phaseHint = (s) => {
      const around = ctx.text.slice(Math.max(0, s - 70), Math.min(ctx.text.length, s + 90)).toLowerCase();
      if (/\b(?:future\s+phase|phase\s*2|later\s+phase|next\s+phase|after\s+launch|v2)\b/.test(around)) return 'future';
      if (/\b(?:at\s+launch|for\s+launch|mvp|phase\s*1|first\s+release|go[\s-]?live)\b/.test(around)) return 'launch';
      return 'general';
    };
    const laterSupersedes = (a, b) => {
      const later = a.s <= b.s ? b : a;
      const window = ctx.text.slice(Math.max(0, later.s - 90), Math.min(ctx.text.length, later.e + 50));
      return SUPERSEDE.test(window);
    };
    const differentPhase = (a, b) => {
      const pa = phaseHint(a.s), pb = phaseHint(b.s);
      return pa !== 'general' && pb !== 'general' && pa !== pb;
    };
    const add = (topic, a, b, question) => {
      if (laterSupersedes(a, b) || differentPhase(a, b)) return;
      const qa = ctx.text.slice(a.s, a.e).replace(/\s+/g, ' ').trim().toLowerCase();
      const qb = ctx.text.slice(b.s, b.e).replace(/\s+/g, ' ').trim().toLowerCase();
      if (qa && qa === qb) return;
      found.push({ topic, a, b });
      [a, b].forEach((x) => { if (x.cand) downgrade(x.cand, 'Conflicts with another statement in the request (' + topic + ').', { qkey: 'conflict:' + topic, noQuestion: true }); });
      ctx.contras.push({ topic, quote_a: ctx.text.slice(a.s, a.e), quote_b: ctx.text.slice(b.s, b.e), start_a: a.s, end_a: a.e, start_b: b.s, end_b: b.e, question });
    };
    const candAt = (s, field) => ctx.cands.find((c) => c.start === s && c.status === 'Confirmed' && (!field || c.field === field));

    const plats = ctx.cands.filter((c) => c.status === 'Confirmed' && c.platform);
    const distinct = U.uniq(plats.map((c) => c.label));
    if (distinct.length > 1) {
      const a = plats[0], b = plats.find((c) => c.label !== a.label);
      add('Platform', { s: a.start, e: a.end, cand: a }, { s: b.start, e: b.end, cand: b },
        'The request names both ' + a.label + ' and ' + b.label + ', which are different platforms. Which one should be used?');
    }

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

    const named = ctx.pageList ? ctx.pageList.length : ctx.confirmedField('pages').filter((c) => c.namedPage).length;
    if (ctx.pageCount !== null && named > 0 && named !== ctx.pageCount) {
      const posB = ctx.pageListPos || (() => { const c = ctx.confirmedField('pages').find((x) => x.namedPage); return { s: c.start, e: c.end }; })();
      const a = ctx.pageCountPos;
      add('Number of pages', { s: a.s, e: a.e, cand: candAt(a.s, 'pages') }, { s: posB.s, e: posB.e, cand: candAt(posB.s, 'pages') },
        'The request says ' + ctx.pageCount + ' page' + (ctx.pageCount === 1 ? '' : 's') + ' but names ' + named + '. Which is right?');
    }

    const buds = ctx.cands.filter((c) => c.key === 'budget' && c.status === 'Confirmed');
    if (buds.length > 1) {
      const norm = (v) => String(v).replace(/[^\d.kK]/g, '').toLowerCase();
      const ctxSlice = (c) => ctx.text.slice(Math.max(0, c.start - 40), Math.min(ctx.text.length, c.end + 24)).toLowerCase();
      const isMax = (c) => /\b(?:max|maximum|ceiling|up\s+to|cap|not\s+to\s+exceed)\b/.test(ctxSlice(c));
      const isAlloc = (c) => /\b(?:allocated|currently\s+allocated|initial\s+allocation|spent|phase\s*1|earmarked)\b/.test(ctxSlice(c));
      const isEstimate = (c) => /\b(?:estimate|estimated|approx(?:imately)?|around|roughly)\b/.test(ctxSlice(c));
      const compatibleMaxAlloc = (isMax(buds[0]) && isAlloc(buds[1])) || (isMax(buds[1]) && isAlloc(buds[0]));
      const compatibleEstimate = isEstimate(buds[0]) || isEstimate(buds[1]);
      if (norm(buds[0].value) !== norm(buds[1].value) && !compatibleMaxAlloc && !compatibleEstimate) {
        add('Budget', { s: buds[0].start, e: buds[0].end, cand: buds[0] }, { s: buds[1].start, e: buds[1].end, cand: buds[1] },
          'The request gives two budget figures (' + buds[0].value + ' and ' + buds[1].value + '). Which is the real budget?');
      }
    }

    ctx.negFeatures.forEach((n) => {
      const pos = ctx.featPos[n.label];
      if (!pos) return;
      const cand = ctx.cands.find((c) => c.key === 'feature:' + n.label && c.status === 'Confirmed');
      if (!cand) return;
      add('Feature: ' + n.label, { s: pos.s, e: pos.e, cand }, { s: n.s, e: n.e, cand: ctx.cands.find((c) => c.key === 'out:' + n.label) },
        'The request both asks for and rules out ' + n.label.toLowerCase() + '. Which is it?');
    });

    const depMatch = /\b(?:\d{1,2}%\s*(?:deposit|upfront|advance)|[a-z0-9-]+\s+deposit|deposit)\b/i.exec(ctx.text);
    const fullMatch = /\b(?:paid\s+in\s+full\s+upfront|full\s+payment\s+in\s+advance|100%\s+upfront)\b/i.exec(ctx.text);
    if (depMatch && fullMatch && depMatch.index !== fullMatch.index && !found.some((f) => f.topic === 'Payment terms')) {
      add(
        'Payment terms',
        { s: depMatch.index, e: depMatch.index + depMatch[0].length },
        { s: fullMatch.index, e: fullMatch.index + fullMatch[0].length },
        'The request mentions both "' + depMatch[0] + '" and "' + fullMatch[0] + '". Which payment term applies?',
      );
    }

    const codRe = /\b(?:cash\s+on\s+delivery|cod)\b/gi;
    let codMatch = null;
    let cm;
    while ((cm = codRe.exec(ctx.text)) !== null) {
      if (ctx.inMetadata && ctx.inMetadata(cm.index)) continue;
      const sent = ctx.sentOf(cm.index);
      const sentence = ctx.text.slice(sent.start, sent.end);
      if (/\b(?:not\s+(?:allowed|accepted|supported|available)|no\s+(?:cash\s+on\s+delivery|cod)|(?:don'?t|do\s+not|won'?t|will\s+not)\s+(?:accept|allow|support|offer))\b/i.test(sentence)) continue;
      codMatch = cm;
      break;
    }
    const onlineOnlyMatch = /\b(?:online\s+(?:prepaid\s+)?payments?\s+(?:are|is)\s+the\s+only\s+accepted\s+(?:payment\s+)?method|online\s+prepaid\s+payments?\s+only|online[- ]only\s+(?:checkout|payments?)|(?:checkout|payments?)\s+(?:must\s+(?:be|support)\s+)?(?:online[- ]only|online\s+payments?\s+only)|online\s+payments?\s+only|only\s+online\s+payments?|prepaid[- ]only|no\s+cod|no\s+cash\s+on\s+delivery|cash\s+on\s+delivery(?:\s*\(cod\))?\s+is\s+not\s+allowed)\b/i.exec(ctx.text);
    if (codMatch && onlineOnlyMatch && !ctx.inMetadata?.(onlineOnlyMatch.index) && codMatch.index !== onlineOnlyMatch.index && !found.some((f) => f.topic === 'Payment method')) {
      add(
        'Payment method',
        { s: codMatch.index, e: codMatch.index + codMatch[0].length },
        { s: onlineOnlyMatch.index, e: onlineOnlyMatch.index + onlineOnlyMatch[0].length },
        'The request mentions both Cash on Delivery and online-only checkout. Should Cash on Delivery be supported at launch?',
      );
    }

    const NUM_MAP = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14, thirty: 30 };
    const UNIT_DAYS = { hour: 1 / 24, hours: 1 / 24, day: 1, days: 1, week: 7, weeks: 7, month: 30, months: 30 };
    const toDays = (tok, unit) => {
      const n = /^\d+$/.test(tok) ? Number(tok) : (NUM_MAP[tok.toLowerCase()] ?? NaN);
      const mult = UNIT_DAYS[unit.toLowerCase()] ?? 1;
      return n * mult;
    };
    const numTok = '(\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|thirty)';
    const reDeadline = new RegExp(
      '\\b(in|within|by|take|takes|taking|deadline(?:\\s+is)?|launch\\s+by)\\s+(?:exactly\\s+(?:in\\s+)?)?(?:' +
        numTok + '(?:\\s*(?:-|–|to)\\s*' + numTok + ')?\\s+(hours?|days?|weeks?|months?))\\b',
      'gi',
    );
    const deadlineHits = [];
    let dm;
    while ((dm = reDeadline.exec(ctx.text)) !== null) {
      const qual = dm[1].toLowerCase();
      const a = dm[2], b = dm[3], unit = dm[4];
      const minD = toDays(a, unit);
      const maxD = b ? toDays(b, unit) : minD;
      const isUpperBound = qual === 'within' || qual === 'no later than';
      const rangeMin = isUpperBound && !b ? 0 : minD;
      const rangeMax = maxD;
      const rawBefore = ctx.text.slice(Math.max(0, dm.index - 32), dm.index).toLowerCase();
      const cut = Math.max(rawBefore.lastIndexOf('.'), rawBefore.lastIndexOf(';'), rawBefore.lastIndexOf('\n'));
      const before = cut >= 0 ? rawBefore.slice(cut + 1) : rawBefore;
      const milestoneMatch = /\b(design|development|dev|frontend|backend|testing|qa|mvp|prototype)\b/.exec(before);
      const milestone = milestoneMatch ? milestoneMatch[1] : 'general';
      deadlineHits.push({ s: dm.index, e: dm.index + dm[0].length, min: rangeMin, max: rangeMax, milestone });
    }
    if (deadlineHits.length > 1) {
      outerDl: for (let i = 0; i < deadlineHits.length; i++) {
        for (let j = i + 1; j < deadlineHits.length; j++) {
          const a = deadlineHits[i], b = deadlineHits[j];
          if (a.milestone !== 'general' && b.milestone !== 'general' && a.milestone !== b.milestone) continue;
          const overlaps = Math.max(a.min, b.min) <= Math.min(a.max, b.max);
          if (!overlaps) {
            add(
              'Deadline',
              { s: a.s, e: a.e },
              { s: b.s, e: b.e },
              'The request gives two different deadlines ("' + ctx.text.slice(a.s, a.e) + '" and "' + ctx.text.slice(b.s, b.e) + '"). Which one is the target?',
            );
            break outerDl;
          }
        }
      }
    }

    if (BR.industry) BR.industry.addContradictions(ctx, downgrade);
    return found;
  }

  BR.checks = { dates, relative, vague, hedges, choices, conflicts, downgrade };
})();
