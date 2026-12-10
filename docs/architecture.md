# BriefReady V1 — Architecture

## Overview
BriefReady V1 combines a **Next.js 16 + TypeScript** frontend (`frontend/`) with a **FastAPI** backend (`backend/`), supporting two analysis modes under a shared `AnalyzeResponse` contract:

1. **Deterministic Mode (In-Browser):** `frontend/lib/engine/` executes rule-based extraction, date/vague/hedge/conflict checks, Evidence Gate verification, and `P = S + D + R` question scoring locally with zero network calls or credentials.
2. **AI-Assisted Mode (FastAPI + Gemini):** `POST /analyze` in `backend/main.py` calls `llm.extract_candidates()` (using server-side `GEMINI_API_KEY`) and passes candidates through the Python `pipeline.run_pipeline()` + `evidence_gate.py`.

## Evidence Verification Pipeline
`Original request → Requirement extraction → Evidence validation → Ambiguity & contradiction checks → Final classification`

- Any `Confirmed` candidate without a verified substring match in `original_text` is downgraded to `Unclear`.
- `Missing` and `Suggested` items never receive fabricated source offsets.

## API Endpoints (`backend/main.py`)
- `GET /healthz` — Service status, version, model, and key configuration check.
- `GET /sample` — Credential-free sample analysis.
- `POST /analyze` — AI-assisted extraction + deterministic verification pipeline.
- `POST /assist` — Read-only hybrid AI assistant endpoint for `BriefAssist`.

## Persistence & Authentication Status
- Workspace reviews autosave to browser `localStorage` (`frontend/lib/history.ts`).
- Multi-project management (`frontend/lib/project-service.ts`) and authentication (`frontend/lib/auth-service.ts`) currently use a demo session adapter; server-side database and ownership checks are planned for production.
