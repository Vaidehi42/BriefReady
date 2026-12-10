# BriefReady

**AI-powered client requirement clarification and evidence verification platform for freelancers.**

> **Core Principle:** AI proposes. Verification checks. Humans decide.

## Problem Statement
Freelancers and small teams often receive incomplete, vague, or contradictory project requests via email or chat. Starting work on assumptions leads to scope creep, unpaid revisions, rework, and delivery delays.

## Solution
BriefReady turns raw client requests into structured, evidence-verified project briefs:
- **Deterministic & AI-Assisted Analysis:** Run 100% offline in the browser with zero credentials, or use the FastAPI + Gemini backend.
- **Evidence Verification Gate:** Every `Confirmed` requirement must be backed by an exact source quotation from the original request; unsupported or hedged claims are downgraded to `Unclear`.
- **Fluorescent Evidence Highlighting:** Bidirectional navigation between requirements and exact source spans (`Confirmed`, `Unclear`, `Contradiction`).
- **Prioritised Clarification Questions:** Ranked by `P = S + D + R` (Scope + Dependency + Rework risk) with **Technical | Client-friendly** wording modes and a client reply audit trail.
- **Editable Project Brief & Deliverables Checklist:** Built from confirmed items only, with "To be confirmed" markers for open decisions.
- **Report Studio & Client Communication Studio:** Generate selectable A4 PDFs, Markdown exports, and ready-to-send Gmail/WhatsApp drafts.
- **BriefAssist:** Hybrid offline-first + AI-assisted product clarity assistant.

## Repository Structure
```text
BriefReady/
├── frontend/          # Next.js 16, React 19, TypeScript, Tailwind CSS v4 + in-browser engine (lib/engine/)
├── backend/           # FastAPI Python backend, Evidence Gate & Gemini integration
├── docs/              # Architecture documentation
├── README.md
└── .gitignore
```

## Prerequisites
- **Node.js** 20+ and **npm**
- **Python** 3.10+

## Local Development

### 1. Backend (FastAPI on port 8000)
```powershell
cd backend
pip install -r requirements.txt
# Optional: copy .env.example to .env and add GEMINI_API_KEY for AI-Assisted mode
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (Next.js on port 3000)
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (Landing) or `http://localhost:3000/workspace` (Workspace).

## Testing
- **Backend fixture tests:** `python backend/test_fixtures.py` (21/21 fixtures)
- **Frontend TypeScript check:** `cd frontend && npx tsc --noEmit`

## Current Implementation Status & Limitations
- **Working:** Deterministic in-browser analysis, FastAPI `/sample`, `/analyze`, `/assist`, `/healthz`, Evidence Explorer, Verification Gate, Clarification Questions, Editable Brief, Deliverables Checklist, Scope Changes, A4 PDF Export, Client Communication Studio, BriefAssist, and Demo My Projects / Profile UI.
- **Demo / Pending:** Authentication (`/login`, `/register`) and multi-user project persistence use a client-side demo session adapter; production database and OAuth are not yet connected.
