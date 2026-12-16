import type { AnalysisMode, AnalyzeResponse, Contradiction, RequirementItem } from './api'
import { findRelevantItems } from './assist-context'
import type { ClarificationLogEntry, DeliverableEntry } from './export'
import type { DecisionRecord } from './workspace-data'
import { GUIDE_TOPICS } from './user-guide-data'

export interface AssistantContext {
  tab: string
  projectTitle: string
  mode: AnalysisMode
  selectedItem: RequirementItem | null
  statusCounts: Record<string, number>
  totalItems: number
  evidenceCoveragePct: number
  contradictions: Contradiction[]
  resolvedContradictionIds?: Record<string, boolean>
  questionCount: number
  highPriorityCount: number
  deliverablesCompleted: number
  deliverablesTotal: number
  deliverableEntries: DeliverableEntry[]
  clarificationLog: ClarificationLogEntry[]
  analysis: AnalyzeResponse | null
  pendingQuestion?: string
  readinessLabel: string
  readinessDetail: string
  sources?: Array<{ id: string; name: string; type: string; content: string }>
  decisions?: DecisionRecord[]
  scopeSummary?: string | null
  dependencyLabels?: string[]
}

export interface AssistantMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  evidenceRef?: {
    id: string
    quote: string
    status: RequirementItem['status']
  }
  evidenceRefs?: Array<{
    id: string
    quote: string
    status: RequirementItem['status']
  }>
  action?: {
    label: string
    tab: string
  }
  mode: 'offline' | 'ai'
}

export function getSuggestedQuestions(tab: string, hasSelectedItem: boolean): string[] {
  if (hasSelectedItem) {
    return [
      'Why was this requirement classified this way?',
      'What is the supporting evidence?',
      'What should I do next?',
    ]
  }
  switch (tab) {
    case 'new-analysis':
      return ['What should I paste here?', 'How does analysis work?', 'Deterministic vs AI-assisted?']
    case 'overview':
      return ['What does evidence coverage mean?', 'Is my project ready?', 'What should I do next?']
    case 'requirements':
      return [
        'Do I need a website or a web app?',
        'Which payment gateway is required?',
        'What requirements are still missing?',
      ]
    case 'evidence':
    case 'verification':
      return [
        'How does evidence verification work?',
        'What does evidence coverage mean?',
        'How are contradictions handled?',
      ]
    case 'questions':
      return [
        'How is question priority calculated?',
        'Technical vs Client-friendly mode?',
        'How do I record a client reply?',
      ]
    case 'brief':
      return ['How do I edit my project brief?', 'What does To be confirmed mean?']
    case 'deliverables':
      return ['How do I use the checklist?', 'What deliverables are expected?']
    case 'scope-changes':
      return ['How do I compare scope changes?', 'What changed from the previous scope?', 'Which deliverables are affected by a scope change?']
    case 'exports':
      return ['Which report should I share with my client?']
    case 'sources':
      return ['Which document or email contains the approved budget?', 'Which source supports the confirmed requirements?']
    case 'decisions':
      return ['What decisions has the client confirmed?', 'Which decisions still need approval?']
    case 'dependency-map':
      return ['Which requirements are blocking my project?', 'Which requirements have contradictory evidence?']
    case 'industry':
      return ['What industry-specific information is missing?', 'Which best practices are only suggestions?']
    case 'deliverables':
      return ['Which acceptance criteria are incomplete?', 'What deliverables are expected?']
    default:
      return ['What should I do next?', 'Which requirements contradict one another?']
  }
}

function quote(item: RequirementItem): string {
  return item.source_quote ? `Supporting quotation: "${item.source_quote}".` : 'No exact supporting quotation was found.'
}

function looksLike(question: string, ...needles: string[]): boolean {
  return needles.some((needle) => question.includes(needle))
}

function findByKeywords(items: RequirementItem[], ...keywords: string[]): RequirementItem[] {
  return items.filter((item) => {
    const hay = `${item.text} ${item.source_quote ?? ''} ${item.reason ?? ''}`.toLowerCase()
    return keywords.some((keyword) => hay.includes(keyword))
  })
}

