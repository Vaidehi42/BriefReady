# BriefReady

**AI-powered client requirement clarification and evidence verification platform for freelancers.**

> **Core Principle:** AI proposes. Verification checks. Humans decide.

## Problem Statement
Freelancers and small teams often receive incomplete, vague, or contradictory project requests via email or chat. Starting work on assumptions leads to scope creep, unpaid revisions, rework, and delivery delays.

## Solution
LINK:- https://briefready-one-tau.vercel.app/

BriefReady turns raw client requests into structured, evidence-verified project briefs:
- **Two analysis modes, one verifier:**
  - *Offline mode:* deterministic extraction and verification in the browser, no API key.
  - *AI-assisted mode:* on the server, Gemini extracts candidate requirements and the same deterministic engine verifies them.
- **Evidence Verification Gate:** Every `Confirmed` requirement must be backed by an exact source quotation from the original request; unsupported or hedged claims are downgraded to `Unclear`.
- **Fluorescent Evidence Highlighting:** Bidirectional navigation between requirements and exact source spans (`Confirmed`, `Unclear`, `Contradiction`).
- **Prioritised Clarification Questions:** Ranked by `P = S + D + R` (Scope + Dependency + Rework risk) with **Technical | Client-friendly** wording modes and a client reply audit trail.
- **Editable Project Brief & Deliverables Checklist:** Built from confirmed items only, with "To be confirmed" markers for open decisions.
- **Report Studio & Client Communication Studio:** Generate selectable A4 PDFs, Markdown exports, and ready-to-send Gmail/WhatsApp drafts.
- **BriefAssist:** Offline-first product clarity assistant, with a Gemini fallback in AI-assisted mode.

## Architecture

BriefReady is a full-stack **Next.js 16** application: the UI and the backend
ship as one deployable app in `briefready-app/`.

```text
                 ┌──────────────────────── briefready-app ────────────────────────┐
                 │                                                                │
  Browser (UI)   │  app/  components/            React 19 + Tailwind v4 workspace │
     │           │                                                                │
     │  Offline Analysis: lib/engine/ runs in the browser (no network, no key)    │
     │           │                                                                │
     │  Smart Analysis ──▶  BACKEND  server/ + app/api/                           │
     │           │     POST /api/analyze                                          │
     │           │       1. server/extraction.ts  Gemini proposes requirements    │
     │           │                                with verbatim quotes            │
     │           │       2. Evidence Gate         quotes must exist in the        │
     │           │                                request, or the item is         │
     │           │                                downgraded to Unclear           │
     │           │       3. rule checks           dates, vague words, hedges,     │
     │           │                                either/or answers, gaps         │
     │           │       4. scoring + brief       P = S + D + R, editable brief   │
     │  ◀────────│──── verified AnalyzeResponse                                   │
     │           │     POST /api/assist   BriefAssist chat (Gemini)               │
     │           │     GET  /api/health   backend status and available modes      │
                 └────────────────────────────────────────────────────────────────┘
```

**AI proposes. Verification checks. Humans decide.** Gemini never decides a
status: the same deterministic Evidence Gate checks the output of both modes,
and the API key stays on the server.

## Repository Structure
```text
BriefReady/
├── briefready-app/
│   ├── server/            # BACKEND: analysis pipeline, Gemini client, engine loader
│   │   ├── analysis.ts    #   Smart / Offline pipeline behind POST /api/analyze
│   │   ├── extraction.ts  #   Gemini candidate extraction (prompt + output parsing)
│   │   ├── gemini.ts      #   Gemini REST client (server-only API key)
│   │   └── engine.ts      #   loads lib/engine on the server
│   ├── app/api/           # BACKEND: HTTP endpoints (analyze, assist, health)
│   ├── lib/engine/        # Rule engine + Evidence Gate + scoring (runs on server and in browser)
│   ├── lib/supabase/      # DATABASE: Supabase client and database access
│   ├── supabase/migrations/ # DATABASE: SQL migrations and row level security policies
│   ├── tests/             # Backend tests (node --test)
│   ├── app/, components/  # FRONTEND: pages and workspace UI
│   └── lib/               # Shared types, exports, demo storage
├── docs/                  # Architecture documentation
└── README.md
```

## API

| Method | Endpoint | Body | Returns |
|---|---|---|---|
| `POST` | `/api/analyze` | `{ "text": "...", "mode": "ai" \| "deterministic" }` | Verified `AnalyzeResponse` (items, contradictions, questions, brief) |
| `POST` | `/api/assist` | `{ "question": "...", "context": {...} }` | `{ "answer": "...", "mode": "ai" }` |
| `GET` | `/api/health` | | `{ "status": "ok", "modes": { "deterministic": true, "ai": true } }` |

> **Rate limit:** `/api/analyze` (AI-assisted mode) is capped at **10 requests/minute per client**. Repeated requests beyond that return `429` with `"Gemini rate limit reached. Wait a moment or use Offline Analysis."` — this is expected throttling, not a crash. Offline Analysis has no such limit since it runs entirely in the browser.

