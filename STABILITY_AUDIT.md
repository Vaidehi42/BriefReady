# BriefReady V1 — Stability, Security & Production Readiness Audit

## 1. Bugs Discovered & Fixed

### 1.1 Refreshing Workspace Redirected to Overview (Critical)
- **Root Cause:** `selectTab` in `briefready-app/components/workspace/workspace-shell.tsx` only updated React state (`setTab`) without updating the URL query string (`?tab=...`), and initial load only restored 3 tab names (`new-analysis`, `projects`, `profile`).
- **Fix Implemented:**
  - Updated `selectTab` to sync `?tab=<next>` and `?project=<id>` to `window.history.pushState`.
  - Added a `popstate` listener for browser Back/Forward navigation.
  - Updated initial load to restore all 17 valid `WorkflowTab` values (`evidence`, `requirements`, `verification`, `questions`, `client-collaboration`, `brief`, `deliverables`, `readiness`, `scope-changes`, `communication`, `exports`, `history`, etc.).
- **Files Modified:** `briefready-app/components/workspace/workspace-shell.tsx`

### 1.2 Refreshing Dashboard Redirected Authenticated Users to `/login` (Critical)
- **Root Cause:** In `briefready-app/components/auth/auth-provider.tsx`, `authLoading` became `false` one render frame before `profileLoading` became `true`, causing `workspace-shell.tsx` to see `loading === false && session === null` and redirect to `/login`.
- **Fix Implemented:** Updated `loading` in `AuthProvider` to `authLoading || profileLoading || Boolean(authUser && !session)`.
- **Files Modified:** `briefready-app/components/auth/auth-provider.tsx`

### 1.3 Scope Changes Lost State on Refresh (High)
- **Root Cause:** `ScopeChanges` stored input/results only in React state, and an initial `localStorage` hydration race overwrote saved state with empty defaults on mount.
- **Fix Implemented:** Added per-project `localStorage` persistence (`briefready:scope-changes:${projectId ?? 'demo'}`) guarded by `hydratedKeyRef`, plus Supabase `scope_comparisons` persistence for authenticated saved projects.
- **Files Modified:** `briefready-app/components/workspace/scope-changes.tsx`, `briefready-app/lib/scope-comparison.ts`, `briefready-app/lib/supabase/scope-repository.ts`

### 1.4 Client Collaboration Infinite Loading / Flickering Loop (High)
- **Root Cause:** `WorkspaceShell` passed an inline arrow function to `onPendingCountChange`, which was in `fetchBundle`'s `useCallback` dependency array in `ClientCollaboration`, causing an infinite re-fetch loop.
- **Fix Implemented:** Stored `onPendingCountChange` in a `useRef`, added `inFlightRef` request deduplication and `activeProjectRef` stale-response guard, and separated initial loading from background refreshing.
- **Files Modified:** `briefready-app/components/workspace/client-collaboration.tsx`, `briefready-app/components/workspace/workspace-shell.tsx`

### 1.5 Gemini Model Mismatch on Vercel Production (High)
- **Root Cause:** `server/gemini.ts` and `.env.example` defaulted to `gemini-2.5-flash` with obsolete fallbacks, while local `.env.local` used `gemini-3.5-flash-lite`.
- **Fix Implemented:** Updated `DEFAULT_MODEL` to `'gemini-3.5-flash-lite'`, removed obsolete `FALLBACK_MODELS`, and updated `.env.example`.
- **Files Modified:** `briefready-app/server/gemini.ts`, `briefready-app/.env.example`

### 1.6 TypeScript `ignoreBuildErrors: true` & Duplicate Folder Exclusion (Medium)
- **Root Cause:** `next.config.mjs` had `ignoreBuildErrors: true`, and `BriefReady_Landing_Full/` caused `tsc` errors.
- **Fix Implemented:** Excluded `BriefReady_Landing_Full` in `tsconfig.json` and `.vercelignore` without deleting it, and removed `ignoreBuildErrors: true` from `next.config.mjs`.
- **Files Modified:** `briefready-app/tsconfig.json`, `briefready-app/.vercelignore`, `briefready-app/next.config.mjs`

---

## 2. Verification Results
- `npx tsc --noEmit` (in `briefready-app`): **0 errors** (exit code `0`).
- `npm test` (in `briefready-app`): **18/18** tests passed in `tests/engine.test.mjs`.

---

## 3. Required Supabase Migrations (Manual Review)
Apply these additive migrations in the Supabase SQL Editor in order:
1. `briefready-app/supabase/migrations/20261211000100_scope_comparisons.sql`
2. `briefready-app/supabase/migrations/20261211000200_client_collaboration.sql`

---

## 4. Required Vercel Environment Variables
- `GEMINI_MODEL=gemini-3.5-flash-lite`
- `GEMINI_API_KEY=<your-key>`
- `NEXT_PUBLIC_SUPABASE_URL=<your-supabase-url>`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>`
