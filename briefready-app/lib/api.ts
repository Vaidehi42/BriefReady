import type { Status } from './status'
import type { SourceRef } from './source-types'

export type BackendStatus = 'Confirmed' | 'Unclear' | 'Missing' | 'Suggested'

export type BackendCategory =
  | 'Functional Requirement'
  | 'Non-functional Requirement'
  | 'Deliverable'
  | 'Client Responsibility'
  | 'Date'
  | 'Constraint'

export interface RequirementItem {
  id: string
  industry_id?: IndustryId
  text: string
  status: BackendStatus
  source_quote: string | null
  category: BackendCategory | string
  reason: string | null
  char_start: number | null
  char_end: number | null
  /** Provenance for multi-source projects. Each reference keeps its own source, quotation and location. */
  source_refs?: SourceRef[]
}

export interface Contradiction {
  id: string
  topic: string
  quote_a: string
  quote_b: string
  char_start_a: number | null
  char_end_a: number | null
  char_start_b: number | null
  char_end_b: number | null
  resolution: string | null
  source_refs?: SourceRef[]
  source_ref_a?: SourceRef
  source_ref_b?: SourceRef
}

export interface ClarificationQuestion {
  id: string
  qkey?: string
  question: string
  scope_impact: number
  dependency_impact: number
  rework_risk: number
  priority_score: number
  priority_label: 'Low' | 'Medium' | 'High' | string
  linked_item_id: string | null
}

export interface BriefField {
  id: string
  label: string
  value: string
  status: BackendStatus
  source_item_ids: string[]
}

export interface BriefSection {
  id: string
  heading: string
  fields: BriefField[]
}

export interface Brief {
  title: string
  summary: string
  sections: BriefSection[]
  to_be_confirmed: string[]
  markdown: string
}

export interface AnalyzeSourceInput {
  id: string
  name: string
  type: 'pdf' | 'docx' | 'email' | 'text'
  text: string
}

export interface AnalyzeRequest {
  text: string
  industry_override?: IndustryId
  sources?: AnalyzeSourceInput[]
}

export type AnalysisMode = 'deterministic' | 'ai'
export type IndustryId =
  | 'website-development'
  | 'ecommerce'
  | 'mobile-app-development'
  | 'digital-marketing'
  | 'graphic-design-branding'
  | 'content-writing-editing'
  | 'data-analytics-bi'
  | 'booking-appointment-systems'
  | 'general'
export type IndustryDetectionMethod = 'automatic' | 'manual'

export interface AnalyzeResponse {
  original_text: string
  primary_industry?: IndustryId
  primary_industry_name?: string
  secondary_industries?: IndustryId[]
  secondary_industry_names?: string[]
  detection_method?: IndustryDetectionMethod
  knowledge_pack_version?: string
  generated_at?: string
  analysis_mode?: AnalysisMode
  items: RequirementItem[]
  contradictions: Contradiction[]
  questions: ClarificationQuestion[]
  deliverables_checklist: string[]
  brief: Brief | null
  status_counts: Record<string, number>
  evidence_coverage_pct: number
  needs_manual_review: boolean
  /** Which pipeline produced this result (shown for transparency). */
  engine?: string
}

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

// Both server endpoints live inside this Next.js app (app/api/*), so requests
// go to the same origin. There is no separate backend service.
export const API_BASE_URL = ''

export function normalizeStatus(status: BackendStatus | string): Status {
  switch (status) {
    case 'Confirmed':
      return 'confirmed'
    case 'Unclear':
      return 'unclear'
    case 'Missing':
      return 'missing'
    case 'Suggested':
      return 'suggested'
    default:
      return 'unclear'
  }
}

const BACKEND_STATUSES: BackendStatus[] = ['Confirmed', 'Unclear', 'Missing', 'Suggested']

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeItemStatus(value: unknown): BackendStatus {
  if (typeof value === 'string') {
    const match = BACKEND_STATUSES.find((label) => label.toLowerCase() === value.trim().toLowerCase())
    if (match) return match
  }
  return 'Unclear'
}

