import type { AnalysisMode, AnalyzeResponse, Brief } from './api'
import type { ClarificationLogEntry, DeliverableEntry } from './export'
import type { DecisionRecord } from './workspace-data'
import type { SourceRecord } from './source-types'

export interface User {
  id: string
  name: string
  email: string
  createdAt: string
}

export interface UserProfile {
  userId: string
  profession: string
  businessName: string
  bio: string
  portfolioUrl: string
  preferredLanguage: string
  timezone: string
}

export interface UserPreferences {
  userId: string
  defaultAnalysisEngine: AnalysisMode
  preferredQuestionWording: 'technical' | 'client'
  defaultExportFormat: 'client' | 'internal'
  inspectorDefaultOpen: boolean
  reducedMotion: boolean
}

export interface Project {
  id: string
  ownerId: string
  name: string
  description: string
  projectType: string
  readinessLabel: string
  createdAt: string
  updatedAt: string
  archivedAt: string | null
  analysisVersion: number
  projectVersion: number
  originalRequest: string
  analysisResult: AnalyzeResponse
  originalBrief: Brief | null
  selectedQuestionIds: Record<string, boolean>
  deliverables: DeliverableEntry[]
  clarificationLog: ClarificationLogEntry[]
  /** Multi-source library (persisted in projects.workspace_data). */
  sources: SourceRecord[]
  /** Decision log records (persisted in projects.workspace_data). */
  decisions: DecisionRecord[]
  inReviewHistory: boolean
  legacyId?: string | null
}
