// Regression tests for the final end-to-end functionality corrections.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
for (const f of ['util', 'dates', 'vocab', 'industry', 'extractor', 'checks', 'gate', 'scoring', 'brief', 'pipeline', 'sample']) {
  require(`../lib/engine/${f}.js`)
}
const { pipeline } = globalThis.BR

const { chunkSourceText, mergeSourceAnalyses } = await import('../lib/multi-source.ts')
const { applyAcceptedClarification } = await import('../lib/clarification-sync.ts')
const { questionStableId, questionMatchesId, responseMatchesQuestion } = await import('../lib/question-ids.ts')
const { answerOffline } = await import('../lib/assistant.ts')
const { buildGmailComposeUrl } = await import('../lib/integrations.ts')
const { generateText, GeminiError } = await import('../server/gemini.ts')

function makeCtx(overrides = {}) {
  const analysis = pipeline.analyze('We need a 5 page website with online payments. Budget INR 50,000.')
  return {
    tab: 'overview',
    projectTitle: 'Test project',
    mode: 'deterministic',
    selectedItem: null,
    statusCounts: {},
    totalItems: analysis.items.length,
    evidenceCoveragePct: 0,
    contradictions: analysis.contradictions,
    questionCount: analysis.questions.length,
    highPriorityCount: 0,
    deliverablesCompleted: 0,
    deliverablesTotal: 0,
    deliverableEntries: [],
    clarificationLog: [],
    analysis,
    readinessLabel: 'Test',
    readinessDetail: 'Test detail',
    ...overrides,
  }
}

test('email header dates are not treated as deadline evidence or deadline conflicts', () => {
  const email = [
    'From: Client <client@example.com>',
    'To: Team <team@example.com>',
    'Date: 12 December 2026',
    'Subject: Meeting notes about our website',
    '',
    'We met on 5 December 2026 to discuss the website.',
    'We need the website delivered by 15 February 2027.',
    'Budget is INR 45,000. We need 5 pages.',
  ].join('\n')
  const result = pipeline.analyze(email)
  const deadlineContradictions = result.contradictions.filter((c) => /deadline|date/i.test(c.topic))
  assert.equal(deadlineContradictions.length, 0)
  const questions = result.questions.map((q) => q.question).join(' ')
  assert.doesNotMatch(questions, /12 December 2026/)
  const deadlineItems = result.items.filter((i) => /15 February 2027/.test(i.source_quote ?? ''))
  assert.ok(deadlineItems.length > 0)
})

test('COD and online-only payment statements create a payment method contradiction', () => {
  const result = pipeline.analyze(
    'Cash on delivery (COD) is the only accepted payment method. Online prepaid payments are the only accepted payment method.',
  )
  assert.ok(result.contradictions.some((c) => /payment method/i.test(c.topic)))
})

test('cross-source contradictions become clarification questions and dedupe by family', () => {
  const sources = [
    { id: 's1', name: 'brief.pdf', type: 'pdf', text: 'The budget is INR 50,000. The deadline is 31 January 2027.' },
    { id: 's2', name: 'email.eml', type: 'email', text: 'Update: the budget is INR 45,000. Deliver by 15 February 2027.' },
  ]
  const parts = sources.map((source) => ({
    sourceId: source.id,
    sourceName: source.name,
    sourceType: source.type,
    sourceText: source.text,
    result: pipeline.analyze(source.text),
  }))
  const merged = mergeSourceAnalyses(sources, parts)
  assert.ok(merged.contradictions.some((c) => /budget/i.test(c.topic)))
  assert.ok(merged.contradictions.some((c) => /deadline/i.test(c.topic)))
  const conflictQuestions = merged.questions.filter((q) => q.qkey?.startsWith('conflict:'))
  const families = conflictQuestions.map((q) => q.qkey)
  assert.equal(new Set(families).size, families.length)
})

test('stable question IDs match published responses and legacy IDs', () => {
  const q = { id: 'q1', qkey: 'conflict:budget', question: 'Which budget?' }
  assert.equal(questionStableId(q), 'q:conflict:budget')
  assert.ok(questionMatchesId(q, 'q:conflict:budget'))
  assert.ok(questionMatchesId(q, 'q1'))
  assert.ok(responseMatchesQuestion({ questionId: 'q:conflict:budget' }, q))
  assert.ok(responseMatchesQuestion({ questionId: 'q1' }, q))
  assert.ok(responseMatchesQuestion({ questionId: 'other', questionText: 'Which budget?' }, q))
})

