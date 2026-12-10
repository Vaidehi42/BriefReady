/* BriefReady engine · gate.js
 * THE EVIDENCE GATE. Whatever produced a candidate (the rule extractor, a test
 * fixture, or a future LLM), nothing leaves this file as "Confirmed" unless
 * its quote is a real substring of the pasted request (case, whitespace and
 * quote style ignored). Failures are downgraded to Unclear with a stated
 * reason. The gate also fixes the character offsets used for highlighting.
 */
(function () {
  'use strict';
  const BR = (window.BR = window.BR || {});
  const U = BR.util;

  const STATUSES = ['Confirmed', 'Unclear', 'Missing', 'Suggested'];
  const CATEGORIES = ['Deliverable', 'Feature', 'Scope', 'Technology', 'Responsibility', 'Deadline', 'Budget', 'Audience', 'Goal', 'Success criteria', 'Design', 'Usability', 'Technical', 'Constraint', 'Reference', 'Decision'];

  /** Clean untrusted candidate objects: unknown statuses/categories fixed, junk dropped. */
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

  /** Verify every quote against the original text. */
  function verify(original, cands) {
    const stats = { confirmed: 0, verified: 0, downgraded: 0 };
    cands.forEach((c) => {
      let loc = null;
      if (c.quote) loc = U.findQuote(original, c.quote, c.start, c.end);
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
        if (loc) stats.verified++;
        else {
          stats.downgraded++;
          c.status = 'Unclear';
          c.field = null;
          c.reason = c.quote
            ? 'The supporting quote could not be found in your request, so this is not treated as confirmed.'
            : 'No supporting quote was given, so this is not treated as confirmed.';
        }
      } else if ((c.status === 'Missing' || c.status === 'Suggested') && c.source_quote) {
        // missing items point at nothing in the text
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
      if (!a || !b) return; // an unverifiable contradiction is dropped, never invented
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
