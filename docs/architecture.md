# BriefReady — Architecture

BriefReady is one full-stack **Next.js 16 + TypeScript** app (`briefready-app/`)
with a clear backend layer (`server/` + `app/api/`). It supports two analysis
modes that share one `AnalyzeResponse` contract and **one verifier**.

> AI proposes. Verification checks. Humans decide.

## Analysis modes

| | Offline Analysis (Deterministic) | Smart Analysis (AI-Assisted) |
|---|---|---|
| Where it runs | Browser | Server (`POST /api/analyze`) |
| Who proposes candidates | Rule engine (`lib/engine/extractor.js`, `checks.js`) | Rule engine **plus** Gemini (`server/extraction.ts`) |
| Who verifies | Evidence Gate (`lib/engine/gate.js`) | The **same** Evidence Gate, on the server |
| API key needed | No | `GEMINI_API_KEY` on the server |
| Request text leaves device | No | Yes, to the BriefReady server and Gemini |

## Smart Analysis pipeline (`server/analysis.ts`)

```
client ──POST /api/analyze {text, mode:"ai"}──▶ app/api/analyze/route.ts
                                                  │ validate (non-empty, ≤ 4,000 chars)
                                                  ▼
                                         server/analysis.ts  runAnalysis()
   1. server/extraction.ts → server/gemini.ts → Gemini: candidate items with verbatim
      quotes, candidate contradictions, missing decisions (unverified)
   2. lib/engine/pipeline.js analyzeWithCandidates():
        - same rule checks as offline mode (dates, vague words, hedges,
          either/or answers, contradictions)
        - merge Gemini candidates (rule-engine items win on overlapping spans)
        - Gemini "missing decisions" become Missing items
   3. Evidence Gate (lib/engine/gate.js):
        - Confirmed item whose quote is not in the request → Unclear, with reason
        - contradiction without two real quotes → dropped
   4. scoring.js (P = S + D + R) + brief.js → AnalyzeResponse
client ◀── verified AnalyzeResponse (analysis_mode: "ai")
```

Gemini only *proposes*. Status, evidence and priority are always decided by
deterministic code. If the key is missing or Gemini fails, the API returns a
clear error and the user can switch to Offline Analysis.

## Backend files

| File | Role |
|---|---|
| `app/api/analyze/route.ts` | HTTP endpoint: validation and error mapping |
| `app/api/assist/route.ts` | BriefAssist chat fallback |
| `app/api/health/route.ts` | Backend status and available modes |
| `server/analysis.ts` | The analysis pipeline |
| `server/extraction.ts` | Gemini prompt and output parsing |
| `server/gemini.ts` | Gemini REST client (server-only key, model fallback, timeout) |
| `server/engine.ts` | Loads `lib/engine` on the server |
| `lib/engine/*.js` | Rule engine, Evidence Gate, scoring, brief builder |
| `tests/engine.test.mjs` | Backend tests (`npm test`) |
