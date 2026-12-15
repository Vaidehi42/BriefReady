/**
 * Helpers to show the real persistence error.
 *
 * Supabase PostgREST errors are plain objects ({ message, code, details, hint }),
 * not Error instances. Using `error instanceof Error ? error.message : fallback`
 * hides the real cause behind a generic message.
 */

export interface PersistenceErrorInfo {
  message: string
  code?: string
  details?: string
  hint?: string
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

function asText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function getPersistenceErrorInfo(error: unknown): PersistenceErrorInfo {
  if (error instanceof Error) {
    const rec = asRecord(error)
    return {
      message: error.message || error.name,
      code: rec ? asText(rec.code) : undefined,
      details: rec ? asText(rec.details) : undefined,
      hint: rec ? asText(rec.hint) : undefined,
    }
  }
  if (typeof error === 'string') {
    return { message: error.trim() }
  }
  const rec = asRecord(error)
  if (!rec) return { message: '' }
  const message =
    asText(rec.message) ??
    asText(rec.error_description) ??
    asText(rec.error) ??
    asText(rec.details) ??
    ''
  return {
    message,
    code: asText(rec.code),
    details: asText(rec.details),
    hint: asText(rec.hint),
  }
}

function isMissingWorkspaceDataColumn(info: PersistenceErrorInfo): boolean {
  const haystack = `${info.message} ${info.details ?? ''} ${info.hint ?? ''}`
  if (!/workspace_data/i.test(haystack)) return false
  return (
    info.code === '42703' ||
    info.code === 'PGRST204' ||
    /does not exist|could not find|schema cache|column/i.test(haystack)
  )
}

/**
 * Build a short, exact message for the user. The real database message and code
 * are kept. When the known pending migration is the cause, the message names the
 * migration file to apply.
 */
export function describePersistenceError(
  error: unknown,
  fallback = 'Project save failed.',
): string {
  const info = getPersistenceErrorInfo(error)
  if (!info.message && !info.code) return fallback
  const base = info.message || fallback
  const parts: string[] = [base]
  if (info.code) parts.push(`(code ${info.code})`)
  if (info.details && info.details !== info.message) parts.push(`Details: ${info.details}`)
  if (info.hint && info.hint !== info.message) parts.push(`Hint: ${info.hint}`)
  let text = parts.join(' ')
  if (isMissingWorkspaceDataColumn(info)) {
    text +=
      ' The database is missing the workspace_data column. Apply supabase/migrations/20261215000100_workspace_data.sql in the Supabase SQL editor, then save again.'
  }
  return text
}
