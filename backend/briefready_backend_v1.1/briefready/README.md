# BriefReady — backend

Team SV · Vaidehi Narvekar (backend) · Shreya Desai (frontend)

BriefReady turns one pasted project request into an editable draft brief. It
separates what the request confirms from what it never settles. It quotes the
original wording, and it never presents a guess as a fact.

```
paste request -> extraction (LLM, narrow job) -> Evidence Gate (Python)
              -> deterministic checks (Python) -> questions with priority (Python)
              -> editable brief (Python)
```

## Files

```
backend/
  schema.py        # Pydantic contract — the field names the frontend uses
  prompts.py       # the extraction prompt (the LLM's only job)
  llm.py           # one swappable LLM call point, validation, bounded retries
  evidence_gate.py # exact-substring verification — the core differentiator
  checks.py        # vague words, relative deadlines, past dates, either/or, conflicts
  scoring.py       # P = S + D + R, computed in Python, never by the AI
  brief.py         # brief + Markdown export from confirmed details only
  pipeline.py      # sanitise, verify, de-duplicate, score, build — one pure function
  sample_data.py   # no-API-key demo data for /sample
  main.py          # FastAPI app: /, /sample, /analyze, /healthz
  test_fixtures.py # 21 scenarios, no network needed
  .env.example     # every setting, with defaults
```

## Run it

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export GEMINI_API_KEY=your_key_here      # optional: /sample works without it
uvicorn main:app --reload --port 8000
```

- `GET /sample` — pre-loaded demo. No key, no login. Judges should open this first.
- `POST /analyze {"text": "..."}` — real extraction, then the same pipeline.
- `GET /healthz` — version, model name, whether a key is set, current limits.
- `GET /docs` — interactive API docs, generated from `schema.py`.

### Settings (env)

| Name | Default | Meaning |
| :-- | :-- | :-- |
| `GEMINI_API_KEY` | — | Gemini key. Without it, `/analyze` returns `needs_manual_review: true` |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model name. Check the current free-tier name in AI Studio |
| `GEMINI_TIMEOUT_SECONDS` | `30` | Hard timeout for one model call |
| `ALLOWED_ORIGINS` | `*` | Set to the deployed frontend origin before submitting |
| `TRUST_PROXY_HEADERS` | `0` | Set to `1` on Render/Railway so the rate limit uses the real client IP |
| `MAX_INPUT_CHARS` | `4000` | Input cap, bounds token cost |
| `RATE_LIMIT_PER_MINUTE` | `20` | Per-client window, plus a global cap of 5× that |
| `CACHE_MAX_ENTRIES` / `CACHE_TTL_SECONDS` | `256` / `3600` | Repeat requests cost nothing |

## Response contract (`schema.py`)

```
items[]                 {id, text, status, source_quote, category, reason, char_start, char_end}
contradictions[]        {id, topic, quote_a, quote_b, char_start_a/b, char_end_a/b}
questions[]             {id, question, scope_impact, dependency_impact, rework_risk,
                         priority_score, priority_label, linked_item_id}
deliverables_checklist  [string]  — confirmed deliverables only
brief                   {title, summary, sections[{heading, fields[]}], to_be_confirmed, markdown}
status_counts           {Confirmed, Unclear, Missing, Suggested}
evidence_coverage_pct   float
needs_manual_review     bool  — extraction failed after all retries
```

`status` is `Confirmed | Unclear | Missing | Suggested`. `char_start`/`char_end`
point into `original_text` for highlighting. They are present exactly when a
quote was verified.

## What the backend guarantees

1. **No unverified "Confirmed".** Every Confirmed item carries a quote that is
   an exact, case/whitespace-insensitive substring of the pasted text. If the
   model invents a quote, the item is downgraded to Unclear with a stated reason.
2. **Bad model output cannot crash the API.** Unknown statuses, unknown
   categories, missing text, non-string entries and non-list fields are cleaned
   or dropped. All retries failing returns a useful, honest response with
   `needs_manual_review: true` — never an invented requirement.
3. **The brief states only confirmed details.** Every unresolved field reads
   exactly `To be confirmed`, and the export lists the open points and questions.
4. **One question per unresolved point.** Questions are de-duplicated, scored by
   one visible table in `scoring.py`, sorted High → Low, and capped at 12.
5. **Bounded cost.** Input cap, per-client and global rate limits, a TTL cache,
   a request timeout, temperature 0 and a `MAX_ITEMS`/`MAX_QUESTIONS` cap.

## Test results (measured with `python test_fixtures.py`, not claimed)

Run: 2026-12-09, Python 3.12.3, no network calls.

```
Fixtures passed: 21/21
Evidence coverage across fixtures: 100.0% (10/10 Confirmed items carried a verified quote)
Unsupported-confirmation rate: 0.0% (must be 0.0%)
Past-date detection: 4/4 fixtures correct
Invalid either/or detection: 3/3 fixtures correct
Contradiction detection: 2/2 fixtures correct
Briefs that mark open points as To be confirmed: 2
```

The fixtures feed synthetic "candidate" output — standing in for the model — into
the real pipeline. So every deterministic layer is tested: Evidence Gate,
sanitiser, vague words, relative deadlines, past dates, either/or, responsibility
conflicts, de-duplication, scoring, brief and Markdown. Re-run it after any logic
change and paste your own numbers into the submission.

Also checked by hand against the running server: `/healthz` 200,
`/sample` 200 with 11 items / 9 questions / 1 contradiction / 100% coverage,
`POST /analyze` with no key → 200 with `needs_manual_review: true`,
empty input → 400, `/docs` 200.

## Known limits (state these in the submission)

- Month-name and numeric date parsing is best-effort, not a real date parser.
  Relative deadlines ("next week") are flagged, never converted to a date.
- The either/or check is a sentence heuristic: it needs the answer in the next
  sentence.
- Responsibility-conflict detection looks for the same noun after "the"; it is
  conservative and can miss paraphrases.
- Edits live in the browser only (no database this round). Export to Markdown is
  provided; PDF must be printed from the browser.

## Still to do before Round 2 submission

1. **Frontend (Shreya):** paste box → `/analyze` → split view (original left,
   brief right) → badges from `Status` → click an item to highlight
   `char_start`/`char_end` → edit fields → checklist → copy buttons
   (`brief.markdown` is ready to copy).
2. **Deploy:** frontend to Vercel, backend to Render/Railway. Set
   `ALLOWED_ORIGINS` to the frontend URL and `TRUST_PROXY_HEADERS=1`.
3. **A real Gemini key:** confirm the current free-tier model name and quota in
   AI Studio, then set `GEMINI_MODEL`.
4. **3–5 people try it.** Write down what they said and what you changed.
5. **Disclosure file:** Gemini (model + version), FastAPI, Pydantic,
   google-genai, the AI-assisted scaffolding, and the ReqBrief benchmark from
   your research.
6. **Architecture diagram:** update the Round 1 version — no PostgreSQL this
   round.

## Changes from the Round 1 plan (use this as your "changes" text)

- PostgreSQL removed for the Round 2 MVP. Edits stay in the browser, which is
  simpler and more private. It returns in Round 3 for the shareable client link.
- OpenAI replaced with the Google Gemini free tier. The provider call is isolated
  in `llm.py`, so switching back is a one-file change.
- The backend now emits the brief itself (`brief.py`), so the frontend renders
  verified content instead of writing it from scratch.

## Round 3 improvements (agreed — do not claim these as done)

1. Client-reply loop with an audit trail.
2. Project-type-aware decision packs (website / mobile / branding).
3. Shareable client-review link with Markdown/PDF export.
