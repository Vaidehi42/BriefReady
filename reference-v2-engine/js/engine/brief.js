/* BriefReady engine · brief.js
 * Builds the draft brief, the deliverables checklist and the Markdown export
 * from CONFIRMED items only. Every field that is not confirmed reads exactly
 * "To be confirmed". Nothing is inferred, summarised or rephrased by a model.
 */
(function () {
  'use strict';
  const BR = (window.BR = window.BR || {});
  const U = BR.util;
  const TBC = 'To be confirmed';

  // [section heading, [[field name, label, join mode]]]
  const LAYOUT = [
    ['Project overview', [['deliverables', 'Project type'], ['goal', 'Goal'], ['audience', 'Target users']]],
    ['Scope', [['pages', 'Pages'], ['features', 'Features'], ['quantities', 'Quantities'], ['outofscope', 'Out of scope']]],
    ['Content and design', [['content', 'Content provided by'], ['design', 'Design direction'], ['references', 'References']]],
    ['Technical', [['technology', 'Platform / technology'], ['hosting', 'Hosting and domain'], ['constraints', 'Constraints']]],
    ['Timeline and budget', [['deadline', 'Deadline'], ['budget', 'Budget'], ['revisions', 'Revisions'], ['success', 'Definition of done'], ['support', 'After-launch support']]]
  ];

  function fieldValue(name, cands) {
    const vals = U.uniq(cands.map((c) => c.value).filter(Boolean));
    if (!vals.length) return null;
    if (name === 'pages') {
      const list = cands.find((c) => c.text.indexOf('Pages listed:') === 0);
      const count = cands.find((c) => /\bpages?$|^Single page$/.test(c.value) && c.text.indexOf('Pages listed') !== 0 && !c.namedPage);
      const named = cands.filter((c) => c.namedPage).map((c) => c.value);
      const parts = [];
      if (count) parts.push(count.value);
      if (list) parts.push(list.value);
      else if (named.length) parts.push(named.join(', '));
      return parts.join(' \u2014 ');
    }
    return vals.join('; ');
  }

  function build(original, items, questions, counts) {
    const confirmed = items.filter((i) => i.status === 'Confirmed');
    const sections = LAYOUT.map(([heading, fields]) => ({
      heading,
      fields: fields.map(([name, label]) => {
        const cs = confirmed.filter((i) => i.field === name);
        const v = fieldValue(name, cs);
        return {
          key: name,
          label,
          value: v || TBC,
          status: v ? 'confirmed' : 'tbc',
          source_quotes: v ? U.uniq(cs.map((c) => c.source_quote)) : [],
          item_ids: cs.map((c) => c.id)
        };
      })
    }));
    // responsibilities that are not content/hosting: shown under content
    const other = confirmed.filter((i) => i.field === 'resp_other');
    if (other.length) {
      sections[2].fields.push({ key: 'resp_other', label: 'Other responsibilities', value: U.uniq(other.map((c) => c.value)).join('; '), status: 'confirmed', source_quotes: other.map((c) => c.source_quote), item_ids: other.map((c) => c.id) });
    }
    const deliv = confirmed.filter((i) => i.field === 'deliverables').map((i) => i.value);
    const title = deliv.length ? 'Draft brief: ' + U.uniq(deliv).join(' + ') : 'Draft project brief';
    const open = counts.Unclear + counts.Missing;
    const summary = 'Built only from what the request states. ' + counts.Confirmed + ' confirmed detail' + (counts.Confirmed === 1 ? '' : 's') + '; ' + open + ' point' + (open === 1 ? '' : 's') + ' still need the client\u2019s answer. Nothing here is assumed.';
    const tbc = sections.reduce((n, s) => n + s.fields.filter((f) => f.status === 'tbc').length, 0);
    const brief = { title, summary, sections, to_be_confirmed: tbc, markdown: '' };
    brief.markdown = toMarkdown({ original, brief, checklist: checklist(confirmed), items, questions });
    return brief;
  }

  function checklist(confirmed) {
    const out = [];
    const push = (t) => { if (t && !out.includes(t)) out.push(t); };
    confirmed.filter((i) => i.field === 'deliverables').forEach((i) => push('Deliver: ' + i.value));
    confirmed.filter((i) => i.field === 'pages').forEach((i) => push('Pages: ' + i.value));
    confirmed.filter((i) => i.field === 'features').forEach((i) => push('Feature: ' + i.value));
    confirmed.filter((i) => i.field === 'quantities').forEach((i) => push('Quantity: ' + i.value));
    confirmed.filter((i) => i.field === 'revisions').forEach((i) => push('Revisions: ' + i.value));
    confirmed.filter((i) => i.field === 'technology').forEach((i) => push('Use: ' + i.value));
    confirmed.filter((i) => i.field === 'constraints').forEach((i) => push('Meet: ' + i.value.replace(/^(Target|Accessibility|Compliance): /, '')));
    confirmed.filter((i) => i.category === 'Responsibility' && i.owner === 'Builder').forEach((i) => push('Builder provides: ' + U.cap(i.noun)));
    return out;
  }

  /** Re-render Markdown from (possibly edited) brief, checklist and questions. */
  function toMarkdown(d) {
    const L = [];
    L.push('# ' + d.brief.title, '', '_' + d.brief.summary + '_', '');
    d.brief.sections.forEach((s) => {
      L.push('## ' + s.heading, '');
      s.fields.forEach((f) => L.push('- **' + f.label + ':** ' + (String(f.value || '').trim() || TBC)));
      L.push('');
    });
    L.push('## Deliverables checklist', '');
    if (d.checklist.length) d.checklist.forEach((c) => L.push('- [' + (c && c.done ? 'x' : ' ') + '] ' + (c && typeof c === 'object' ? c.text : c)));
    else L.push('- Nothing is confirmed yet.');
    L.push('');
    const open = (d.items || []).filter((i) => i.status === 'Unclear' || i.status === 'Missing');
    if (open.length) {
      L.push('## Open points', '');
      open.forEach((i) => L.push('- **' + i.status + ':** ' + i.text + (i.source_quote ? ' \u2014 \u201C' + i.source_quote + '\u201D' : '')));
      L.push('');
    }
    if ((d.questions || []).length) {
      L.push('## Questions for the client', '');
      d.questions.forEach((q, n) => L.push((n + 1) + '. ' + (q.priority_label ? '[' + q.priority_label + '] ' : '') + q.question));
      L.push('');
    }
    L.push('## Original request', '');
    String(d.original || '').split(/\r?\n/).forEach((l) => L.push('> ' + l));
    L.push('');
    return L.join('\n');
  }

  /** Plain list of questions, ready to paste into an email or chat. */
  function questionsText(questions, greeting) {
    const L = [greeting || 'Hi, before I start, could you help me with a few questions about the project?', ''];
    questions.forEach((q, n) => L.push((n + 1) + '. ' + q.question));
    L.push('', 'Thanks!');
    return L.join('\n');
  }

  BR.brief = { build, checklist, toMarkdown, questionsText, TBC };
})();
