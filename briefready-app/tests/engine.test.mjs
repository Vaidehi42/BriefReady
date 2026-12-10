// Backend tests for the BriefReady engine and Evidence Gate.
// Run with: npm test   (no API key or network needed)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
for (const f of ['util', 'dates', 'vocab', 'extractor', 'checks', 'gate', 'scoring', 'brief', 'pipeline', 'sample']) {
  require(`../lib/engine/${f}.js`)
}
const { pipeline, sample } = globalThis.BR

const TEXT =
  'Hi! We run a small bakery and need a modern website quickly. It should have a home page, ' +
  'a menu page and a contact form. Customers must be able to order cakes for pickup. Budget is around $2,000.'

const candidate = (text, category, status, quote) => ({
  text, category, status_candidate: status, source_quote: quote, reason: null,
})

test('offline analysis confirms only items with real quotes', () => {
  const r = pipeline.analyze(TEXT)
  const confirmed = r.items.filter((i) => i.status === 'Confirmed')
  assert.ok(confirmed.length > 0)
  for (const i of confirmed) assert.ok(TEXT.includes(i.source_quote), `quote not in text: ${i.source_quote}`)
  assert.equal(r.evidence_coverage_pct, 100)
})

test('vague words are flagged Unclear', () => {
  const r = pipeline.analyze(TEXT)
  assert.ok(r.items.some((i) => i.status === 'Unclear' && /modern/.test(i.text)))
})

test('AI candidate with a real quote is Confirmed and reaches the brief', () => {
  const r = pipeline.analyzeWithCandidates(TEXT, {
    candidate_items: [candidate('Online cake ordering for pickup', 'Feature', 'Confirmed', 'Customers must be able to order cakes for pickup')],
    candidate_contradictions: [], missing_decisions: [],
  })
  const item = r.items.find((i) => i.text === 'Online cake ordering for pickup')
  assert.equal(item.status, 'Confirmed')
  assert.ok(r.deliverables_checklist.some((d) => JSON.stringify(d).includes('Online cake ordering')))
})

test('Evidence Gate downgrades an AI item whose quote is invented', () => {
  const r = pipeline.analyzeWithCandidates(TEXT, {
    candidate_items: [candidate('Instagram integration', 'Feature', 'Confirmed', 'Please connect our Instagram feed')],
    candidate_contradictions: [], missing_decisions: [],
  })
  const item = r.items.find((i) => i.text === 'Instagram integration')
  assert.equal(item.status, 'Unclear')
  assert.match(item.reason, /could not be found/)
  assert.equal(r.gate.downgraded, 1)
})

test('Evidence Gate drops an AI contradiction without two real quotes', () => {
  const r = pipeline.analyzeWithCandidates(TEXT, {
    candidate_items: [],
    candidate_contradictions: [{ topic: 'Made up', quote_a: 'not in the text', quote_b: 'also not there' }],
    missing_decisions: [],
  })
  assert.equal(r.contradictions.length, 0)
})

test('AI missing decisions become prioritised clarification questions', () => {
  const r = pipeline.analyzeWithCandidates(TEXT, {
    candidate_items: [], candidate_contradictions: [],
    missing_decisions: ['Which payment method should be used for cake orders'],
  })
  const q = r.questions.find((x) => x.question === 'Which payment method should be used for cake orders?')
  assert.ok(q)
  assert.equal(q.priority_score, q.scope_impact + q.dependency_impact + q.rework_risk)
})

test('built-in sample runs', () => {
  const r = sample.run()
  assert.ok(r.items.length > 0)
})
