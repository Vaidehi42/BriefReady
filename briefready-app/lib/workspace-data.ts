import type { AnalyzeResponse, Contradiction } from './api'
import type { SourceRef, SourceRecord } from './source-types'
import { normalizeSourceRecord } from './source-types'

export type DecisionApprovalStatus = 'client_confirmed' | 'approved' | 'pending_approval' | 'proposed'
export type DecisionOrigin = 'manual' | 'contradiction' | 'clarification' | 'feedback' | 'scope_change'

export interface DecisionRevision {
  id: string
  timestamp: string
  author: string
  previousValue: string
  currentValue: string
  approvalStatus: DecisionApprovalStatus
  note: string
}

export interface DecisionRecord {
  id: string
  title: string
  description: string
  previousValue: string
  currentValue: string
  requirementIds: string[]
  sourceRefs: SourceRef[]
  author: string
  authorRole: 'freelancer' | 'client' | 'system'
  approvalStatus: DecisionApprovalStatus
  origin: DecisionOrigin
  createdAt: string
  updatedAt: string
  history: DecisionRevision[]
}

export interface WorkspaceData {
  sources: SourceRecord[]
  decisions: DecisionRecord[]
  reanalysisNeeded: boolean
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function emptyWorkspaceData(): WorkspaceData {
  return { sources: [], decisions: [], reanalysisNeeded: false }
}

export function normalizeWorkspaceData(value: unknown): WorkspaceData {
  if (!isRecord(value)) return emptyWorkspaceData()
  const sources = Array.isArray(value.sources)
    ? value.sources.map((source, index) => normalizeSourceRecord(source, index)).filter((s): s is SourceRecord => Boolean(s))
    : []
  const decisions = Array.isArray(value.decisions)
    ? value.decisions
        .filter(isRecord)
        .map((raw, index): DecisionRecord => {
          const approval = raw.approvalStatus
          const approvalStatus: DecisionApprovalStatus =
            approval === 'client_confirmed' || approval === 'approved' || approval === 'pending_approval' || approval === 'proposed'
              ? approval
              : 'pending_approval'
          const origin = raw.origin
          return {
            id: typeof raw.id === 'string' && raw.id ? raw.id : `dec-legacy-${index + 1}`,
            title: typeof raw.title === 'string' ? raw.title : 'Decision',
            description: typeof raw.description === 'string' ? raw.description : '',
            previousValue: typeof raw.previousValue === 'string' ? raw.previousValue : '',
            currentValue: typeof raw.currentValue === 'string' ? raw.currentValue : '',
            requirementIds: Array.isArray(raw.requirementIds)
              ? raw.requirementIds.filter((id): id is string => typeof id === 'string')
              : [],
            sourceRefs: Array.isArray(raw.sourceRefs)
              ? (raw.sourceRefs.filter(isRecord) as unknown as SourceRef[])
              : [],
            author: typeof raw.author === 'string' ? raw.author : 'Freelancer',
            authorRole: raw.authorRole === 'client' || raw.authorRole === 'system' ? raw.authorRole : 'freelancer',
            approvalStatus,
            origin:
              origin === 'manual' || origin === 'contradiction' || origin === 'clarification' || origin === 'feedback' || origin === 'scope_change'
                ? origin
                : 'manual',
            createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
            updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
            history: Array.isArray(raw.history) ? (raw.history.filter(isRecord) as unknown as DecisionRevision[]) : [],
          }
        })
    : []
  return {
    sources,
    decisions,
    reanalysisNeeded: Boolean(value.reanalysisNeeded),
  }
}

export function approvalLabel(status: DecisionApprovalStatus): string {
  switch (status) {
    case 'client_confirmed':
      return 'Client confirmed'
    case 'approved':
      return 'Approved'
    case 'pending_approval':
      return 'Pending approval'
    case 'proposed':
      return 'Proposed'
    default:
      return 'Pending approval'
  }
}

export interface DecisionInput {
  title: string
  description?: string
  previousValue?: string
  currentValue?: string
  requirementIds?: string[]
  sourceRefs?: SourceRef[]
  author: string
  authorRole?: DecisionRecord['authorRole']
  approvalStatus?: DecisionApprovalStatus
  origin?: DecisionOrigin
  note?: string
}

export function upsertDecision(decisions: DecisionRecord[], input: DecisionInput): DecisionRecord[] {
  const now = new Date().toISOString()
  const existing = decisions.find(
    (d) => d.title.trim().toLowerCase() === input.title.trim().toLowerCase(),
  )
  if (!existing) {
    const record: DecisionRecord = {
      id: makeId('dec'),
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      previousValue: input.previousValue?.trim() ?? '',
      currentValue: input.currentValue?.trim() ?? '',
      requirementIds: Array.from(new Set(input.requirementIds ?? [])),
      sourceRefs: input.sourceRefs ?? [],
      author: input.author,
      authorRole: input.authorRole ?? 'freelancer',
      approvalStatus: input.approvalStatus ?? 'pending_approval',
      origin: input.origin ?? 'manual',
      createdAt: now,
      updatedAt: now,
      history: [
        {
          id: makeId('rev'),
          timestamp: now,
          author: input.author,
          previousValue: input.previousValue?.trim() ?? '',
          currentValue: input.currentValue?.trim() ?? '',
          approvalStatus: input.approvalStatus ?? 'pending_approval',
          note: input.note ?? '',
        },
      ],
    }
    return [record, ...decisions]
  }
  const changed =
    existing.currentValue !== (input.currentValue?.trim() ?? '') ||
    existing.approvalStatus !== (input.approvalStatus ?? existing.approvalStatus) ||
    existing.description !== (input.description?.trim() ?? existing.description)
  if (!changed) {
    const mergedIds = Array.from(new Set([...existing.requirementIds, ...(input.requirementIds ?? [])]))
    if (mergedIds.length === existing.requirementIds.length) return decisions
    return decisions.map((d) => (d.id === existing.id ? { ...d, requirementIds: mergedIds } : d))
  }
  const nextRevision: DecisionRevision = {
    id: makeId('rev'),
    timestamp: now,
    author: input.author,
    previousValue: existing.currentValue,
    currentValue: input.currentValue?.trim() ?? existing.currentValue,
    approvalStatus: input.approvalStatus ?? existing.approvalStatus,
    note: input.note ?? '',
  }
  return decisions.map((d) =>
    d.id === existing.id
      ? {
          ...d,
          description: input.description?.trim() || d.description,
          previousValue: existing.currentValue || d.previousValue,
          currentValue: input.currentValue?.trim() ?? d.currentValue,
          requirementIds: Array.from(new Set([...d.requirementIds, ...(input.requirementIds ?? [])])),
          sourceRefs: input.sourceRefs && input.sourceRefs.length > 0 ? input.sourceRefs : d.sourceRefs,
          approvalStatus: input.approvalStatus ?? d.approvalStatus,
          updatedAt: now,
          history: [...d.history, nextRevision],
        }
      : d,
  )
}

export function decisionFromContradiction(
  contradiction: Contradiction,
  author: string,
  resolved: boolean,
): DecisionInput {
  return {
    title: `Contradiction: ${contradiction.topic}`,
    description: resolved
      ? 'Freelancer marked the conflicting evidence as resolved. Confirm the final value with the client.'
      : 'Conflicting evidence detected across project sources.',
    previousValue: `${contradiction.quote_a} | ${contradiction.quote_b}`,
    currentValue: resolved
      ? contradiction.resolution?.trim() || 'Marked resolved by reviewer'
      : 'Unresolved conflict',
    sourceRefs: contradiction.source_refs ?? [],
    author,
    authorRole: 'freelancer',
    approvalStatus: resolved ? 'pending_approval' : 'proposed',
    origin: 'contradiction',
    note: resolved ? 'Contradiction marked resolved in Requirement Review.' : 'Contradiction reopened.',
  }
}

export function decisionFromClarification(params: {
  question: string
  reply: string
  previousStatus: string
  requirementId?: string | null
  author: string
  clientConfirmed: boolean
  sourceRefs?: SourceRef[]
}): DecisionInput {
  return {
    title: params.question.length > 90 ? `${params.question.slice(0, 87)}...` : params.question,
    description: 'Clarification answer recorded for this project.',
    previousValue: `${params.previousStatus} (before clarification)`,
    currentValue: params.reply,
    requirementIds: params.requirementId ? [params.requirementId] : [],
    sourceRefs: params.sourceRefs ?? [],
    author: params.author,
    authorRole: params.clientConfirmed ? 'client' : 'freelancer',
    approvalStatus: params.clientConfirmed ? 'client_confirmed' : 'pending_approval',
    origin: 'clarification',
    note: 'Created from a client clarification response.',
  }
}

export function decisionFromScopeItem(params: {
  requirementName: string
  classification: string
  originalValue: string
  updatedValue: string
  author: string
  baselineVersion: string
  requirementIds?: string[]
}): DecisionInput {
  return {
    title: `Scope change: ${params.requirementName}`,
    description: `${params.classification} change accepted against baseline ${params.baselineVersion}.`,
    previousValue: params.originalValue,
    currentValue: params.updatedValue,
    requirementIds: params.requirementIds ?? [],
    author: params.author,
    authorRole: 'freelancer',
    approvalStatus: 'approved',
    origin: 'scope_change',
    note: 'Accepted in Scope Changes. Update the project brief and acceptance criteria if needed.',
  }
}

const STORAGE_PREFIX = 'briefready:workspace-data:'

export function loadLocalWorkspaceData(projectId: string): WorkspaceData {
  if (typeof window === 'undefined' || !projectId) return emptyWorkspaceData()
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${projectId}`)
    if (!raw) return emptyWorkspaceData()
    return normalizeWorkspaceData(JSON.parse(raw))
  } catch {
    return emptyWorkspaceData()
  }
}

export function saveLocalWorkspaceData(projectId: string, data: WorkspaceData): void {
  if (typeof window === 'undefined' || !projectId) return
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${projectId}`, JSON.stringify(data))
  } catch {
    // ignore storage quota errors
  }
}

export function decisionSourceRefsFromAnalysis(analysis: AnalyzeResponse, requirementId: string | null): SourceRef[] {
  if (!requirementId) return []
  const item = analysis.items.find((i) => i.id === requirementId)
  return item?.source_refs ?? []
}
