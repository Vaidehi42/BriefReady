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

/** Short, meaningful source title. Never returns raw email/document content. */
export function shortSourceTitle(input: string | null | undefined, type?: SourceType, content?: string): string {
  const raw = String(input ?? '').replace(/\r\n?/g, '\n').trim()
  const looksLikeContent = /(?:^|\n)\s*(?:from|to|date|sent|subject):/i.test(raw) || raw.includes('\n') || raw.length > 80
  let title = ''
  if (!looksLikeContent && raw) {
    title = raw
  } else {
    const subjectSource = raw || content || ''
    const subject = /^\s*subject:\s*(.+)$/im.exec(subjectSource)?.[1]?.trim()
    if (subject && subject.length <= 80) title = subject
    else if (content) {
      const first = content.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim())
        .find((line) => line && !/^(?:from|to|cc|bcc|date|sent|subject|reply-to):/i.test(line) && !/^\[page\s+\d+\]/i.test(line))
      title = first ? first.slice(0, 60) : ''
    }
  }
  if (!title) title = type === 'email' ? 'Client email' : type === 'pdf' ? 'PDF source' : type === 'docx' ? 'DOCX source' : 'Text source'
  title = title.replace(/\s+/g, ' ').trim()
  return title.length > 60 ? `${title.slice(0, 57).trimEnd()}\u2026` : title
}

/** Use a clean user-entered label; otherwise derive a short title from content/email Subject. */
export function cleanSourceLabel(label: string | null | undefined, content: string, type: SourceType): string {
  const raw = String(label ?? '').replace(/\r\n?/g, '\n').trim()
  const clean = raw && !/(?:^|\n)\s*(?:from|to|date|sent|subject):/i.test(raw) && !raw.includes('\n') && raw.length <= 60
  return clean ? raw.replace(/\s+/g, ' ') : shortSourceTitle(raw, type, content)
}

/** Fingerprint that ignores email header metadata and whitespace for duplicate-source checks. */
export function sourceContentFingerprint(content: string): string {
  const lines = String(content ?? '').replace(/\r\n?/g, '\n').split('\n')
  let inHeader = true
  const kept: string[] = []
  for (const line of lines) {
    const isHeader = /^\s*(?:from|to|cc|bcc|date|sent|subject|reply-to):/i.test(line)
    if (inHeader && (isHeader || line.trim() === '')) continue
    inHeader = false
    kept.push(line)
  }
  return kept.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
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
