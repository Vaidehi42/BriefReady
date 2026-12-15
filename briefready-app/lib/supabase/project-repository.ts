import { normalizeAnalysis, type AnalyzeResponse, type Brief } from '@/lib/api'
import type { ClarificationLogEntry, DeliverableEntry } from '@/lib/export'
import type { Project } from '@/lib/models'
import { normalizeWorkspaceData } from '@/lib/workspace-data'
import type { Json } from './json'
import type { ProjectRow, ProjectVersionRow } from './database.types'
import { getSupabaseClient } from './client'

function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json
}

function parseAnalysis(value: Json): AnalyzeResponse {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    typeof value.original_text !== 'string' ||
    !Array.isArray(value.items) ||
    !Array.isArray(value.questions)
  ) {
    throw new Error('A saved project contains an invalid analysis result.')
  }
  return normalizeAnalysis(value)
}

function parseDeliverables(value: Json): DeliverableEntry[] {
  if (!Array.isArray(value)) throw new Error('A saved project contains an invalid deliverables checklist.')
  const deliverables: DeliverableEntry[] = []
  for (const item of value) {
    if (
      typeof item === 'object' &&
      item !== null &&
      !Array.isArray(item) &&
      typeof item.label === 'string' &&
      typeof item.checked === 'boolean' &&
      (item.source === 'confirmed' || item.source === 'custom')
    ) {
      const rawCriteria: unknown[] = Array.isArray(item.criteria) ? item.criteria : []
      const criteria = rawCriteria
        .filter((c): c is Record<string, unknown> =>
          typeof c === 'object' && c !== null && !Array.isArray(c) && typeof (c as Record<string, unknown>).text === 'string',
        )
        .map((c, index) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `ac-legacy-${index + 1}`,
          text: c.text as string,
          satisfied: Boolean(c.satisfied),
          approved: Boolean(c.approved),
          source: c.source === 'manual' ? ('manual' as const) : ('generated' as const),
          createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
        }))
      deliverables.push({
        label: item.label,
        checked: item.checked,
        source: item.source,
        ...(criteria.length > 0 ? { criteria } : {}),
        ...(typeof item.clientAccepted === 'boolean' ? { clientAccepted: item.clientAccepted } : {}),
      })
    }
  }
  return deliverables
}

function parseClarificationLog(value: Json): ClarificationLogEntry[] {
  if (!Array.isArray(value)) throw new Error('A saved project contains an invalid clarification history.')
  const entries: ClarificationLogEntry[] = []
  for (const item of value) {
    if (
      typeof item === 'object' &&
      item !== null &&
      !Array.isArray(item) &&
      typeof item.id === 'string' &&
      typeof item.question === 'string' &&
      typeof item.clientReply === 'string' &&
      typeof item.previousStatus === 'string' &&
      typeof item.updatedStatus === 'string' &&
      typeof item.timestamp === 'string'
    ) {
      entries.push({
        id: item.id,
        question: item.question,
        clientReply: item.clientReply,
        previousStatus: item.previousStatus,
        updatedStatus: item.updatedStatus,
        timestamp: item.timestamp,
      })
    }
  }
  return entries
}

function parseSelectedQuestions(value: Json): Record<string, boolean> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
  )
}

function displayDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function rowToProject(row: ProjectRow): Project {
  const analysis = parseAnalysis(row.analysis_result)
  const workspace = normalizeWorkspaceData(
    typeof row.workspace_data === 'object' && row.workspace_data !== null && !Array.isArray(row.workspace_data)
      ? row.workspace_data
      : {},
  )
  const originalBrief = row.original_brief
  if (originalBrief !== null && (typeof originalBrief !== 'object' || Array.isArray(originalBrief))) {
    throw new Error('A saved project contains an invalid original brief.')
  }
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description,
    projectType: row.project_type,
    readinessLabel: row.readiness_label,
    createdAt: displayDate(row.created_at),
    updatedAt: displayDate(row.updated_at),
    archivedAt: row.archived_at,
    analysisVersion: row.analysis_version,
    projectVersion: row.version,
    originalRequest: row.original_request,
    analysisResult: analysis,
    originalBrief: originalBrief as Brief | null,
    selectedQuestionIds: parseSelectedQuestions(row.selected_question_ids),
    deliverables: parseDeliverables(row.deliverables),
    clarificationLog: parseClarificationLog(row.clarification_log),
    sources: workspace.sources,
    decisions: workspace.decisions,
    inReviewHistory: row.in_review_history,
    legacyId: row.legacy_id,
  }
}

export function projectToRow(ownerId: string, project: Project, omitId: boolean) {
  const analysis = project.analysisResult
  const row = {
    ...(!omitId ? { id: project.id } : {}),
    owner_id: ownerId,
    legacy_id: project.legacyId ?? null,
    name: project.name,
    description: project.description,
    project_type: project.projectType,
    readiness_label: project.readinessLabel,
    original_request: project.originalRequest,
    analysis_result: toJson(analysis),
    original_brief: toJson(project.originalBrief),
    selected_question_ids: toJson(project.selectedQuestionIds),
    deliverables: toJson(project.deliverables),
    clarification_log: toJson(project.clarificationLog),
    workspace_data: toJson({ sources: project.sources ?? [], decisions: project.decisions ?? [] }),
    analysis_version: project.analysisVersion,
    primary_industry: analysis.primary_industry ?? null,
    secondary_industries: toJson(analysis.secondary_industries ?? []),
    knowledge_pack_version: analysis.knowledge_pack_version ?? null,
    in_review_history: project.inReviewHistory,
    archived_at: project.archivedAt,
  }
  return row
}

export async function loadCloudProjects(ownerId: string): Promise<Project[]> {
  const { data, error } = await getSupabaseClient()
    .from('projects')
    .select('*')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return data.map(rowToProject)
}

export async function saveCloudProject(ownerId: string, project: Project): Promise<Project> {
  const legacyImport = Boolean(project.legacyId)
  const row = projectToRow(ownerId, project, legacyImport)
  const { data, error } = await getSupabaseClient()
    .from('projects')
    .upsert(row, { onConflict: legacyImport ? 'owner_id,legacy_id' : 'id' })
    .select('*')
    .single()
  if (error) throw error
  return rowToProject(data)
}

export async function deleteCloudProject(ownerId: string, projectId: string): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('projects')
    .delete()
    .eq('id', projectId)
    .eq('owner_id', ownerId)
  if (error) throw error
}

export async function loadCloudProjectVersions(projectId: string): Promise<ProjectVersionRow[]> {
  const { data, error } = await getSupabaseClient()
    .from('project_versions')
    .select('*')
    .eq('project_id', projectId)
    .order('version', { ascending: false })
  if (error) throw error
  return data
}
