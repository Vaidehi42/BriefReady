import type { AnalyzeResponse } from './api'
import type { ClarificationLogEntry, DeliverableEntry } from './export'
import type { Project } from './models'
import { deriveProjectMetadata } from './project-meta'

let projectsStore: Project[] = []

export function listProjects(ownerId: string, includeArchived = false): Project[] {
  return projectsStore.filter(
    (p) => p.ownerId === ownerId && (includeArchived ? true : p.archivedAt === null),
  )
}

export function getProject(id: string): Project | undefined {
  return projectsStore.find((p) => p.id === id)
}

export function createProjectFromAnalysis(params: {
  ownerId: string
  analysis: AnalyzeResponse
  overrideName?: string
  readinessLabel: string
  deliverables: DeliverableEntry[]
  clarificationLog?: ClarificationLogEntry[]
}): Project {
  const meta = deriveProjectMetadata(params.analysis, {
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
    originalRequest: params.analysis.original_text,
    analysisResult: params.analysis,
    deliverables: params.deliverables,
    clarificationLog: params.clarificationLog ?? [],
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
