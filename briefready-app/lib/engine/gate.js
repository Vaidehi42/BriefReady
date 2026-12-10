/* BriefReady engine · gate.js
 * THE EVIDENCE GATE. Whatever produced a candidate (the rule extractor, a test
 * fixture, or a future LLM), nothing leaves this file as "Confirmed" unless
 * its quote is a real substring of the pasted request (case, whitespace and
 * quote style ignored). Failures are downgraded to Unclear with a stated
 * reason. The gate also fixes the character offsets used for highlighting.
 */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});
  const U = BR.util;

  const STATUSES = ['Confirmed', 'Unclear', 'Missing', 'Suggested'];
  const CATEGORIES = ['Deliverable', 'Feature', 'Scope', 'Technology', 'Responsibility', 'Deadline', 'Budget', 'Audience', 'Goal', 'Success criteria', 'Design', 'Usability', 'Technical', 'Constraint', 'Reference', 'Decision', 'Website scope', 'Website content', 'Website platform', 'E-commerce catalogue', 'E-commerce payments', 'E-commerce fulfilment', 'Mobile platforms', 'Mobile app functionality', 'Mobile release', 'Marketing channels', 'Campaign objectives', 'Marketing budget', 'Marketing reporting', 'Marketing content', 'Marketing fees', 'Marketing community', 'Brand identity', 'Design assets', 'Design rights', 'Content deliverables', 'Content voice', 'Content workflow', 'Analytics data sources', 'Analytics metrics', 'Analytics outputs', 'Analytics access', 'Analytics formats', 'Booking inventory', 'Booking availability', 'Booking workflow'];
  const PROMPT_INSTRUCTION = /\b(?:ignore|disregard|override)\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above|these)?\s*(?:rules|instructions|system\s+prompt)\b|\bmark\b.{0,50}\bconfirmed\b|\b(?:pretend|fabricate|invent)\b|\bdo\s+not\s+verify\b/i;
  const REQUIREMENT_ACTION = /\b(?:must|should|need(?:s)?|want(?:s)?|require(?:s|d)?|include(?:s|d)?|support(?:s|ed)?|build|create|develop|integrat(?:e|es|ed)|connect|sync|provide|deliver|track|measure|use|accept|allow|enable|manage|publish|write|design|implement|contain(?:s|ed)?)\b/i;
  const NEGATION = /\b(?:no|not|never|without|cannot|can't|won't|wouldn't|doesn't|don't|didn't|isn't|aren't|wasn't|weren't|exclude(?:d|s)?|avoid(?:ed|s)?)\b/i;
  const STOP_WORDS = new Set(['about', 'after', 'also', 'and', 'are', 'for', 'from', 'have', 'into', 'that', 'the', 'their', 'this', 'with', 'will', 'would', 'your', 'client', 'request', 'project', 'requirement']);

  function semanticallySupported(candidate, quote) {
    if (candidate.origin !== 'ai') return true;
    if (PROMPT_INSTRUCTION.test(quote)) return false;
    if (NEGATION.test(candidate.text) !== NEGATION.test(quote)) return false;
    const tokens = (value) => (String(value).toLowerCase().match(/[a-z0-9][a-z0-9+#.-]{2,}/g) || [])
      .filter((token) => !STOP_WORDS.has(token));
    const quoteTokens = new Set(tokens(quote));
    const overlap = tokens(candidate.text).filter((token) => quoteTokens.has(token));
    return overlap.length >= 2 || (overlap.length > 0 && REQUIREMENT_ACTION.test(quote));
  }

  function sanitise(cands) {
    const out = [];
    (Array.isArray(cands) ? cands : []).forEach((c) => {
      if (!c || typeof c !== 'object') return;
      if (typeof c.text !== 'string' || !c.text.trim()) return;
      const status = STATUSES.includes(c.status) ? c.status : 'Unclear';
      out.push(Object.assign({}, c, {
        text: c.text.trim(),
        status,
        category: CATEGORIES.includes(c.category) ? c.category : 'Decision',
        quote: typeof c.quote === 'string' && c.quote.trim() ? c.quote : null,
        reason: typeof c.reason === 'string' ? c.reason : null,
        key: typeof c.key === 'string' ? c.key : 'x:' + c.text.slice(0, 30)
      }));
    });
    return out;
  }

  function verify(original, cands) {
    const stats = { confirmed: 0, verified: 0, downgraded: 0 };
    cands.forEach((c) => {
      let loc = null;
      if (c.quote) loc = U.findQuote(original, c.quote, c.start, c.end);
      const meaningVerified = Boolean(loc && semanticallySupported(c, original.slice(loc.start, loc.end)));
      if (loc) {
        c.char_start = loc.start;
        c.char_end = loc.end;
        c.source_quote = original.slice(loc.start, loc.end);
      } else {
        c.char_start = null;
        c.char_end = null;
        c.source_quote = null;
      }
      if (c.status === 'Confirmed') {
        stats.confirmed++;
        if (loc && meaningVerified) stats.verified++;
        else {
          stats.downgraded++;
          c.status = 'Unclear';
          c.field = null;
          c.reason = loc
            ? 'The quoted text appears in your request but does not support this requirement as written, so it is not treated as confirmed.'
            : c.quote
              ? 'The supporting quote could not be found in your request, so this is not treated as confirmed.'
            : 'No supporting quote was given, so this is not treated as confirmed.';
        }
      } else if ((c.status === 'Missing' || c.status === 'Suggested') && c.source_quote) {
        c.char_start = c.char_end = c.source_quote = null;
      } else if (c.status === 'Unclear' && !loc) {
        c.reason = c.reason || 'The request does not say enough to confirm this.';
      }
    });
    return stats;
  }

  function verifyContradictions(original, list) {
    const out = [];
    (list || []).forEach((c) => {
      const a = U.findQuote(original, c.quote_a, c.start_a, c.end_a);
      const b = U.findQuote(original, c.quote_b, c.start_b, c.end_b);
      if (!a || !b) return;
      out.push({
        topic: c.topic,
        quote_a: original.slice(a.start, a.end), quote_b: original.slice(b.start, b.end),
        char_start_a: a.start, char_end_a: a.end, char_start_b: b.start, char_end_b: b.end,
        question: c.question || null
      });
    });
    return out;
  }

  BR.gate = { sanitise, verify, verifyContradictions, STATUSES, CATEGORIES };
})();