// Saved projects and local review history can come from older app versions.
// Fill missing collections and defaults so every screen can read one stable shape.
export function normalizeAnalysis(value: unknown): AnalyzeResponse {
  const raw = isRecord(value) ? value : {}

  const items: RequirementItem[] = Array.isArray(raw.items)
    ? raw.items
        .filter(isRecord)
        .map((item, index) => ({
          ...item,
          id: typeof item.id === 'string' && item.id ? item.id : `item-${index + 1}`,
          text: typeof item.text === 'string' ? item.text : '',
          status: normalizeItemStatus(item.status),
          source_quote: typeof item.source_quote === 'string' ? item.source_quote : null,
          category: typeof item.category === 'string' && item.category ? item.category : 'Constraint',
          reason: typeof item.reason === 'string' ? item.reason : null,
          char_start: typeof item.char_start === 'number' ? item.char_start : null,
          char_end: typeof item.char_end === 'number' ? item.char_end : null,
        })) as RequirementItem[]
    : []

  const contradictions: Contradiction[] = Array.isArray(raw.contradictions)
    ? raw.contradictions
        .filter(isRecord)
        .map((item, index) => ({
          ...item,
          id: typeof item.id === 'string' && item.id ? item.id : `contradiction-${index + 1}`,
          topic: typeof item.topic === 'string' ? item.topic : '',
          quote_a: typeof item.quote_a === 'string' ? item.quote_a : '',
          quote_b: typeof item.quote_b === 'string' ? item.quote_b : '',
          char_start_a: typeof item.char_start_a === 'number' ? item.char_start_a : null,
          char_end_a: typeof item.char_end_a === 'number' ? item.char_end_a : null,
          char_start_b: typeof item.char_start_b === 'number' ? item.char_start_b : null,
          char_end_b: typeof item.char_end_b === 'number' ? item.char_end_b : null,
          resolution: typeof item.resolution === 'string' ? item.resolution : null,
        })) as Contradiction[]
    : []

  const questions: ClarificationQuestion[] = Array.isArray(raw.questions)
    ? raw.questions
        .filter(isRecord)
        .map((item, index) => ({
          ...item,
          id: typeof item.id === 'string' && item.id ? item.id : `question-${index + 1}`,
          question: typeof item.question === 'string' ? item.question : '',
          scope_impact: typeof item.scope_impact === 'number' ? item.scope_impact : 0,
          dependency_impact: typeof item.dependency_impact === 'number' ? item.dependency_impact : 0,
          rework_risk: typeof item.rework_risk === 'number' ? item.rework_risk : 0,
          priority_score: typeof item.priority_score === 'number' ? item.priority_score : 0,
          priority_label: typeof item.priority_label === 'string' ? item.priority_label : 'Low',
          linked_item_id: typeof item.linked_item_id === 'string' ? item.linked_item_id : null,
        })) as ClarificationQuestion[]
    : []

  const rawChecklist = Array.isArray(raw.deliverables_checklist) ? raw.deliverables_checklist : null
  const deliverablesChecklist = rawChecklist
    ? rawChecklist
        .map((entry) => {
          if (typeof entry === 'string') return entry
          if (isRecord(entry)) {
            if (typeof entry.label === 'string') return entry.label
            if (typeof entry.text === 'string') return entry.text
          }
          return null
        })
        .filter((label): label is string => Boolean(label))
    : items
        .filter((item) => item.status === 'Confirmed' && item.category === 'Deliverable')
        .map((item) => item.text)
        .filter(Boolean)

  const statusCounts: Record<string, number> = { Confirmed: 0, Unclear: 0, Missing: 0, Suggested: 0 }
  for (const item of items) statusCounts[item.status] += 1

  const rawBrief = isRecord(raw.brief) ? raw.brief : null
  const brief: Brief | null = rawBrief
    ? {
        ...(rawBrief as unknown as Brief),
        title: typeof rawBrief.title === 'string' ? rawBrief.title : '',
        summary: typeof rawBrief.summary === 'string' ? rawBrief.summary : '',
        sections: Array.isArray(rawBrief.sections) ? rawBrief.sections : [],
        to_be_confirmed: Array.isArray(rawBrief.to_be_confirmed)
          ? rawBrief.to_be_confirmed.filter((entry): entry is string => typeof entry === 'string')
          : [],
        markdown: typeof rawBrief.markdown === 'string' ? rawBrief.markdown : '',
      }
    : null

  const confirmed = items.filter((item) => item.status === 'Confirmed')
  const verifiedConfirmed = confirmed.filter((item) => Boolean(item.source_quote))
  const evidenceCoveragePct =
    typeof raw.evidence_coverage_pct === 'number' && Number.isFinite(raw.evidence_coverage_pct)
      ? raw.evidence_coverage_pct
      : confirmed.length > 0
        ? Math.round((verifiedConfirmed.length / confirmed.length) * 100)
        : 100

  return {
    ...(raw as Partial<AnalyzeResponse>),
    original_text: typeof raw.original_text === 'string' ? raw.original_text : '',
    primary_industry: typeof raw.primary_industry === 'string' ? (raw.primary_industry as IndustryId) : undefined,
    primary_industry_name: typeof raw.primary_industry_name === 'string' ? raw.primary_industry_name : undefined,
    secondary_industries: Array.isArray(raw.secondary_industries)
      ? raw.secondary_industries.filter((id): id is IndustryId => typeof id === 'string')
      : undefined,
    secondary_industry_names: Array.isArray(raw.secondary_industry_names)
      ? raw.secondary_industry_names.filter((name): name is string => typeof name === 'string')
      : undefined,
    detection_method:
      raw.detection_method === 'manual' || raw.detection_method === 'automatic' ? raw.detection_method : undefined,
    knowledge_pack_version: typeof raw.knowledge_pack_version === 'string' ? raw.knowledge_pack_version : undefined,
    generated_at: typeof raw.generated_at === 'string' ? raw.generated_at : undefined,
    analysis_mode: raw.analysis_mode === 'ai' || raw.analysis_mode === 'deterministic' ? raw.analysis_mode : undefined,
    items,
    contradictions,
    questions,
    deliverables_checklist: deliverablesChecklist,
    brief,
    status_counts: statusCounts,
    evidence_coverage_pct: evidenceCoveragePct,
    needs_manual_review: Boolean(raw.needs_manual_review),
    engine: typeof raw.engine === 'string' ? raw.engine : undefined,
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error'
    throw new ApiError(0, `Unable to reach the BriefReady server. (${message})`)
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`
    try {
      const body = await response.json()
      if (body && typeof body.detail === 'string') {
        detail = body.detail
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(response.status, detail)
  }

  return (await response.json()) as T
}

/** Raw, unverified candidates proposed by Gemini. Never shown as-is: they go
 *  through the server-side Evidence Gate (server/analysis.ts) first. */
export interface AiCandidates {
  candidate_items: Array<{
    text: string
    category: string
    status_candidate: string
    source_quote: string | null
    reason: string | null
  }>
  candidate_contradictions: Array<{ topic: string; quote_a: string; quote_b: string }>
  missing_decisions: string[]
}

/** Smart Analysis runs entirely on the server: Gemini extraction, then the
 *  Evidence Gate, scoring and brief building (see server/analysis.ts). */
export function analyzeSmart(text: string, industryOverride?: IndustryId): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({ text, mode: 'ai', ...(industryOverride ? { industry_override: industryOverride } : {}) }),
  })
}

export function analyzeSourcesSmart(
  sources: AnalyzeSourceInput[],
  industryOverride?: IndustryId,
): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({
      sources,
      mode: 'ai',
      ...(industryOverride ? { industry_override: industryOverride } : {}),
    }),
  })
}

export function askBriefAssistAI(
  question: string,
  context: Record<string, unknown>,
): Promise<{ answer: string; mode: 'ai' }> {
  return requestJson<{ answer: string; mode: 'ai' }>('/api/assist', {
    method: 'POST',
    body: JSON.stringify({ question, context }),
  })
}