function latestClarification(ctx: AssistantContext, ...keywords: string[]): ClarificationLogEntry | undefined {
  return [...ctx.clarificationLog]
    .reverse()
    .find((entry) => {
      const hay = `${entry.question} ${entry.clientReply}`.toLowerCase()
      return keywords.some((keyword) => hay.includes(keyword))
    })
}

const GUIDE_TAB: Record<string, string> = {
  introduction: 'overview',
  'account-and-project-setup': 'projects',
  'smart-vs-offline-mode': 'new-analysis',
  overview: 'overview',
  'requirement-labels': 'requirements',
  'evidence-verification-gate': 'evidence',
  'project-brief': 'brief',
  deliverables: 'deliverables',
  'clarification-questions': 'questions',
  'client-collaboration': 'client-collaboration',
  'client-portal': 'client-collaboration',
  'project-readiness': 'readiness',
  'industry-intelligence': 'industry',
  'scope-changes': 'scope-changes',
  'communication-studio': 'communication',
  'report-studio': 'exports',
  briefassist: 'overview',
  'my-projects-and-version-history': 'history',
  'worked-example': 'overview',
  faq: 'overview',
  'responsible-use-and-limitations': 'overview',
}

function guideReply(topic: (typeof GUIDE_TOPICS)[number]): Omit<AssistantMessage, 'id' | 'role'> & { matched?: boolean } {
  const detail = [
    topic.whyItExists ?? '',
    ...topic.paragraphs.slice(0, 1),
    ...(topic.steps?.length ? [`Steps: ${topic.steps.slice(0, 4).join(' ')}`] : []),
    ...(topic.bullets?.length ? [topic.bullets.slice(0, 2).map((b) => `${b.label}: ${b.text}`).join(' ')] : []),
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 900)
  const tab = GUIDE_TAB[topic.slug]
  return {
    matched: true,
    text: `${topic.title}: ${detail}`,
    action: tab
      ? {
          label: topic.slug === 'industry-intelligence' ? 'Open Industry Intelligence' : `Open ${topic.title}`,
          tab,
        }
      : undefined,
    mode: 'offline',
  }
}

function answerProductGuide(question: string): ReturnType<typeof guideReply> | null {
  const q = question.toLowerCase().replace(/[?]/g, ' ').replace(/\s+/g, ' ').trim()
  if (q.includes('industry intelligence') || q.includes('industry insights')) {
    const topic = GUIDE_TOPICS.find((t) => t.slug === 'industry-intelligence')
    if (topic) {
      return {
        ...guideReply(topic),
        text: `Industry Intelligence is in Project Intelligence in the workspace sidebar. It shows industry-specific checks, gaps and suggested best practices for the detected industry. Treat those suggestions as guidance, not confirmed client scope, and confirm them with the client before adding them to the brief. ${guideReply(topic).text}`.slice(0, 1100),
      }
    }
  }
  const exact = GUIDE_TOPICS.find((t) => q.includes(t.title.toLowerCase()))
  const intent = /\b(how do i|how to|how does|where is|where can|where do|what is|what does|what are|explain|guide|help me|can i|should i|what should i|difference between)\b/.test(q)
  if (!exact && !intent) return null
  const tokens = q
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !['the', 'and', 'for', 'how', 'what', 'where', 'does', 'with', 'use', 'using', 'can', 'should', 'this', 'that', 'briefready'].includes(t))
  if (tokens.length === 0 && !exact) return null
  const scored = GUIDE_TOPICS.map((topic) => {
    const hay = `${topic.title} ${topic.slug.replace(/-/g, ' ')} ${topic.whyItExists ?? ''} ${topic.paragraphs.join(' ')}`.toLowerCase()
    let score = exact?.slug === topic.slug ? 10 : 0
    if (hay.includes(topic.title.toLowerCase()) && q.includes(topic.title.toLowerCase())) score += 6
    for (const token of tokens) {
      if (hay.includes(token)) score += 1
    }
    return { topic, score }
  }).sort((a, b) => b.score - a.score)
  const best = scored[0]
  if (!best || best.score < 2) return null
  return guideReply(best.topic)
}