## Prerequisites
- **Node.js** 20+ and **npm**

## Local Development

```powershell
cd briefready-app
npm install
# Optional: copy .env.example to .env.local and add GEMINI_API_KEY to enable Smart Analysis
npm run dev
```

Open `http://localhost:3000` (Landing) or `http://localhost:3000/workspace` (Workspace).
Check the backend at `http://localhost:3000/api/health`.

## Testing
- **Backend tests (engine + Evidence Gate):** `cd briefready-app && npm test`
- **TypeScript check:** `cd briefready-app && npx tsc --noEmit`

## Current Implementation Status & Limitations
- **Working:** Offline in-browser analysis, server-side Smart Analysis via `/api/analyze` (Gemini + Evidence Gate), `/api/assist` chat, `/api/health`, Evidence & Verify, Clarification Questions, Editable Brief, Deliverables Checklist, Scope Changes, A4 PDF Export, Client Communication Studio, BriefAssist, and Demo My Projects / Profile UI.
- **Known limits (not blocking core workflow):** Scanned PDFs are rejected — no OCR. PDFs over 10 MB are rejected. Generated DOCX exports were verified via ZIP integrity and `mammoth` text extraction, not opened in Microsoft Word. The PDF viewer rendered correctly on export but appeared dark in one screenshot during testing, so visual rendering there is flagged as unconfirmed rather than failing. `/api/analyze` is rate-limited to 10 requests/minute (see API table above).

## Round 2 → Round 3: The Three Committed Improvements
This round is graded against the three improvements named at Round 2. All three are implemented end to end, with persistence (not UI stubs):

1. **Client-reply loop + audit trail** → **Decision Log** + **Client Collaboration** (Phase 3 below): every accepted clarification, resolved contradiction, or approved scope change creates a decision record with previous/current values, linked requirements, source references, approval status, and full revision history.
2. **Project-type-aware decision packs** → **Industry Intelligence** (Phase 5 below): detects the project's industry, shows the rationale, and generates specialized questions, deliverables, and best-practice suggestions tailored to that industry.
3. **Shareable client-review link with export** → passwordless **Client Portal** (`/invite/[token]`) + share modal + **DOCX/PDF export** (Phase 6 below): clients can review and respond without an account, and the brief exports to editable DOCX or A4 PDF.

## Roadmap / Future Development
- **OCR for scanned PDFs** — current extraction requires a text layer; OCR would remove that restriction.
- **Open DOCX exports in Microsoft Word** to confirm formatting fidelity beyond the current ZIP/mammoth verification, and resolve the PDF-viewer dark-render issue seen in one test screenshot.
- **Raise or make configurable the `/api/analyze` rate limit** for teams running high-volume Smart Analysis, with clearer in-app messaging when the limit is hit.
- **Support PDFs over 10 MB** via chunked/streamed extraction.
- **End-to-end client-session browser testing** for the passwordless portal, beyond the existing code-path verification.
- **True external sync** for the Integrations page (Gmail/Docs/Notion/Trello currently use compose-link and copy-to-clipboard handoffs, not live API sync).

## AI and tools used

- **Gemini (runtime):** proposes requirement candidates; the Evidence Gate verifies them. Model: `gemini-3.5-flash-lite`
- **Antigravity:** Used for AI-assisted code generation, frontend and backend implementation, Supabase integration, debugging, code refactoring, feature enhancements, test generation, and resolving build and deployment issues under team supervision.
- **Other AI tools:** ChatGPT, Claude, GitHub Copilot, v0 by Vercel
- **Libraries and templates:** Next.js, shadcn/ui, Supabase, jsPDF, three.js / react-three-fiber. Starter template / boilerplate: None. BriefReady was developed from scratch by our team using Next.js, open-source libraries, and AI-assisted development tools.

## Architecture & Persistence

BriefReady uses Supabase for authentication, projects, version history, and scope comparisons, alongside a passwordless token-link Client Portal (`/invite/[token]`). Unsaved/demo projects keep scope-change state in `localStorage`.

## Database setup

Run these migrations in order in the **Supabase Dashboard → SQL Editor**:
1. `briefready-app/supabase/migrations/20261210000100_briefready_supabase.sql`
2. `briefready-app/supabase/migrations/20261211000100_scope_comparisons.sql`
3. `briefready-app/supabase/migrations/20261211000200_client_collaboration.sql`
4. `briefready-app/supabase/migrations/20261211000300_passwordless_client_portal.sql`
5. `briefready-app/supabase/migrations/20261211000400_harden_portal_functions.sql`
6. `briefready-app/supabase/migrations/20261211000500_portal_dedupe.sql`
7. `briefready-app/supabase/migrations/20261211000600_portal_token_submissions.sql`

Required environment variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
