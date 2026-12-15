import type { AnalyzeResponse } from './api'
import type { ClarificationLogEntry, DeliverableEntry } from './export'
import type { Project } from './models'
import { createStableProjectId, deriveProjectMetadata } from './project-meta'

let projectsStore: Project[] = []

export function replaceProjects(ownerId: string, projects: Project[]): void {
  projectsStore = [
    ...projectsStore.filter((project) => project.ownerId !== ownerId),
    ...projects.filter((project) => project.ownerId === ownerId),
  ]
}

export function listProjects(ownerId: string, includeArchived = false): Project[] {
  return projectsStore.filter(
    (p) => p.ownerId === ownerId && (includeArchived ? true : p.archivedAt === null),
  )
}

export function getProject(id: string): Project | undefined {
  return projectsStore.find((p) => p.id === id)
}

export function createProjectFromAnalysis(params: {
  id?: string
  ownerId: string
  analysis: AnalyzeResponse
  overrideName?: string
  readinessLabel: string
  deliverables: DeliverableEntry[]
  clarificationLog?: ClarificationLogEntry[]
  originalBrief?: Project['originalBrief']
  selectedQuestionIds?: Record<string, boolean>
  inReviewHistory?: boolean
  legacyId?: string | null
  sources?: Project['sources']
  decisions?: Project['decisions']
}): Project {
  const meta = deriveProjectMetadata(params.analysis, {
    id: params.id ?? createStableProjectId(),
    overrideName: params.overrideName,
    readinessLabel: params.readinessLabel,
  })
  const project: Project = {
    id: meta.id,
    ownerId: params.ownerId,
    name: meta.name,
    description: meta.description,
    projectType: meta.projectType,
    readinessLabel: meta.readinessLabel,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    archivedAt: null,
    analysisVersion: 1,
    projectVersion: 1,
    originalRequest: params.analysis.original_text,
    analysisResult: params.analysis,
    originalBrief: params.originalBrief ?? params.analysis.brief,
    selectedQuestionIds: params.selectedQuestionIds ?? {},
    deliverables: params.deliverables,
    clarificationLog: params.clarificationLog ?? [],
    sources: params.sources ?? [],
    decisions: params.decisions ?? [],
    inReviewHistory: params.inReviewHistory ?? true,
    legacyId: params.legacyId ?? null,
  }
  projectsStore = [project, ...projectsStore]
  return project
}

export function upsertSampleProject(params: {
  ownerId: string
  analysis: AnalyzeResponse
  readinessLabel: string
  deliverables: DeliverableEntry[]
}): Project {
  const existing = projectsStore.find((p) => p.id === 'sample-demo')
  if (existing) return existing
  const meta = deriveProjectMetadata(params.analysis, {
    id: 'sample-demo',
    readinessLabel: params.readinessLabel,
  })
  const project: Project = {
    id: 'sample-demo',
    ownerId: params.ownerId,
    name: meta.name,
    description: meta.description,
    projectType: meta.projectType,
    readinessLabel: meta.readinessLabel,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    archivedAt: null,
    analysisVersion: 1,
    projectVersion: 1,
    originalRequest: params.analysis.original_text,
    analysisResult: params.analysis,
    originalBrief: params.analysis.brief,
    selectedQuestionIds: Object.fromEntries(params.analysis.questions.map((question) => [question.id, true])),
    deliverables: params.deliverables,
    clarificationLog: [],
    sources: [],
    decisions: [],
    inReviewHistory: false,
    legacyId: null,
  }
  projectsStore = [project, ...projectsStore]
  return project
}

export function updateProject(id: string, patch: Partial<Project>): Project | undefined {
  const idx = projectsStore.findIndex((p) => p.id === id)
  if (idx === -1) return undefined
  const updated: Project = {
    ...projectsStore[idx],
    ...patch,
    updatedAt: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
  }
  projectsStore = projectsStore.map((p, i) => (i === idx ? updated : p))
  return updated
}

export function archiveProject(id: string): void {
  updateProject(id, { archivedAt: new Date().toISOString() })
}

export function restoreProject(id: string): void {
  updateProject(id, { archivedAt: null })
}

export function deleteProject(id: string): void {
  projectsStore = projectsStore.filter((p) => p.id !== id)
}

export function resetDemoProjects(): void {
  projectsStore = []
}
