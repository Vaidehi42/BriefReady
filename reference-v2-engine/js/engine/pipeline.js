/* BriefReady engine · pipeline.js
 * One pure function: analyze(text, {today}) -> result.
 *   extract -> checks -> Evidence Gate -> questions + priority -> brief
 * No network, no model, no randomness. Same text in, same result out.
 * Response contract mirrors schema.py of the backend plan.
 */
(function () {
  'use strict';
  const BR = (window.BR = window.BR || {});
  const U = BR.util, X = BR.extractor, C = BR.checks, G = BR.gate, S = BR.scoring, V = BR.vocab;

  const MAX_INPUT_CHARS = 4000;
  const MAX_QUESTIONS = 12;
  const ORDER = { Confirmed: 0, Unclear: 1, Missing: 2, Suggested: 3 };
  const q = (s) => '\u201C' + s + '\u201D';

  // Questions for gaps, keyed by qkey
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
    return finish(text, ctx.cands, contradictions, opts);
  }

  /** Shared by analyze() and the test fixtures: take candidates -> full result. */
  function finish(text, rawCands, rawContras, opts) {
    const cands = G.sanitise(rawCands);
    const gateStats = G.verify(text, cands);
    const contradictions = G.verifyContradictions(text, rawContras).map((c, i) => Object.assign({ id: 'c' + (i + 1) }, c));

    // stable order: status, then position in the text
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
      char_start: i.char_start, char_end: i.char_end,
      field: i.field || null, value: i.value != null ? i.value : null, owner: i.owner || null, noun: i.noun || null, namedPage: !!i.namedPage
    }));
    const brief = BR.brief.build(text, items.map((i) => Object.assign({}, i)), questions, counts);
    const checklist = BR.brief.checklist(items.filter((i) => i.status === 'Confirmed'));
    brief.markdown = BR.brief.toMarkdown({ original: text, brief, checklist, items: publicItems, questions });

    return {
      original_text: text,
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
        // merge extra quoted terms of same topic into the question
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
          ? 'Is ' + first.value.toLowerCase() + ' required, optional, or not needed? (' + first.reason + ')'
          : first.source_quote ? 'Please clarify ' + q(first.source_quote) + ': ' + (first.reason || 'the request is not specific enough.') : 'Please clarify: ' + first.text + '.';
      }
      const link = list.find((i) => i.status !== 'Suggested') || list[0];
      const sc = S.score(qkey, status);
      out.push(Object.assign({ question: text, linked_item_id: link.id, qkey }, sc));
    });
    contradictions.forEach((c) => {
      const sc = S.score('conflict:' + c.topic, 'Unclear');
      out.push(Object.assign({ question: c.question || ('The request contradicts itself about ' + c.topic + '. Which is correct?'), linked_item_id: null, linked_contradiction_id: c.id, qkey: 'conflict:' + c.topic }, sc));
    });
    // one question per unresolved point, High first, stable within a level
    out.forEach((o, i) => { o._i = i; });
    out.sort((a, b) => b.priority_score - a.priority_score || a._i - b._i);
    return out.slice(0, MAX_QUESTIONS).map((o, i) => { delete o._i; return Object.assign({ id: 'q' + (i + 1) }, o); });
  }

  BR.pipeline = { analyze, finish, MAX_INPUT_CHARS, MAX_QUESTIONS, QUESTIONS };
})();
