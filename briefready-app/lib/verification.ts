import type { AnalyzeResponse, Contradiction, RequirementItem } from './api'

export type VerificationBucket =
  | 'supported'
  | 'needs_clarification'
  | 'missing'
  | 'conflict'
  | 'assumption'
  | 'suggestion'

export interface VerificationItem {
  id: string
  title: string
  detail: string
  bucket: VerificationBucket
  requirementId: string | null
  contradictionId: string | null
  quote: string | null
  blocked: boolean
}

export interface VerificationSummary {
  items: VerificationItem[]
  counts: Record<VerificationBucket, number>
  evidenceCoveragePct: number | null
  clarityPct: number
  contradictionResolutionPct: number
  verificationReadinessPct: number
  blockers: string[]
}

export function buildVerificationSummary(
  analysis: AnalyzeResponse,
  resolvedContradictions: Record<string, boolean> = {},
): VerificationSummary {
  const items: VerificationItem[] = []
  const requirementItems = Array.isArray(analysis.items) ? analysis.items : []
  const contradictions = Array.isArray(analysis.contradictions) ? analysis.contradictions : []
  const openConflicts = contradictions.filter((c) => !resolvedContradictions[c.id])

  for (const item of requirementItems) {
    if (item.status === 'Confirmed' && item.source_quote) {
      items.push({
        id: `ok-${item.id}`,
        title: item.text,
        detail: 'Supported by an explicit client quotation. User approval is not a substitute for this source.',
        bucket: 'supported',
        requirementId: item.id,
        contradictionId: null,
        quote: item.source_quote,
        blocked: false,
      })
    } else if (item.status === 'Unclear') {
      items.push({
        id: `unclear-${item.id}`,
        title: item.text,
        detail: item.reason || 'The client mentioned this, but the wording is not specific enough to finalise.',
        bucket: 'needs_clarification',
        requirementId: item.id,
        contradictionId: null,
        quote: item.source_quote,
        blocked: true,
      })
    } else if (item.status === 'Missing') {
      items.push({
        id: `missing-${item.id}`,
        title: item.text,
        detail: item.reason || 'This decision is not in the original request. There is no source quotation to highlight.',
        bucket: 'missing',
        requirementId: item.id,
        contradictionId: null,
        quote: null,
        blocked: true,
      })
    } else if (item.status === 'Suggested') {
      items.push({
        id: `sug-${item.id}`,
        title: item.text,
        detail: item.reason || 'Industry or assistant suggestion. Not client evidence until approved.',
        bucket: 'suggestion',
        requirementId: item.id,
        contradictionId: null,
        quote: null,
        blocked: true,
      })
    } else if (item.status === 'Confirmed' && !item.source_quote) {
      items.push({
        id: `assume-${item.id}`,
        title: item.text,
        detail: 'Marked confirmed without a verified source quote. Treat as an assumption until evidence exists.',
        bucket: 'assumption',
        requirementId: item.id,
        contradictionId: null,
        quote: null,
        blocked: true,
      })
    }
  }

  for (const contradiction of openConflicts) {
    items.push(conflictItem(contradiction, false))
  }
  for (const contradiction of contradictions.filter((c) => resolvedContradictions[c.id])) {
    items.push(conflictItem(contradiction, true))
  }

  const counts: Record<VerificationBucket, number> = {
    supported: 0,
    needs_clarification: 0,
    missing: 0,
    conflict: 0,
    assumption: 0,
    suggestion: 0,
  }
  for (const item of items) counts[item.bucket] += 1

  const confirmed = requirementItems.filter((i) => i.status === 'Confirmed')
  const evidenceCoveragePct =
    confirmed.length > 0 ? Math.round((confirmed.filter((i) => i.source_quote).length / confirmed.length) * 100) : null
  const classified = requirementItems.filter((i) => i.status !== 'Suggested')
  const clearCount = classified.filter((i) => i.status === 'Confirmed').length
  const clarityPct = classified.length > 0 ? Math.round((clearCount / classified.length) * 100) : 100
  const contradictionResolutionPct =
    contradictions.length === 0
      ? 100
      : Math.round(
          (contradictions.filter((c) => resolvedContradictions[c.id]).length / contradictions.length) * 100,
        )

  const blockerCount =
    counts.needs_clarification + counts.missing + counts.conflict + counts.assumption
  const denom = Math.max(blockerCount + counts.supported, 1)
  const verificationReadinessPct = Math.round((counts.supported / denom) * 100)

  const blockers: string[] = []
  if (counts.conflict) blockers.push(`${counts.conflict} unresolved conflicting evidence item(s)`)
  if (counts.missing) blockers.push(`${counts.missing} genuinely missing decision(s)`)
  if (counts.needs_clarification) blockers.push(`${counts.needs_clarification} claim(s) needing clarification`)
  if (counts.assumption) blockers.push(`${counts.assumption} unsupported assumption(s)`)
  if (counts.suggestion) blockers.push(`${counts.suggestion} unapproved suggestion(s)`)

  return {
    items,
    counts,
    evidenceCoveragePct,
    clarityPct,
    contradictionResolutionPct,
    verificationReadinessPct,
    blockers,
  }
}

function conflictItem(contradiction: Contradiction, resolved: boolean): VerificationItem {
  return {
    id: `conflict-${contradiction.id}`,
    title: contradiction.topic,
    detail: resolved
      ? 'Marked resolved by the reviewer. Keep both source statements for the audit trail.'
      : `Conflicting evidence: “${contradiction.quote_a}” vs “${contradiction.quote_b}”. Cannot be finalised until the client chooses.`,
    bucket: 'conflict',
    requirementId: null,
    contradictionId: contradiction.id,
    quote: contradiction.quote_a,
    blocked: !resolved,
  }
}

export function requirementHasConflict(item: RequirementItem, contradictions: Contradiction[]): boolean {
  if (!item.source_quote) return false
  return contradictions.some(
    (c) => c.quote_a === item.source_quote || c.quote_b === item.source_quote || item.reason?.includes(c.topic),
  )
}
