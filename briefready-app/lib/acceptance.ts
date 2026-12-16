import type { AnalyzeResponse, RequirementItem } from './api'
import type { AcceptanceCriterion, DeliverableEntry } from './export'
import { shortSourceTitle } from './source-types'

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function norm(text: string): string {
  return clean(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function words(text: string): string[] {
  return norm(text).split(' ').filter((w) => w.length > 2 && !['the', 'and', 'for', 'with', 'deliverable', 'project', 'website', 'site'].includes(w))
}

interface DecisionLike {
  id?: string
  title: string
  currentValue: string
  approvalStatus: string
  requirementIds?: string[]
}

function isCheckoutDeliverable(lower: string): boolean {
  return /\b(?:checkout|payment|cart|order|shop|store|e-?commerce)\b/.test(lower)
}

function isUmbrellaDeliverable(lower: string): boolean {
  return /\b(?:website|web site|e-?commerce|online store|online shop|web app|web application|platform|system)\b/.test(lower)
    && !/\b(?:logo|brand|content|copy|seo|blog|article|writing)\b/.test(lower)
}

function itemHaystack(item: RequirementItem): string {
  return `${item.text} ${item.source_quote ?? ''} ${item.category} ${(item.source_refs ?? []).map((ref) => ref.source_name).join(' ')}`.toLowerCase()
}

function isRelatedItem(item: RequirementItem, label: string): boolean {
  const lower = label.toLowerCase()
  const labelWords = words(label)
  const hay = itemHaystack(item)
  if (labelWords.some((word) => hay.includes(word))) return true
  if (isCheckoutDeliverable(lower) && /\b(?:checkout|payment|cart|order|discount|coupon|cash on delivery|online prepaid|shipping|return policy)\b/.test(hay)) return true
  if (isUmbrellaDeliverable(lower)) {
    if (['Reference', 'Audience', 'Goal', 'Success criteria', 'Suggested'].includes(item.category)) return false
    return true
  }
  return false
}

function isConflictItem(item: RequirementItem): boolean {
  const reason = item.reason ?? ''
  return item.status === 'Unclear' && (/conflicting evidence/i.test(reason) || /^conflict:/i.test((item as RequirementItem & { qkey?: string }).qkey ?? ''))
}

function conflictTopic(item: RequirementItem): string {
  const reason = item.reason ?? ''
  const match = /conflicting evidence(?: across sources)? about ([^.]+)\./i.exec(reason)
  if (match) return clean(match[1]).toLowerCase()
  const qkey = (item as RequirementItem & { qkey?: string }).qkey ?? ''
  if (qkey.startsWith('conflict:')) return qkey.slice('conflict:'.length).replace(/_/g, ' ')
  if (item.category === 'Budget') return 'project budget'
  if (item.category === 'Deadline') return 'delivery deadline'
  if (item.category === 'Scope') return 'page count'
  if (/payment|cash on delivery|cod|online/i.test(`${item.text} ${item.category}`)) return 'payment method'
  return clean(item.text).toLowerCase()
}

function topicMatchesDecision(topic: string, decision: DecisionLike): boolean {
  const hay = `${decision.title} ${decision.currentValue}`.toLowerCase()
  if (topic.includes('page') && /\bpages?\b/.test(hay)) return true
  if (topic.includes('budget') && /\b(?:budget|inr|₹|\$|€|£|cost)\b/.test(hay)) return true
  if (topic.includes('deadline') && /\b(?:deadline|deliver|launch|due|\d{4})\b/.test(hay)) return true
  if (topic.includes('payment') && /\b(?:payment|payments|cod|cash on delivery|online|prepaid|stripe|razorpay|paypal)\b/.test(hay)) return true
  if (topic.includes('platform') && /\b(?:platform|technology|wordpress|shopify|react|next|flutter)\b/.test(hay)) return true
  const topicWords = words(topic)
  return topicWords.length > 0 && topicWords.every((word) => hay.includes(word))
}

function requirementCriterion(item: RequirementItem): string {
  const text = clean(item.text)
  const primaryRef = item.source_refs?.[0]
  const ref = primaryRef ? shortSourceTitle(primaryRef.source_name, primaryRef.source_type) : ''
  const source = ref ? ` (source: ${ref})` : ''
  const isShortLabel = text.length < 60 && !/\b(?:must|should|shall|will|able to|are required|is required)\b/i.test(text)
  if (isShortLabel) return `${text} works as specified in the confirmed requirement${source}.`
  if (/\b(?:must|should|shall|are required|is required|requires?)\b/i.test(text)) {
    const statement = text.replace(/[.]?$/, '.')
    return `The delivered solution meets the confirmed requirement: ${statement}${source}`
  }
  return `${text.replace(/[.]?$/, '.')}${source}`
}

export function generateAcceptanceCriteria(
  deliverable: DeliverableEntry,
  analysis: AnalyzeResponse,
  _allDeliverables: DeliverableEntry[],
  decisions: DecisionLike[] = [],
): AcceptanceCriterion[] {
  const label = deliverable.label
  const lower = label.toLowerCase()
  const items = analysis.items
  const out: string[] = []
  const add = (text: string) => {
    const value = clean(text)
    if (!value) return
    const key = norm(value)
    if (out.some((existing) => norm(existing) === key)) return
    out.push(value)
  }

  const relevant = items.filter((item) => isRelatedItem(item, label))
  const relevantIds = new Set(relevant.map((item) => item.id))
  const confirmed = relevant.filter((item) => item.status === 'Confirmed' && !isConflictItem(item) && !['Budget', 'Deadline', 'Reference'].includes(item.category))
  const approvedDecisions = decisions.filter((decision) => {
    if (decision.approvalStatus !== 'client_confirmed' || !(decision.title || decision.currentValue)) return false
    if (decision.requirementIds?.some((reqId) => relevantIds.has(reqId))) return true
    const hay = `${decision.title} ${decision.currentValue}`.toLowerCase()
    const decisionWords = words(hay)
    if (decisionWords.some((word) => lower.includes(word) || relevant.some((item) => itemHaystack(item).includes(word)))) return true
    return isUmbrellaDeliverable(lower) && /\b(?:page|pages|budget|payment|deadline|hosting|technology|content|products?)\b/.test(hay)
  })

  const resolvedTopics: string[] = []
  for (const decision of approvedDecisions) {
    const title = clean(decision.title)
    const value = clean(decision.currentValue)
    if (!title && !value) continue
    add(`Client-approved decision: ${title || 'Decision'} — ${value || 'approved'}.`)
    resolvedTopics.push(`${title} ${value}`.toLowerCase())
  }

  // Confirmed project requirements associated with this deliverable.
  for (const item of confirmed.slice(0, 8)) {
    add(requirementCriterion(item))
  }

  // Conflicting values must become conditional proposals, never "agreed" values.
  const seenTopics = new Set<string>()
  for (const item of relevant.filter(isConflictItem)) {
    const topic = conflictTopic(item)
    if (seenTopics.has(topic)) continue
    const decision = approvedDecisions.find((entry) => topicMatchesDecision(topic, entry))
    if (decision) continue
    seenTopics.add(topic)
    const topicItems = relevant.filter((entry) => isConflictItem(entry) && conflictTopic(entry) === topic)
    const values = topicItems
      .map((entry) => clean(entry.text.replace(/^(?:Date stated|Budget|Deadline):\s*/i, '')))
      .filter(Boolean)
    const detail = Array.from(new Set(values)).slice(0, 3).join('; ')
    add(`[Requires clarification] Sources disagree about ${topic}${detail ? ` (${detail})` : ''}. Confirm the agreed value before this criterion is approved.`)
  }

  // Missing decisions related to this deliverable stay visible as clarifications.
  for (const item of relevant.filter((entry) => entry.status === 'Missing')) {
    const topic = clean(item.text).replace(/[.:]+$/, '').toLowerCase()
    if (approvedDecisions.some((entry) => topicMatchesDecision(topic, entry) || norm(`${entry.title} ${entry.currentValue}`).includes(norm(topic.split(':')[0])))) continue
    if (out.some((existing) => !existing.startsWith('[Requires clarification]') && norm(existing).includes(norm(topic)))) continue
    add(`[Requires clarification] ${clean(item.text).replace(/[.]?$/, '.')}`)
  }

  if (out.length === 0) {
    if (confirmed.length === 0) {
      add(`[Requires clarification] No confirmed requirement is associated with "${label}" yet. Confirm scope before approving acceptance criteria.`)
    } else {
      add(`Deliverable "${label}" is checked against the confirmed project requirements.`)
    }
  }

  return out.slice(0, 10).map((text) => ({
    id: id('ac'),
    text,
    satisfied: false,
    approved: false,
    source: 'generated' as const,
    createdAt: new Date().toISOString(),
  }))
}

export function makeCriterion(text: string): AcceptanceCriterion {
  return {
    id: id('ac'),
    text,
    satisfied: false,
    approved: false,
    source: 'manual',
    createdAt: new Date().toISOString(),
  }
}
