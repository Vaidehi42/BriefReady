/* BriefReady engine · extractor.js */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
  const U = BR.util, V = BR.vocab, D = BR.dates;

  const AMBIGUOUS_CASE = new Set(['React', 'Angular', 'Flask']);
  const TECH_RES = V.TECH.map((name) => ({
    name,
    re: new RegExp('(^|[^\\w.])(' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+') + ')(?![\\w])', AMBIGUOUS_CASE.has(name) ? 'g' : 'gi')
  }));

  function metadataRanges(text) {
    const ranges = [];
    const lines = text.split('\n');
    let pos = 0;
    let inHeaderBlock = true;
    const HEADER = /\b(?:From|To|Cc|Bcc|Reply-To|Date|Sent|Subject):/i;
    for (const line of lines) {
      const start = pos;
      const end = pos + line.length;
      pos = end + 1;
      const labels = (line.match(/\b(?:From|To|Cc|Bcc|Reply-To|Date|Sent|Subject):/gi) || []).length;
      if (inHeaderBlock && labels > 0) {
        ranges.push({ start, end });
        continue;
      }
      if (inHeaderBlock && line.trim() === '') {
        if (ranges.length > 0) inHeaderBlock = false;
        continue;
      }
      if (inHeaderBlock && ranges.length > 0) {
        if (HEADER.test(line)) {
          ranges.push({ start, end });
          continue;
        }
        inHeaderBlock = false;
      } else if (inHeaderBlock && ranges.length === 0 && line.trim() !== '') {
        inHeaderBlock = false;
      }
    }
    const inline = /\b(?:From|To|Date|Sent|Subject):[^\n]*\b(?:From|To|Date|Sent|Subject):[^\n]*/gi;
    let m;
    while ((m = inline.exec(text)) !== null) ranges.push({ start: m.index, end: m.index + m[0].length });
    return ranges;
  }

  function makeCtx(text, opts) {
    opts = opts || {};
    const meta = metadataRanges(text);
    const ctx = {
      text,
      w: U.work(text),
      sents: U.sentences(text),
      metadata: meta,
      inMetadata: (pos) => meta.some((r) => pos >= r.start && pos < r.end),
      claims: new U.Claims(),
      cands: [],
      industry: BR.industry ? BR.industry.detect(text, opts.industryOverride) : null,
      today: D.todayInt(opts.today),
      todayStr: opts.today || '',
      type: null,
      typePos: Infinity,
      resp: [],
      features: new Set(),
      featPos: {},
      negFeatures: [],
      techLabels: [],
      pageCount: null,
      pageCountPos: null,
      pageList: null,
      pageListPos: null,
      budgetItems: [],
      contras: []
    };
    ctx.sentOf = (pos) => U.sentenceAt(ctx.sents, pos);
    ctx.add = (c) => {
      if (c.start != null) c.quote = text.slice(c.start, c.end);
      else c.quote = c.quote || null;
      c.value = c.value != null ? c.value : null;
      if (c.start != null && ctx.inMetadata(c.start)) return c;
      ctx.cands.push(c);
      return c;
    };
    ctx.has = (fn) => ctx.cands.some(fn);
    ctx.hasKey = (key, status) => ctx.cands.some((c) => c.key === key && (!status || c.status === status));
    ctx.confirmedField = (field) => ctx.cands.filter((c) => c.status === 'Confirmed' && c.field === field);
    return ctx;
  }

  function collect(entries, w) {
    const all = [];
    entries.forEach((en) => U.each(en.re, w, (m) => all.push({ s: m.index, e: m.index + m[0].length, en, m })));
    all.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
    return all;
  }

  function negStart(ctx, s) {
    const sent = ctx.sentOf(s);
    const from = Math.max(sent.start, s - 42);
    const seg = ctx.w.slice(from, s);
    const m = V.isNegatedBefore(seg);
    return m ? from + m.index : -1;
  }

  function explicit(ctx) {
    deliverables(ctx);
    features(ctx);
    pages(ctx);
    technology(ctx);
    hosting(ctx);
    money(ctx);
    responsibilities(ctx);
    audienceGoalSuccess(ctx);
    constraintsAndExtras(ctx);
    if (BR.industry) BR.industry.extract(ctx);
    paymentMethod(ctx);
    explicitRequirements(ctx);
  }

  function paymentMethod(ctx) {
    for (const sent of ctx.sents) {
      const s = sent.start, e = sent.end;
      if (ctx.inMetadata(s)) continue;
      const raw = ctx.text.slice(s, e);
      const codRe = /\b(?:cash\s+on\s+delivery|\bcod\b)\b/i;
      const codHit = codRe.exec(raw);
      if (codHit) {
        const cs = s + codHit.index, ce = cs + codHit[0].length;
        const negated = /\b(?:not\s+(?:allowed|accepted|supported|available)|no\s+(?:cash\s+on\s+delivery|cod)|(?:don'?t|do\s+not|won'?t|will\s+not)\s+(?:accept|allow|support|offer)\s+(?:cash\s+on\s+delivery|cod)|cash\s+on\s+delivery\s+is\s+not)\b/i.test(raw);
        if (ctx.claims.free(cs, ce)) {
          ctx.claims.add(cs, ce);
          if (negated) {
            ctx.add({ key: 'out:Payment method COD', field: 'constraints', status: 'Confirmed', category: 'Constraint', text: 'Payment method: Cash on delivery not accepted', value: 'No Cash on delivery', start: cs, end: ce });
          } else {
            ctx.add({ key: 'payment_method:cod', field: null, status: 'Confirmed', category: 'Feature', text: 'Payment method: Cash on delivery', value: 'Cash on delivery', start: cs, end: ce });
          }
        }
      }
      const onlineRe = /\b(?:online\s+(?:prepaid\s+)?payments?\s+(?:are|is)\s+the\s+only\s+accepted\s+(?:payment\s+)?method|online\s+prepaid\s+payments?\s+(?:only|only\s+accepted)|online[- ]only\s+(?:checkout|payments?)|online\s+payments?\s+only|only\s+online\s+payments?|prepaid[- ]only)\b/i;
      const onlineHit = onlineRe.exec(raw);
      if (onlineHit) {
        const os = s + onlineHit.index, oe = os + onlineHit[0].length;
        if (ctx.claims.free(os, oe)) {
          ctx.claims.add(os, oe);
          if (!ctx.hasKey('payment_method:online_only')) {
            ctx.add({ key: 'payment_method:online_only', field: null, status: 'Confirmed', category: 'Constraint', text: 'Payment method: Online payments only', value: 'Online payments only', start: os, end: oe });
          }
        }
      }
    }
  }

  function explicitRequirements(ctx) {
    const VAGUE_RES = V.VAGUE.map((v) => new RegExp(v.re.source, 'gi'));
    const stop = new Set(['about', 'after', 'also', 'and', 'are', 'for', 'from', 'have', 'has', 'into', 'that', 'the', 'their', 'this', 'with', 'will', 'would', 'should', 'must', 'shall', 'need', 'needs', 'required', 'website', 'site', 'store', 'app', 'application', 'project', 'client', 'customer', 'customers', 'user', 'users', 'can', 'able', 'all', 'any', 'our', 'its', 'it', 'be', 'is', 'to', 'of', 'on', 'in', 'or', 'an', 'a', 'design', 'look', 'looks', 'looking', 'feel', 'feels', 'style', 'interface', 'appearance']);
    const seenQuotes = new Set(ctx.cands.map((c) => (c.quote || '').toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean));
    for (let idx = 0; idx < ctx.sents.length; idx += 1) {
      const sent = ctx.sents[idx];
      let s = sent.start, e = sent.end;
      // Join wrapped PDF lines ("The freelancer must provide all website\nproduct descriptions...").
      while (idx + 1 < ctx.sents.length) {
        const current = ctx.text.slice(s, e).trim();
        const next = ctx.sents[idx + 1];
        const gap = ctx.text.slice(e, next.start);
        const continues = gap.includes('\n') && !/[.!?:;]$/.test(current) && /^[a-z(]/.test(next.text) && current.length < 300
        if (!continues) break
        e = next.end;
        idx += 1;
      }
      if (ctx.inMetadata(s)) continue;
      const raw = ctx.text.slice(s, e).trim();
      if (raw.length < 18 || raw.length > 360) continue;
      if (/^(?:subject|from|to|date|sent):/i.test(raw)) continue;
      const obligation = /\b(?:must|shall|should|need(?:s)?\s+to|have\s+to|has\s+to|required(?:\s+to)?|is\s+required|are\s+required|requires?|will\s+need\s+to)\b/i.test(raw)
        || (/\b(?:must|shall|should)\b/i.test(raw) && /\b(?:be\s+able\s+to|support|include|work\s+on|allow|provide)\b/i.test(raw));
      if (!obligation) continue;
      // Do not turn a purely vague sentence (for example "should be modern and fast") into a confirmed requirement.
      let residual = raw;
      VAGUE_RES.forEach((re) => { residual = residual.replace(re, ' '); });
      const words = residual.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !stop.has(w));
      if (words.length < 2) continue;
      // Skip when the sentence is already covered by specific extracted facts.
      let claimed = 0;
      for (const span of ctx.claims.list) {
        const os = Math.max(span[0], s), oe = Math.min(span[1], e);
        if (oe > os) claimed += oe - os;
      }
      if (claimed / Math.max(raw.length, 1) > 0.78) continue;
      const normQuote = raw.toLowerCase().replace(/\s+/g, ' ');
      if (seenQuotes.has(normQuote)) continue;
      seenQuotes.add(normQuote);
      const text = raw.length > 260 ? raw.slice(0, 257).trimEnd() + '\u2026' : raw;
      const category = /\b(?:must|shall|should)\s+be\b|\bwork\s+on\b|\bcompatible\b/i.test(raw) && !/\b(?:support|accept|allow|include|provide|add|update|place|browse|filter)\b/i.test(raw) ? 'Constraint' : 'Feature';
      ctx.add({ key: 'explicit:' + s, field: null, status: 'Confirmed', category, text, value: null, start: s, end: e });
    }
  }

  function deliverables(ctx) {
    const seen = new Set();
    all: for (const hit of collect(V.DELIVERABLES, ctx.w)) {
      if (!ctx.claims.free(hit.s, hit.e)) continue;
      const ns = negStart(ctx, hit.s);
      ctx.claims.add(hit.s, hit.e);
      if (ns !== -1) {
        ctx.add({ key: 'out:' + hit.en.label, field: 'outofscope', status: 'Confirmed', category: 'Constraint', text: 'Not wanted: ' + hit.en.label, value: 'No ' + hit.en.label.toLowerCase(), start: ns, end: hit.e });
        continue all;
      }
      if (hit.s < ctx.typePos) { ctx.typePos = hit.s; ctx.type = hit.en.type; }
      if (seen.has(hit.en.label)) continue;
      seen.add(hit.en.label);
      ctx.add({ key: 'deliverable', field: 'deliverables', status: 'Confirmed', category: 'Deliverable', text: hit.en.label, value: hit.en.label, start: hit.s, end: hit.e });
    }
    const bare = [
      { re: /\b(?:an?|the|our|my|this)\s+app\b/gi, why: 'It does not say whether this is a web app, an iOS app, an Android app or all of them.', type: 'app' },
      { re: /\b(?:an?|the|our|my)\s+(?:platform|system|tool|software|solution)\b/gi, why: 'The kind of product (website, app, internal tool) is not named.', type: null }
    ];
    bare.forEach((b) => U.each(b.re, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || negStart(ctx, s) !== -1) return;
      ctx.claims.add(s, e);
      if (ctx.type === null && b.type) { ctx.type = b.type; ctx.typePos = s; }
      if (ctx.hasKey('deliverable', 'Unclear')) return;
      ctx.add({ key: 'deliverable', field: null, status: 'Unclear', category: 'Deliverable', text: 'Unspecified product: \u201C' + m[0] + '\u201D', reason: b.why, start: s, end: e,
        question: 'You asked for \u201C' + m[0] + '\u201D. What exactly should it be (website, web app, iOS, Android, internal tool) and what is its main job?' });
    }));
  }

  function features(ctx) {
    const seen = new Set();
    for (const hit of collect(V.FEATURES, ctx.w)) {
      if (!ctx.claims.free(hit.s, hit.e)) continue;
      const label = hit.en.label;
      ctx.claims.add(hit.s, hit.e);
      const ns = negStart(ctx, hit.s);
      if (ns !== -1) {
        ctx.negFeatures.push({ label, s: ns, e: hit.e });
        if (!seen.has('neg:' + label)) {
          seen.add('neg:' + label);
          ctx.add({ key: 'out:' + label, field: 'outofscope', status: 'Confirmed', category: 'Constraint', text: 'Not wanted: ' + label, value: 'No ' + label.toLowerCase(), start: ns, end: hit.e });
        }
        continue;
      }
      if (!ctx.featPos[label]) ctx.featPos[label] = { s: hit.s, e: hit.e };
      if (seen.has(label)) continue;
      seen.add(label);
      ctx.features.add(label);
      ctx.add({ key: 'feature:' + label, field: 'features', status: 'Confirmed', category: 'Feature', text: label, value: label, start: hit.s, end: hit.e });
    }
    const reQ = new RegExp('\\b(\\d[\\d,]*\\+?|' + U.NUM_WORDS + ')\\s+(languages?|products?|items?|categories|screens?|sections?|user\\s+roles?|integrations?|templates?|reports?|users?|admins?|locations?|branches|stores|team\\s+members|blog\\s+posts|articles|images|videos|logos?|concepts?|variations?|forms?)\\b', 'gi');
    U.each(reQ, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || negStart(ctx, s) !== -1) return;
      ctx.claims.add(s, e);
      const n = U.toNumber(m[1].replace(/[,+]/g, ''));
      ctx.add({ key: 'qty:' + m[2].toLowerCase(), field: 'quantities', status: 'Confirmed', category: 'Scope', text: 'Quantity: ' + m[0], value: m[0], start: s, end: e, num: n });
    });
  }

  function pages(ctx) {
    const rePageRange = new RegExp('\\b(\\d{1,3}|' + U.NUM_WORDS + ')\\s*(?:-|–|to)\\s*(\\d{1,3}|' + U.NUM_WORDS + ')\\s*(?:pages?|pager)\\b', 'gi');
    U.each(rePageRange, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || negStart(ctx, s) !== -1) return;
      ctx.claims.add(s, e);
      const a = U.toNumber(m[1]);
      const b = U.toNumber(m[2]);
      ctx.add({
        key: 'pages',
        field: null,
        status: 'Unclear',
        category: 'Scope',
        text: 'Page range: ' + a + '\u2013' + b + ' pages',
        reason: 'A range of pages was given instead of an exact page count.',
        start: s,
        end: e,
        question: 'You mentioned ' + a + '\u2013' + b + ' pages. What is the exact page count?',
      });
    });
    const rePC = new RegExp('\\b(\\d{1,3}|' + U.NUM_WORDS + ')[- ]?(?:pages?|pager)\\b', 'gi');
    U.each(rePC, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || negStart(ctx, s) !== -1) return;
      ctx.claims.add(s, e);
      const n = U.toNumber(m[1]);
      if (ctx.pageCount === null) { ctx.pageCount = n; ctx.pageCountPos = { s, e }; }
      ctx.add({ key: 'pages', field: 'pages', status: 'Confirmed', category: 'Scope', text: n === 1 ? 'Single page' : n + ' pages', value: n === 1 ? 'Single page' : n + ' pages', start: s, end: e });
    });
    const reList = /\bpages?(?:\s+[A-Za-z-]+){0,3}?\s*(\(|:|-|including|include|such\s+as|like|namely|i\.e\.|e\.g\.|for\s+example)\s*/gi;
    U.each(reList, ctx.w, (m) => {
      const p = m.index + m[0].length;
      const seg = /^[^).\n;]{3,160}/.exec(ctx.w.slice(p));
      if (!seg) return;
      const raw = seg[0].replace(/\s+$/, '');
      const items = raw.split(/\s*(?:,|&|\band\b|\/|\bplus\b)\s*/i).map((x) => x.trim()).filter(Boolean);
      if (!items.length || items.some((x) => x.split(/\s+/).length > 4)) return;
      const s = p, e = p + raw.length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      const lead = m[1].toLowerCase().replace(/\s+/g, ' ');
      const exhaustive = ['(', ':', '-', 'namely', 'i.e.'].includes(lead);
      const pretty = items.map(U.cap);
      if (exhaustive) {
        ctx.pageList = pretty;
        ctx.pageListPos = { s, e };
        ctx.add({ key: 'pages', field: 'pages', status: 'Confirmed', category: 'Scope', text: 'Pages listed: ' + pretty.join(', '), value: pretty.join(', '), start: s, end: e });
      } else {
        ctx.add({ key: 'pages', field: null, status: 'Unclear', category: 'Scope', text: 'Example pages only: ' + pretty.join(', '), reason: 'Introduced with \u201C' + lead + '\u201D, so it is not clear whether this is the full list of pages.', start: s, end: e,
          question: 'You listed some pages as examples (' + pretty.join(', ') + '). Is that the complete list of pages, or are there more?' });
      }
    });
    const reNamed = /\b(home|about(?:\s+us)?|contact(?:\s+us)?|services?|pricing|portfolio|gallery|faq|blog|shop|store|products?|team|careers|testimonials|login|checkout|menu|events?|news|resources|case\s+studies)\s+page\b/gi;
    const have = new Set((ctx.pageList || []).map((x) => x.toLowerCase()));
    U.each(reNamed, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || negStart(ctx, s) !== -1) return;
      ctx.claims.add(s, e);
      const name = U.cap(m[1].replace(/\s+/g, ' ').toLowerCase());
      if (have.has(name.toLowerCase())) return;
      have.add(name.toLowerCase());
      ctx.add({ key: 'pages', field: 'pages', status: 'Confirmed', category: 'Scope', text: 'Page: ' + name, value: name, start: s, end: e, namedPage: true });
    });
    U.each(/\bmulti-?page\b/gi, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'pages', field: null, status: 'Unclear', category: 'Scope', text: 'Vague: \u201C' + m[0] + '\u201D', reason: '\u201C' + m[0] + '\u201D does not say how many pages.', start: s, end: e, vague: true });
    });
  }

  function technology(ctx) {
    const all = [];
    TECH_RES.forEach((t) => U.each(t.re, ctx.w, (m) => {
      const s = m.index + m[1].length;
      all.push({ s, e: s + m[2].length, name: t.name });
    }));
    all.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
    const seen = new Set();
    const existingCtx = /\bfrom\s+\w+\s+to\b|\bmigrat\w*|\bmoving\s+(?:away\s+)?from|\bswitch(?:ing)?\s+from|\binstead\s+of\b|\breplac\w+|\bcurrently\s+(?:on|using|run|have)|\bwe\s+(?:currently\s+)?(?:use|are\s+on|run)\b/i;
    for (const hit of all) {
      if (!ctx.claims.free(hit.s, hit.e)) continue;
      ctx.claims.add(hit.s, hit.e);
      const ns = negStart(ctx, hit.s);
      if (ns !== -1) {
        ctx.add({ key: 'out:' + hit.name, field: 'outofscope', status: 'Confirmed', category: 'Constraint', text: 'Not wanted: ' + hit.name, value: 'No ' + hit.name, start: ns, end: hit.e });
        continue;
      }
      const isPlatform = V.EXCLUSIVE_PLATFORMS.includes(hit.name);
      const sent = ctx.sentOf(hit.s);
      if (isPlatform && existingCtx.test(sent.text)) {
        ctx.add({ key: 'technology', field: null, status: 'Unclear', category: 'Technology', text: hit.name + ' mentioned as existing or previous', reason: 'The sentence suggests ' + hit.name + ' is what exists today or is being replaced, so it is not clear whether it should be used for the new work.', start: hit.s, end: hit.e,
          question: 'You mention ' + hit.name + ' in the context of what exists now. Should the new work be built on ' + hit.name + ', or on something else?' });
        continue;
      }
      ctx.techLabels.push(hit.name);
      if (seen.has(hit.name)) continue;
      seen.add(hit.name);
      ctx.add({ key: 'technology', field: 'technology', status: 'Confirmed', category: 'Technology', text: 'Technology: ' + hit.name, value: hit.name, start: hit.s, end: hit.e, platform: isPlatform, label: hit.name });
    }
  }

  function hosting(ctx) {
    const claimedSpan = (s, e) => ctx.claims.free(s, e);
    U.each(V.HOSTING_OWNED, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!claimedSpan(s, e) || negStart(ctx, s) !== -1) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'hosting', field: 'hosting', status: 'Confirmed', category: 'Responsibility', text: 'Hosting / domain: client already has it', value: 'Client already has hosting/domain', start: s, end: e });
    });
    U.each(V.HOSTING_PROVIDERS, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!claimedSpan(s, e)) return;
      ctx.claims.add(s, e);
      if (ctx.confirmedField('hosting').some((c) => c.value === 'Provider: ' + m[0])) return;
      ctx.add({ key: 'hosting', field: 'hosting', status: 'Confirmed', category: 'Technology', text: 'Hosting provider named: ' + m[0], value: 'Provider: ' + m[0], start: s, end: e });
    });
    if (ctx.hasKey('hosting', 'Confirmed')) return;
    U.each(V.HOSTING_MENTION, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!claimedSpan(s, e) || ctx.hasKey('hosting', 'Unclear')) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'hosting', field: null, status: 'Unclear', category: 'Responsibility', text: 'Hosting / domain mentioned, owner not stated', reason: '\u201C' + m[0] + '\u201D is mentioned but the request does not say who provides or pays for it.', start: s, end: e });
    });
  }

  function money(ctx) {
    const singleAmt = '(?:[$\u20AC\u00A3\u20B9]\\s?\\d[\\d,\\s]*(?:\\.\\d+)?\\s?(?:k|m|lakhs?|crores?)?|\\d[\\d,\\s]*(?:\\.\\d+)?\\s?(?:k|m|lakhs?|crores?)?\\s?[$\u20AC\u00A3\u20B9])';
    const reBetween = new RegExp('\\bbetween\\s+(' + singleAmt + ')\\s+and\\s+(' + singleAmt + ')', 'gi');
    U.each(reBetween, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      ctx.add({
        key: 'budget',
        field: null,
        status: 'Unclear',
        category: 'Budget',
        text: 'Budget range: ' + m[1].trim() + '\u2013' + m[2].trim(),
        reason: 'A budget range was given instead of a fixed amount.',
        start: s,
        end: e,
        question: 'You mentioned a budget ' + m[0].trim() + '. What is the target or maximum budget?',
      });
    });

    const reDashRange = new RegExp('(' + singleAmt + ')\\s*(?:-|–|to)\\s*(' + singleAmt + ')', 'gi');
    U.each(reDashRange, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      ctx.add({
        key: 'budget',
        field: null,
        status: 'Unclear',
        category: 'Budget',
        text: 'Budget range: ' + m[1].trim() + '\u2013' + m[2].trim(),
        reason: 'A budget range was given instead of a fixed amount.',
        start: s,
        end: e,
        question: 'You mentioned a budget range of ' + m[1].trim() + '\u2013' + m[2].trim() + '. What is the fixed or maximum budget?',
      });
    });

    const reMoney = /(?:[$\u20AC\u00A3\u20B9]|\b(?:usd|eur|gbp|inr|aud|cad|rs\.?)\s?)\s?\d[\d,\s]*(?:\.\d+)?\s?(?:k|m|lakhs?|crores?)?\b|\b\d[\d,\s]*(?:\.\d+)?\s?[$\u20AC\u00A3\u20B9]|\b\d[\d,]*(?:\.\d+)?\s?k?\s?(?:dollars|usd|eur|euros|inr|rupees|gbp|pounds)\b/gi;
    const ctxWords = /\b(?:budget|pay|paying|spend|spending|cost|costs|fee|offer|quote|rate|afford|total|invest|investment|allocate|allocated)\b/i;
    U.each(reMoney, ctx.w, (m) => {
      const rawMatch = m[0];
      const trimmed = rawMatch.trim();
      const lead = rawMatch.length - rawMatch.trimStart().length;
      const s = m.index + lead, e = s + trimmed.length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      const sent = ctx.sentOf(s);
      const before = ctx.w.slice(Math.max(0, s - 22), s);
      const approx = /\b(?:around|about|approx(?:imately)?|roughly|up\s+to|maybe|at\s+most|under|less\s+than|max(?:imum)?|~)\s*$/i.test(before);
      const forAmount = /\bfor\s+(?:only\s+|just\s+)?$/i.test(before);
      const product = /\b(?:products?|items?)\s+(?:priced|cost|sell|selling)|\bprice[sd]?\s+(?:of|at|from)\b/i.test(sent.text);
      const budgetish = !product && (ctxWords.test(sent.text) || forAmount);

      if (/[€$£₹]?\s*\d{1,3}\.\d{3}(?!\d)/.test(trimmed)) {
        ctx.add({
          key: 'budget',
          field: null,
          status: 'Unclear',
          category: 'Budget',
          text: 'Ambiguous amount: ' + trimmed,
          reason: 'number format ambiguous (1.5 or 1,500?)',
          start: s,
          end: e,
          question: 'You wrote \u201C' + trimmed + '\u201D. Is that 1.5 or 1,500?',
        });
        return;
      }

      let normalized = trimmed;
      if (/^(?:\u20AC\s?\d[\d\s]*|\d[\d\s]*\s?\u20AC)$/.test(trimmed) && /\d\s\d{3}/.test(trimmed)) {
        normalized = trimmed.replace(/\u20AC/g, '').replace(/\s+/g, '') + ' EUR';
      }

      if (approx) {
        const qual = /\b(?:around|about|approx(?:imately)?|roughly|up\s+to|maybe|at\s+most|under|less\s+than|max(?:imum)?)\s*$|~\s*$/i.exec(before);
        const qualText = qual ? qual[0].trim() : '';
        const c = ctx.add({ key: 'budget', field: null, status: 'Unclear', category: 'Budget', text: 'Approximate amount: ' + normalized, reason: 'The amount is qualified (\u201C' + (qualText || trimmed) + '\u201D), so it is not clear whether it is a fixed price or a ceiling.', start: s, end: e,
          question: 'You wrote \u201C' + (qualText ? qualText + ' ' + trimmed : trimmed) + '\u201D. Is that a fixed budget, a maximum, or an estimate?' });
        ctx.budgetItems.push(c);
      } else if (budgetish) {
        const c = ctx.add({ key: 'budget', field: 'budget', status: 'Confirmed', category: 'Budget', text: 'Budget: ' + normalized, value: normalized, start: s, end: e, sentStart: sent.start });
        ctx.budgetItems.push(c);
      } else {
        ctx.add({ key: 'budget', field: null, status: 'Unclear', category: 'Budget', text: 'Amount mentioned: ' + normalized, reason: 'An amount appears but the request does not say what it covers.', start: s, end: e,
          question: 'You mention ' + trimmed + '. What does that amount cover, and is it the total budget?' });
      }
    });
    U.each(/\bbudget\s*(?:is|of|:|around|about)?\s*(\d[\d,]*(?:\.\d+)?\s?[kK]?)\b/gi, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'budget', field: null, status: 'Unclear', category: 'Budget', text: 'Budget without currency: ' + m[1].trim(), reason: 'A number is given but no currency.', start: s, end: e,
        question: 'You wrote \u201C' + m[0] + '\u201D. In which currency, and is it fixed?' });
    });
  }

  const RESP_NOUN = '(?:(?:website|site|store|online|existing|brand|product|e-?commerce|raw|final)\\s+)*(?:content|copy|copywriting|text|texts|images?|photos?|photography|videos?|logo|logos|branding|assets|data|descriptions?|translations?|hosting|domain(?:\\s+name)?|testing|deployment|design|mock-?ups?|wireframes?|training|documentation|maintenance|seo|api\\s+keys?|credentials|accounts?)';
  const RESP_VERB = 'provide|supply|send|write|give|deliver|prepare|create|handle|take\\s+care\\s+of|source|design|host|pay\\s+for|manage|do|own|buy|purchase|register|set\\s+up|shoot|translate|proofread|review|approve';
  const OWNER_CLIENT = "i|we|me|us|my\\s+team|our\\s+team|the\\s+client|client|ourselves|myself";
  const OWNER_BUILDER = 'you|your\\s+team|the\\s+(?:developer|freelancer|designer|agency|builder|contractor)|developer|freelancer|designer|agency|builder|contractor';

  function normOwner(o) {
    return new RegExp('^(?:' + OWNER_CLIENT + ')$', 'i').test(o.trim()) ? 'Client' : 'Builder';
  }
  function normNoun(n) {
    n = n.toLowerCase().replace(/\s+/g, ' ').replace(/^(?:(?:website|site|store|online|existing|brand|e-?commerce|raw|final)\s+)+/, '').replace(/^mock-?ups?$/, 'mockups');
    if (/^(?:texts?|copy|copywriting)$/.test(n)) return 'text/copy';
    if (/^(?:images?|photos?|photography)$/.test(n)) return 'images';
    if (/^domain/.test(n)) return 'domain';
    if (/^logos?$/.test(n)) return 'logo';
    return n;
  }
  function respKey(noun) {
    if (/^(?:hosting|domain)$/.test(noun)) return 'hosting';
    if (/^(?:content|text\/copy|images|videos?|logo|branding|assets|product .*|descriptions|translations?|data)$/.test(noun)) return 'content';
    return 'resp:' + noun;
  }

  function responsibilities(ctx) {
    const nounRe = '(' + RESP_NOUN + ')';
    const det = '(?:all\\s+(?:of\\s+)?)?(?:the\\s+|our\\s+|my\\s+|your\\s+|any\\s+|all\\s+|some\\s+)?';
    const patterns = [
      { re: new RegExp("\\b(?:i|we)\\s+(?:need|want|expect|would\\s+like|'d\\s+like)\\s+(" + OWNER_BUILDER + ')\\s+to\\s+(?:also\\s+)?(' + RESP_VERB + ')\\s+' + det + nounRe + '\\b', 'gi'), owner: 1, noun: 3, fixedOwner: 'Builder' },
      { re: new RegExp('\\b(' + OWNER_CLIENT + '|' + OWNER_BUILDER + ")(?:'ll|'d|\\s+(?:will|can|shall|would|should|must|need\\s+to|have\\s+to|are\\s+going\\s+to|am\\s+going\\s+to|to))?\\s+(?:also\\s+)?(?:be\\s+responsible\\s+for\\s+)?(" + RESP_VERB + ')\\s+' + det + nounRe + '\\b', 'gi'), owner: 1, noun: 3 },
      { re: new RegExp('\\b' + nounRe + '\\s+(?:will\\s+be|is|are|to\\s+be|should\\s+be|shall\\s+be)\\s+(?:provided|supplied|sent|written|prepared|handled|delivered|created|taken\\s+care\\s+of|sourced|managed|hosted)\\s+by\\s+(' + OWNER_CLIENT + '|' + OWNER_BUILDER + ')\\b', 'gi'), owner: 2, noun: 1 },
      { re: new RegExp('\\b' + nounRe + '\\s+(?:is|are)\\s+(?:already\\s+)?(?:ready|done|written|prepared|available|sorted)\\b', 'gi'), noun: 1, fixedOwner: 'Client' }
    ];
    const hits = [];
    patterns.forEach((p) => U.each(p.re, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      const owner = p.fixedOwner || normOwner(m[p.owner]);
      hits.push({ s, e, owner, noun: normNoun(m[p.noun]) });
    }));
    hits.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
    const seen = new Set();
    for (const h of hits) {
      if (!ctx.claims.free(h.s, h.e)) {
        // Allow an ownership sentence to overlap a small feature word (for example "website").
        const covered = ctx.claims.list.reduce((max, span) => {
          const overlap = Math.min(h.e, span[1]) - Math.max(h.s, span[0]);
          return overlap > 0 ? Math.max(max, overlap) : max;
        }, 0);
        if (covered >= (h.e - h.s) * 0.7) continue;
      }
      ctx.claims.add(h.s, h.e);
      ctx.resp.push(h);
      const key = respKey(h.noun);
      const sig = h.noun + '|' + h.owner;
      if (seen.has(sig)) continue;
      seen.add(sig);
      const who = h.owner === 'Client' ? 'client' : 'builder';
      ctx.add({ key, field: key === 'hosting' ? 'hosting' : key === 'content' ? 'content' : 'resp_other', status: 'Confirmed', category: 'Responsibility', text: U.cap(h.noun) + ': provided by the ' + who, value: U.cap(h.noun) + ' \u2192 ' + who, start: h.s, end: h.e, noun: h.noun, owner: h.owner });
    }
    const reNone = new RegExp("\\b(?:i|we)\\s+(?:don'?t|do\\s+not|haven'?t|have\\s+not|have\\s+no)\\s+(?:yet\\s+)?(?:have\\s+|got\\s+|any\\s+|written\\s+|prepared\\s+)*(?:a\\s+|the\\s+|any\\s+)?(" + RESP_NOUN + ')\\b|\\b(?:no|without)\\s+(?:existing\\s+)?(' + RESP_NOUN + ')\\s+(?:yet|available|ready)\\b', 'gi');
    U.each(reNone, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      const noun = normNoun(m[1] || m[2]);
      ctx.add({ key: respKey(noun), field: null, status: 'Unclear', category: 'Responsibility', text: U.cap(noun) + ': does not exist yet', reason: 'The request says the ' + noun + ' is not available, but not who will create it.', start: s, end: e,
        question: 'You said there is no ' + noun + ' yet. Who will create it, and by when?' });
    });
  }

  function audienceGoalSuccess(ctx) {
    const reAud = /\b(?:target(?:ed|ing)?\s+(?:audience|users|customers|market)(?:\s+(?:is|are|of))?|audience\s+(?:is|are|of)|aimed\s+at|designed\s+for|built\s+for|for\s+(?:our|my|the)\s+(?:customers|clients|users|students|members|patients|staff|employees|team|visitors|shoppers|parents|teachers|patrons|donors|guests))\b[^.;\n]{0,70}/gi;
    U.each(reAud, ctx.w, (m) => {
      const s = m.index, e = s + m[0].replace(/[\s,]+$/, '').length;
      if (!ctx.claims.free(s, e) || ctx.hasKey('audience')) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'audience', field: 'audience', status: 'Confirmed', category: 'Audience', text: 'Audience: ' + ctx.text.slice(s, e), value: ctx.text.slice(s, e), start: s, end: e });
    });
    const reGoal = /\b(?:the\s+)?(?:goal|aim|objective|purpose)\s+(?:is|of\s+(?:the|this)\s+\w+\s+is)\s+to\b[^.;\n]{0,110}|\bso\s+that\b[^.;\n]{0,90}|\bin\s+order\s+to\b[^.;\n]{0,90}/gi;
    U.each(reGoal, ctx.w, (m) => {
      const s = m.index, e = s + m[0].replace(/[\s,]+$/, '').length;
      if (!ctx.claims.free(s, e) || ctx.hasKey('goal')) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'goal', field: 'goal', status: 'Confirmed', category: 'Goal', text: 'Goal stated: ' + ctx.text.slice(s, e), value: ctx.text.slice(s, e), start: s, end: e });
    });
    const reDone = /\b(?:definition\s+of\s+done|done\s+when|complete\s+when|finished\s+when|acceptance\s+criteria|success\s+criteria|success\s+(?:means|is)|will\s+be\s+(?:considered\s+)?(?:done|complete|finished|accepted)|signed[- ]off|sign-?off|measured\s+by|kpis?)\b[^.;\n]{0,120}/gi;
    U.each(reDone, ctx.w, (m) => {
      const s = m.index, e = s + m[0].replace(/[\s,]+$/, '').length;
      if (!ctx.claims.free(s, e) || ctx.hasKey('success')) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'success', field: 'success', status: 'Confirmed', category: 'Success criteria', text: 'Definition of done: ' + ctx.text.slice(s, e), value: ctx.text.slice(s, e), start: s, end: e });
    });
  }

  function constraintsAndExtras(ctx) {
    const reRev = new RegExp('\\b(\\d{1,2}|' + U.NUM_WORDS + ')\\s+(?:rounds?\\s+of\\s+)?(?:revisions?|rounds|iterations)\\b|\\bunlimited\\s+revisions\\b', 'gi');
    U.each(reRev, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || ctx.hasKey('revisions')) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'revisions', field: 'revisions', status: 'Confirmed', category: 'Scope', text: 'Revisions: ' + m[0], value: m[0], start: s, end: e });
    });
    U.each(/\b(?:maintenance|ongoing\s+support|post-?launch\s+support|after\s+(?:the\s+)?launch|support\s+(?:after|plan|period))\b/gi, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || ctx.hasKey('support')) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'support', field: null, status: 'Unclear', category: 'Scope', text: 'After-launch support mentioned, scope not stated', reason: '\u201C' + m[0] + '\u201D appears without a duration or list of what is covered.', start: s, end: e });
    });
    const reCons = /\b(?:wcag(?:\s*\d(?:\.\d)?)?(?:\s*a{1,3})?|accessib\w+|a11y|screen\s+readers?|ada\s+compliant|gdpr|ccpa|hipaa|pci(?:[- ]dss)?|cookie\s+(?:banner|consent)|privacy\s+policy|terms\s+(?:and|&)\s+conditions)\b/gi;
    U.each(reCons, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      if (negStart(ctx, s) !== -1) return;
      const label = /accessib|wcag|a11y|screen|ada/i.test(m[0]) ? 'Accessibility' : 'Compliance';
      if (ctx.hasKey('cons:' + m[0].toLowerCase())) return;
      ctx.add({ key: 'cons:' + m[0].toLowerCase(), field: 'constraints', status: 'Confirmed', category: 'Constraint', text: label + ': ' + m[0], value: label + ': ' + m[0], start: s, end: e });
    });
    const rePerf = /\b(?:loads?|loading|load\s+time|response\s+time)?\s*(?:in\s+)?(?:under|within|less\s+than|below|<)\s*\d+(?:\.\d+)?\s*(?:s|sec|secs|seconds?|ms|milliseconds?)\b|\b(?:supports?|handle|handles|up\s+to)\s+\d[\d,]*\s*(?:concurrent\s+)?(?:users|visitors|requests)\b/gi;
    U.each(rePerf, ctx.w, (m) => {
      const t = m[0].trim();
      const s = m.index + m[0].indexOf(t), e = s + t.length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'cons:perf' + s, field: 'constraints', status: 'Confirmed', category: 'Constraint', text: 'Target: ' + t, value: 'Target: ' + t, start: s, end: e });
    });
    U.each(/\b(?:https?:\/\/|www\.)[^\s)<>,"']+/gi, ctx.w, (m) => {
      const s = m.index, e = s + m[0].replace(/[.;:!?]+$/, '').length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'ref:' + s, field: 'references', status: 'Confirmed', category: 'Reference', text: 'Link provided: ' + ctx.text.slice(s, e) + ' (purpose not stated)', value: ctx.text.slice(s, e), start: s, end: e });
    });
    U.each(/\b(?:existing|current|our|my)\s+(?:logo|brand(?:ing)?|brand\s+(?:colou?rs?|guidelines)|website|site|design|style\s+guide|mock-?ups?|wireframes?)\b/gi, ctx.w, (m) => {
      const s = m.index, e = s + m[0].length;
      if (!ctx.claims.free(s, e) || negStart(ctx, s) !== -1) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'design', field: 'design', status: 'Confirmed', category: 'Design', text: 'Existing material: ' + m[0], value: m[0], start: s, end: e });
    });
    U.each(/\b(?:brand\s+colou?rs?|colou?r\s+(?:palette|scheme))\s*(?:is|are|:)\s*[^.;\n]{2,60}/gi, ctx.w, (m) => {
      const s = m.index, e = s + m[0].replace(/[\s,]+$/, '').length;
      if (!ctx.claims.free(s, e)) return;
      ctx.claims.add(s, e);
      ctx.add({ key: 'design', field: 'design', status: 'Confirmed', category: 'Design', text: 'Colours: ' + ctx.text.slice(s, e), value: ctx.text.slice(s, e), start: s, end: e });
    });
  }

  function missing(ctx) {
    if (BR.industry) BR.industry.missing(ctx);
    const t = ctx.type;
    const web = t === 'web', app = t === 'app', brand = t === 'brand';
    const industrySpecific = ctx.industry && ctx.industry.primary_industry !== 'general';
    const genericUnknown = !t && !industrySpecific;
    const has = (key) => ctx.hasKey(key);
    const addM = (key, text, reason, category, extra) => {
      if ((ctx.industryHandledKeys && ctx.industryHandledKeys.has(key)) || ctx.hasKey(key)) return;
      ctx.add(Object.assign({ key, field: null, status: 'Missing', category, text, reason, start: null, end: null }, extra || {}));
    };
    const addS = (key, text, reason, category) => ctx.add({ key, field: null, status: 'Suggested', category, text, reason, start: null, end: null });

    if (!has('deliverable')) addM('deliverable', 'Deliverable: what should be built or produced?', 'No website, app, design or other end product is named.', 'Deliverable');
    if ((web || app || genericUnknown) && !ctx.cands.some((c) => c.key.indexOf('feature:') === 0)) {
      addM('features', 'Features: no functions are stated', 'The request names no features such as forms, payments, login or search.', 'Feature');
    }
    if (web) {
      const namedPageHits = (ctx.w.match(/\b(?:homepage|home\s+page|catalogue|catalog|product\s+details?|cart|checkout|about\s+us|contact\s+us|faq|pricing|landing\s+page)\b/gi) || []).length;
      const hasPages = ctx.pageCount !== null || ctx.pageList || ctx.confirmedField('pages').length > 0 || namedPageHits >= 2;
      if (!hasPages && !ctx.hasKey('pages')) addM('pages', 'Pages: how many, and which?', 'No page count or page list is given.', 'Scope');
      else if (ctx.pageCount !== null && !ctx.pageList && namedPageHits < 2 && !ctx.confirmedField('pages').some((c) => c.namedPage) && !ctx.hasKey('pages', 'Unclear')) {
        addM('pages', 'Pages: which ones?', 'A page count is given but the pages are not named.', 'Scope');
      }
    }
    const hasContentOwnership = has('content') || /\b(?:we\s+will\s+provide|we'll\s+provide|client\s+will\s+provide|freelancer\s+must\s+provide|developer\s+will\s+provide|will\s+supply|provide\s+product\s+images|product\s+images\s+and\s+descriptions|product\s+descriptions\s+and\s+images)\b/i.test(ctx.w);
    if ((web || t === 'other') && !hasContentOwnership) addM('content', 'Content: who provides text, images and logo?', 'The request does not say who writes or supplies the content.', 'Responsibility');
    if ((web || app) && !has('technology')) addM('technology', 'Platform / technology: not stated', 'No platform (e.g. WordPress, Shopify, custom code) or tech stack is named.', 'Technology');
    if ((web || app) && !has('hosting')) addM('hosting', 'Hosting & domain: who provides them?', 'Hosting and domain name are not mentioned.', 'Responsibility');
    const relDeadline = /\b(?:deadline\s+is\s+|within\s+|in\s+)(\d+\s+(?:days?|weeks?|months?))\b/i.exec(ctx.w);
    if (relDeadline && !ctx.has((c) => c.category === 'Deadline' && c.text.startsWith('Timeframe:'))) {
      ctx.add({
        category: 'Deadline',
        status: 'Unclear',
        key: 'deadline',
        text: 'Timeframe: ' + relDeadline[1] + ' (start date to be confirmed)',
        value: relDeadline[1],
        source_quote: relDeadline[0].trim(),
        char_start: relDeadline.index,
        char_end: relDeadline.index + relDeadline[0].trim().length,
        reason: 'Relative timeframe without a confirmed start date.',
      });
    }
    if (!ctx.has((c) => c.category === 'Deadline')) addM('deadline', 'Deadline: no date or timeframe', 'No delivery date, timeframe or milestone appears in the request.', 'Deadline');
    if (!ctx.has((c) => c.category === 'Budget')) addM('budget', 'Budget: not stated', 'No amount, range or budget limit appears in the request.', 'Budget');
    if (!has('audience')) addM('audience', 'Target users: not stated', 'The request does not say who will use the result.', 'Audience');
    if (!has('success')) addM('success', 'Definition of done: not stated', 'There is no description of what makes the work finished and accepted.', 'Success criteria');
    if ((web || app || brand || t === 'other') && !ctx.hasKey('design') && !ctx.has((c) => c.key === 'design')) {
      addM('design', 'Design direction: no examples, colours or brand material', 'No reference sites, colours, fonts or existing brand material are given.', 'Design');
    }

    const feat = (l) => ctx.features.has(l);
    if (feat('Online payments') && !ctx.techLabels.some((x) => /Stripe|PayPal|Razorpay/.test(x))) {
      addM('payments', 'Payments: provider and currencies not stated', 'Online payments are requested but no provider, currency or existing account is named.', 'Feature');
    }
    const ecom = ctx.cands.some((c) => c.key === 'deliverable' && c.value === 'E-commerce store') || feat('Shopping cart');
    if (ecom && !ctx.has((c) => c.key === 'qty:products' || c.key === 'qty:items')) {
      addM('products', 'Catalogue: number of products and who supplies product data', 'A shop is requested but not how many products it holds or who enters them.', 'Scope');
    }
    if (feat('Multiple languages')) {
      const multilingualDeferred = /\b(?:multilingual|multi-?lingual|multiple\s+languages)[^.;\n]{0,40}\b(?:future\s+phase|phase\s*2|later\s+phase|next\s+phase|v2)\b/i.test(ctx.w)
        || /\b(?:future\s+phase|phase\s*2|later\s+phase|next\s+phase|v2)\b[^.;\n]{0,40}\b(?:multilingual|multi-?lingual|multiple\s+languages)\b/i.test(ctx.w);
      const langs = (ctx.w.match(/\b(?:english|spanish|french|german|hindi|marathi|arabic|chinese|japanese|portuguese|italian|russian|tamil|bengali|urdu|dutch|korean)\b/gi) || []).map((x) => x.toLowerCase());
      if (!multilingualDeferred && U.uniq(langs).length < 2 && !ctx.hasKey('qty:languages') && !ctx.hasKey('qty:language')) {
        addM('languages', 'Languages: which ones?', 'Multiple languages are requested but not named, nor who translates.', 'Feature');
      }
    }
    if (feat('User accounts / login')) addM('roles', 'User accounts: who signs up, which roles, how do they log in?', 'Login is requested but account types and sign-up rules are not described.', 'Feature');
    if (feat('Booking / scheduling')) addM('booking', 'Booking: what is booked, who manages availability?', 'Booking is requested without saying what can be booked or who controls the calendar.', 'Feature');
    if (feat('Admin panel / CMS')) addM('cms', 'Editing: who updates content after launch?', 'An admin area is requested but not who will use it or what they must be able to change.', 'Feature');
    if (ctx.cands.some((c) => c.key === 'deliverable' && c.value === 'Mobile app') && !/\b(?:ios|android|iphone|both\s+platforms|cross-?platform)\b/i.test(ctx.text)) {
      addM('mobile_platforms', 'Mobile platforms: iOS, Android or both?', 'A mobile app is requested but the target platforms are not named.', 'Deliverable');
    }

    if (!has('revisions')) addS('revisions', 'Revisions: number of change rounds not stated', 'Without a limit, rounds of changes can grow unnoticed.', 'Scope');
    if (!has('support')) addS('support', 'After-launch support: not stated', 'The request does not say whether support or maintenance is needed after delivery.', 'Scope');
    if ((web || app) && !ctx.has((c) => /^cons:/.test(c.key) && /Accessib/.test(c.text))) {
      addS('accessibility', 'Accessibility and legal requirements: not stated', 'No accessibility target (e.g. WCAG) or privacy/cookie requirement is mentioned.', 'Constraint');
    }
  }

  BR.extractor = { makeCtx, explicit, missing, collect, TECH_RES, negStart };
})();