export function answerOffline(
  question: string,
  ctx: AssistantContext,
): Omit<AssistantMessage, 'id' | 'role'> & { matched?: boolean } {
  const q = question.toLowerCase()
  const items = ctx.analysis?.items ?? []
  const original = (ctx.analysis?.original_text ?? '').toLowerCase()

  if (
    ctx.selectedItem &&
    (q.includes('why') || q.includes('classified') || q.includes('explain') || q.includes('supporting evidence') || q.includes('flagged'))
  ) {
    const item = ctx.selectedItem
    return {
      matched: true,
      text: `${item.text} is classified as ${item.status} (${item.category}). ${quote(item)} ${item.reason ?? ''}`.trim(),
      evidenceRef: item.source_quote
        ? { id: item.id, quote: item.source_quote, status: item.status }
        : undefined,
      action: item.status !== 'Confirmed' ? { label: 'Prepare Clarification Questions', tab: 'questions' } : undefined,
      mode: 'offline',
    }
  }

  const productIntent =
    /\b(briefready|industry intelligence|industry insights|user guide|workspace|sidebar|client portal|offline mode|smart mode|deterministic)\b/.test(q) ||
    /^(how do i|how to|where is|where can|where do i|what is|what does|explain)\b/.test(q.trim())
  if (productIntent && !q.includes('why was this') && !q.includes('supporting evidence')) {
    const productReply = answerProductGuide(q)
    if (productReply) return productReply
  }

  if (looksLike(q, 'website or a web app', 'website or web app', 'site or an app', 'website vs')) {
    const dynamic = findByKeywords(
      items,
      'login',
      'authentication',
      'checkout',
      'cart',
      'payment',
      'admin',
      'dashboard',
      'account',
    )
    const site = findByKeywords(items, 'website', 'storefront', 'web app', 'ecommerce', 'e-commerce')
    if (dynamic.length > 0 || /login|checkout|cart|admin|payment|account/.test(original)) {
      const first = dynamic[0] ?? site[0]
      return {
        matched: true,
        text:
          'This project is more than a static brochure website. The client request includes application-like behaviour such as catalogue/cart/checkout, authentication, payments, or an admin dashboard. Treat it as a dynamic e-commerce website with web-app functionality unless the client later limited scope.',
        evidenceRef: first?.source_quote
          ? { id: first.id, quote: first.source_quote, status: first.status }
          : undefined,
        mode: 'offline',
      }
    }
    if (site.length > 0 || original.includes('website')) {
      return {
        matched: true,
        text: 'The client asked for a website. There is not enough evidence of accounts, checkout, or other application workflows to treat it as a full web app.',
        evidenceRef: site[0]?.source_quote
          ? { id: site[0].id, quote: site[0].source_quote, status: site[0].status }
          : undefined,
        mode: 'offline',
      }
    }
  }

  if (looksLike(q, 'payment gateway', 'payment provider', 'razorpay', 'stripe', 'paypal')) {
    const payments = findByKeywords(items, 'razorpay', 'stripe', 'paypal', 'payment gateway', 'payment provider')
    const clarification = latestClarification(ctx, 'razorpay', 'stripe', 'paypal', 'payment')
    if (payments.length > 0) {
      const names = payments.map((item) => item.text).join('; ')
      return {
        matched: true,
        text: `${clarification ? `After client clarification: ${clarification.clientReply}. Originally extracted: ` : ''}${names}.`,
        evidenceRef: payments[0].source_quote
          ? { id: payments[0].id, quote: payments[0].source_quote, status: payments[0].status }
          : undefined,
        mode: 'offline',
      }
    }
  }

  if (looksLike(q, 'cash on delivery', 'cod')) {
    const cod = findByKeywords(items, 'cash on delivery', 'cod')
    const onlineOnly = findByKeywords(items, 'online-only', 'online only', 'online payments only')
    const conflict = ctx.contradictions.find((c) => /payment method|cod|cash on delivery/i.test(c.topic))
    const clarification = latestClarification(ctx, 'cash on delivery', 'cod', 'online')
    if (clarification) {
      return {
        matched: true,
        text: `The later client clarification says: "${clarification.clientReply}". Treat that as the current instruction, and keep the earlier COD wording only if it was not superseded.`,
        mode: 'offline',
      }
    }
    if (conflict) {
      return {
        matched: true,
        text: `Cash on Delivery is mentioned, but it conflicts with another checkout instruction. Statement A: "${conflict.quote_a}". Statement B: "${conflict.quote_b}". Do not treat COD as confirmed for launch until the client resolves this.`,
        action: { label: 'Inspect contradiction', tab: 'requirements' },
        mode: 'offline',
      }
    }
    if (cod.length > 0) {
      return {
        matched: true,
        text: `Cash on Delivery appears in the extracted requirements (${cod[0].text}). Status: ${cod[0].status}.`,
        evidenceRef: cod[0].source_quote
          ? { id: cod[0].id, quote: cod[0].source_quote, status: cod[0].status }
          : undefined,
        mode: 'offline',
      }
    }
    if (onlineOnly.length > 0) {
      return {
        matched: true,
        text: 'The request points to online payments and does not confirm Cash on Delivery for launch.',
        evidenceRef: onlineOnly[0].source_quote
          ? { id: onlineOnly[0].id, quote: onlineOnly[0].source_quote, status: onlineOnly[0].status }
          : undefined,
        mode: 'offline',
      }
    }
  }

  if (looksLike(q, 'deadline', 'due date', 'when is it due', 'delivery date')) {
    const deadlines = items.filter((item) => item.category === 'Deadline' || /deadline|date|week|month/i.test(item.text))
    const confirmed = deadlines.filter((item) => item.status === 'Confirmed')
    const conflict = ctx.contradictions.find((c) => /deadline/i.test(c.topic))
    if (conflict && !ctx.resolvedContradictionIds?.[conflict.id]) {
      return {
        matched: true,
        text: `The deadline is not confirmed because two statements conflict: "${conflict.quote_a}" vs "${conflict.quote_b}".`,
        action: { label: 'Inspect contradiction', tab: 'requirements' },
        mode: 'offline',
      }
    }
    if (confirmed[0]) {
      return {
        matched: true,
        text: `Confirmed deadline evidence: ${confirmed[0].text}. ${quote(confirmed[0])}`,
        evidenceRef: confirmed[0].source_quote
          ? { id: confirmed[0].id, quote: confirmed[0].source_quote, status: confirmed[0].status }
          : undefined,
        mode: 'offline',
      }
    }
    const briefDeadline = ctx.analysis?.brief?.sections
      .flatMap((section) => section.fields)
      .find((field) => /deadline|date/i.test(field.label))
    if (briefDeadline) {
      return {
        matched: true,
        text: `Project brief currently records ${briefDeadline.label}: ${briefDeadline.value} (${briefDeadline.status}).`,
        mode: 'offline',
      }
    }
  }

  if (looksLike(q, 'budget', 'cost', 'price')) {
    if (/document|email|source|file|contain|where/.test(q)) {
      const budgetSources = (ctx.sources ?? []).filter((s) => /(?:₹|rs\.?|inr|\$|€|£)\s*[\d,]+|\bbudget\b/i.test(s.content))
      if (budgetSources.length > 0) {
        const mentions = budgetSources.map((source) => {
          const match = /(?:₹|rs\.?|inr|\$|€|£)\s*[\d,]+|\b[^.\n]*budget[^.\n]*/i.exec(source.content)
          return `${source.name}${match ? ` ("${match[0].trim().slice(0, 80)}")` : ''}`
        })
        return {
          matched: true,
          text: `Budget information appears in: ${mentions.join('; ')}. ${ctx.contradictions.some((c) => /budget/i.test(c.topic)) ? 'Sources conflict on the budget; client confirmation is required before treating an amount as final.' : 'Confirm which amount the client approved before treating it as final.'}`,
          action: { label: 'Open Source Library', tab: 'sources' },
          mode: 'offline',
        }
      }
    }
    const budgets = items.filter((item) => item.category === 'Budget' || /budget|₹|\$|eur|inr/i.test(item.text))
    const conflict = ctx.contradictions.find((c) => /budget/i.test(c.topic))
    if (conflict && !ctx.resolvedContradictionIds?.[conflict.id]) {
      return {
        matched: true,
        text: `Budget statements conflict: "${conflict.quote_a}" vs "${conflict.quote_b}". A maximum and an allocation can coexist; an unresolved conflict means the live budget is not confirmed.`,
        mode: 'offline',
      }
    }
    if (budgets[0]) {
      return {
        matched: true,
        text: `Budget evidence: ${budgets.map((item) => `${item.text} (${item.status})${item.source_refs?.[0]?.source_name ? ` — ${item.source_refs[0].source_name}` : ''}`).join('; ')}.`,
        evidenceRef: budgets[0].source_quote
          ? { id: budgets[0].id, quote: budgets[0].source_quote, status: budgets[0].status }
          : undefined,
        mode: 'offline',
      }
    }
  }

  if (looksLike(q, 'missing')) {
    const missing = items.filter((item) => item.status === 'Missing')
    return {
      matched: true,
      text:
        missing.length === 0
          ? 'No requirements are currently classified as Missing. Some items may still be Unclear or deferred to a later phase.'
          : `${missing.length} missing decision(s): ${missing
              .slice(0, 8)
              .map((item) => item.text)
              .join('; ')}. These usually have no source quotation because the client never stated them.`,
      action: { label: 'Open Requirement Review', tab: 'requirements' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'contradict')) {
    const open = ctx.contradictions.filter((c) => !ctx.resolvedContradictionIds?.[c.id])
    return {
      matched: true,
      text:
        open.length === 0
          ? 'No unresolved contradictions are currently recorded for this project.'
          : `${open.length} unresolved contradiction(s): ${open
              .map((c) => `${c.topic} ("${c.quote_a}" vs "${c.quote_b}")`)
              .join('; ')}.`,
      action: { label: 'Inspect in Requirement Review', tab: 'requirements' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'deliverable', 'checklist')) {
    const labels = ctx.deliverableEntries.map((entry) => `${entry.checked ? 'done' : 'pending'}: ${entry.label}`)
    return {
      matched: true,
      text:
        labels.length === 0
          ? 'No deliverables checklist items have been generated yet.'
          : `Expected deliverables (${ctx.deliverablesCompleted}/${ctx.deliverablesTotal} complete): ${labels.slice(0, 12).join('; ')}.`,
      action: { label: 'Open Deliverables Checklist', tab: 'deliverables' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'blocking', 'block ', 'blocks', 'blocker') || (/which requirements/.test(q) && /deliverable|block/.test(q))) {
    const open = items.filter((item) => item.status === 'Unclear' || item.status === 'Missing')
    const openContradictions = ctx.contradictions.filter((c) => !ctx.resolvedContradictionIds?.[c.id])
    const deliverableWords = q.replace(/which|what|requirements?|blocking|my|deliverable|the|is|are|\?/g, ' ').split(/\s+/).filter((w) => w.length > 3)
    const relatedDeliverable = ctx.deliverableEntries.find((d) => deliverableWords.some((w) => d.label.toLowerCase().includes(w)))
    const relatedOpen = relatedDeliverable
      ? open.filter((item) => `${item.text} ${item.reason ?? ''} ${item.source_quote ?? ''}`.toLowerCase().split(/\s+/).some((w) => relatedDeliverable.label.toLowerCase().includes(w) || w.length > 4 && relatedDeliverable.label.toLowerCase().includes(w)))
      : open
    if (open.length === 0 && openContradictions.length === 0) {
      return { matched: true, text: 'No unresolved requirements or contradictions are currently blocking this project.', mode: 'offline' }
    }
    const focus = relatedOpen.length > 0 ? relatedOpen : open
    const details = focus.slice(0, 5).map((item) => `${item.text} [${item.status}]${item.source_quote ? ` — "${item.source_quote}"` : ''}`)
    if (openContradictions.length > 0) {
      details.push(...openContradictions.slice(0, 2).map((c) => `Contradiction: ${c.topic} ("${c.quote_a}" vs "${c.quote_b}")`))
    }
    return {
      matched: true,
      text: `${relatedDeliverable ? `For deliverable "${relatedDeliverable.label}": ` : ''}${details.length} unresolved item(s) may block progress: ${details.join('; ')}.`,
      action: { label: 'Open Requirement Review', tab: 'requirements' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'contains the approved budget', 'which document', 'which email', 'which source', 'contains the budget', 'approved budget')) {
    const budgetSources = (ctx.sources ?? []).filter((s) => /(?:₹|rs\.?|inr|\$|€|£)\s*[\d,]+|\bbudget\b/i.test(s.content))
    if (budgetSources.length > 0) {
      const mentions = budgetSources.map((source) => {
        const match = /(?:₹|rs\.?|inr|\$|€|£)\s*[\d,]+|\b[^.\n]*budget[^.\n]*/i.exec(source.content)
        return `${source.name}${match ? ` ("${match[0].trim().slice(0, 80)}")` : ''}`
      })
      const confirmedBudget = items.find((item) => /budget/i.test(item.text) && item.source_quote)
      return {
        matched: true,
        text: `Budget information appears in: ${mentions.join('; ')}.${confirmedBudget ? ` Confirmed requirement: ${confirmedBudget.text} — "${confirmedBudget.source_quote}".` : ' Confirm which amount the client approved before treating it as final.'}`,
        action: { label: 'Open Source Library', tab: 'sources' },
        mode: 'offline',
      }
    }
    const budgetItems = items.filter((item) => /budget/i.test(item.text) && item.source_quote)
    if (budgetItems.length > 0) {
      const refs = budgetItems.flatMap((item) => item.source_refs ?? [])
      return {
        matched: true,
        text: `Budget evidence: ${budgetItems.map((item) => `${item.text} — "${item.source_quote}"${item.source_refs?.[0] ? ` (${item.source_refs[0].source_name}${item.source_refs[0].locator ? ` · ${item.source_refs[0].locator}` : ''})` : ''}`).join('; ')}.${refs.length === 0 ? ' The original pasted request is the source.' : ''}`,
        action: { label: 'Open Source Library', tab: 'sources' },
        mode: 'offline',
      }
    }
  }

  if (looksLike(q, 'decisions has the client confirmed', 'client confirmed decisions', 'client-confirmed decisions', 'which decisions', 'confirmed decisions')) {
    const decisions = ctx.decisions ?? []
    const confirmed = decisions.filter((d) => d.approvalStatus === 'client_confirmed' || d.approvalStatus === 'approved')
    if (confirmed.length === 0) {
      return {
        matched: true,
        text: decisions.length > 0
          ? `No client-confirmed decisions are recorded yet. ${decisions.length} decision(s) are waiting for approval: ${decisions.slice(0, 5).map((d) => `${d.title} (${d.approvalStatus.replace(/_/g, ' ')})`).join('; ')}.`
          : 'No decisions are recorded for this project yet.',
        action: { label: 'Open Decision Log', tab: 'decisions' },
        mode: 'offline',
      }
    }
    return {
      matched: true,
      text: `Confirmed decisions (${confirmed.length}): ${confirmed.slice(0, 6).map((d) => `${d.title} → ${d.currentValue} (${d.approvalStatus.replace(/_/g, ' ')})`).join('; ')}.`,
      action: { label: 'Open Decision Log', tab: 'decisions' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'what changed', 'previous scope', 'scope changed', 'changed from the')) {
    if (ctx.scopeSummary) {
      return {
        matched: true,
        text: ctx.scopeSummary,
        action: { label: 'Open Scope Changes', tab: 'scope-changes' },
        mode: 'offline',
      }
    }
    return {
      matched: true,
      text: 'No scope comparison has been accepted or recorded yet for this project. Open Scope Changes, compare the client update against the baseline, and accept or reject each item.',
      action: { label: 'Open Scope Changes', tab: 'scope-changes' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'deliverables are affected', 'deliverables affected', 'affected by a scope')) {
    if (ctx.scopeSummary) {
      return {
        matched: true,
        text: ctx.scopeSummary,
        action: { label: 'Open Scope Changes', tab: 'scope-changes' },
        mode: 'offline',
      }
    }
    const changedDeliverables = ctx.deliverableEntries.filter((d) => !d.checked)
    return {
      matched: true,
      text: changedDeliverables.length > 0
        ? `No scope change is recorded yet. Pending deliverables that may need review: ${changedDeliverables.slice(0, 8).map((d) => d.label).join('; ')}.`
        : 'No scope change is recorded yet, and all deliverables are marked complete internally.',
      action: { label: 'Open Dependency Map', tab: 'dependency-map' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'acceptance criteria', 'criteria are incomplete', 'criteria incomplete')) {
    const withCriteria = ctx.deliverableEntries.filter((d) => (d.criteria ?? []).length > 0)
    if (withCriteria.length === 0) {
      return {
        matched: true,
        text: 'No acceptance criteria have been added yet. Open Deliverables Checklist and use "Generate criteria" on a deliverable.',
        action: { label: 'Open Deliverables Checklist', tab: 'deliverables' },
        mode: 'offline',
      }
    }
    const incomplete = withCriteria.map((d) => {
      const criteria = d.criteria ?? []
      const open = criteria.filter((c) => !c.satisfied)
      return { label: d.label, total: criteria.length, done: criteria.length - open.length, open: open.map((c) => c.text) }
    })
    return {
      matched: true,
      text: `Incomplete acceptance criteria: ${incomplete.map((entry) => `${entry.label} ${entry.done}/${entry.total} satisfied${entry.open.length ? ` — open: ${entry.open.slice(0, 3).join('; ')}` : ''}`).join(' | ')}.`,
      action: { label: 'Open Deliverables Checklist', tab: 'deliverables' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'industry-specific', 'industry specific', 'industry information', 'industry missing')) {
    const industryOpen = items.filter((item) => item.industry_id && (item.status === 'Missing' || item.status === 'Unclear'))
    const industryQuestions = (ctx.analysis?.questions ?? []).filter((question) => question.qkey?.startsWith('industry:'))
    if (industryOpen.length === 0 && industryQuestions.length === 0) {
      return {
        matched: true,
        text: `No industry-specific missing information is detected for ${ctx.analysis?.primary_industry_name ?? 'this industry'}.`,
        action: { label: 'Open Industry Intelligence', tab: 'industry' },
        mode: 'offline',
      }
    }
    return {
      matched: true,
      text: `Industry-specific gaps: ${industryOpen.slice(0, 6).map((item) => `${item.text} [${item.status}]`).join('; ')}${industryQuestions.length ? ` Clarification questions: ${industryQuestions.slice(0, 4).map((question) => question.question).join('; ')}` : ''}.`,
      action: { label: 'Open Industry Intelligence', tab: 'industry' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'contradictory evidence', 'contradictory', 'which requirements have contradic')) {
    if (ctx.contradictions.length === 0) {
      return { matched: true, text: 'No contradictory evidence is currently detected for this project.', action: { label: 'Open Requirement Review', tab: 'requirements' }, mode: 'offline' }
    }
    return {
      matched: true,
      text: `${ctx.contradictions.length} contradiction(s): ${ctx.contradictions.map((c) => `${c.topic}${c.source_ref_a || c.source_ref_b ? ` (${[c.source_ref_a?.source_name, c.source_ref_b?.source_name].filter(Boolean).join(' vs ')})` : ''}: "${c.quote_a}" vs "${c.quote_b}"${ctx.resolvedContradictionIds?.[c.id] ? ' [resolved]' : ' [open]'}`).join('; ')}.`,
      action: { label: 'Open Requirement Review', tab: 'requirements' },
      mode: 'offline',
    }
  }

  if (looksLike(q, 'clarification', 'what changed', 'scope change', 'after the client')) {
    if (ctx.clarificationLog.length > 0) {
      const latest = ctx.clarificationLog[ctx.clarificationLog.length - 1]
      return {
        matched: true,
        text: `Latest logged clarification: "${latest.question}" → "${latest.clientReply}" (${latest.previousStatus} to ${latest.updatedStatus}). ${ctx.clarificationLog.length} clarification(s) are on record.`,
        action: { label: 'Open clarification log', tab: 'questions' },
        mode: 'offline',
      }
    }
    return {
      matched: true,
      text: 'No client clarification replies have been logged on this project yet. Check Scope Changes if the original request was replaced or updated.',
      action: { label: 'Open Scope Changes', tab: 'scope-changes' },
      mode: 'offline',
    }
  }

  if (q.includes('evidence coverage') || q.includes('coverage')) {
    const confirmed = ctx.statusCounts['Confirmed'] ?? 0
    return {
      text:
        confirmed > 0
          ? `Evidence coverage is ${Math.round(ctx.evidenceCoveragePct)}%. This is quotation traceability for Confirmed requirements, not overall project readiness.`
          : 'Evidence coverage is N/A because there are no Confirmed requirements yet.',
      action: { label: 'Open Evidence & Verify', tab: 'evidence' },
      mode: 'offline',
    }
  }

  if (q.includes('ready') || q.includes('next')) {
    return {
      text: `Current status: ${ctx.readinessLabel}. ${ctx.readinessDetail}`,
      action:
        ctx.highPriorityCount > 0 || ctx.contradictions.length > 0
          ? { label: 'Open Clarification Questions', tab: 'questions' }
          : { label: 'Open Project Brief', tab: 'brief' },
      mode: 'offline',
    }
  }

  if (q.includes('unclear') && q.includes('missing')) {
    return {
      text: 'Unclear means the client mentioned something, but with vague, conditional, or conflicting wording. Missing means an important decision was not mentioned at all. Deferred future-phase items should not be treated as launch-blocking Missing items.',
      mode: 'offline',
    }
  }

  if (q.includes('verification') || q.includes('how does analysis work')) {
    return {
      text: 'BriefReady extracts claims, checks them against the original request, then separates confirmed evidence, unclear wording, missing decisions, unsupported assumptions, and contradictions. Verification readiness is not the same as quotation coverage.',
      action: { label: 'Open Evidence & Verify', tab: 'evidence' },
      mode: 'offline',
    }
  }

  if (q.includes('deterministic') || q.includes('ai-assisted')) {
    return {
      text: 'Deterministic mode runs in the browser with no model call. AI-Assisted mode uses Gemini on the server, then the same Evidence Verification Gate checks every quote.',
      mode: 'offline',
    }
  }

  if (q.includes('priority') || q.includes('technical') || q.includes('client-friendly') || q.includes('reply')) {
    return {
      text: 'Question priority is P = Scope impact (1–3) + Dependency impact (1–3) + Rework risk (1–3). Use the wording toggle and log client replies so later answers can supersede earlier assumptions.',
      action: { label: 'Open Clarification Questions', tab: 'questions' },
      mode: 'offline',
    }
  }

  if (q.includes('brief') || q.includes('to be confirmed')) {
    return {
      text: 'The Project Brief is populated from confirmed requirements. Unresolved fields say "To be confirmed". Manual edits are preserved and are not treated as client evidence.',
      action: { label: 'Open Project Brief', tab: 'brief' },
      mode: 'offline',
    }
  }

  if (q.includes('scope')) {
    return {
      text: 'In Scope Changes, paste an updated client request and choose Incremental update or Complete replacement. Approved changes should not silently rewrite unrelated requirements.',
      action: { label: 'Open Scope Changes', tab: 'scope-changes' },
      mode: 'offline',
    }
  }

  if (q.includes('export') || q.includes('report')) {
    return {
      text: 'Share the client-facing brief with confirmed scope and clearly labelled unresolved decisions. Keep the internal evidence report for the audit trail.',
      action: { label: 'Open Reports & Exports', tab: 'exports' },
      mode: 'offline',
    }
  }

  if (q.includes('paste') || q.includes('new analysis')) {
    return {
      text: 'Paste the raw client email, chat message, or brief (up to 4,000 characters), optionally add a project name, and click Analyse Request.',
      mode: 'offline',
    }
  }

  const relevant = findRelevantItems(question, items)
  if (relevant.length > 0) {
    const first = relevant[0]
    return {
      matched: true,
      text: `From the active project: ${relevant
        .slice(0, 4)
        .map((item) => `${item.text} [${item.status}${item.source_quote ? `; "${item.source_quote}"` : ''}]`)
        .join(' ')}`,
      evidenceRef: first.source_quote
        ? { id: first.id, quote: first.source_quote, status: first.status }
        : undefined,
      mode: 'offline',
    }
  }

  if (ctx.analysis?.original_text) {
    return {
      matched: false,
      text: `I could not find a specific answer in ${ctx.projectTitle}. The original request and extracted requirements do not confirm this. I will not invent a requirement.`,
      mode: 'offline',
    }
  }

  return {
    matched: false,
    text: 'No active project analysis is loaded. Open a project, then ask about its requirements, evidence, budget, deadline, or missing decisions.',
    mode: 'offline',
  }
}
