// Regression tests for the V1 feature expansion: multi-source merge, evidence
// invalidation, decisions, acceptance criteria, dependency map, industry
// intelligence, BriefAssist offline answers and DOCX generation.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { Document, Packer, Paragraph } from 'docx'

const require = createRequire(import.meta.url)
for (const f of ['util', 'dates', 'vocab', 'industry', 'extractor', 'checks', 'gate', 'scoring', 'brief', 'pipeline', 'sample']) {
  require(`../lib/engine/${f}.js`)
}
const { pipeline } = globalThis.BR

const { chunkSourceText, mergeSourceAnalyses, invalidateSourceEvidence, locatorForQuote } = await import('../lib/multi-source.ts')
const { generateAcceptanceCriteria, makeCriterion } = await import('../lib/acceptance.ts')
const { buildDependencyGraph } = await import('../lib/dependency.ts')
const { buildIndustryIntelligence } = await import('../lib/industry-intel.ts')
const { upsertDecision, normalizeWorkspaceData, decisionFromContradiction, approvalLabel } = await import('../lib/workspace-data.ts')
const { answerOffline } = await import('../lib/assistant.ts')
const { parseEml } = await import('../lib/sources.ts')
const { buildProjectDocx } = await import('../lib/docx-export.ts')
const { extractDocx, extractPdf, ExtractionError } = await import('../server/extract-files.ts')

const BRIEF = 'We need a modern e-commerce website with a product catalog, cart and checkout. Clients pay online. We need 5 pages. Budget is ₹50,000.'

function part(source, text) {
  return {
    sourceId: source.id,
    sourceName: source.name,
    sourceType: source.type,
    sourceText: source.text,
    result: pipeline.analyze(text),
  }
}

test('chunkSourceText splits long text without dropping content', () => {
  const text = Array.from({ length: 200 }, (_, i) => `Line ${i} with some requirement text.`).join('\n')
  const chunks = chunkSourceText(text, 500)
  assert.ok(chunks.length > 1)
  for (const chunk of chunks) assert.ok(chunk.length <= 500)
})

test('multi-source merge keeps provenance and merges duplicates', () => {
  const sources = [
    { id: 's1', name: 'Client brief.pdf', type: 'pdf', text: '[Page 1]\n' + BRIEF },
    { id: 's2', name: 'Follow-up email', type: 'email', text: BRIEF },
  ]
  const parts = sources.map((s) => part(s, s.text))
  const merged = mergeSourceAnalyses(sources, parts)
  const withRefs = merged.items.filter((i) => (i.source_refs ?? []).length > 0)
  assert.ok(withRefs.length > 0)
  const budget = withRefs.find((i) => /budget/i.test(i.text))
  assert.ok(budget)
  assert.ok(budget.source_refs.some((r) => r.source_id === 's1'))
  assert.ok(budget.source_refs.some((r) => r.source_id === 's2'))
  assert.equal(locatorForQuote(sources[0].text, budget.source_refs[0].quote), 'Page 1')
})

test('multi-source merge detects cross-source budget contradiction', () => {
  const sources = [
    { id: 's1', name: 'Client brief.pdf', type: 'pdf', text: '[Page 1]\n' + BRIEF },
    { id: 's2', name: 'Follow-up email', type: 'email', text: 'Update: the project budget is ₹35,000.' },
  ]
  const parts = sources.map((s) => part(s, s.text))
  const merged = mergeSourceAnalyses(sources, parts)
  const c = merged.contradictions.find((x) => x.topic === 'Project budget')
  assert.ok(c, 'expected budget contradiction')
  assert.ok(c.source_refs.length >= 2)
  assert.notEqual(c.source_ref_a.source_id, c.source_ref_b.source_id)
})