test('accepted clarification updates linked requirement, evidence and contradiction once', () => {
  const analysis = pipeline.analyze('We need an online store. Online payments are required. Budget is INR 50,000.')
  const missing = analysis.items.find((i) => i.status === 'Missing') ?? analysis.items[0]
  const question = {
    id: 'q1',
    qkey: 'missing:payment-provider',
    question: 'Which payment provider is required?',
    scope_impact: 3,
    dependency_impact: 3,
    rework_risk: 3,
    priority_score: 9,
    priority_label: 'High',
    linked_item_id: missing.id,
  }
  const withQuestion = { ...analysis, questions: [question] }
  const response = {
    id: 'resp-1',
    questionId: questionStableId(question),
    questionText: question.question,
    answerText: 'Use Razorpay only.',
  }
  const first = applyAcceptedClarification(withQuestion, response)
  assert.equal(first.changed, true)
  const updated = first.analysis.items.find((i) => i.id === missing.id)
  assert.equal(updated.status, 'Confirmed')
  assert.equal(updated.source_quote, 'Use Razorpay only.')
  assert.ok((updated.source_refs ?? []).some((ref) => ref.source_id === 'client-clarification'))
  assert.match(updated.reason ?? '', /Accepted client clarification/)

  const second = applyAcceptedClarification(first.analysis, response)
  assert.equal(second.changed, false)
})

test('accepted conflict response resolves contradiction and marks conflict items', () => {
  const analysis = pipeline.analyze(
    'The total project budget is INR 50,000. Cash on delivery (COD) is the only accepted payment method. Online prepaid payments are the only accepted payment method.',
  )
  const contradiction = analysis.contradictions.find((c) => /payment/i.test(c.topic))
  assert.ok(contradiction)
  const question = {
    id: 'q2',
    qkey: 'conflict:payment method',
    question: 'Which payment method applies?',
    scope_impact: 3,
    dependency_impact: 3,
    rework_risk: 3,
    priority_score: 9,
    priority_label: 'High',
    linked_item_id: null,
  }
  const result = applyAcceptedClarification(
    { ...analysis, questions: [question] },
    {
      id: 'resp-2',
      questionId: 'q:conflict:payment method',
      questionText: question.question,
      answerText: 'Online prepaid payments only.',
    },
    question,
  )
  assert.equal(result.changed, true)
  const resolved = result.analysis.contradictions.find((c) => c.id === contradiction.id)
  assert.equal(resolved.resolution, 'Online prepaid payments only.')
  assert.ok(result.analysis.items.some((i) => /Client decision recorded: Online prepaid payments only/.test(i.reason ?? '')))
})

test('BriefAssist answers product and Industry Intelligence questions from the guide', () => {
  const ctx = makeCtx()
  const industry = answerOffline('What is Industry Intelligence and where do I find it?', ctx)
  assert.equal(industry.action?.tab, 'industry')
  assert.match(industry.text, /Project Intelligence|industry-specific|sidebar/i)
  const report = answerOffline('How do I use Report Studio?', ctx)
  assert.equal(report.action?.tab, 'exports')
  assert.match(report.text, /Report Studio/)
})

test('Gmail compose URL encodes recipient, subject, and multiline body', () => {
  const url = buildGmailComposeUrl({
    to: 'client+test@example.com',
    subject: 'Budget & scope?',
    body: 'Line one\nLine two & INR 45,000',
  })
  const parsed = new URL(url)
  assert.equal(parsed.searchParams.get('to'), 'client+test@example.com')
  assert.equal(parsed.searchParams.get('su'), 'Budget & scope?')
  assert.equal(parsed.searchParams.get('body'), 'Line one\nLine two & INR 45,000')
})

test('Gemini client retries transient errors and falls back to the next model', async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.GEMINI_API_KEY
  const originalModel = process.env.GEMINI_MODEL
  process.env.GEMINI_API_KEY = 'test-key'
  process.env.GEMINI_MODEL = 'model-missing'
  const calls = []
  globalThis.fetch = async (input) => {
    const url = String(input)
    calls.push(url)
    if (url.includes('model-missing')) {
      return new Response(JSON.stringify({ error: { message: 'not found' } }), { status: 404 })
    }
    if (url.includes('gemini-3.5-flash-lite')) {
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }),
        { status: 200 },
      )
    }
    return new Response('{}', { status: 503 })
  }
  try {
    const text = await generateText({ prompt: 'test', json: true })
    assert.equal(text, '{"ok":true}')
    assert.equal(calls.length, 2)
    assert.ok(calls[0].includes('model-missing'))
    assert.ok(calls[1].includes('gemini-3.5-flash-lite'))
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = originalKey
    if (originalModel === undefined) delete process.env.GEMINI_MODEL
    else process.env.GEMINI_MODEL = originalModel
  }
})

test('Gemini client reports a clear error after bounded retries', async () => {
  const originalFetch = globalThis.fetch
  const originalKey = process.env.GEMINI_API_KEY
  const originalFallbacks = process.env.GEMINI_FALLBACK_MODELS
  process.env.GEMINI_API_KEY = 'test-key'
  process.env.GEMINI_FALLBACK_MODELS = 'a,b,c'
  let count = 0
  globalThis.fetch = async () => {
    count += 1
    return new Response('upstream failure', { status: 503 })
  }
  try {
    await assert.rejects(
      () => generateText({ prompt: 'test' }),
      (err) => err instanceof GeminiError && err.status === 503,
    )
    assert.ok(count <= 8, `expected bounded attempts, got ${count}`)
  } finally {
    globalThis.fetch = originalFetch
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = originalKey
    if (originalFallbacks === undefined) delete process.env.GEMINI_FALLBACK_MODELS
    else process.env.GEMINI_FALLBACK_MODELS = originalFallbacks
  }
})
