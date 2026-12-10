import type { Status } from './status'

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

export interface AnalyzeRequest {
  text: string
  industry_override?: IndustryId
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

export function askBriefAssistAI(
  question: string,
  context: Record<string, unknown>,
): Promise<{ answer: string; mode: 'ai' }> {
  return requestJson<{ answer: string; mode: 'ai' }>('/api/assist', {
    method: 'POST',
    body: JSON.stringify({ question, context }),
  })
}
