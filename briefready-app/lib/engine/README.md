# Shared industry intelligence

`industry-packs.json` is the single versioned source of domain terminology, detection signals, conditional requirements, clarifications, risks, suggestions, contradictions, and brief fields. Both the browser engine and the server load `industry.js` before the shared extractor and pipeline. Keep industry rules in the catalog rather than duplicating them in either runtime.

Each pack has an `id`, display `name`, contextual detection patterns, relevant categories and terminology, conditional requirements, extraction patterns, ambiguities, contradiction rules, question templates and priorities, risks, best practices, dependencies, and brief fields. Increment the catalog's root `version` when rule behavior changes. Regex patterns are JavaScript regular-expression source strings and are compiled case-insensitively by the shared engine.

Industry-derived Confirmed items must be tied to a matched span in the original request. Conditional requirements produce Missing items only when their `when` patterns apply and no `satisfied_by` pattern matches. Keep optional practices and potential risks Suggested; never use pack content as client evidence. If a pack adds a new requirement category, add that category to the Evidence Gate allowlist in `gate.js`.

Add or update representative fixtures in `tests/engine.test.mjs` for detection, mixed requests, conditional gaps, contradictions, suggestions, manual overrides, and evidence verification. Run `npm test` from `briefready-app`; it does not require credentials or network access.