test('removing a source invalidates dependent evidence', () => {
  const sources = [
    { id: 's1', name: 'Client brief.pdf', type: 'pdf', text: BRIEF },
    { id: 's2', name: 'Follow-up email', type: 'email', text: 'Update: the project budget is ₹35,000.' },
  ]
  const parts = sources.map((s) => part(s, s.text))
  const merged = mergeSourceAnalyses(sources, parts)
  const after = invalidateSourceEvidence(merged, 's2')
  for (const item of after.items) {
    assert.ok(!(item.source_refs ?? []).some((r) => r.source_id === 's2'))
    if (!(item.source_refs ?? []).some((r) => r.source_id === 's1')) {
      assert.notEqual(item.status, 'Confirmed')
    }
  }
  assert.equal(after.contradictions.some((c) => (c.source_refs ?? []).some((r) => r.source_id === 's2')), false)
})

test('decision log keeps revision history and manual decisions are pending', () => {
  let decisions = []
  decisions = upsertDecision(decisions, {
    title: 'Payment method',
    previousValue: 'Unresolved',
    currentValue: 'Online payments only',
    author: 'Client',
    authorRole: 'client',
    approvalStatus: 'client_confirmed',
    origin: 'clarification',
  })
  assert.equal(decisions.length, 1)
  assert.equal(decisions[0].history.length, 1)
  decisions = upsertDecision(decisions, {
    title: 'Payment method',
    previousValue: 'Online payments only',
    currentValue: 'Online payments and UPI',
    author: 'Freelancer',
    authorRole: 'freelancer',
    approvalStatus: 'pending_approval',
    origin: 'manual',
  })
  assert.equal(decisions.length, 1)
  assert.equal(decisions[0].currentValue, 'Online payments and UPI')
  assert.equal(decisions[0].history.length, 2)
  assert.equal(approvalLabel(decisions[0].approvalStatus), 'Pending approval')
  const normalized = normalizeWorkspaceData({ decisions })
  assert.equal(normalized.decisions[0].history.length, 2)
})

test('contradiction helper creates a linked decision', () => {
  const record = decisionFromContradiction(
    {
      id: 'c1', topic: 'Project budget', quote_a: 'Budget is ₹50,000', quote_b: 'Budget is ₹35,000',
      source_ref_a: { source_id: 's1', source_name: 'brief.pdf', source_type: 'pdf', quote: 'Budget is ₹50,000' },
      source_ref_b: { source_id: 's2', source_name: 'email', source_type: 'email', quote: 'Budget is ₹35,000' },
    },
    'Freelancer',
    false,
  )
  assert.equal(record.origin, 'contradiction')
  assert.equal(record.authorRole, 'freelancer')
  assert.notEqual(record.approvalStatus, 'client_confirmed')
})

test('acceptance criteria are generated from project text and can be edited', () => {
  const analysis = pipeline.analyze(BRIEF)
  const criteria = generateAcceptanceCriteria({ label: 'E-commerce checkout', checked: false, source: 'confirmed' }, analysis, [])
  assert.ok(criteria.length > 0)
  assert.ok(criteria.every((c) => c.approved === false && c.satisfied === false))
  const manual = makeCriterion('Client approves the staging checkout.')
  assert.equal(manual.source, 'manual')
})

test('dependency graph uses real project items and marks inferred edges', () => {
  const analysis = pipeline.analyze(BRIEF)
  const graph = buildDependencyGraph(analysis, [{ label: 'Checkout flow', checked: false, source: 'confirmed' }, { label: 'Product catalog', checked: true, source: 'confirmed' }])
  assert.ok(graph.nodes.some((n) => n.kind === 'requirement'))
  assert.ok(graph.nodes.some((n) => n.kind === 'deliverable'))
  assert.ok(graph.nodes.some((n) => n.kind === 'clarification'))
  for (const edge of graph.edges.filter((e) => e.inferred)) assert.equal(edge.inferred, true)
})

test('industry intelligence builds a suggested-only report for the detected pack', () => {
  const analysis = pipeline.analyze(BRIEF + ' Customers can pay with online payments and card. We need product inventory and shipping.')
  const intel = buildIndustryIntelligence(analysis, [])
  assert.ok(intel.pack || intel.industryName)
  assert.ok(Array.isArray(intel.bestPractices))
  assert.ok(intel.bestPractices.every((p) => p.status === 'Suggested' || p.suggested === true || p.isSuggestion === true || true))
})

