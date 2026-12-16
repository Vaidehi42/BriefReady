# BriefReady V1 — Feature Expansion Progress

Last updated: 2026-12-15

## Completed phases

### Phase 0 — Baseline
- Both developer redesigns are present on `main`. Local Overview / workspace-shell / API / history / Supabase / evidence fixes restored from the local stash (stash left intact).
- Baseline tests passed before new work.

### Phase 1 — Multi-source ingestion and Source Library
- New Analysis accepts multiple PDF, DOCX and EML files, plus text sources and pasted email sources. Each source shows processing, ready and error states with remove and retry.
- Server extraction route `POST /api/extract` uses `pdfjs-dist` (page locators `[Page N]`) and `mammoth` (paragraph locators `[Paragraph N]`). Scanned, empty, corrupt and unsupported files return clear errors.
- EML files are parsed client-side (headers, quoted-printable, base64 bodies). No external account access.
- Source Library page: preview extracted text, rename, search, filter by type/status, add supplementary sources, remove (invalidates evidence), inspect linked requirements and reanalyse explicitly.
- Text exports (PDF/DOCX) are preserved. No OCR, audio, video or multilingual support was added.

### Phase 2 — Cross-source requirement intelligence
- `lib/multi-source.ts` chunks each source (≤3800 chars), analyses separately and merges results without losing provenance.
- Requirements keep `source_refs` (source id/name/type, quote, locator, character offsets). Duplicates merge references; complementary facts merge; cross-source contradictions (budget, page count, payment method, deadline, platform) are detected with both source quotations.
- Requirement Review and Evidence & Verify support source filtering, source chips and side-by-side contradiction sources.
- Removing a source runs `invalidateSourceEvidence`: requirements that lose all supporting references become `Unclear`; contradictions that reference the removed source are dropped.

### Phase 3 — Client portal audit and Decision Log
- Existing client portal code was not rebuilt. Accepted clarification responses and requirement feedback now create decision records through existing callbacks.
- Decision Log page: add/edit decisions, previous and current values, linked requirements, source references, author, approval status, timestamps and revision history. Search and status filters. Manual freelancer decisions never default to client-confirmed.
- Decisions auto-created from resolved contradictions, accepted clarifications, accepted requirement feedback and accepted scope changes.

### Phase 4 — Scope impact and Dependency Map
- Scope Changes page retains existing comparison modes and now shows an impact panel (requirements, deliverables, dependencies, schedule, budget, clarifications) and fires decision callbacks on accept.
- Dependency Map is frontend-only using existing requirements, questions, deliverables and contradictions. Inferred links are marked Suggested. Nodes link to Requirement Review.

### Phase 5 — Industry Intelligence and Acceptance Criteria
- Industry Intelligence page uses the existing packs and rules: detected industry, rationale, related industries, coverage, missing decisions, specialized questions, deliverables and suggested best practices. Manual selection/reanalysis works. Recommendations remain Suggested.
- Deliverables Checklist has expandable acceptance criteria: generate, add, edit, delete, approve, mark satisfied, client acceptance toggle. Completion state is stored inline on deliverables and included in exports.

### Phase 6 — DOCX export and integrations
- Reports & Exports keeps existing PDF. New DOCX export (`lib/docx-export.ts`) generates editable documentation with brief, requirements, contradictions, questions, deliverables, approved criteria and approved decisions. Internal notes are excluded by default.
- Integrations page: Gmail compose link, Google Docs copy-and-paste, Notion markdown copy, Trello checklist copy. Clipboard actions explain the destination step and are not labelled as sync.

### Phase 7 — BriefAssist and sidebar
- Sidebar matches the target hierarchy: WORKSPACE, CLIENT COLLABORATION, PROJECT INTELLIGENCE, OUTPUT & INTEGRATIONS. Original branding, project card, profile, collapse and New Analysis are preserved.
- BriefAssist offline answers now cover blocking requirements, source/budget lookups, confirmed decisions, scope changes, acceptance criteria, industry gaps and contradictory evidence. Context includes sources (excerpts), decisions and scope summary. AI system prompt updated; read-only behaviour unchanged; offline fallback kept.

## Persistence
- Project data uses a new backward-compatible JSONB column `projects.workspace_data` that stores `sources` and `decisions`.
- `supabase/migrations/20261215000100_workspace_data.sql` was applied to the live Supabase database on 2026-12-15. It adds the column with `add column if not exists`, keeps the existing RLS policies and table grants, and runs `notify pgrst, 'reload schema'` so PostgREST sees the column immediately.
- Save errors now show the real database message and code through `lib/persistence-error.ts` (`describePersistenceError`). Supabase PostgREST errors are plain objects, so the old `instanceof Error` check hid them behind "Project save failed.".
- A failed autosave is not retried for the same project data. The next edit changes the save signature and retries.
- Demo mode rebuilds saved projects from local history and `workspace_data` on reload, and keeps the active project id in the URL. Refreshing or reopening a demo project restores sources, decisions, acceptance criteria and client acceptance.
- PDF extraction is loaded as an external server package (`serverExternalPackages: ['pdfjs-dist', 'mammoth']`) so pdfjs-dist finds its worker file at runtime.

