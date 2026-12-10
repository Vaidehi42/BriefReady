/* BriefReady engine · scoring.js
 * Question priority, P = S + D + R, computed here, never guessed by a model.
 *   S  scope impact       how much the size of the work changes with the answer (1-3)
 *   D  dependency impact  how many other decisions wait on the answer         (1-3)
 *   R  rework risk        how costly it is to find out the answer late        (1-3)
 * P = 8-9 High, 6-7 Medium, 3-5 Low. One visible table: edit it to re-tune.
 */
(function () {
  'use strict';
  const BR = (globalThis.BR = globalThis.BR || {});

  const TABLE = {
    deliverable: [3, 3, 3],
    conflict: [3, 3, 3],
    choice: [3, 3, 3],
    pages: [3, 2, 3],
    features: [3, 2, 3],
    technology: [2, 3, 3],
    payments: [2, 3, 3],
    products: [3, 2, 2],
    content: [2, 3, 3],
    deadline: [2, 3, 3],
    budget: [3, 2, 3],
    success: [2, 2, 3],
    hosting: [1, 3, 2],
    audience: [2, 2, 2],
    design: [2, 1, 3],
    languages: [3, 1, 2],
    roles: [3, 2, 2],
    booking: [3, 2, 2],
    cms: [2, 2, 2],
    mobile_platforms: [3, 3, 3],
    hedge: [2, 1, 2],
    'vague:Scope': [3, 1, 3],
    'vague:Technical': [2, 1, 2],
    'vague:Design': [1, 1, 3],
    'vague:Usability': [1, 1, 2],
    revisions: [1, 1, 2],
    support: [1, 1, 1],
    accessibility: [1, 1, 1]
  };
  const DEFAULT = [2, 2, 2];

  function lookup(qkey) {
    if (TABLE[qkey]) return TABLE[qkey];
    const prefix = String(qkey).split(':')[0];
    return TABLE[prefix] || DEFAULT;
  }

  function score(qkey, status, priority) {
    const validPriority = Array.isArray(priority) && priority.length === 3 && priority.every((n) => Number.isInteger(n) && n >= 1 && n <= 3);
    const t = validPriority ? priority : lookup(qkey);
    let [s, d, r] = t;
    if (status === 'Suggested') { s = Math.min(s, 1); d = Math.min(d, 1); r = Math.min(r, 2); }
    const p = s + d + r;
    return { scope_impact: s, dependency_impact: d, rework_risk: r, priority_score: p, priority_label: p >= 8 ? 'High' : p >= 6 ? 'Medium' : 'Low' };
  }

  BR.scoring = { TABLE, score };
})();
