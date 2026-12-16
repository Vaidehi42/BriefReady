import type { AnalyzeResponse, Contradiction, RequirementItem } from './api'
import type { ClarificationLogEntry, DeliverableEntry } from './export'
import { GUIDE_TOPICS } from './user-guide-data'

export interface AssistBuildInput {
  tab: string
  projectTitle: string
  selectedItem: RequirementItem | null
  contradictions: Contradiction[]
  resolvedContradictionIds?: Record<string, boolean>
  clarificationLog: ClarificationLogEntry[]
  deliverableEntries: DeliverableEntry[]
  pendingQuestion?: string
  readinessLabel: string
  decisions?: Array<{ title: string; previousValue: string; currentValue: string; approvalStatus: string; author: string }>
  sources?: Array<{ id: string; name: string; type: string; content: string }>
}

const CONTEXT_BUDGET = 18_000
const REQUEST_BUDGET = 4_000
const MAX_SCORED_ITEMS = 28

export interface AssistEvidenceRef {
  id: string
  quote: string
  status: RequirementItem['status']
}

export interface AssistAction {
  label: string
  tab: string
}

export interface AssistAiResponse {
  answer: string
  citations: AssistEvidenceRef[]
  action: AssistAction | null
}

export interface ProjectAssistPayload {
  projectTitle: string
  tab: string
  industry: string
  readiness: string
  originalRequest: string
  requirements: Array<{
    id: string
    text: string
    status: string
    category: string
    quote: string | null
    reason: string | null
  }>
  missing: Array<{ id: string; text: string; reason: string | null }>
  contradictions: Array<{
    id: string
    topic: string
    quote_a: string
    quote_b: string
    resolved: boolean
    question: string | null
  }>
  briefFields: Array<{ label: string; value: string; status: string }>
  clarifications: Array<{ question: string; reply: string; updatedStatus: string }>
  deliverables: Array<{ label: string; checked: boolean; clientAccepted?: boolean; approvedCriteria?: number; openCriteria?: Array<{ text: string; satisfied: boolean; approved: boolean }> }>
  decisions?: Array<{ title: string; previousValue: string; currentValue: string; approvalStatus: string; author: string }>
  sources?: Array<{ id: string; name: string; type: string; excerpt: string }>
  productGuide?: Array<{ slug: string; title: string; summary: string }>
  selectedRequirement: {
    id: string
    text: string
    status: string
    quote: string | null
    reason: string | null
  } | null
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9₹$€£]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2)
}

function scoreText(questionTokens: string[], ...parts: Array<string | null | undefined>): number {
  if (questionTokens.length === 0) return 0
  const hay = tokenize(parts.filter(Boolean).join(' '))
  if (hay.length === 0) return 0
  const set = new Set(hay)
  let hits = 0
  for (const token of questionTokens) {
    if (set.has(token)) hits += 1
  }
  return hits
}

function compactItem(item: RequirementItem) {
  return {
    id: item.id,
    text: item.text,
    status: item.status,
    category: item.category,
    quote: item.source_quote,
    reason: item.reason,
  }
}

export function buildProjectAssistPayload(
  ctx: AssistBuildInput,
  analysis: AnalyzeResponse | null,
): ProjectAssistPayload {
  const questionTokens = tokenize(ctx.pendingQuestion ?? '')
  const items = analysis?.items ?? []
  const originalRequest = (analysis?.original_text ?? '').slice(0, REQUEST_BUDGET)

  const scored = items
    .map((item) => ({
      item,
      score:
        scoreText(questionTokens, item.text, item.source_quote, item.category, item.reason) +
        (item.id === ctx.selectedItem?.id ? 8 : 0) +
        (item.status === 'Missing' && /missing|gap|unclear|not stated/.test((ctx.pendingQuestion ?? '').toLowerCase())
          ? 3
          : 0),
    }))
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))

  const selectedIds = new Set<string>()
  const selected: RequirementItem[] = []
  const take = (item: RequirementItem | undefined) => {
    if (!item || selectedIds.has(item.id)) return
    selectedIds.add(item.id)
    selected.push(item)
  }

  take(ctx.selectedItem ?? undefined)
  for (const entry of scored) {
    if (selected.length >= MAX_SCORED_ITEMS) break
    if (entry.score > 0 || selected.length < 12) take(entry.item)
  }

  const missing = items.filter((item) => item.status === 'Missing').slice(0, 16)
  missing.forEach(take)

  const briefFields =
    analysis?.brief?.sections.flatMap((section) =>
      section.fields.map((field) => ({
        label: field.label,
        value: field.value,
        status: field.status,
      })),
    ) ?? []

  const payload: ProjectAssistPayload = {
    projectTitle: ctx.projectTitle,
    tab: ctx.tab,
    industry: analysis?.primary_industry_name ?? 'General project',
    readiness: ctx.readinessLabel,
    originalRequest,
    requirements: selected.map(compactItem),
    missing: missing.map((item) => ({ id: item.id, text: item.text, reason: item.reason })),
    contradictions: (analysis?.contradictions ?? ctx.contradictions).map((c: Contradiction) => ({
      id: c.id,
      topic: c.topic,
      quote_a: c.quote_a,
      quote_b: c.quote_b,
      resolved: Boolean(ctx.resolvedContradictionIds?.[c.id]),
      question: c.resolution ?? null,
    })),
    briefFields: briefFields.slice(0, 24),
    clarifications: ctx.clarificationLog.slice(0, 12).map((entry) => ({
      question: entry.question,
      reply: entry.clientReply,
      updatedStatus: entry.updatedStatus,
    })),
    deliverables: ctx.deliverableEntries.slice(0, 24).map((entry) => ({
      label: entry.label,
      checked: entry.checked,
      clientAccepted: entry.clientAccepted,
      approvedCriteria: (entry.criteria ?? []).filter((c) => c.approved).length,
      openCriteria: (entry.criteria ?? []).filter((c) => !c.satisfied).slice(0, 6).map((c) => ({ text: c.text, satisfied: c.satisfied, approved: c.approved })),
    })),
    decisions: (ctx.decisions ?? []).slice(0, 24).map((d) => ({
      title: d.title,
      previousValue: d.previousValue,
      currentValue: d.currentValue,
      approvalStatus: d.approvalStatus,
      author: d.author,
    })),
    sources: (ctx.sources ?? []).slice(0, 10).map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      excerpt: s.content.slice(0, 500),
    })),
    productGuide:
      /\b(briefready|industry intelligence|how do i|how to|where is|where can|what is|what does|explain|guide|tab|studio|portal|report)\b/i.test(ctx.pendingQuestion ?? '')
        ? GUIDE_TOPICS.map((topic) => ({
            slug: topic.slug,
            title: topic.title,
            summary: `${topic.whyItExists ?? ''} ${topic.paragraphs[0] ?? ''}`.trim().slice(0, 240),
          }))
        : undefined,
    selectedRequirement: ctx.selectedItem
      ? {
          id: ctx.selectedItem.id,
          text: ctx.selectedItem.text,
          status: ctx.selectedItem.status,
          quote: ctx.selectedItem.source_quote,
          reason: ctx.selectedItem.reason,
        }
      : null,
  }

  return trimPayload(payload)
}