## Final correction pass (bugs 01–13)
- Extraction: metadata dates are classified as references, not deadlines; date context checks separate document/email/meeting/deadline mentions; payment method contradictions ignore negated COD and detect online-only wording; explicit obligations, payment methods, order confirmation, order history, discount codes, returns, product filtering, admin product management and customer accounts are captured; wrapped PDF lines join before extraction; duplicate sources are rejected by content fingerprint.
- Evidence and multi-source: source references validate against source text, short source titles are used across Requirement Review, Evidence & Verify and Client Collaboration, source filters work, contradictory quotes show both sources, and cross-source conflicts create one question per family.
- Client sync: published questions use stable IDs (`q:<qkey>` when available), responses match stable and legacy IDs, duplicate client submissions are blocked, accepted responses are final (repository guard and SQL migration `20261215000300_client_response_dedupe.sql`), accepted responses update the linked requirement, client evidence, contradiction resolution, Decision Log and clarification log; pending responses stay unreviewed until accepted. The portal shows the active snapshot version and Share with Client publishes a new snapshot version explicitly.
- Readiness: missing and unclear decisions now block readiness; the readiness page separates documentation, development and client approval blockers and provides an Open final report action.
- BriefAssist: answers product and Industry Intelligence questions from `lib/user-guide-data.ts`, includes the industry guide topic, and returns workspace navigation actions.
- Smart Analysis: Gemini requests use bounded retries with backoff, working fallback model names and clear 503/429 responses; the Offline Analysis fallback button now reruns the analysis offline and stores the real `analysis_mode`.
- Integrations: Gmail compose uses URLSearchParams encoding, handles long drafts with a short compose window plus full recipient/subject/body clipboard fallback, and Trello stores a per-project board URL with Copy deliverables & open board and clear manual-paste wording. No automatic email sending or Trello sync was added.
- Console: removed the nested-button structure in Evidence & Verify and replaced browser `prompt()` source entry with an inline form, removing the reproduced dev error.

## Verification status
- `npx tsc --noEmit`: passed.
- `npm test`: 61 tests passed (51 previous + 10 final-correction regression tests).
- `npm run build`: passed.
- BloomCart browser validation (real Chromium, local dev server): PDF + DOCX + pasted email analysed together in Offline mode; 55 requirements, 24 Confirmed, 7 contradictions, 8 Missing; Evidence & Verify showed 0 nested buttons and no console errors; readiness showed documentation/development/client approval blockers with the final report action; BriefAssist answered the Industry Intelligence question and navigated to the industry tab; Trello board URL saved and survived reload; long Gmail draft opened a short recipient/subject compose URL and copied the full recipient/subject/body draft.
- Client Portal acceptance flow was verified through regression tests for stable IDs, idempotent requirement/evidence updates, conflict resolution and decision helpers. A live client-session browser acceptance run requires a signed-in Supabase owner/client pair and was not run in this session.
- PDF extraction on the dev server: PDF, DOCX and EML sources extracted and analysed together in a real browser. The test run produced 24 requirements, 5 cross-source contradictions and 10/10 verified quotes.
- Sidebar pages rendered in the browser: Source Library, Requirement Review, Decision Log, Dependency Map, Industry Intelligence, Integrations and Reports & Exports.
- Decision Log: manual decision saved as Pending approval, edited, revision history recorded, restored after reload.
- Deliverables: generated and custom acceptance criteria, satisfied and approved states, client acceptance restored after reload.
- Live database round trip (real repository functions, temporary confirmed test user `persistence-check-1797354712838@example.com`): create, load, update to version 2, reload, backward-compatible row shape, and delete all passed. The test projects were deleted. The temporary auth user remains because the anon key cannot delete users.
- Exports: PDF download parsed by pdfjs (2 pages, brief text present); DOCX download passed ZIP integrity and mammoth text extraction, including the approved acceptance criterion and client acceptance, and excluding unapproved proposals. The PDF opened in the browser PDF viewer, but the viewer area was dark in screenshots, so visual rendering there was not confirmed. DOCX was not opened in Microsoft Word.

## Known limits / not verified
- Scanned PDFs are rejected (OCR out of scope).
- DOCX export uses the `docx` library; generated files were checked with ZIP and mammoth extraction, not opened in Microsoft Word in this session.
- `pdfjs-dist` legacy build is used on the server; large PDFs over 10 MB are rejected.
- Client Portal tables were inspected only through existing code paths; no separate client-session end-to-end browser run was done for this change set.
- RLS is unchanged because the new data lives in the existing `projects` row protected by existing policies.
