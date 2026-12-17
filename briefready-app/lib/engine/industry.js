/* Shared industry intelligence for browser and server analysis. */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
  const KNOWLEDGE = require('./industry-packs.json');
  const PACKS = KNOWLEDGE.industries;
  const BY_ID = new Map(PACKS.map((pack) => [pack.id, pack]));
  const GENERAL = BY_ID.get('general');

  function matches(patterns, text) {
    const source = typeof text === 'string' ? text : '';
    const found = [];
    (patterns || []).forEach((pattern) => {
      const re = new RegExp(pattern, 'gi');
      const match = re.exec(source);
      if (match) found.push({ start: match.index, end: match.index + match[0].length, text: match[0] });
    });
    return found.sort((a, b) => a.start - b.start);
  }

  function evaluate(pack, text) {
    const strong = matches(pack.detection.strong, text);
    const deliverables = matches(pack.detection.deliverables, text);
    const objectives = matches(pack.detection.objectives, text);
    const terminology = matches(pack.detection.terminology, text);
    const groups = [deliverables.length > 0, objectives.length > 0, terminology.length > 0].filter(Boolean).length;
    const score = (strong.length * 5) + (deliverables.length ? 3 : 0) + (objectives.length ? 2 : 0) + (terminology.length ? 1 : 0);
    return {
      pack,
      strong,
      deliverables,
      objectives,
      terminology,
      groups,
      score,
      matched: strong.length > 0 || (score >= 3 && groups >= 2),
    };
  }

  function detect(text, override) {
    const evaluated = PACKS.filter((pack) => pack.id !== 'general')
      .map((pack) => evaluate(pack, text))
      .filter((entry) => entry.matched)
      .sort((a, b) => b.score - a.score || a.pack.id.localeCompare(b.pack.id));
    const requested = typeof override === 'string' && override !== 'auto' ? BY_ID.get(override) : null;
    const primary = requested || (evaluated[0] && evaluated[0].pack) || GENERAL;
    const secondaries = requested && requested.id === 'general' ? [] : evaluated
      .map((entry) => entry.pack.id)
      .filter((id) => id !== primary.id)
      .slice(0, 2);
    return {
      primary_industry: primary.id,
      secondary_industries: secondaries,
      detection_method: requested ? 'manual' : 'automatic',
      knowledge_pack_version: KNOWLEDGE.version,
      active_industries: [primary.id, ...secondaries],
      scores: evaluated.map((entry) => ({ id: entry.pack.id, score: entry.score })),
    };
  }

  function getPack(id) {
    return BY_ID.get(id) || GENERAL;
  }

  function activePacks(metadata) {
    const ids = metadata && Array.isArray(metadata.active_industries)
      ? metadata.active_industries
      : [metadata && metadata.primary_industry || 'general'];
    const seen = new Set();
    return ids.map(getPack).filter((pack) => {
      if (pack.id === 'general' || seen.has(pack.id)) return false;
      seen.add(pack.id);
      return true;
    });
  }

  function catalog() {
    return PACKS.map((pack) => ({ id: pack.id, name: pack.name }));
  }

  function labelFor(id) {
    return getPack(id).name;
  }

  function negatedAt(text, start) {
    const window = text.slice(Math.max(0, start - 42), start);
    const cut = Math.max(window.lastIndexOf('.'), window.lastIndexOf(';'), window.lastIndexOf('\n'));
    const clause = cut >= 0 ? window.slice(cut + 1) : window;
    return Boolean(BR.vocab.isNegatedBefore(clause));
  }

  function firstPositive(patterns, text) {
    return matches(patterns, text).find((m) => !negatedAt(text, m.start));
  }

  function extract(ctx) {
    const packs = activePacks(ctx.industry);
    packs.forEach((pack) => {
      const primarySignal = firstPositive(pack.detection.strong, ctx.text)
        || firstPositive(pack.detection.deliverables, ctx.text)
        || firstPositive(pack.detection.objectives, ctx.text);
      if (
        pack.deliverable_label &&
        primarySignal &&
        !ctx.cands.some((item) => item.status === 'Confirmed' && item.field === 'deliverables' && item.value === pack.deliverable_label)
      ) {
        ctx.add({
          key: 'deliverable',
          field: 'deliverables',
          status: 'Confirmed',
          category: 'Deliverable',
          text: pack.deliverable_label,
          value: pack.deliverable_label,
          start: primarySignal.start,
          end: primarySignal.end,
          industry_id: pack.id,
          origin: 'industry',
        });
      }

      pack.extractions.forEach((rule) => {
        const hit = firstPositive(rule.patterns, ctx.text);
        if (!hit) return;
        const key = 'industry:' + pack.id + ':' + rule.id;
        if (ctx.hasKey(key)) return;
        const value = hit.text.trim().replace(/\s+/g, ' ').slice(0, 120);
        ctx.add({
          key,
          qkey: key,
          field: 'industry:' + pack.id + ':' + rule.brief_field,
          status: 'Confirmed',
          category: rule.category,
          text: rule.label + ': ' + value,
          value,
          start: hit.start,
          end: hit.end,
          industry_id: pack.id,
          origin: 'industry',
        });
      });

      pack.ambiguities.forEach((rule) => {
        const hit = matches([rule.pattern], ctx.text)[0];
        if (!hit) return;
        const key = 'industry-ambiguity:' + pack.id + ':' + rule.id;
        if (ctx.hasKey(key)) return;
        ctx.add({
          key,
          qkey: key,
          field: null,
          status: 'Unclear',
          category: pack.categories[0] || 'Decision',
          text: rule.text,
          reason: rule.reason,
          question: rule.question,
          priority: rule.priority,
          start: hit.start,
          end: hit.end,
          industry_id: pack.id,
          origin: 'industry',
        });
      });

      const addSuggestion = (rule, kind) => {
        if (!matches(rule.when, ctx.text).length) return false;
        const key = 'industry-' + kind + ':' + pack.id + ':' + rule.id;
        if (ctx.hasKey(key)) return true;
        ctx.add({
          key,
          qkey: key,
          field: null,
          status: 'Suggested',
          category: pack.categories[0] || 'Decision',
          text: rule.text,
          reason: rule.reason,
          noQuestion: true,
          industry_id: pack.id,
          origin: 'industry',
        });
        return true;
      };
      pack.risks.forEach((rule) => addSuggestion(rule, 'risk'));
      pack.best_practices.forEach((rule) => addSuggestion(rule, 'practice'));
    });
  }

  function missing(ctx) {
    const handledKeys = new Set();
    ctx.industryHandledKeys = handledKeys;
    activePacks(ctx.industry).forEach((pack) => {
      pack.conditional_requirements.forEach((rule) => {
        if (!matches(rule.when, ctx.text).length) return;
        (rule.supersedes || []).forEach((key) => handledKeys.add(key));
        const textSuppliesRequirement = matches(rule.satisfied_by, ctx.text).length > 0;
        const aiSuppliesRequirement = ctx.cands.some((item) =>
          item.origin === 'ai' &&
          item.status === 'Confirmed' &&
          item.quote &&
          matches(rule.satisfied_by, item.quote).length > 0
        );
        if (textSuppliesRequirement || aiSuppliesRequirement) return;
        const key = 'industry:' + pack.id + ':' + rule.id;
        if (ctx.hasKey(key)) return;
        ctx.add({
          key,
          qkey: key,
          field: null,
          status: 'Missing',
          category: rule.category,
          text: rule.label + ': not specified',
          reason: rule.reason,
          question: pack.question_templates[rule.id] || rule.question,
          priority: pack.priority_rules[rule.id] || rule.priority,
          start: null,
          end: null,
          industry_id: pack.id,
          origin: 'industry',
        });
      });
    });
  }

  function addContradictions(ctx, downgrade) {
    activePacks(ctx.industry).forEach((pack) => {
      pack.contradiction_rules.forEach((rule) => {
        const left = matches(rule.left, ctx.text)[0];
        const right = matches(rule.right, ctx.text)[0];
        if (!left || !right || (left.start === right.start && left.end === right.end)) return;
        if (ctx.contras.some((item) => item.topic.toLowerCase() === rule.topic.toLowerCase())) return;
        const a = { start: left.start, end: left.end, quote: ctx.text.slice(left.start, left.end) };
        const b = { start: right.start, end: right.end, quote: ctx.text.slice(right.start, right.end) };
        ctx.contras.push({
          topic: rule.topic,
          quote_a: a.quote,
          quote_b: b.quote,
          start_a: a.start,
          end_a: a.end,
          start_b: b.start,
          end_b: b.end,
          question: rule.question,
        });
        [a, b].forEach((span) => {
          const item = ctx.cands.find((candidate) => candidate.start === span.start && candidate.status === 'Confirmed');
          if (item) downgrade(item, 'Conflicts with another statement in the request (' + rule.topic + ').', { qkey: 'conflict:' + rule.topic, noQuestion: true });
        });
      });
    });
  }

  function briefFields(metadata, items) {
    const fields = [];
    activePacks(metadata).forEach((pack) => {
      pack.brief_fields.forEach((field) => {
        const engineField = 'industry:' + pack.id + ':' + field.id;
        const key = 'industry:' + pack.id + ':' + field.id;
        const relevant = items.some((item) => item.field === engineField || item.key === key);
        if (relevant && !fields.some((item) => item.id === engineField)) {
          fields.push({ id: engineField, label: field.label, engine_field: engineField, industry_id: pack.id });
        }
      });
    });
    return fields;
  }

  function promptContext(text, override) {
    const metadata = detect(text, override);
    const selectedPacks = activePacks(metadata);
    const packs = (selectedPacks.length ? selectedPacks : [GENERAL]).map((pack) => ({
      id: pack.id,
      name: pack.name,
      terminology: pack.synonyms,
      categories: pack.categories,
      essential_information: pack.essential_information,
      conditional_requirements: pack.conditional_requirements.map((rule) => ({
        id: rule.id,
        label: rule.label,
        when: rule.when,
        satisfied_by: rule.satisfied_by,
      })),
      ambiguities: pack.ambiguities.map(({ id, text: label, question }) => ({ id, label, question })),
      deliverables: pack.deliverables,
      risks: pack.risks.map(({ id, text: label }) => ({ id, label })),
      dependencies: pack.dependencies,
      best_practices: pack.best_practices.map(({ id, text: label }) => ({ id, label })),
    }));
    return {
      primary_industry: { id: metadata.primary_industry, name: labelFor(metadata.primary_industry) },
      secondary_industries: metadata.secondary_industries.map((id) => ({ id, name: labelFor(id) })),
      detection_method: metadata.detection_method,
      knowledge_pack_version: metadata.knowledge_pack_version,
      packs,
    };
  }

  BR.industry = {
    version: KNOWLEDGE.version,
    catalog,
    detect,
    getPack,
    labelFor,
    extract,
    missing,
    addContradictions,
    briefFields,
    promptContext,
    isIndustryId: (id) => BY_ID.has(id),
  };
})();
