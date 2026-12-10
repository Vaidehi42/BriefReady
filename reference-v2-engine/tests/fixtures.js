/* BriefReady engine tests: run in the browser (open tests/index.html).
 * Every scenario runs the REAL pipeline on a pasted request, with a fixed
 * "today" so past-date checks are reproducible. No network.
 * Each `expect` function returns an error string, or null when it passes.
 */
(function () {
  'use strict';
  const TODAY = '2026-12-09';

  const find = (r, pred) => r.items.filter(pred);
  const has = (r, status, re) => r.items.some((i) => i.status === status && re.test(i.text + ' ' + (i.source_quote || '')));
  const need = (cond, msg) => (cond ? null : msg);
  const all = (...checks) => checks.filter(Boolean)[0] || null;
  const qHas = (r, re) => r.questions.some((q) => re.test(q.question));

  const F = [
    {
      name: 'Problem-statement example: "Build a modern website quickly"',
      text: 'Build a modern website quickly',
      expect: (r) => all(
        need(has(r, 'Confirmed', /^Website/), 'Website should be Confirmed'),
        need(has(r, 'Unclear', /modern/i), '"modern" should be Unclear'),
        need(has(r, 'Unclear', /quickly/i), '"quickly" should be Unclear'),
        need(has(r, 'Missing', /pages/i), 'Pages should be Missing'),
        need(has(r, 'Missing', /content/i), 'Content should be Missing'),
        need(has(r, 'Missing', /budget/i), 'Budget should be Missing'),
        need(r.status_counts.Confirmed === 1, 'Only 1 item may be Confirmed, got ' + r.status_counts.Confirmed),
        need(r.brief.markdown.indexOf('To be confirmed') > -1, 'Brief must say To be confirmed'),
        need(!/modern/i.test(r.brief.sections.map((s) => s.fields.map((f) => f.value).join()).join()), 'Brief must not repeat "modern" as a fact')
      )
    },
    {
      name: 'Detailed request: pages, features, tech, responsibilities, budget, date',
      text: 'We need a 5-page WordPress website for our bakery with a contact form and online orders. We will provide all text and photos. Budget is $2,500. It must be live by 14 March 2027.',
      expect: (r) => all(
        need(has(r, 'Confirmed', /5 pages/), '5 pages Confirmed'),
        need(has(r, 'Confirmed', /WordPress/), 'WordPress Confirmed'),
        need(has(r, 'Confirmed', /Contact form/), 'Contact form Confirmed'),
        need(has(r, 'Confirmed', /Online ordering/), 'Online ordering Confirmed'),
        need(has(r, 'Confirmed', /Budget: \$2,500/), 'Budget Confirmed'),
        need(has(r, 'Confirmed', /14 March 2027/), 'Date Confirmed'),
        need(has(r, 'Confirmed', /provided by the client/i), 'Client content responsibility Confirmed'),
        need(!has(r, 'Missing', /budget/i), 'Budget must not be Missing'),
        need(!has(r, 'Missing', /^Deadline/i), 'Deadline must not be Missing'),
        need(r.evidence_coverage_pct === 100, 'Coverage must be 100')
      )
    },
    {
      name: 'Past date is flagged, not accepted',
      text: 'Please build a landing page for the product launch. It has to be finished by 15 January 2024.',
      expect: (r) => all(
        need(has(r, 'Unclear', /past/i), 'Past date should be Unclear'),
        need(!has(r, 'Confirmed', /2024/), 'Past date must not be Confirmed'),
        need(qHas(r, /already passed/), 'Question should say it has passed')
      )
    },
    {
      name: 'Invalid calendar date (31 February)',
      text: 'We need a website by 31 February 2027.',
      expect: (r) => all(need(has(r, 'Unclear', /Invalid date/), 'Invalid date flagged'), need(!has(r, 'Confirmed', /February/), 'Not Confirmed'))
    },
    {
      name: 'Ambiguous numeric date (03/04/2027)',
      text: 'The website must launch on 03/04/2027.',
      expect: (r) => all(need(has(r, 'Unclear', /Ambiguous date/), 'Ambiguous flagged'), need(qHas(r, /day\/month or month\/day/), 'Question about format'))
    },
    {
      name: 'Unambiguous numeric date (25/12/2027) is accepted',
      text: 'The website must launch on 25/12/2027.',
      expect: (r) => need(has(r, 'Confirmed', /25 December 2027/), '25 December 2027 Confirmed')
    },
    {
      name: 'Month without year',
      text: 'We want a website live in March.',
      expect: (r) => all(need(has(r, 'Unclear', /Month without year/), 'Month without year flagged'), need(!has(r, 'Confirmed', /March/), 'Not Confirmed'))
    },
    {
      name: 'Relative deadlines are never converted',
      text: 'I need a landing page by next Friday, or within 2 weeks at the latest.',
      expect: (r) => all(
        need(find(r, (i) => i.status === 'Unclear' && /Relative deadline/.test(i.text)).length >= 2, 'Two relative deadlines Unclear'),
        need(!has(r, 'Confirmed', /next friday/i), 'Not Confirmed'),
        need(!has(r, 'Missing', /^Deadline/i), 'Deadline is not Missing, it is Unclear')
      )
    },
    {
      name: 'Vague words are flagged with a reason',
      text: 'We want a clean, simple and user-friendly site, ASAP, on a cheap budget, with some pages and a fast, scalable backend.',
      expect: (r) => all(
        need(has(r, 'Unclear', /clean/i), 'clean'),
        need(has(r, 'Unclear', /asap/i), 'ASAP'),
        need(has(r, 'Unclear', /cheap/i), 'cheap'),
        need(has(r, 'Unclear', /some pages/i), 'some pages'),
        need(has(r, 'Unclear', /scalable/i), 'scalable'),
        need(find(r, (i) => i.status === 'Unclear' && i.reason).length === find(r, (i) => i.status === 'Unclear').length, 'Every Unclear has a reason')
      )
    },
    {
      name: 'Either/or: WordPress or Shopify is not a choice',
      text: 'Build an online store using WordPress or Shopify, whichever is cheaper.',
      expect: (r) => all(
        need(!has(r, 'Confirmed', /WordPress/), 'WordPress not Confirmed'),
        need(!has(r, 'Confirmed', /Shopify/), 'Shopify not Confirmed'),
        need(has(r, 'Unclear', /Undecided: WordPress or Shopify/), 'Undecided item'),
        need(qHas(r, /Which one should it be/), 'Question asks which one'),
        need(r.contradictions.length === 0, 'Either/or is not a contradiction')
      )
    },
    {
      name: 'Contradiction: two platforms both required',
      text: 'The site must be built on WordPress. The developer will set up the Shopify store.',
      expect: (r) => all(
        need(r.contradictions.length === 1, 'One contradiction, got ' + r.contradictions.length),
        need(r.contradictions[0] && r.contradictions[0].topic === 'Platform', 'Topic is Platform'),
        need(!has(r, 'Confirmed', /WordPress/) && !has(r, 'Confirmed', /Shopify/), 'Neither platform Confirmed')
      )
    },
    {
      name: 'Contradiction: both sides provide the content',
      text: 'We will write all the content for the site. You will also write the content.',
      expect: (r) => all(
        need(r.contradictions.length === 1, 'One contradiction, got ' + r.contradictions.length),
        need(/Responsibility/.test(r.contradictions[0] ? r.contradictions[0].topic : ''), 'Responsibility topic'),
        need(qHas(r, /Who is responsible/), 'Question asks who')
      )
    },
    {
      name: 'Contradiction: page count vs page list',
      text: 'We want a 3-page website (Home, About, Services, Contact).',
      expect: (r) => all(
        need(r.contradictions.length === 1 && r.contradictions[0].topic === 'Number of pages', 'Page count contradiction'),
        need(r.items.filter((i) => i.field === 'pages' && i.status === 'Confirmed').length === 0, 'Neither side Confirmed')
      )
    },
    {
      name: 'Matching page count and list is confirmed',
      text: 'We want a 3-page website (Home, About, Contact).',
      expect: (r) => all(need(r.contradictions.length === 0, 'No contradiction'), need(has(r, 'Confirmed', /3 pages/), '3 pages'), need(has(r, 'Confirmed', /Pages listed: Home, About, Contact/), 'List'))
    },
    {
      name: 'Examples are not an exhaustive list',
      text: 'Build a website with pages such as Home, About and Pricing.',
      expect: (r) => all(need(has(r, 'Unclear', /Example pages only/), 'Examples flagged'), need(!has(r, 'Confirmed', /Pricing/), 'Not Confirmed'), need(qHas(r, /complete list of pages/), 'Question'))
    },
    {
      name: 'Hedged feature is Unclear, firm feature stays Confirmed',
      text: 'We need a website with a contact form and a blog, if possible.',
      expect: (r) => all(need(has(r, 'Confirmed', /Contact form/), 'Contact form Confirmed'), need(has(r, 'Unclear', /Blog/), 'Blog Unclear'), need(!has(r, 'Confirmed', /Blog/), 'Blog not Confirmed'))
    },
    {
      name: 'Negation: "no blog" is an exclusion, not a feature',
      text: 'We need a simple website. No blog and no login are needed.',
      expect: (r) => all(need(!has(r, 'Confirmed', /^Blog$/), 'Blog is not a feature'), need(has(r, 'Confirmed', /Not wanted: Blog/), 'Blog excluded'), need(r.brief.markdown.indexOf('No blog') > -1, 'Brief lists exclusion'))
    },
    {
      name: 'Feature both wanted and ruled out',
      text: 'The site needs a blog. We do not want a blog.',
      expect: (r) => need(r.contradictions.length === 1 && /Blog/.test(r.contradictions[0].topic), 'Blog contradiction')
    },
    {
      name: 'Two budgets disagree',
      text: 'We need a website. Our budget is $1,000. We can spend $5,000 in total.',
      expect: (r) => need(r.contradictions.some((c) => c.topic === 'Budget'), 'Budget contradiction')
    },
    {
      name: 'Approximate budget is Unclear',
      text: 'We need a website, budget around $3000.',
      expect: (r) => all(need(has(r, 'Unclear', /Approximate amount/), 'Approx flagged'), need(!has(r, 'Confirmed', /3000/), 'Not Confirmed'))
    },
    {
      name: 'Client says they have no content yet',
      text: 'I need a 4-page website for my consulting firm. We do not have any content yet.',
      expect: (r) => all(need(has(r, 'Unclear', /does not exist yet/), 'No-content flagged'), need(qHas(r, /Who will create it/), 'Question who creates'))
    },
    {
      name: 'Bare "an app" asks what kind',
      text: 'We need an app for our gym members.',
      expect: (r) => all(need(has(r, 'Unclear', /Unspecified product/), 'Unspecified product'), need(qHas(r, /web, iOS, Android|website, web app/), 'Question asks kind'))
    },
    {
      name: 'Feature decision packs: payments, languages, login',
      text: 'Create an e-commerce website with online payments, multiple languages and user accounts.',
      expect: (r) => all(
        need(has(r, 'Missing', /Payments/), 'Payments follow-up'),
        need(has(r, 'Missing', /Languages/), 'Languages follow-up'),
        need(has(r, 'Missing', /User accounts/), 'Accounts follow-up'),
        need(has(r, 'Missing', /Catalogue/), 'Catalogue follow-up')
      )
    },
    {
      name: 'Existing platform mentioned as the old system',
      text: 'We are migrating from WordPress to a custom-built website.',
      expect: (r) => need(!has(r, 'Confirmed', /WordPress/), 'Old platform is not a requirement')
    },
    {
      name: 'Typographic quotes and odd spacing still verify',
      text: 'We need  a   \u201Cmodern\u201D website\u2014with a contact form.',
      expect: (r) => all(need(has(r, 'Confirmed', /Contact form/), 'Contact form Confirmed'), need(r.evidence_coverage_pct === 100, 'Coverage 100'))
    },
    {
      name: 'Messy multi-line chat message',
      text: 'hey!!\nneed a website for my yoga studio\n- home, about, class schedule pages\n- booking would be great\nmy sister will take the photos\nbudget is 800 euros\nlaunch before diwali',
      expect: (r) => all(need(has(r, 'Confirmed', /Website/), 'Website'), need(has(r, 'Confirmed', /Booking/), 'Booking'), need(has(r, 'Confirmed', /\u20AC|800 euros/i), 'Budget'), need(has(r, 'Unclear', /diwali/i), 'Diwali flagged'))
    },
    {
      name: 'Empty input is rejected, not analysed',
      raw: true,
      run: () => {
        try { BR.pipeline.analyze('   ', { today: TODAY }); return 'Should have thrown'; } catch (e) { return e.code === 'EMPTY' ? null : 'Wrong error code ' + e.code; }
      }
    },
    {
      name: 'Over-long input is rejected',
      raw: true,
      run: () => {
        try { BR.pipeline.analyze('x'.repeat(4001), { today: TODAY }); return 'Should have thrown'; } catch (e) { return e.code === 'TOO_LONG' ? null : 'Wrong error code ' + e.code; }
      }
    },
    {
      name: 'Gibberish never produces a Confirmed item',
      text: 'asdf qwer zxcv lorem ipsum',
      expect: (r) => all(need(r.status_counts.Confirmed === 0, 'Nothing Confirmed'), need(has(r, 'Missing', /Deliverable/), 'Deliverable Missing'))
    },
    {
      name: 'EVIDENCE GATE: invented quote is downgraded',
      raw: true,
      run: () => {
        const text = 'We need a website.';
        const r = BR.pipeline.finish(text, [
          { key: 'a', field: 'deliverables', status: 'Confirmed', category: 'Deliverable', text: 'Website', value: 'Website', quote: 'We need a website' },
          { key: 'b', field: 'features', status: 'Confirmed', category: 'Feature', text: 'Online payments', value: 'Online payments', quote: 'with Stripe checkout' },
          { key: 'c', field: 'features', status: 'Confirmed', category: 'Feature', text: 'Blog', value: 'Blog' }
        ], [], {});
        const pay = r.items.find((i) => i.text === 'Online payments');
        const blog = r.items.find((i) => i.text === 'Blog');
        return all(
          need(r.items.find((i) => i.text === 'Website').status === 'Confirmed', 'Real quote stays Confirmed'),
          need(pay.status === 'Unclear' && pay.reason, 'Invented quote downgraded with reason'),
          need(blog.status === 'Unclear', 'No quote downgraded'),
          need(r.gate.downgraded === 2, 'Gate counted 2 downgrades'),
          need(r.brief.markdown.indexOf('Online payments') === -1 || r.brief.sections[1].fields[1].value.indexOf('Online payments') === -1, 'Brief must not contain the invented feature')
        );
      }
    },
    {
      name: 'EVIDENCE GATE: junk model output cannot crash the pipeline',
      raw: true,
      run: () => {
        const r = BR.pipeline.finish('We need a website.', [null, 5, 'x', {}, { text: 42 }, { text: 'ok', status: 'Banana', category: 'Nope' }, { text: 'Real', status: 'Confirmed', quote: 'a website', category: 'Deliverable', field: 'deliverables', value: 'Website' }], [{ topic: 'x', quote_a: 'not there', quote_b: 'nor this' }], {});
        return all(
          need(r.items.length === 2, 'Only valid candidates survive, got ' + r.items.length),
          need(r.items.find((i) => i.text === 'ok').status === 'Unclear', 'Unknown status becomes Unclear'),
          need(r.contradictions.length === 0, 'Unverifiable contradiction dropped')
        );
      }
    },
    {
      name: 'Offsets point at the exact quote in the original text',
      text: 'We need a  modern\nwebsite with a contact form by 14 March 2027.',
      expect: (r, text) => {
        const bad = r.items.filter((i) => i.char_start != null && text.slice(i.char_start, i.char_end).toLowerCase().replace(/\s+/g, ' ') !== i.source_quote.toLowerCase().replace(/\s+/g, ' '));
        return bad.length ? 'Offset mismatch on: ' + bad.map((b) => b.text).join(', ') : null;
      }
    },
    {
      name: 'Questions: one per point, sorted High to Low, capped, deduplicated',
      text: 'Build a modern website quickly. It should look nice and professional, ASAP, and be fast.',
      expect: (r) => {
        const scores = r.questions.map((q) => q.priority_score);
        const sorted = scores.slice().sort((a, b) => b - a);
        const dupes = r.questions.length - new Set(r.questions.map((q) => q.question)).size;
        return all(
          need(JSON.stringify(scores) === JSON.stringify(sorted), 'Sorted by score'),
          need(r.questions.length <= 12, 'Capped at 12'),
          need(dupes === 0, 'No duplicate questions'),
          need(r.questions.filter((q) => q.qkey === 'deadline').length === 1, 'Exactly one deadline question for quickly + ASAP'),
          need(r.questions.every((q) => q.priority_score === q.scope_impact + q.dependency_impact + q.rework_risk), 'P = S + D + R'),
          need(r.questions.every((q) => ['High', 'Medium', 'Low'].includes(q.priority_label)), 'Labels')
        );
      }
    },
    {
      name: 'Determinism: same text, same result',
      raw: true,
      run: () => {
        const t = 'Build a modern 4-page WordPress site with a contact form. We will supply the photos. ASAP.';
        const a = BR.pipeline.analyze(t, { today: TODAY }), b = BR.pipeline.analyze(t, { today: TODAY });
        const strip = (r) => JSON.stringify({ i: r.items, q: r.questions, b: r.brief });
        return strip(a) === strip(b) ? null : 'Results differ between runs';
      }
    },
    {
      name: 'Sample request from the app analyses without errors',
      raw: true,
      run: () => {
        const r = BR.pipeline.analyze(BR.sample.text, { today: TODAY });
        return all(need(r.status_counts.Confirmed >= 5, 'Sample has confirmed items'), need(r.contradictions.length >= 1, 'Sample shows a contradiction'), need(r.questions.length >= 5, 'Sample has questions'), need(r.evidence_coverage_pct === 100, 'Coverage 100'));
      }
    }
  ];

  function run() {
    const results = [];
    let confirmedTotal = 0, verifiedTotal = 0;
    F.forEach((f) => {
      let err = null, r = null;
      try {
        if (f.raw) err = f.run();
        else { r = BR.pipeline.analyze(f.text, { today: TODAY }); err = f.expect(r, f.text); }
      } catch (e) { err = 'THREW: ' + (e && e.stack || e); }
      if (r) { confirmedTotal += r.gate.confirmed; verifiedTotal += r.gate.verified; }
      results.push({ name: f.name, ok: !err, err, text: f.text, r });
    });
    const passed = results.filter((x) => x.ok).length;
    const summary = {
      passed, total: results.length,
      confirmedTotal, verifiedTotal,
      unsupportedRate: confirmedTotal ? Math.round((1 - verifiedTotal / confirmedTotal) * 1000) / 10 : 0
    };
    return { results, summary };
  }

  window.BR_TESTS = { run, F, TODAY };
})();
