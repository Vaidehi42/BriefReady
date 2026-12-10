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
}

export type AnalysisMode = 'deterministic' | 'ai'

export interface AnalyzeResponse {
  original_text: string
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
}

export interface HealthzResponse {
  status: string
  version: string
  gemini_key_configured: boolean
  model: string
  limits: {
    max_input_chars: number
    requests_per_minute: number
  }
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

export const API_BASE_URL =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '')) ||
  'http://localhost:8000'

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
    throw new ApiError(0, `Unable to reach the BriefReady backend at ${API_BASE_URL}. (${message})`)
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

export function fetchSample(): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>('/sample', { method: 'GET', cache: 'no-store' })
}

export function analyzeBrief(text: string): Promise<AnalyzeResponse> {
  const payload: AnalyzeRequest = { text }
  return requestJson<AnalyzeResponse>('/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchHealthz(): Promise<HealthzResponse> {
  return requestJson<HealthzResponse>('/healthz', { method: 'GET', cache: 'no-store' })
}

export function askBriefAssistAI(
  question: string,
  context: Record<string, unknown>,
): Promise<{ answer: string; mode: 'ai' }> {
  return requestJson<{ answer: string; mode: 'ai' }>('/assist', {
    method: 'POST',
    body: JSON.stringify({ question, context }),
  })
}
