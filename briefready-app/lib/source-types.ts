export type SourceType = 'pdf' | 'docx' | 'email' | 'text'

export interface SourceRef {
  source_id: string
  source_name: string
  source_type: SourceType
  quote: string | null
  locator: string | null
  char_start: number | null
  char_end: number | null
}

export interface SourceRecord {
  id: string
  name: string
  type: SourceType
  content: string
  createdAt: string
  status: 'processing' | 'ready' | 'error'
  error?: string
  sizeBytes?: number
  linkedRequirementIds: string[]
}

export function makeSourceId(): string {
  return `src-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function normalizeSourceRecord(value: unknown, index: number): SourceRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.content !== 'string') return null
  const type = raw.type === 'pdf' || raw.type === 'docx' || raw.type === 'email' || raw.type === 'text'
    ? raw.type
    : 'text'
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `src-legacy-${index + 1}`,
    name: typeof raw.name === 'string' && raw.name ? raw.name : `Source ${index + 1}`,
    type,
    content: raw.content,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    status: raw.status === 'error' || raw.status === 'processing' ? raw.status : 'ready',
    error: typeof raw.error === 'string' ? raw.error : undefined,
    sizeBytes: typeof raw.sizeBytes === 'number' ? raw.sizeBytes : undefined,
    linkedRequirementIds: Array.isArray(raw.linkedRequirementIds)
      ? raw.linkedRequirementIds.filter((id): id is string => typeof id === 'string')
      : [],
  }
}