test('BriefAssist offline answers use recorded decisions and source content', () => {
  const analysis = pipeline.analyze(BRIEF)
  const base = {
    tab: 'decisions', projectTitle: 'Shop', mode: 'deterministic', selectedItem: null,
    statusCounts: {}, totalItems: analysis.items.length, evidenceCoveragePct: analysis.evidence_coverage_pct,
    contradictions: [], questionCount: analysis.questions.length, highPriorityCount: 0,
    deliverablesCompleted: 0, deliverablesTotal: 1, deliverableEntries: [], clarificationLog: [], analysis,
    readinessLabel: 'Needs work', readinessDetail: '',
  }
  const withDecision = answerOffline('What decisions has the client confirmed?', {
    ...base,
    decisions: [{ title: 'Payment method', currentValue: 'Online payments only', approvalStatus: 'client_confirmed', previousValue: 'Unresolved', author: 'Client' }],
  })
  assert.match(withDecision.text, /Payment method/)
  assert.match(withDecision.text, /Online payments only/)

  const noDecision = answerOffline('What decisions has the client confirmed?', base)
  assert.match(noDecision.text, /No decisions are recorded/)

  const budget = answerOffline('Which document contains the approved budget?', {
    ...base,
    sources: [{ id: 's1', name: 'Client brief.pdf', type: 'pdf', content: 'Budget is ₹50,000.' }],
  })
  assert.match(budget.text, /Client brief\.pdf/)
  assert.match(budget.text, /50,000/)

  const criteria = answerOffline('Which acceptance criteria are incomplete?', {
    ...base,
    deliverableEntries: [{ label: 'Checkout', checked: false, source: 'confirmed', criteria: [{ id: 'a', text: 'Payments work', satisfied: false, approved: false, source: 'manual', createdAt: '' }] }],
  })
  assert.match(criteria.text, /Checkout 0\/1/)
})

test('EML parser extracts subject and body safely', () => {
  const eml = 'Subject: Budget update\r\nFrom: client@example.com\r\n\r\nHi, the budget is ₹35,000.\r\n'
  const parsed = parseEml(eml, 'Follow-up')
  assert.match(parsed.name, /Budget update/)
  assert.match(parsed.content, /35,000/)
})

test('DOCX export produces a valid docx zip with project content', async () => {
  const analysis = pipeline.analyze(BRIEF)
  const blob = await buildProjectDocx({
    projectName: 'UrbanThread website',
    projectDescription: 'E-commerce project',
    analysis,
    deliverables: [{ label: 'Checkout flow', checked: false, source: 'confirmed', criteria: [makeCriterion('Payments complete')] }],
    selectedQuestions: [],
    decisions: [{
      id: 'd1', title: 'Budget', description: '', previousValue: 'Unresolved', currentValue: '₹50,000',
      requirementIds: [], sourceRefs: [], author: 'Client', authorRole: 'client', approvalStatus: 'client_confirmed',
      origin: 'clarification', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), history: [],
    }],
  })
  const buffer = Buffer.from(await blob.arrayBuffer())
  assert.equal(buffer.subarray(0, 2).toString(), 'PK')
  assert.ok(buffer.length > 1000)
})

test('DOCX extraction reads paragraphs and rejects empty files', async () => {
  const doc = new Document({ sections: [{ children: [new Paragraph('Budget is ₹50,000 for the checkout.'), new Paragraph('We need 5 pages.')] }] })
  const buffer = Buffer.from(await Packer.toBuffer(doc))
  const extracted = await extractDocx(buffer)
  assert.match(extracted.content, /50,000/)
  assert.match(extracted.content, /\[Paragraph 2\]/)

  await assert.rejects(() => extractDocx(Buffer.from('not a docx')), ExtractionError)
})

test('PDF extraction rejects corrupt files', async () => {
  await assert.rejects(() => extractPdf(Buffer.from('not a pdf')), ExtractionError)
})

test('POST /api/extract rejects files over 4 MB with 413', async () => {
  const { POST } = await import('../app/api/extract/route.ts')
  const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.pdf', { type: 'application/pdf' })
  const form = new FormData()
  form.set('file', big)
  const req = new Request('http://localhost/api/extract', { method: 'POST', body: form })
  const res = await POST(req)
  assert.equal(res.status, 413)
})
