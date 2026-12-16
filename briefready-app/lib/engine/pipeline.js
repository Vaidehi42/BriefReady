/* BriefReady engine · pipeline.js */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
  const U = BR.util, X = BR.extractor, C = BR.checks, G = BR.gate, S = BR.scoring, V = BR.vocab;

  const MAX_INPUT_CHARS = 4000;
  const MAX_QUESTIONS = 12;
  const ORDER = { Confirmed: 0, Unclear: 1, Missing: 2, Suggested: 3 };
  const q = (s) => '\u201C' + s + '\u201D';

  const QUESTIONS = {
    deliverable: 'What exactly should be built or produced (website, web app, mobile app, branding, something else), and what is its main job?',
    features: 'Which features must it have? Please separate must-haves from nice-to-haves.',
    pages: 'How many pages are needed, and which ones?',
    content: 'Who will write the text and supply the images and logo, and by when?',
    technology: 'Is a specific platform or tech stack required (for example WordPress, Shopify, custom code), or may the builder choose?',
    hosting: 'Who will provide and pay for hosting and the domain name?',
    deadline: 'What is the exact delivery date, and are there milestones before it?',
    budget: 'What is the budget, as a number or range, and is it fixed?',
    audience: 'Who will use this, and what should they be able to do with it?',
    success: 'How will we both know the work is finished? What must be true for you to accept it?',
    design: 'Can you share 2\u20133 example sites or designs you like, plus any brand colours, fonts or existing logo?',
    payments: 'Which payment provider and currencies should be supported, and do you already have an account?',
    products: 'How many products will the shop hold at launch, and who will enter the product data?',
    languages: 'Which languages are needed, and who will translate the content?',
    roles: 'Who will sign up, what account types or roles exist, and how should people log in?',
    booking: 'What can be booked, and who manages availability?',
    cms: 'Who will update content after launch, and what must they be able to change?',
    mobile_platforms: 'Should the app run on iOS, Android or both?',
    revisions: 'How many rounds of changes are included?',
    support: 'Is support or maintenance needed after delivery, and for how long?',
    accessibility: 'Are there accessibility (for example WCAG), privacy or cookie requirements?'
  };

  function analyze(rawText, opts) {
    opts = opts || {};
    const text = typeof rawText === 'string' ? rawText.replace(/\r\n?/g, '\n') : '';
    if (!text.trim()) { const e = new Error('Paste a project request first.'); e.code = 'EMPTY'; throw e; }
    if (text.length > MAX_INPUT_CHARS) { const e = new Error('The request is ' + text.length + ' characters; the limit is ' + MAX_INPUT_CHARS + '.'); e.code = 'TOO_LONG'; throw e; }

    const ctx = X.makeCtx(text, opts);
    C.dates(ctx);
    X.explicit(ctx);
    C.relative(ctx);
    C.vague(ctx);
    C.hedges(ctx);
    C.choices(ctx);
    const contradictions = C.conflicts(ctx) && ctx.contras;
    X.missing(ctx);
    return finish(text, ctx.cands, contradictions, opts, ctx.industry);
  }

  // ---------------------------------------------------------------------------
  // AI-assisted mode. Gemini (via app/api/analyze) only PROPOSES candidates.
  // They are merged into the same rule-engine context as offline mode, then go
  // through the same Evidence Gate in finish(): a "Confirmed" AI item whose
  // quote is not really in the request is downgraded to Unclear, and AI
  // contradictions without two real quotes are dropped. Where the rule engine
  // already covers a span, the rule engine's item wins.
  // ---------------------------------------------------------------------------
  const AI_CATEGORY = {
    deliverable: 'Deliverable', feature: 'Feature', 'functional requirement': 'Feature', scope: 'Scope',
    technology: 'Technology', technical: 'Technical', responsibility: 'Responsibility', 'client responsibility': 'Responsibility',
    deadline: 'Deadline', date: 'Deadline', budget: 'Budget', audience: 'Audience', goal: 'Goal',
    'success criteria': 'Success criteria', design: 'Design', constraint: 'Constraint',
    'non-functional requirement': 'Constraint', usability: 'Usability', reference: 'Reference', decision: 'Decision'
  };
  // Confirmed AI items fill these brief fields / keys so offline "Missing"
  // checks don't wrongly fire for something Gemini found with a real quote.
  const AI_FIELD = {
    Deliverable: ['deliverable', 'deliverables'], Feature: ['feature:', 'features'], Technology: ['technology', 'technology'],
    Deadline: ['deadline', 'deadline'], Budget: ['budget', 'budget'], Audience: ['audience', 'audience'],
    Goal: ['goal', 'goal'], 'Success criteria': ['success', 'success'], Design: ['design', 'design'],
    Responsibility: ['resp:', 'resp_other'], Constraint: ['constraint:', 'constraints']
  };
  const AI_STATUS = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing', suggested: 'Suggested' };

  function analyzeWithCandidates(rawText, ai, opts) {
    opts = opts || {};
    ai = ai && typeof ai === 'object' ? ai : {};
    const text = typeof rawText === 'string' ? rawText.replace(/\r\n?/g, '\n') : '';
    if (!text.trim()) { const e = new Error('Paste a project request first.'); e.code = 'EMPTY'; throw e; }
    if (text.length > MAX_INPUT_CHARS) { const e = new Error('The request is ' + text.length + ' characters; the limit is ' + MAX_INPUT_CHARS + '.'); e.code = 'TOO_LONG'; throw e; }

    const ctx = X.makeCtx(text, opts);
    C.dates(ctx);
    X.explicit(ctx);
    C.relative(ctx);
    C.vague(ctx);
    C.hedges(ctx);
    C.choices(ctx);
    C.conflicts(ctx);

    const seenText = new Set(ctx.cands.map((c) => c.text.toLowerCase()));
    (Array.isArray(ai.candidate_items) ? ai.candidate_items : []).forEach((raw, i) => {
      if (!raw || typeof raw.text !== 'string' || !raw.text.trim()) return;
      const label = raw.text.trim().slice(0, 300);
      if (seenText.has(label.toLowerCase())) return;
      const category = AI_CATEGORY[String(raw.category || '').toLowerCase().trim()] || 'Decision';
      let status = AI_STATUS[String(raw.status_candidate || raw.status || '').toLowerCase().trim()] || 'Unclear';
      const loc = raw.source_quote ? U.findQuote(text, raw.source_quote) : null;
      // Rule engine already explains this exact part of the request: keep its item.
      // Generic explicit sentences are allowed through so a specific AI item is not discarded.
      const labelKey = label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (loc && ctx.cands.some((c) => {
        if (c.start == null || !U.overlaps(loc.start, loc.end, c.start, c.end)) return false;
        if (!/^explicit:/.test(String(c.key || ''))) return true;
        return String(c.text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === labelKey;
      })) return;
      let key = 'ai:' + i;
      let field = null;
      let value = null;
      if (status === 'Confirmed' && loc && AI_FIELD[category]) {
        const [k, f] = AI_FIELD[category];
        key = k.endsWith(':') ? k + label.toLowerCase() : k;
        field = f;
        value = label;
      }
      seenText.add(label.toLowerCase());
      ctx.add({
        key, qkey: 'ai:' + i, field, value, status, category, text: label,
        reason: typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim().slice(0, 400) : null,
        quote: typeof raw.source_quote === 'string' ? raw.source_quote : null,
        start: loc ? loc.start : null, end: loc ? loc.end : null,
        origin: 'ai'
      });
    });

    const haveTopics = new Set(ctx.contras.map((c) => String(c.topic).toLowerCase()));
    (Array.isArray(ai.candidate_contradictions) ? ai.candidate_contradictions : []).forEach((c) => {
      if (!c || !c.topic || !c.quote_a || !c.quote_b) return;
      const topic = String(c.topic).slice(0, 80);
      if (haveTopics.has(topic.toLowerCase())) return;
      haveTopics.add(topic.toLowerCase());
      ctx.contras.push({ topic, quote_a: c.quote_a, quote_b: c.quote_b });
    });

    X.missing(ctx);

    (Array.isArray(ai.missing_decisions) ? ai.missing_decisions : []).slice(0, 6).forEach((m, i) => {
      if (typeof m !== 'string' || !m.trim()) return;
      const q2 = m.trim().replace(/\?*$/, '?');
      if (seenText.has(q2.toLowerCase())) return;
      seenText.add(q2.toLowerCase());
      ctx.add({ key: 'ai-missing:' + i, field: null, status: 'Missing', category: 'Decision', text: q2, question: q2,
        reason: 'The request does not settle this decision (identified by AI-assisted analysis).', start: null, end: null, origin: 'ai' });
    });

    const result = finish(text, ctx.cands, ctx.contras, opts, ctx.industry);
    result.engine = 'Gemini candidate extraction + BriefReady Evidence Gate (same verifier as offline mode)';
    return result;
  }

  function finish(text, rawCands, rawContras, opts, industry) {
    const cands = G.sanitise(rawCands);
    const gateStats = G.verify(text, cands);
    const contradictions = G.verifyContradictions(text, rawContras).map((c, i) => Object.assign({ id: 'c' + (i + 1) }, c));
    industry = industry || (BR.industry && BR.industry.detect(text, opts && opts.industryOverride));

    cands.sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.char_start == null ? 1e9 : a.char_start) - (b.char_start == null ? 1e9 : b.char_start));
    const dup = new Set();
    const items = [];
    cands.forEach((c) => {
      const sig = c.status + '|' + c.text + '|' + c.char_start;
      if (dup.has(sig)) return;
      dup.add(sig);
      c.id = 'i' + (items.length + 1);
      items.push(c);
    });

    const questions = buildQuestions(items, contradictions);
    const counts = { Confirmed: 0, Unclear: 0, Missing: 0, Suggested: 0 };
    items.forEach((i) => { counts[i.status]++; });

    const publicItems = items.map((i) => ({
      id: i.id, text: i.text, status: i.status, source_quote: i.source_quote, category: i.category, reason: i.reason || null,
      industry_id: i.industry_id || undefined,
      char_start: i.char_start, char_end: i.char_end,
      key: i.key || null, qkey: i.qkey || null,
      field: i.field || null, value: i.value != null ? i.value : null, owner: i.owner || null, noun: i.noun || null, namedPage: !!i.namedPage
    }));
    const brief = BR.brief.build(text, items.map((i) => Object.assign({}, i)), questions, counts, industry);
    const checklist = BR.brief.checklist(items.filter((i) => i.status === 'Confirmed'));
    brief.markdown = BR.brief.toMarkdown({ original: text, brief, checklist, items: publicItems, questions });

    return {
      original_text: text,
      primary_industry: industry ? industry.primary_industry : 'general',
      primary_industry_name: BR.industry ? BR.industry.labelFor(industry && industry.primary_industry) : 'General project',
      secondary_industries: industry ? industry.secondary_industries : [],
      secondary_industry_names: BR.industry && industry
        ? industry.secondary_industries.map((id) => BR.industry.labelFor(id))
        : [],
      detection_method: industry ? industry.detection_method : 'automatic',
      knowledge_pack_version: industry ? industry.knowledge_pack_version : '1.0.0',
      generated_at: new Date().toISOString(),
      items: publicItems,
      contradictions,
      questions,
      deliverables_checklist: checklist,
      brief,
      status_counts: counts,
      evidence_coverage_pct: gateStats.confirmed ? Math.round((gateStats.verified / gateStats.confirmed) * 1000) / 10 : 100,
      gate: gateStats,
      needs_manual_review: counts.Confirmed + counts.Unclear === 0,
      engine: 'BriefReady rule engine v1 (runs in the browser, no AI model)'
    };
  }

  function buildQuestions(items, contradictions) {
    const groups = new Map();
    const add = (qkey, item) => {
      if (!groups.has(qkey)) groups.set(qkey, []);
      groups.get(qkey).push(item);
    };
    items.forEach((i) => {
      if (i.status === 'Confirmed' || i.noQuestion) return;
      add(i.qkey || i.key, i);
    });
    if (groups.has('design') && groups.has('vague:Design')) groups.delete('design');
    const out = [];
    groups.forEach((list, qkey) => {
      const status = list.some((i) => i.status !== 'Suggested') ? 'Unclear' : 'Suggested';
      const specific = list.find((i) => i.question);
      let text;
      const isVagueGroup = qkey.indexOf('vague:') === 0;
      if (isVagueGroup) {
        const cat = qkey.split(':')[1];
        const terms = U.uniq(list.map((i) => i.term).filter(Boolean)).map(q).join(', ');
        text = V.CAT_QUESTIONS[cat] ? V.CAT_QUESTIONS[cat](terms) : 'Please be more specific about ' + terms + '.';
      } else if (specific) {
        text = specific.question;
        const vagueBits = list.filter((i) => i.vague && i.term);
        if ((qkey === 'deadline' || qkey === 'budget') && vagueBits.length && !specific.vague) {
          text += ' (You also used ' + U.uniq(vagueBits.map((i) => q(i.term))).join(', ') + '.)';
        }
      } else if (QUESTIONS[qkey]) {
        text = QUESTIONS[qkey];
        const vagueBits = list.filter((i) => i.vague && i.term);
        if (vagueBits.length) text = 'You wrote ' + U.uniq(vagueBits.map((i) => q(i.term))).join(', ') + '. ' + text;
      } else {
        const first = list[0];
        text = first.downgraded && first.value
          ? 'Is ' + first.value.toLowerCase() + ' required, optional, or not needed?'
          : first.source_quote ? 'Please clarify ' + q(first.source_quote) + ': ' + (first.reason || 'the request is not specific enough.') : 'Please clarify: ' + first.text + '.';
      }
      const link = list.find((i) => i.status !== 'Suggested') || list[0];
      const sc = S.score(qkey, status, specific && specific.priority);
      out.push(Object.assign({ question: text, linked_item_id: link.id, qkey }, sc));
    });
    contradictions.forEach((c) => {
      const sc = S.score('conflict:' + c.topic, 'Unclear');
      out.push(Object.assign({ question: c.question || ('The request contradicts itself about ' + c.topic + '. Which is correct?'), linked_item_id: null, linked_contradiction_id: c.id, qkey: 'conflict:' + c.topic }, sc));
    });
    out.forEach((o, i) => { o._i = i; });
    out.sort((a, b) => b.priority_score - a.priority_score || a._i - b._i);
    return out.slice(0, MAX_QUESTIONS).map((o, i) => { delete o._i; return Object.assign({ id: 'q' + (i + 1) }, o); });
  }

  BR.pipeline = { analyze, analyzeWithCandidates, finish, MAX_INPUT_CHARS, MAX_QUESTIONS, QUESTIONS };
})();