function trimPayload(payload: ProjectAssistPayload): ProjectAssistPayload {
  let json = JSON.stringify(payload)
  if (json.length <= CONTEXT_BUDGET) return payload

  const next = {
    ...payload,
    requirements: payload.requirements.slice(0, 16),
    briefFields: payload.briefFields.slice(0, 12),
    deliverables: payload.deliverables.slice(0, 12),
    clarifications: payload.clarifications.slice(0, 6),
  }
  json = JSON.stringify(next)
  if (json.length <= CONTEXT_BUDGET) return next

  return {
    ...next,
    originalRequest: next.originalRequest.slice(0, 2_400),
    requirements: next.requirements.slice(0, 10),
    missing: next.missing.slice(0, 8),
  }
}

export function parseAssistAiResponse(
  raw: string,
  items: RequirementItem[],
): AssistAiResponse {
  const trimmed = raw.trim()
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        answer?: unknown
        citations?: unknown
        action?: unknown
      }
      if (typeof parsed.answer === 'string' && parsed.answer.trim()) {
        return {
          answer: parsed.answer.trim(),
          citations: normalizeCitations(parsed.citations, items),
          action: normalizeAction(parsed.action),
        }
      }
    } catch {
      // Fall through to plain text.
    }
  }
  return { answer: trimmed, citations: inferCitations(trimmed, items), action: null }
}

function normalizeCitations(value: unknown, items: RequirementItem[]): AssistEvidenceRef[] {
  if (!Array.isArray(value)) return []
  const byId = new Map(items.map((item) => [item.id, item]))
  const out: AssistEvidenceRef[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const id = typeof (entry as { id?: unknown }).id === 'string' ? (entry as { id: string }).id : ''
    const item = byId.get(id)
    const quote =
      typeof (entry as { quote?: unknown }).quote === 'string'
        ? (entry as { quote: string }).quote.trim()
        : item?.source_quote
    if (!item || !quote) continue
    out.push({ id: item.id, quote, status: item.status })
  }
  return out.slice(0, 4)
}

function normalizeAction(value: unknown): AssistAction | null {
  if (!value || typeof value !== 'object') return null
  const label = (value as { label?: unknown }).label
  const tab = (value as { tab?: unknown }).tab
  if (typeof label !== 'string' || typeof tab !== 'string') return null
  return { label: label.trim().slice(0, 60), tab: tab.trim().slice(0, 40) }
}

function inferCitations(answer: string, items: RequirementItem[]): AssistEvidenceRef[] {
  const out: AssistEvidenceRef[] = []
  for (const item of items) {
    if (!item.source_quote) continue
    if (answer.includes(item.source_quote) || answer.includes(item.id)) {
      out.push({ id: item.id, quote: item.source_quote, status: item.status })
    }
    if (out.length >= 3) break
  }
  return out
}

export function findRelevantItems(question: string, items: RequirementItem[]): RequirementItem[] {
  const tokens = tokenize(question)
  return items
    .map((item) => ({ item, score: scoreText(tokens, item.text, item.source_quote, item.category, item.reason) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((entry) => entry.item)
}

export type { ClarificationLogEntry, DeliverableEntry }
