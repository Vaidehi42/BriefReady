/* BriefReady · app.js
 * UI controller. All analysis comes from BR.pipeline (js/engine/*); all
 * persistence goes through BR.store (Table API). This file only renders state
 * and records the user's edits.
 */
(function () {
  'use strict';
  const BR = window.BR;
  const U = BR.util;
  const esc = U.esc;
  const TBC = BR.brief.TBC;
  const $ = (id) => document.getElementById(id);
  const q = (s) => '\u201C' + s + '\u201D';

  const S = {
    result: null,
    edits: null,
    recordId: null,
    source: 'paste',
    tab: 'review',
    filter: 'all',
    activeId: null,
    saveTimer: null,
    saving: false,
    dirty: false
  };

  /* ================= helpers ================= */
  let toastTimer;
  function toast(msg, isErr) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.toggle('err', !!isErr);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  async function copyText(text, label) {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else throw new Error('no clipboard api');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      document.body.removeChild(ta);
      if (!ok) { toast('Copy was blocked by the browser. Select the text and press Ctrl+C.', true); return; }
    }
    toast((label || 'Text') + ' copied');
  }

  function autosize(el) { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight + 2, 40) + 'px'; }
  function autosizeAll(root) { root.querySelectorAll('textarea.auto').forEach(autosize); }
  function fmtDate(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ================= save state ================= */
  function setSave(state, msg) {
    const el = $('saveState');
    el.hidden = !state;
    el.className = 'save-state ' + (state || '');
    el.textContent = msg || '';
  }

  function touch() {
    S.dirty = true;
    setSave('', 'Saving\u2026');
    $('saveState').hidden = false;
    clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(flushSave, 700);
  }

  async function flushSave() {
    clearTimeout(S.saveTimer);
    if (!S.result || !S.dirty || S.saving) return;
    S.saving = true;
    try {
      S.dirty = false;
      if (S.recordId) await BR.store.saveEdits(S.recordId, S.edits);
      else {
        const rec = await BR.store.create(S.result, S.edits, S.source);
        S.recordId = rec.id;
        history.replaceState(null, '', '#r=' + rec.id);
      }
      setSave('ok', 'All changes saved');
    } catch (e) {
      S.dirty = true;
      setSave('err', 'Not saved \u2014 click to retry');
      $('saveState').style.cursor = 'pointer';
    } finally {
      S.saving = false;
    }
  }
  $('saveState').addEventListener('click', () => { if (S.dirty) flushSave(); });
  window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ================= views ================= */
  function showInput() {
    $('inputView').hidden = false;
    $('resultView').hidden = true;
    $('newBtn').hidden = true;
    setSave(null);
    window.scrollTo(0, 0);
    loadHistory();
  }
  function showResult() {
    $('inputView').hidden = true;
    $('resultView').hidden = false;
    $('newBtn').hidden = false;
    window.scrollTo(0, 0);
  }

  /* ================= edits model ================= */
  function freshEdits(result) {
    const fields = {};
    result.brief.sections.forEach((s) => s.fields.forEach((f) => { fields[f.key] = f.value; }));
    return {
      title: result.brief.title,
      summary: result.brief.summary,
      fields,
      checklist: result.deliverables_checklist.map((t, n) => ({ id: 'k' + n, text: t, done: false })),
      questions: result.questions.map((x) => ({ id: x.id, text: x.question, include: true, label: x.priority_label, score: x.priority_score, item: x.linked_item_id || null, contra: x.linked_contradiction_id || null })),
      seq: 100
    };
  }
  function normaliseEdits(e, result) {
    const base = freshEdits(result);
    if (!e || typeof e !== 'object') return base;
    return {
      title: typeof e.title === 'string' ? e.title : base.title,
      summary: typeof e.summary === 'string' ? e.summary : base.summary,
      fields: Object.assign({}, base.fields, e.fields || {}),
      checklist: Array.isArray(e.checklist) ? e.checklist : base.checklist,
      questions: Array.isArray(e.questions) ? e.questions : base.questions,
      seq: e.seq || 100
    };
  }

  function currentBrief() {
    const sections = S.result.brief.sections.map((s) => ({
      heading: s.heading,
      fields: s.fields.map((f) => ({ key: f.key, label: f.label, value: (S.edits.fields[f.key] || '').trim() || TBC }))
    }));
    return { title: S.edits.title.trim() || 'Draft project brief', summary: S.edits.summary.trim(), sections };
  }
  function selectedQuestions() {
    return S.edits.questions.filter((x) => x.include && x.text.trim()).map((x) => ({ priority_label: x.label || '', question: x.text.trim() }));
  }
  function markdown() {
    return BR.brief.toMarkdown({
      original: S.result.original_text,
      brief: currentBrief(),
      checklist: S.edits.checklist.filter((c) => c.text.trim()).map((c) => ({ text: c.text.trim(), done: !!c.done })),
      items: S.result.items,
      questions: selectedQuestions()
    });
  }

  /* ================= analyze ================= */
  function setError(msg) { $('inputError').textContent = msg || ''; }

  async function runAnalysis(text, source) {
    setError('');
    let result;
    try {
      result = BR.pipeline.analyze(text);
    } catch (e) {
      setError(e.message || 'Could not analyse this request.');
      $('requestText').focus();
      return;
    }
    S.result = result;
    S.edits = freshEdits(result);
    S.recordId = null;
    S.source = source || 'paste';
    S.tab = 'review'; S.filter = 'all'; S.activeId = null; S.dirty = false;
    renderResult();
    showResult();
    history.replaceState(null, '', location.pathname + location.search);
    setSave('', 'Saving\u2026'); $('saveState').hidden = false;
    try {
      const rec = await BR.store.create(result, S.edits, S.source);
      S.recordId = rec.id;
      history.replaceState(null, '', '#r=' + rec.id);
      setSave('ok', 'Saved to your history');
    } catch (e) {
      S.dirty = true;
      setSave('err', 'Not saved \u2014 click to retry');
      $('saveState').style.cursor = 'pointer';
    }
  }

  async function openRecord(id) {
    try {
      const { result, edits } = await BR.store.get(id);
      if (!result || !result.items) throw new Error('This saved review is unreadable.');
      S.result = result;
      S.edits = normaliseEdits(edits, result);
      S.recordId = id; S.source = 'paste'; S.tab = 'review'; S.filter = 'all'; S.activeId = null; S.dirty = false;
      renderResult();
      showResult();
      setSave('ok', 'Saved');
    } catch (e) {
      toast(e.status === 404 ? 'That review no longer exists.' : 'Could not open that review.', true);
      history.replaceState(null, '', location.pathname + location.search);
      showInput();
    }
  }

  /* ================= history ================= */
  async function loadHistory() {
    const sec = $('historySection'), list = $('historyList');
    try {
      const rows = await BR.store.list();
      if (!rows.length) { sec.hidden = true; return; }
      sec.hidden = false;
      $('historyNote').textContent = rows.length + ' saved';
      list.innerHTML = rows.map((r) => (
        '<li class="h-item"><button type="button" class="h-open" data-open="' + esc(r.id) + '">' +
        '<span class="h-title">' + esc(r.title || 'Untitled brief') + '</span>' +
        '<span class="h-snip">' + esc((r.original_text || '').replace(/\s+/g, ' ')) + '</span>' +
        '<span class="h-meta"><span class="badge badge-Confirmed">' + (r.confirmed_count || 0) + ' confirmed</span>' +
        '<span class="badge badge-Unclear">' + (r.unclear_count || 0) + ' unclear</span>' +
        '<span class="badge badge-Missing">' + (r.missing_count || 0) + ' missing</span>' +
        '<span>' + esc(fmtDate(r.created_at)) + '</span></span></button>' +
        '<button type="button" class="btn btn-danger btn-sm" data-del="' + esc(r.id) + '" aria-label="Delete this review"><i class="fa-regular fa-trash-can"></i></button></li>'
      )).join('');
    } catch (e) {
      sec.hidden = false;
      $('historyNote').textContent = 'History could not be loaded.';
      list.innerHTML = '';
    }
  }
  $('historyList').addEventListener('click', async (ev) => {
    const open = ev.target.closest('[data-open]');
    const del = ev.target.closest('[data-del]');
    if (open) return openRecord(open.dataset.open);
    if (del) {
      if (!window.confirm('Delete this saved review? This cannot be undone.')) return;
      try { await BR.store.remove(del.dataset.del); toast('Review deleted'); loadHistory(); }
      catch (e) { toast('Could not delete the review.', true); }
    }
  });

  /* ================= result rendering ================= */
  function renderResult() {
    renderSummary();
    renderOriginal();
    renderReview();
    renderBrief();
    renderChecklist();
    renderQuestions();
    renderExport();
    renderTabs();
    const n = $('notice');
    if (S.result.needs_manual_review) {
      n.hidden = false; n.className = 'notice err';
      n.innerHTML = '<strong>Nothing could be extracted.</strong> The request does not contain recognisable project details. Try adding what should be built, for whom, by when. You can still use the questions below.';
    } else n.hidden = true;
  }

  function renderSummary() {
    const c = S.result.status_counts;
    $('summaryBar').innerHTML =
      '<div class="stat Confirmed"><b>' + c.Confirmed + '</b><span>Confirmed</span><small>stated in the request</small></div>' +
      '<div class="stat Unclear"><b>' + c.Unclear + '</b><span>Unclear</span><small>wording needs clarifying</small></div>' +
      '<div class="stat Missing"><b>' + c.Missing + '</b><span>Missing</span><small>decisions not made</small></div>' +
      '<div class="stat conflict"><b>' + S.result.contradictions.length + '</b><span>Contradictions</span><small>request disagrees with itself</small></div>' +
      '<div class="stat cov"><b>' + S.result.evidence_coverage_pct + '%</b><span>Evidence coverage</span><small>confirmed points with a verified quote</small></div>';
  }

  /* ---- original text with highlights ---- */
  function renderOriginal() {
    const text = S.result.original_text;
    const ranges = [];
    S.result.items.forEach((i) => {
      if (i.char_start != null && (i.status === 'Confirmed' || i.status === 'Unclear')) ranges.push({ s: i.char_start, e: i.char_end, type: i.status, id: i.id });
    });
    S.result.contradictions.forEach((c) => {
      ranges.push({ s: c.char_start_a, e: c.char_end_a, type: 'conflict', id: c.id });
      ranges.push({ s: c.char_start_b, e: c.char_end_b, type: 'conflict', id: c.id });
    });
    const bounds = U.uniq([0, text.length].concat(ranges.flatMap((r) => [r.s, r.e]))).filter((n) => n >= 0 && n <= text.length).sort((a, b) => a - b);
    let html = '';
    for (let k = 0; k < bounds.length - 1; k++) {
      const a = bounds[k], b = bounds[k + 1];
      const cover = ranges.filter((r) => r.s <= a && r.e >= b);
      const seg = esc(text.slice(a, b));
      if (!cover.length) { html += seg; continue; }
      const type = cover.some((r) => r.type === 'conflict') ? 'conflict' : cover.some((r) => r.type === 'Unclear') ? 'Unclear' : 'Confirmed';
      const ids = U.uniq(cover.map((r) => r.id));
      html += '<mark class="m-' + type + '" data-ids="' + ids.join(' ') + '" tabindex="0" role="button" title="Show the matching point">' + seg + '</mark>';
    }
    $('originalText').innerHTML = html;
    applyActive(false);
  }

  function applyActive(scrollMark) {
    document.querySelectorAll('#originalText mark').forEach((m) => {
      const on = S.activeId && m.dataset.ids.split(' ').includes(S.activeId);
      m.classList.toggle('active', !!on);
      if (on && scrollMark) m.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    document.querySelectorAll('#panel-review .item').forEach((el) => el.classList.toggle('active', el.dataset.id === S.activeId));
  }

  function selectPoint(id, from) {
    S.activeId = id;
    if (from === 'mark') {
      if (S.tab !== 'review') { S.tab = 'review'; renderTabs(); }
      const ensure = S.filter !== 'all' && !itemMatchesFilter(id);
      if (ensure) { S.filter = 'all'; renderReview(); }
      applyActive(false);
      const el = document.getElementById('item-' + id);
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else {
      applyActive(true);
    }
  }
  function itemMatchesFilter(id) {
    if (S.filter === 'all') return true;
    if (S.filter === 'conflict') return id.charAt(0) === 'c';
    const it = S.result.items.find((i) => i.id === id);
    return it && it.status === S.filter;
  }

  $('originalText').addEventListener('click', (ev) => {
    const m = ev.target.closest('mark');
    if (!m) return;
    const ids = m.dataset.ids.split(' ');
    const at = ids.indexOf(S.activeId);
    selectPoint(ids[(at + 1) % ids.length], 'mark');
  });
  $('originalText').addEventListener('keydown', (ev) => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.tagName === 'MARK') { ev.preventDefault(); ev.target.click(); }
  });

  /* ---- review tab ---- */
  function renderReview() {
    const r = S.result, c = r.status_counts;
    const filters = [['all', 'All'], ['Confirmed', 'Confirmed (' + c.Confirmed + ')'], ['Unclear', 'Unclear (' + c.Unclear + ')'], ['Missing', 'Missing (' + c.Missing + ')'], ['Suggested', 'Suggested (' + c.Suggested + ')']];
    if (r.contradictions.length) filters.push(['conflict', 'Contradictions (' + r.contradictions.length + ')']);
    let html = '<div class="panel-head"><h2>What the request says, and what it does not</h2></div>' +
      '<p class="panel-intro">Each point is labelled and tied to the client\u2019s own words. <strong>Suggested</strong> items are optional extras worth raising; they are never treated as facts.</p>' +
      '<div class="filters" role="group" aria-label="Filter points">' +
      filters.map((f) => '<button type="button" class="filter" data-filter="' + f[0] + '" aria-pressed="' + (S.filter === f[0]) + '">' + esc(f[1]) + '</button>').join('') + '</div>';

    const parts = [];
    if (S.filter === 'all' || S.filter === 'conflict') {
      r.contradictions.forEach((x) => parts.push(
        '<li class="item s-conflict clickable" id="item-' + x.id + '" data-id="' + x.id + '">' +
        '<div class="item-top"><span class="badge badge-conflict"><i class="fa-solid fa-triangle-exclamation"></i> Contradiction</span><span class="item-cat">' + esc(x.topic) + '</span></div>' +
        '<div class="item-text">The request disagrees with itself</div>' +
        '<blockquote class="quote"><span class="lbl">Statement A</span>' + q(esc(x.quote_a)) + '</blockquote>' +
        '<blockquote class="quote q-b"><span class="lbl">Statement B</span>' + q(esc(x.quote_b)) + '</blockquote>' +
        '<p class="reason">Neither statement is treated as confirmed until the client decides.</p></li>'));
    }
    if (S.filter !== 'conflict') {
      const order = ['Confirmed', 'Unclear', 'Missing', 'Suggested'];
      order.filter((s) => S.filter === 'all' || S.filter === s).forEach((status) => {
        r.items.filter((i) => i.status === status).forEach((i) => parts.push(itemHtml(i)));
      });
    }
    html += parts.length ? '<ul class="item-list">' + parts.join('') + '</ul>' : '<div class="empty">Nothing in this group.</div>';
    $('panel-review').innerHTML = html;
    $('cnt-review').textContent = r.items.filter((i) => i.status !== 'Suggested').length + r.contradictions.length;
    applyActive(false);
  }

  function itemHtml(i) {
    const clickable = i.char_start != null;
    return '<li class="item s-' + i.status + (clickable ? ' clickable' : '') + '" id="item-' + i.id + '" data-id="' + i.id + '">' +
      '<div class="item-top"><span class="badge badge-' + i.status + '">' + i.status + '</span><span class="item-cat">' + esc(i.category) + '</span></div>' +
      '<div class="item-text">' + esc(i.text) + '</div>' +
      (i.source_quote ? '<blockquote class="quote"><span class="lbl">Client wrote</span>' + q(esc(i.source_quote)) + '</blockquote>' : '') +
      (i.reason ? '<p class="reason">' + esc(i.reason) + '</p>' : '') + '</li>';
  }

  $('panel-review').addEventListener('click', (ev) => {
    const f = ev.target.closest('[data-filter]');
    if (f) { S.filter = f.dataset.filter; renderReview(); return; }
    const it = ev.target.closest('.item.clickable');
    if (it) selectPoint(it.dataset.id, 'item');
  });

  /* ---- brief tab ---- */
  function renderBrief() {
    const r = S.result;
    const tbc = Object.keys(S.edits.fields).filter((k) => { const v = (S.edits.fields[k] || '').trim(); return !v || v === TBC; }).length;
    let html = '<div class="panel-head"><h2>Draft brief</h2><div class="btn-row">' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="copy-brief"><i class="fa-regular fa-copy"></i> Copy brief</button></div></div>' +
      '<div class="tbc-banner" id="tbcBanner"></div>' +
      '<p class="panel-intro">Every value below comes only from details the client confirmed. Anything else reads <em>To be confirmed</em>. Click any field to edit it; your changes are saved automatically.</p>' +
      '<input class="title-input" id="briefTitle" type="text" aria-label="Brief title" value="' + esc(S.edits.title) + '">' +
      '<textarea class="summary-edit auto" id="briefSummary" rows="2" aria-label="Brief summary">' + esc(S.edits.summary) + '</textarea>';
    r.brief.sections.forEach((s) => {
      html += '<div class="field-group"><h3>' + esc(s.heading) + '</h3>';
      s.fields.forEach((f) => {
        const val = S.edits.fields[f.key] || '';
        const isTbc = !val.trim() || val.trim() === TBC;
        const edited = val.trim() !== f.value.trim() && !(isTbc && f.value === TBC);
        html += '<div class="bf"><label for="bf-' + f.key + '">' + esc(f.label) + '</label><div class="bf-body">' +
          '<textarea class="auto ' + (isTbc ? 'tbc' : '') + (edited ? ' edited' : '') + '" id="bf-' + f.key + '" data-field="' + f.key + '" rows="1">' + esc(val) + '</textarea>' +
          '<div class="bf-note" data-note="' + f.key + '">' + fieldNote(f, edited) + '</div></div></div>';
      });
      html += '</div>';
    });
    $('panel-brief').innerHTML = html;
    updateTbcBanner(tbc);
    autosizeAll($('panel-brief'));
  }
  function fieldNote(f, edited) {
    let h = '';
    if (f.source_quotes && f.source_quotes.length) h += '<span class="src">From: ' + f.source_quotes.slice(0, 3).map((x) => q(esc(U.clip(x, 60)))).join(', ') + '</span>';
    else if (f.status === 'tbc') h += '<span>Not settled by the request</span>';
    if (edited) h += '<button type="button" class="link-btn" data-reset="' + f.key + '">Restore generated value</button>';
    return h;
  }
  function updateTbcBanner(n) {
    if (n === undefined) n = Object.keys(S.edits.fields).filter((k) => { const v = (S.edits.fields[k] || '').trim(); return !v || v === TBC; }).length;
    const b = $('tbcBanner');
    if (!b) return;
    b.hidden = false;
    b.innerHTML = n ? '<i class="fa-solid fa-circle-info"></i> <strong>' + n + ' field' + (n === 1 ? '' : 's') + ' still To be confirmed.</strong> Send the questions to your client before you start work.' : '<i class="fa-solid fa-circle-check"></i> Every field has a value.';
  }

  $('panel-brief').addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'briefTitle') { S.edits.title = t.value; touch(); renderExportText(); return; }
    if (t.id === 'briefSummary') { S.edits.summary = t.value; autosize(t); touch(); renderExportText(); return; }
    if (t.dataset.field) {
      const key = t.dataset.field;
      S.edits.fields[key] = t.value;
      autosize(t);
      const f = findField(key);
      const val = t.value.trim();
      const isTbc = !val || val === TBC;
      const edited = val !== f.value.trim() && !(isTbc && f.value === TBC);
      t.classList.toggle('tbc', isTbc);
      t.classList.toggle('edited', edited);
      document.querySelector('[data-note="' + key + '"]').innerHTML = fieldNote(f, edited);
      updateTbcBanner();
      touch(); renderExportText();
    }
  });
  function findField(key) {
    for (const s of S.result.brief.sections) for (const f of s.fields) if (f.key === key) return f;
    return null;
  }
  $('panel-brief').addEventListener('click', (ev) => {
    const reset = ev.target.closest('[data-reset]');
    if (reset) {
      const key = reset.dataset.reset;
      S.edits.fields[key] = findField(key).value;
      const ta = document.getElementById('bf-' + key);
      ta.value = S.edits.fields[key];
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (ev.target.closest('[data-act="copy-brief"]')) copyText(markdown(), 'Brief');
  });

  /* ---- checklist tab ---- */
  function renderChecklist() {
    const list = S.edits.checklist;
    let html = '<div class="panel-head"><h2>Deliverables checklist</h2><div class="btn-row">' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="copy-checklist"' + (list.length ? '' : ' disabled') + '><i class="fa-regular fa-copy"></i> Copy checklist</button></div></div>' +
      '<p class="panel-intro">Built from confirmed details only. Unclear and missing points are not on this list until the client answers. Tick items as you deliver them, edit the wording, or add your own.</p>';
    if (!list.length) html += '<div class="empty">Nothing is confirmed yet, so there is nothing to deliver. Send the questions first.</div>';
    html += list.map((c, n) =>
      '<div class="cl ' + (c.done ? 'done' : '') + '" data-n="' + n + '"><input type="checkbox" ' + (c.done ? 'checked' : '') + ' aria-label="Done">' +
      '<input type="text" class="c-text" value="' + esc(c.text) + '" aria-label="Checklist item">' +
      '<button type="button" class="icon-btn" data-del="' + n + '" aria-label="Remove item"><i class="fa-regular fa-trash-can"></i></button></div>').join('');
    html += '<form class="add-row" id="addCheck"><input type="text" id="addCheckText" placeholder="Add an item\u2026" aria-label="New checklist item" maxlength="200"><button class="btn btn-outline" type="submit"><i class="fa-solid fa-plus"></i> Add</button></form>';
    $('panel-checklist').innerHTML = html;
    $('cnt-checklist').textContent = list.length;
  }
  $('panel-checklist').addEventListener('click', (ev) => {
    const del = ev.target.closest('[data-del]');
    if (del) { S.edits.checklist.splice(+del.dataset.del, 1); renderChecklist(); touch(); renderExportText(); return; }
    if (ev.target.closest('[data-act="copy-checklist"]')) copyText(S.edits.checklist.filter((c) => c.text.trim()).map((c) => '- [' + (c.done ? 'x' : ' ') + '] ' + c.text.trim()).join('\n'), 'Checklist');
  });
  $('panel-checklist').addEventListener('change', (ev) => {
    const row = ev.target.closest('.cl');
    if (row && ev.target.type === 'checkbox') {
      S.edits.checklist[+row.dataset.n].done = ev.target.checked;
      row.classList.toggle('done', ev.target.checked);
      touch(); renderExportText();
    }
  });
  $('panel-checklist').addEventListener('input', (ev) => {
    const row = ev.target.closest('.cl');
    if (row && ev.target.classList.contains('c-text')) { S.edits.checklist[+row.dataset.n].text = ev.target.value; touch(); renderExportText(); }
  });
  $('panel-checklist').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const inp = $('addCheckText');
    const v = inp.value.trim();
    if (!v) return;
    S.edits.checklist.push({ id: 'k' + (++S.edits.seq), text: v, done: false });
    renderChecklist(); touch(); renderExportText();
    $('addCheckText').focus();
  });

  /* ---- questions tab ---- */
  function renderQuestions() {
    const list = S.edits.questions;
    const chosen = list.filter((x) => x.include && x.text.trim()).length;
    let html = '<div class="panel-head"><h2>Questions for the client</h2><div class="btn-row">' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="copy-q"' + (chosen ? '' : ' disabled') + '><i class="fa-regular fa-copy"></i> Copy ' + chosen + ' question' + (chosen === 1 ? '' : 's') + '</button></div></div>' +
      '<p class="panel-intro">One question per open point, most important first. The priority is computed as <strong>P = scope impact + dependency impact + rework risk</strong> (each 1\u20133): High 8\u20139, Medium 6\u20137, Low 3\u20135. Untick a question to leave it out, or edit the wording.</p>';
    if (!list.length) html += '<div class="empty">No open questions.</div>';
    html += list.map((x, n) => {
      const scoreTxt = x.score ? 'P = ' + x.score : '';
      const link = x.contra ? 'Contradiction' : x.item ? 'Open point' : '';
      return '<div class="q ' + (x.include ? '' : 'off') + '" data-n="' + n + '"><input type="checkbox" ' + (x.include ? 'checked' : '') + ' aria-label="Include this question">' +
        '<div class="q-body"><div class="q-top">' + (x.label ? '<span class="badge badge-' + esc(x.label) + '">' + esc(x.label) + '</span>' : '<span class="badge badge-Low">Added by you</span>') +
        (scoreTxt ? '<span>' + scoreTxt + '</span>' : '') +
        ((x.item || x.contra) ? '<button type="button" class="link-btn" data-show="' + esc(x.contra || x.item) + '">Show in request</button>' : '') +
        (x.custom ? '<button type="button" class="link-btn" data-rm="' + n + '">Remove</button>' : '') + '</div>' +
        '<textarea class="q-text auto" rows="2" aria-label="Question ' + (n + 1) + '">' + esc(x.text) + '</textarea></div></div>';
    }).join('');
    html += '<form class="add-row" id="addQ"><input type="text" id="addQText" placeholder="Add your own question\u2026" aria-label="New question" maxlength="400"><button class="btn btn-outline" type="submit"><i class="fa-solid fa-plus"></i> Add</button></form>';
    html += '<div class="msg-preview" id="msgPreview"></div>';
    $('panel-questions').innerHTML = html;
    $('cnt-questions').textContent = list.length;
    autosizeAll($('panel-questions'));
    renderMsgPreview();
  }
  function renderMsgPreview() {
    const el = $('msgPreview');
    if (!el) return;
    const sel = selectedQuestions();
    el.innerHTML = '<h3>Message preview</h3>' + esc(sel.length ? BR.brief.questionsText(sel.map((x) => ({ question: x.question }))) : 'Select at least one question.');
  }
  $('panel-questions').addEventListener('click', (ev) => {
    const show = ev.target.closest('[data-show]');
    if (show) { selectPoint(show.dataset.show, 'mark'); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const rm = ev.target.closest('[data-rm]');
    if (rm) { S.edits.questions.splice(+rm.dataset.rm, 1); renderQuestions(); touch(); renderExportText(); return; }
    if (ev.target.closest('[data-act="copy-q"]')) copyText(BR.brief.questionsText(selectedQuestions().map((x) => ({ question: x.question }))), 'Questions');
  });
  $('panel-questions').addEventListener('change', (ev) => {
    const row = ev.target.closest('.q');
    if (row && ev.target.type === 'checkbox') {
      S.edits.questions[+row.dataset.n].include = ev.target.checked;
      renderQuestions(); touch(); renderExportText();
    }
  });
  $('panel-questions').addEventListener('input', (ev) => {
    const row = ev.target.closest('.q');
    if (row && ev.target.classList.contains('q-text')) {
      S.edits.questions[+row.dataset.n].text = ev.target.value;
      autosize(ev.target); renderMsgPreview(); touch(); renderExportText();
    }
  });
  $('panel-questions').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = $('addQText').value.trim();
    if (!v) return;
    S.edits.questions.push({ id: 'cq' + (++S.edits.seq), text: v, include: true, label: '', score: 0, item: null, contra: null, custom: true });
    renderQuestions(); touch(); renderExportText();
    $('addQText').focus();
  });

  /* ---- export tab ---- */
  function renderExport() {
    $('panel-export').innerHTML =
      '<div class="panel-head"><h2>Export</h2><div class="btn-row">' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="copy-md"><i class="fa-regular fa-copy"></i> Copy Markdown</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-act="download"><i class="fa-solid fa-download"></i> Download .md</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-act="print"><i class="fa-solid fa-print"></i> Print / save as PDF</button></div></div>' +
      '<p class="panel-intro">Your edited brief, checklist, open points, questions and the original request in one document. It updates as you edit.</p>' +
      '<textarea class="md" id="mdOut" readonly aria-label="Markdown export"></textarea>';
    renderExportText();
  }
  function renderExportText() {
    const el = $('mdOut');
    if (el) el.value = markdown();
  }
  $('panel-export').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'copy-md') copyText(markdown(), 'Markdown');
    else if (act === 'download') {
      const blob = new Blob([markdown()], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      const slug = (S.edits.title || 'brief').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'brief';
      a.href = URL.createObjectURL(blob); a.download = slug + '.md';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Downloaded ' + a.download);
    } else if (act === 'print') printBrief();
  });

  function printBrief() {
    const b = currentBrief();
    let h = '<h1>' + esc(b.title) + '</h1><p><em>' + esc(b.summary) + '</em></p>';
    b.sections.forEach((s) => {
      h += '<h2>' + esc(s.heading) + '</h2><ul>' + s.fields.map((f) => '<li><strong>' + esc(f.label) + ':</strong> ' + esc(f.value) + '</li>').join('') + '</ul>';
    });
    h += '<h2>Deliverables checklist</h2><ul class="pl">' + (S.edits.checklist.length ? S.edits.checklist.map((c) => '<li>' + (c.done ? '\u2611 ' : '\u2610 ') + esc(c.text) + '</li>').join('') : '<li>Nothing is confirmed yet.</li>') + '</ul>';
    const sel = selectedQuestions();
    if (sel.length) h += '<h2>Questions for the client</h2><ol>' + sel.map((x) => '<li>' + (x.priority_label ? '[' + esc(x.priority_label) + '] ' : '') + esc(x.question) + '</li>').join('') + '</ol>';
    h += '<h2>Original request</h2><blockquote>' + esc(S.result.original_text).replace(/\n/g, '<br>') + '</blockquote>';
    $('printArea').innerHTML = h;
    window.print();
  }

  /* ================= tabs ================= */
  const TABS = ['review', 'brief', 'checklist', 'questions', 'export'];
  function renderTabs() {
    TABS.forEach((t) => {
      const on = S.tab === t;
      const btn = $('tab-' + t);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      $('panel-' + t).hidden = !on;
    });
    const p = $('panel-' + S.tab);
    autosizeAll(p);
    if (S.tab === 'export') renderExportText();
  }
  document.querySelector('.tabs').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-tab]');
    if (b) { S.tab = b.dataset.tab; renderTabs(); }
  });
  document.querySelector('.tabs').addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    const at = TABS.indexOf(S.tab);
    S.tab = TABS[(at + (ev.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    renderTabs();
    $('tab-' + S.tab).focus();
  });

  /* ================= input form ================= */
  const ta = $('requestText');
  function updateCount() {
    const n = ta.value.length;
    $('countLine').textContent = n + ' / 4000 characters';
    if (n > 0) setError('');
  }
  ta.addEventListener('input', updateCount);
  $('inputForm').addEventListener('submit', (ev) => { ev.preventDefault(); runAnalysis(ta.value, 'paste'); });
  ta.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); runAnalysis(ta.value, 'paste'); } });
  $('sampleBtn').addEventListener('click', () => { ta.value = BR.sample.text; updateCount(); runAnalysis(ta.value, 'sample'); });
  $('clearBtn').addEventListener('click', () => { ta.value = ''; updateCount(); setError(''); ta.focus(); });
  $('exampleChips').innerHTML = BR.examples.map((e, n) => '<button type="button" class="chip" data-ex="' + n + '">' + esc(e.label) + '</button>').join('');
  $('exampleChips').addEventListener('click', (ev) => {
    const c = ev.target.closest('[data-ex]');
    if (!c) return;
    ta.value = BR.examples[+c.dataset.ex].text; updateCount(); setError(''); ta.focus();
  });

  async function goNew() {
    if (S.dirty) await flushSave();
    S.result = null; S.recordId = null;
    history.replaceState(null, '', location.pathname + location.search);
    showInput();
  }
  $('newBtn').addEventListener('click', goNew);
  $('brandLink').addEventListener('click', (ev) => { ev.preventDefault(); goNew(); });

  /* ================= boot ================= */
  function boot() {
    updateCount();
    const m = /^#r=(.+)$/.exec(location.hash);
    if (m) openRecord(decodeURIComponent(m[1])); else showInput();
  }
  window.addEventListener('hashchange', () => {
    const m = /^#r=(.+)$/.exec(location.hash);
    if (m && m[1] !== S.recordId) openRecord(decodeURIComponent(m[1]));
  });
  boot();
})();
