/* BriefReady · store.js
 * Persistence through the platform Table API (table "analyses").
 * Every call checks response.ok. Failures are surfaced to the caller, never
 * swallowed, and never retried as a different kind of request.
 */
(function () {
  'use strict';
  const BR = (window.BR = window.BR || {});
  const T = 'tables/analyses';
  const JSON_HEADERS = { 'Content-Type': 'application/json' };

  async function check(res, what) {
    if (!res.ok) {
      const e = new Error(what + ' failed (' + res.status + ')');
      e.status = res.status;
      throw e;
    }
    return res;
  }

  function parse(s, fallback) {
    try { return s ? JSON.parse(s) : fallback; } catch (e) { return fallback; }
  }

  const store = {
    async list() {
      const res = await check(await fetch(T + '?limit=100'), 'Loading history');
      const body = await res.json();
      return (body.data || []).slice().sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    },
    async get(id) {
      const res = await check(await fetch(T + '/' + encodeURIComponent(id)), 'Loading review');
      const rec = await res.json();
      return { record: rec, result: parse(rec.result_json, null), edits: parse(rec.edits_json, null) };
    },
    async create(result, edits, source) {
      const c = result.status_counts;
      const res = await check(await fetch(T, {
        method: 'POST', headers: JSON_HEADERS,
        body: JSON.stringify({
          title: edits.title || result.brief.title,
          original_text: result.original_text,
          result_json: JSON.stringify(result),
          edits_json: JSON.stringify(edits),
          source: source || 'paste',
          confirmed_count: c.Confirmed, unclear_count: c.Unclear, missing_count: c.Missing,
          question_count: result.questions.length,
          needs_manual_review: !!result.needs_manual_review
        })
      }), 'Saving review');
      return res.json();
    },
    async saveEdits(id, edits) {
      await check(await fetch(T + '/' + encodeURIComponent(id), {
        method: 'PATCH', headers: JSON_HEADERS,
        body: JSON.stringify({ edits_json: JSON.stringify(edits), title: edits.title })
      }), 'Saving edits');
    },
    async remove(id) {
      await check(await fetch(T + '/' + encodeURIComponent(id), { method: 'DELETE' }), 'Deleting review');
    }
  };

  BR.store = store;
})();
