'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  CheckCircle2,
  ChevronUp,
  ClipboardCheck,
  Columns2,
  CircleHelp,
  Download,
  FileStack,
  FileText,
  FolderKanban,
  Gavel,
  Building2,
  GitCompareArrows,
  History,
  Network,
  Plug,
  LayoutGrid,
  ListChecks,
  Loader2,
  Mail,
  Menu,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  Settings,
  ShieldAlert,
  Sliders,
  Sun,
  Trash2,
  User,
  Zap,
  X,
} from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { useAuth } from '@/components/auth/auth-provider'
import {
  ApiError,
  analyzeSmart,
  analyzeSourcesSmart,
  normalizeAnalysis,
  normalizeStatus,
  type AnalysisMode,
  type AnalyzeResponse,
  type Brief,
  type ClarificationQuestion,
  type IndustryId,
} from '@/lib/api'
import {
  analyzeDeterministic,
  getDeterministicExamples,
  getDeterministicSample,
  getIndustryOptions,
} from '@/lib/deterministic-engine'
import type { ClarificationLogEntry, DeliverableEntry } from '@/lib/export'
import { questionMatchesId, questionStableId, responseMatchesQuestion } from '@/lib/question-ids'
import { applyAcceptedClarification, findQuestionForResponse } from '@/lib/clarification-sync'
import {
  getDemoSession,
  saveUserPreferences,
  saveUserProfile,
  signOut,
  signOutDemo,
  updateDemoPreferences,
  updateDemoProfile,
  type DemoSession,
} from '@/lib/auth-service'
import type { Project } from '@/lib/models'
import {
  createProjectFromAnalysis,
  deleteProject,
  listProjects,
  resetDemoProjects,
  replaceProjects,
  updateProject,
  upsertSampleProject,
} from '@/lib/project-service'
import {
  clearHistory,
  deleteReview,
  loadHistory,
  listProjectActivity,
  recordActivity,
  saveReview,
  type ProjectActivityEvent,
  type SavedReview,
} from '@/lib/history'
import { readLocalReviewsForMigration } from '@/lib/history'
import { createStableProjectId, deriveProjectMetadata, type ProjectMetadata } from '@/lib/project-meta'
import {
  deleteCloudProject,
  loadCloudProjects,
  loadCloudProjectVersions,
  saveCloudProject,
} from '@/lib/supabase/project-repository'
import type { ProjectVersionRow } from '@/lib/supabase/database.types'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { segmentSource } from '@/lib/highlight'
import { STATUS_META, STATUS_ORDER } from '@/lib/status'
import { cn } from '@/lib/utils'
import { BriefAssist } from './brief-assist'
import { CommunicationStudio } from './communication-studio'
import { Deliverables } from './deliverables'
import { EvidenceVerification } from './evidence-verification'
import { ExportCentre } from './export-centre'
import { MyProjects } from './my-projects'
import { NewAnalysisView } from './new-analysis-view'
import { Overview } from './overview'
import { ProjectReadiness } from './project-readiness'
import { ProfileView, PreferencesView, AccountSettingsView } from './profile-views'
import { ProjectHistory } from './project-history'
import { Questions } from './questions'
import { RequirementReview } from './requirement-review'
import { ScopeChanges } from './scope-changes'
import { ShareWithClientModal } from './share-with-client-modal'
import { ClientCollaboration } from './client-collaboration'
import {
  loadProjectCollaborationBundle,
  type ClientClarificationResponse,
  type PublishedBrief,
} from '@/lib/supabase/client-portal-repository'
import { StructuredBrief } from './structured-brief'
import { SourceLibrary } from './source-library'
import { DecisionLog, type DecisionFormValues } from './decision-log'
import { DependencyMap } from './dependency-map'
import { IndustryIntelligenceView } from './industry-intelligence'
import { IntegrationsPage } from './integrations'
import { cleanSourceLabel, makeSourceId, shortSourceTitle, sourceContentFingerprint, type SourceRecord } from '@/lib/source-types'
import { extractSourceFile, parseEml, sourceTypeLabel } from '@/lib/sources'
import { chunkSourceText, invalidateSourceEvidence, mergeSourceAnalyses, type AnalysisSource, type SourcePart } from '@/lib/multi-source'
import {
  decisionFromClarification,
  decisionFromContradiction,
  decisionFromScopeItem,
  decisionSourceRefsFromAnalysis,
  loadLocalWorkspaceData,
  saveLocalWorkspaceData,
  upsertDecision,
  type DecisionInput,
  type DecisionRecord,
} from '@/lib/workspace-data'
import type { ScopeComparisonItem } from '@/lib/scope-comparison'
import { describePersistenceError } from '@/lib/persistence-error'

export type WorkflowTab =
  | 'projects'
  | 'new-analysis'
  | 'overview'
  | 'sources'
  | 'requirements'
  | 'evidence'
  | 'verification'
  | 'questions'
  | 'brief'
  | 'deliverables'
  | 'decisions'
  | 'readiness'
  | 'scope-changes'
  | 'dependency-map'
  | 'industry'
  | 'client-collaboration'
  | 'communication'
  | 'exports'
  | 'history'
  | 'integrations'
  | 'profile'
  | 'preferences'
  | 'account'

export type ViewId = WorkflowTab

const VALID_WORKFLOW_TABS: ReadonlySet<string> = new Set<WorkflowTab>([
  'projects',
  'new-analysis',
  'overview',
  'sources',
  'requirements',
  'evidence',
  'verification',
  'questions',
  'brief',
  'deliverables',
  'decisions',
  'readiness',
  'scope-changes',
  'dependency-map',
  'industry',
  'client-collaboration',
  'communication',
  'exports',
  'history',
  'integrations',
  'profile',
  'preferences',
  'account',
])

function isValidWorkflowTab(t: string | null): t is WorkflowTab {
  return Boolean(t && VALID_WORKFLOW_TABS.has(t))
}

function getProjectSaveSignature(project: Project): string {
  return JSON.stringify([
    project.name,
    project.description,
    project.readinessLabel,
    project.originalRequest,
    project.analysisResult,
    project.originalBrief,
    project.selectedQuestionIds,
    project.deliverables,
    project.clarificationLog,
    project.sources,
    project.decisions,
    project.inReviewHistory,
  ])
}

function projectToSavedReview(project: Project): SavedReview {
  return {
    id: project.id,
    title: project.name,
    savedAt: project.updatedAt,
    analysis: project.analysisResult,
    customDeliverables: project.deliverables,
  }
}

function projectVersionToEvent(
  row: ProjectVersionRow,
  older: ProjectVersionRow | undefined,
): ProjectActivityEvent {
  const snapshot =
    typeof row.snapshot === 'object' && row.snapshot !== null && !Array.isArray(row.snapshot)
      ? row.snapshot
      : {}
  const oldSnapshot =
    older?.snapshot && typeof older.snapshot === 'object' && !Array.isArray(older.snapshot)
      ? older.snapshot
      : {}
  const title =
    row.change_type === 'created'
      ? 'Project created'
      : row.change_type === 'scope_change'
        ? 'Client request changed'
        : row.change_type === 'analysis'
          ? 'Analysis completed'
          : 'Project updated'
  let description = `Saved project snapshot v${row.version ?? 1}.`
  if (row.change_type === 'scope_change') {
    const oldRequest = typeof oldSnapshot.original_request === 'string' ? oldSnapshot.original_request : ''
    const nextRequest = typeof snapshot.original_request === 'string' ? snapshot.original_request : ''
    description = `Original request changed from “${oldRequest.slice(0, 100)}” to “${nextRequest.slice(0, 100)}”.`
  } else if (row.change_type === 'analysis') {
    const modeLabel = snapshot.method === 'ai' ? 'Smart Analysis' : 'Offline Analysis'
    description = `Completed ${modeLabel} and updated requirements, questions, brief, and checklist.`
  } else if (row.change_type === 'project_update') {
    const changes: string[] = []
    if (snapshot.name && snapshot.name !== oldSnapshot.name) changes.push(`name → "${String(snapshot.name)}"`)
    if (snapshot.readiness_label && snapshot.readiness_label !== oldSnapshot.readiness_label) changes.push(`readiness → ${String(snapshot.readiness_label)}`)
    if (JSON.stringify(snapshot.deliverables) !== JSON.stringify(oldSnapshot.deliverables)) changes.push('deliverables')
    if (JSON.stringify(snapshot.analysis_result) !== JSON.stringify(oldSnapshot.analysis_result)) changes.push('brief/requirements')
    description = changes.length > 0 ? `Updated ${changes.join(', ')}.` : `Project snapshot v${row.version ?? 1} saved.`
  }
  return {
    id: row.id,
    projectId: row.project_id,
    type: row.change_type === 'scope_change' ? 'scope_change' : row.change_type === 'project_update' ? 'metadata' : 'analysis',
    title,
    description,
    timestamp: new Date(row.created_at).toLocaleString(),
    version: row.version,
  }
}

const INSPECTOR_ALLOWED_TABS = new Set<WorkflowTab>([
  'overview',
  'requirements',
  'deliverables',
  'verification',
  'questions',
  'brief',
])

const TAB_META: Record<WorkflowTab, { title: string; subtitle: string }> = {
  projects: {
    title: 'My Projects',
    subtitle: 'Manage active client requirement reviews, briefs, and deliverables.',
  },
  'new-analysis': {
    title: 'Review a new client request',
    subtitle: 'Paste the raw email or message in the right-hand inspector to extract and verify requirements.',
  },
  overview: {
    title: 'Project overview',
    subtitle: 'What the client confirmed, what remains unresolved, and recommended next steps.',
  },
  sources: {
    title: 'Source Library',
    subtitle: 'Manage PDF, DOCX, email and text sources, inspect extracted text and linked requirements.',
  },
  requirements: {
    title: 'Requirement review',
    subtitle: 'Inspect every extracted requirement, supporting quotation, contradictions, and missing information.',
  },
  evidence: {
    title: 'Evidence & verification',
    subtitle: 'Trace every claim back to the original request and see how the verification gate checked it.',
  },
  verification: {
    title: 'Evidence verification gate',
    subtitle: 'How claims are checked against exact source wording before being marked Confirmed.',
  },
  questions: {
    title: 'Prepare questions for your client',
    subtitle: 'Prioritised by scope impact, dependency impact, and rework risk (P = S + D + R).',
  },
  brief: {
    title: 'Draft project brief',
    subtitle: 'Built from confirmed requirements only. Unresolved fields remain marked To be confirmed.',
  },
  deliverables: {
    title: 'Deliverables checklist',
    subtitle: 'Track confirmed deliverables separately from manually added tasks.',
  },
  decisions: {
    title: 'Decision Log',
    subtitle: 'Track confirmed project decisions, revisions and their supporting evidence.',
  },
  readiness: {
    title: 'Project readiness',
    subtitle: 'Transparent assessment of blockers, contradictions, and missing decisions.',
  },
  'scope-changes': {
    title: 'Review changes to the agreed scope',
    subtitle: 'Compare your reviewed baseline brief against a subsequent client request.',
  },
  'dependency-map': {
    title: 'Dependency Map',
    subtitle: 'Explore links between requirements, clarifications and deliverables.',
  },
  industry: {
    title: 'Industry Intelligence',
    subtitle: 'Industry-specific coverage, missing decisions, questions, deliverables and best practices.',
  },
  integrations: {
    title: 'Integrations',
    subtitle: 'Copy project documentation to Gmail, Google Docs, Notion and Trello.',
  },
  'client-collaboration': {
    title: 'Client collaboration',
    subtitle: 'Review client clarification answers, requirement feedback, scope requests, and brief approvals.',
  },
  communication: {
    title: 'Client Communication Studio',
    subtitle: 'Draft, edit, and send clarification emails or WhatsApp messages from your project analysis.',
  },
  exports: {
    title: 'Export your reviewed project brief',
    subtitle: 'Download or copy client-facing briefs and internal evidence verification reports.',
  },
  history: {
    title: 'Activity & History',
    subtitle: 'Chronological timeline of meaningful project actions, versions, and client collaboration.',
  },
  profile: {
    title: 'My Profile',
    subtitle: 'Freelancer profile and derived activity summary (Demo session).',
  },
  preferences: {
    title: 'Workspace Preferences',
    subtitle: 'Configure default analysis engine and clarification wording.',
  },
  account: {
    title: 'Account & Security',
    subtitle: 'Demo session management and backend integration status.',
  },
}

interface SidebarItem {
  id: WorkflowTab
  label: string
  icon: typeof LayoutGrid
  count?: number
  group: 'Workspace' | 'Client Collaboration' | 'Project Intelligence' | 'Output & Integrations'
}

function preserveBriefEdits(current: Brief | null, original: Brief | null, next: Brief | null): Brief | null {
  if (!current || !original || !next) return next
  const originalFields = new Map(original.sections.flatMap((section) => section.fields.map((field) => [field.id, field.value] as const)))
  const currentFields = new Map(current.sections.flatMap((section) => section.fields.map((field) => [field.id, field] as const)))
  return {
    ...next,
    title: current.title !== original.title ? current.title : next.title,
    summary: current.summary !== original.summary ? current.summary : next.summary,
    sections: next.sections.map((section) => ({
      ...section,
      fields: section.fields.map((field) => {
        const edited = currentFields.get(field.id)
        if (!edited || edited.value === originalFields.get(field.id)) return field
        return { ...field, value: edited.value, status: 'Unclear', source_item_ids: [] }
      }),
    })),
  }
}

function preserveQuestionEdits(
  current: ClarificationQuestion[],
  original: ClarificationQuestion[],
  next: ClarificationQuestion[],
): ClarificationQuestion[] {
  const originalByKey = new Map(original.map((question) => [question.qkey ?? question.id, question]))
  const editedByKey = new Map(
    current
      .filter((question) => {
        const key = question.qkey ?? question.id
        return originalByKey.has(key) && originalByKey.get(key)?.question !== question.question
      })
      .map((question) => [question.qkey ?? question.id, question.question]),
  )
  const nextByKey = new Set(next.map((question) => question.qkey ?? question.id))
  const updated = next.map((question) => {
    const key = question.qkey ?? question.id
    const edited = editedByKey.get(key)
    return edited ? { ...question, question: edited } : question
  })
  const custom = current.filter((question) => question.id.startsWith('custom-'))
  return [...updated, ...custom.filter((question) => !nextByKey.has(question.qkey ?? question.id))]
}

function getReadiness(
  analysis: AnalyzeResponse,
  resolvedContradictions: Record<string, boolean> = {},
  answeredQuestionIds: Record<string, boolean> = {},
  clientApproved = false,
) {
  const unresolvedContradictions = analysis.contradictions.filter((c) => !resolvedContradictions[c.id] && !c.resolution)
  const unansweredHigh = analysis.questions.filter(
    (q) => q.priority_label === 'High' && !answeredQuestionIds[q.id] && !(q.qkey && answeredQuestionIds[`q:${q.qkey}`]),
  )
  const industryBlockers = unansweredHigh.filter((q) => q.qkey?.startsWith('industry:')).length
  const missingCount = analysis.items.filter(
    (i) => i.status === 'Missing' && !/accepted client clarification|client decision recorded/i.test(i.reason ?? ''),
  ).length
  const unclearCount = analysis.items.filter(
    (i) =>
      i.status === 'Unclear' &&
      !/client decision recorded|accepted client clarification/i.test(i.reason ?? ''),
  ).length
  const documentationReady =
    unresolvedContradictions.length === 0 &&
    unansweredHigh.length === 0 &&
    missingCount === 0 &&
    unclearCount === 0

  const blockers: string[] = []
  if (unresolvedContradictions.length > 0) blockers.push(`${unresolvedContradictions.length} unresolved contradiction(s)`)
  if (unansweredHigh.length > 0) {
    blockers.push(
      `${unansweredHigh.length} unanswered high-priority question(s)${industryBlockers > 0 ? ` (${industryBlockers} industry-specific)` : ''}`,
    )
  }
  if (missingCount > 0) blockers.push(`${missingCount} missing decision(s)`)
  if (unclearCount > 0) blockers.push(`${unclearCount} unclear requirement(s)`)

  const documentation = documentationReady
    ? { ready: true, label: 'Documentation ready', detail: 'No contradictions, missing decisions, or high-priority questions remain.' }
    : { ready: false, label: 'Documentation blocked', detail: `Resolve: ${blockers.join(', ')}.` }
  const development = documentationReady && clientApproved
    ? { ready: true, label: 'Development ready', detail: 'Documentation is complete and the client approved the published brief.' }
    : {
        ready: false,
        label: 'Development blocked',
        detail: !documentationReady
          ? `Clear documentation blockers first: ${blockers.join(', ')}.`
          : 'Documentation is ready, but development waits for client approval of the published brief.',
      }
  const clientApproval = documentationReady && clientApproved
    ? { ready: true, label: 'Client approval recorded', detail: 'The client approved the active published brief.' }
    : {
        ready: false,
        label: clientApproved ? 'Client approval pending' : 'Client approval blocked',
        detail: !documentationReady
          ? `Documentation blockers remain: ${blockers.join(', ')}. Publish the final brief after they are cleared.`
          : 'Documentation is ready. Publish the updated brief and ask the client to approve it.',
      }

  if (documentationReady && clientApproved) {
    return {
      label: 'Ready for development',
      tone: 'border-confirmed/30 bg-confirmed/8 text-confirmed',
      detail: 'Documentation is complete and the client approved the published brief. Use the final report action to export the approved record.',
      documentation,
      development,
      clientApproval,
      blockers,
    }
  }
  if (documentationReady) {
    return {
      label: 'Documentation ready — client approval pending',
      tone: 'border-unclear/30 bg-unclear/8 text-unclear',
      detail: 'Documentation is complete. Development is blocked until the client approves the published brief. Open the final report to prepare the approval record.',
      documentation,
      development,
      clientApproval,
      blockers,
    }
  }
  return {
    label: 'Not ready — decisions remain',
    tone: 'border-missing/30 bg-missing/8 text-missing',
    detail: `${blockers.join('; ')}. Documentation, development, and client approval are blocked until these items are resolved.`,
    documentation,
    development,
    clientApproval,
    blockers,
  }
}

export function WorkspaceShell() {
  const router = useRouter()
  const auth = useAuth()
  const [demoMode, setDemoMode] = useState<boolean | null>(null)
  const [session, setSession] = useState<DemoSession>(() => ({ ...getDemoSession(), authenticated: false }))
  const [projects, setProjects] = useState<Project[]>([])
  const projectsRef = useRef(projects)
  const initializedSessionRef = useRef<string | null>(null)
  const [legacyReviews, setLegacyReviews] = useState<SavedReview[]>([])
  const [importingLocalData, setImportingLocalData] = useState(false)
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [clientPendingCount, setClientPendingCount] = useState(0)
  const [collabExpanded, setCollabExpanded] = useState(false)
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null)
  const [focusedResponseId, setFocusedResponseId] = useState<string | null>(null)
  const [collabResponses, setCollabResponses] = useState<ClientClarificationResponse[]>([])
  const [collabBriefs, setCollabBriefs] = useState<PublishedBrief[]>([])
  const [collabApprovals, setCollabApprovals] = useState<Array<{ publishedBriefId: string; approvalStatus: string }>>([])
  const [manualExpandedIds, setManualExpandedIds] = useState<Record<string, boolean>>({})
  const [tab, setTab] = useState<WorkflowTab>('projects')
  const [darkMode, setDarkMode] = useState(false)

  useEffect(() => {
    try {
      if (window.localStorage.getItem('briefready-theme') === 'dark') setDarkMode(true)
    } catch {
      // ignore storage errors
    }
  }, [])

  const toggleTheme = () => {
    const next = !darkMode
    setDarkMode(next)
    try {
      window.localStorage.setItem('briefready-theme', next ? 'dark' : 'light')
    } catch {
      // ignore storage errors
    }
  }
  const [mode, setMode] = useState<AnalysisMode>('deterministic')
  const [industryOverride, setIndustryOverride] = useState<IndustryId | 'auto'>('auto')
  const [industryOptions, setIndustryOptions] = useState<Array<{ id: IndustryId; name: string }>>([])
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [sourceOpen, setSourceOpen] = useState(false)
  const [evidenceSourceOpen, setEvidenceSourceOpen] = useState(true)
  const [assistOpen, setAssistOpen] = useState(false)
  const [assistPrompt, setAssistPrompt] = useState<string | null>(null)
  const [isEditingRequest, setIsEditingRequest] = useState(false)
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null)
  const inspectorSourceRef = useRef<HTMLDivElement>(null)
  const [privateSession, setPrivateSession] = useState(false)

  const [draftText, setDraftText] = useState('')
  const [projectName, setProjectName] = useState('')
  const [projectMeta, setProjectMeta] = useState<ProjectMetadata | null>(null)
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null)
  const [originalBrief, setOriginalBrief] = useState<Brief | null>(null)
  const [originalQuestions, setOriginalQuestions] = useState<ClarificationQuestion[]>([])
  const [deliverables, setDeliverables] = useState<DeliverableEntry[]>([])
  const [sources, setSources] = useState<SourceRecord[]>([])
  const [decisions, setDecisions] = useState<DecisionRecord[]>([])
  const [newSources, setNewSources] = useState<SourceRecord[]>([])
  const [reanalysisNeeded, setReanalysisNeeded] = useState(false)
  const [reanalyzingSources, setReanalyzingSources] = useState(false)
  const [scopeSummary, setScopeSummary] = useState<string | null>(null)
  const sourceFilesRef = useRef<Record<string, File>>({})
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Record<string, boolean>>({})
  const [clarificationLog, setClarificationLog] = useState<ClarificationLogEntry[]>([])
  const [resolvedContradictions, setResolvedContradictions] = useState<Record<string, boolean>>({})
  const [answeredQuestionIds, setAnsweredQuestionIds] = useState<Record<string, boolean>>({})
  const uiStateKey = `briefready:workspace-flags:${projectMeta?.id ?? 'demo'}`
  const hydratedUiFlagsKeyRef = useRef<string | null>(null)

  useEffect(() => {
    hydratedUiFlagsKeyRef.current = null
    try {
      const raw = window.localStorage.getItem(uiStateKey)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          resolvedContradictions?: Record<string, boolean>
          answeredQuestionIds?: Record<string, boolean>
          clarificationLog?: ClarificationLogEntry[]
          scopeSummary?: string | null
        }
        setResolvedContradictions(parsed.resolvedContradictions ?? {})
        setAnsweredQuestionIds(parsed.answeredQuestionIds ?? {})
        if (Array.isArray(parsed.clarificationLog)) {
          setClarificationLog(parsed.clarificationLog)
        }
        setScopeSummary(typeof parsed.scopeSummary === 'string' ? parsed.scopeSummary : null)
      } else {
        setResolvedContradictions({})
        setAnsweredQuestionIds({})
      }
    } catch {
      setResolvedContradictions({})
      setAnsweredQuestionIds({})
    } finally {
      hydratedUiFlagsKeyRef.current = uiStateKey
    }
  }, [uiStateKey])

  const [saveStatus, setSaveStatus] = useState<'idle' | 'unsaved' | 'saving' | 'saved' | 'error'>('idle')
  const [lastSaveError, setLastSaveError] = useState<string | null>(null)
  const saveGenerationRef = useRef(0)
  const activeProjectIdRef = useRef<string | null>(null)
  const lastSavePayloadRef = useRef<Project | null>(null)
  const lastFailedSaveRef = useRef<{ signature: string; message: string } | null>(null)

  useEffect(() => {
    lastFailedSaveRef.current = null
  }, [projectMeta?.id])

  useEffect(() => {
    if (!projectMeta?.id || projectMeta.id === 'sample-demo') return
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.get('project') !== projectMeta.id) {
        url.searchParams.set('project', projectMeta.id)
        window.history.replaceState({}, '', url.toString())
      }
    } catch {
      // ignore URL sync errors
    }
  }, [projectMeta?.id, session.isDemo])

  useEffect(() => {
    if (hydratedUiFlagsKeyRef.current !== uiStateKey) return
    try {
      window.localStorage.setItem(
        uiStateKey,
        JSON.stringify({ resolvedContradictions, answeredQuestionIds, clarificationLog, scopeSummary }),
      )
    } catch {
      // ignore storage quota errors
    }
  }, [uiStateKey, resolvedContradictions, answeredQuestionIds, clarificationLog, scopeSummary])

  // Persist source library and decision log for the active project (local mirror for demo/refresh).
  useEffect(() => {
    const projectId = projectMeta?.id
    if (!projectId || projectId === 'sample-demo') return
    saveLocalWorkspaceData(projectId, { sources, decisions, reanalysisNeeded })
    updateProject(projectId, { sources, decisions })
  }, [projectMeta?.id, sources, decisions, reanalysisNeeded])
  const [history, setHistory] = useState<SavedReview[]>([])
  const [versionEvents, setVersionEvents] = useState<ProjectActivityEvent[]>([])
  const [reviewId, setReviewId] = useState<string>(() => `rev-${Date.now()}`)

  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reanalysisError, setReanalysisError] = useState<string | null>(null)

  const [examples, setExamples] = useState<Array<{ label: string; text: string }>>([])

  const applyResult = useCallback(
    (
      data: AnalyzeResponse,
      saveToHistory = true,
      overrideName?: string,
      createNewProject = true,
      ownerId = session.user.id,
      isDemoSession = session.isDemo ?? false,
      existingProjectId?: string,
      projectSources?: SourceRecord[],
      projectDeliverables?: DeliverableEntry[],
      projectDecisions?: DecisionRecord[],
    ) => {
      data = normalizeAnalysis(data)
      if (projectSources) setSources(projectSources)
      else if (!existingProjectId) setSources([])
      if (projectDecisions) setDecisions(projectDecisions)
      else if (!existingProjectId) setDecisions([])
      setReanalysisNeeded(false)
      const r = getReadiness(data)
      const existingProject = existingProjectId
        ? projectsRef.current.find((project) => project.id === existingProjectId)
        : undefined
      const meta = deriveProjectMetadata(data, {
        id: existingProjectId ?? (createNewProject ? createStableProjectId() : 'sample-demo'),
        overrideName: overrideName || existingProject?.name || undefined,
        overrideDescription: existingProject?.description,
        readinessLabel: r.label,
        version: existingProject ? existingProject.analysisVersion + 1 : undefined,
      })
      if (existingProject) meta.createdAt = existingProject.createdAt
      setProjectMeta(meta)
      setAnalysis(data)
      setOriginalBrief(data.brief ? JSON.parse(JSON.stringify(data.brief)) : null)
      setOriginalQuestions(data.questions.map((question) => ({ ...question })))
      setIndustryOverride(data.detection_method === 'manual' && data.primary_industry ? data.primary_industry : 'auto')
      setDraftText(data.original_text)
      const initialDeliverables: DeliverableEntry[] = projectDeliverables ?? data.deliverables_checklist.map((label) => ({
        label,
        checked: false,
        source: 'confirmed',
      }))
      setDeliverables(initialDeliverables)
      const qMap: Record<string, boolean> = {}
      data.questions.forEach((q) => {
        qMap[q.id] = true
      })
      setSelectedQuestionIds(qMap)
      setClarificationLog([])
      setResolvedContradictions({})
      setAnsweredQuestionIds({})
      setSelectedReqId(null)

      if (existingProjectId && existingProject) {
        const updatedProject = updateProject(existingProjectId, {
          name: meta.name,
          description: meta.description,
          projectType: meta.projectType,
          readinessLabel: meta.readinessLabel,
          analysisVersion: meta.version,
          originalRequest: data.original_text,
          analysisResult: data,
          originalBrief: data.brief,
          selectedQuestionIds: qMap,
          deliverables: initialDeliverables,
          clarificationLog: [],
          ...(projectSources ? { sources: projectSources } : {}),
          ...(projectDecisions ? { decisions: projectDecisions } : {}),
        })
        setReviewId(existingProjectId)
        if (updatedProject) {
          setProjects((current) => current.map((project) => project.id === existingProjectId ? updatedProject : project))
        }
        if (saveToHistory && !privateSession && isDemoSession) {
          setHistory(saveReview({
            id: existingProjectId,
            title: data.brief?.title || meta.name,
            savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            analysis: data,
            customDeliverables: initialDeliverables,
          }))
        }
      } else if (createNewProject) {
        const proj = createProjectFromAnalysis({
          ownerId,
          analysis: data,
          overrideName: overrideName || undefined,
          readinessLabel: r.label,
          deliverables: initialDeliverables,
          originalBrief: data.brief,
          selectedQuestionIds: qMap,
          inReviewHistory: saveToHistory && !privateSession,
          sources: projectSources ?? [],
          decisions: projectDecisions ?? [],
        })
        setReviewId(proj.id)
        setProjects((current) => [proj, ...current.filter((project) => project.id !== proj.id)])
        setProjectMeta((prev) => (prev ? { ...prev, id: proj.id } : prev))
        recordActivity({
          id: `act-${Date.now()}`,
          projectId: proj.id,
          type: 'analysis',
          title: 'Initial project analysis',
          description: `Extracted ${data.items.length} requirements (${data.contradictions.length} contradictions, ${data.questions.length} questions).`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          version: 1,
        })
        if (saveToHistory && !privateSession && isDemoSession) {
          const updated = saveReview({
            id: proj.id,
            title: data.brief?.title || 'Untitled request',
            savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            analysis: data,
            customDeliverables: initialDeliverables,
          })
          setHistory(updated)
        }
      } else {
        setReviewId('sample-demo')
        upsertSampleProject({
          ownerId,
          analysis: data,
          readinessLabel: r.label,
          deliverables: initialDeliverables,
        })
        setProjects(listProjects(ownerId, true))
      }
    },
    [privateSession, session.isDemo, session.user.id],
  )

  const loadSample = useCallback(
    async (
      targetMode: AnalysisMode = mode,
      ownerId = session.user.id,
      isDemoSession = session.isDemo ?? false,
    ) => {
      setLoading(true)
      setError(null)
      try {
        // The built-in sample is always produced by the in-browser engine, so it
        // works in both modes without an API key.
        void targetMode
        const data = getDeterministicSample()
        applyResult(data, false, undefined, false, ownerId, isDemoSession)
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : 'Failed to load sample analysis.'
        setError(msg)
      } finally {
        setLoading(false)
      }
    },
    [applyResult, mode, session.isDemo, session.user.id],
  )

 useEffect(() => {
  const params = new URLSearchParams(window.location.search)
  const urlTab = params.get('tab')
  if (isValidWorkflowTab(urlTab)) {
    setTab(urlTab)
  } else if (params.get('project')) {
    setTab('overview')
  }

  setDemoMode(
    params.get('demo') === '1'
  )

  try {
    setIndustryOptions(getIndustryOptions())
  } catch {
    setIndustryOptions([])
  }

  try {
    setExamples(getDeterministicExamples())
  } catch {
    setExamples([])
  }

  setReady(true)
}, [])


  useEffect(() => {
    if (demoMode === false && auth.session) setSession(auth.session)
  }, [auth.session, demoMode])

  useEffect(() => {
    projectsRef.current = projects
  }, [projects])

  useEffect(() => {
    if (demoMode === null || auth.loading) return
    if (!demoMode && !auth.session) {
      setLoading(false)
      router.replace('/login')
      return
    }

    const activeSession = demoMode
      ? { ...getDemoSession(), authenticated: true, isDemo: true }
      : auth.session
    if (!activeSession) return
    const sessionKey = `${activeSession.isDemo ? 'demo' : 'user'}:${activeSession.user.id}`
    if (initializedSessionRef.current === sessionKey) return
    initializedSessionRef.current = sessionKey
    setSession(activeSession)
    setMode(activeSession.preferences.defaultAnalysisEngine)
    const initialParams = new URLSearchParams(window.location.search)
    const urlTab = initialParams.get('tab')
    const urlProject = initialParams.get('project')
    if (isValidWorkflowTab(urlTab)) {
      setTab(urlTab)
    } else if (urlProject) {
      setTab('overview')
    }
    setLoading(true)

    void (async () => {
      try {
        if (activeSession.isDemo) {
          const localHistory = loadHistory()
          setHistory(localHistory)
          setLegacyReviews([])
          const sample = getDeterministicSample()
          upsertSampleProject({
            ownerId: activeSession.user.id,
            analysis: sample,
            readinessLabel: 'Clarification required',
            deliverables: sample.deliverables_checklist.map((label) => ({ label, checked: false, source: 'confirmed' as const })),
          })
          // Rebuild demo projects from locally saved data so changes survive a refresh.
          for (const review of localHistory) {
            if (!review || review.id === 'sample-demo') continue
            if (listProjects(activeSession.user.id, true).some((project) => project.id === review.id)) continue
            const savedWorkspace = loadLocalWorkspaceData(review.id)
            createProjectFromAnalysis({
              id: review.id,
              ownerId: activeSession.user.id,
              analysis: review.analysis,
              overrideName: review.title,
              readinessLabel: getReadiness(review.analysis).label,
              deliverables: review.customDeliverables ?? review.analysis.deliverables_checklist.map((label) => ({ label, checked: false, source: 'confirmed' as const })),
              originalBrief: review.analysis.brief,
              selectedQuestionIds: Object.fromEntries(review.analysis.questions.map((question) => [question.id, true])),
              inReviewHistory: true,
              sources: savedWorkspace.sources,
              decisions: savedWorkspace.decisions,
            })
          }
          setProjects(listProjects(activeSession.user.id, true))

          const demoParams = new URLSearchParams(window.location.search)
          const demoProjectId = demoParams.get('project')
          const demoTabParam = demoParams.get('tab')
          const demoProject = demoProjectId && demoProjectId !== 'sample-demo'
            ? listProjects(activeSession.user.id, true).find((project) => project.id === demoProjectId)
            : undefined
          if (demoProject) {
            const savedWorkspace = loadLocalWorkspaceData(demoProject.id)
            setPrivateSession(false)
            setAnalysis(demoProject.analysisResult)
            setOriginalBrief(
              demoProject.originalBrief ??
              (demoProject.analysisResult.brief ? JSON.parse(JSON.stringify(demoProject.analysisResult.brief)) : null),
            )
            setOriginalQuestions((demoProject.analysisResult.questions ?? []).map((question) => ({ ...question })))
            setIndustryOverride(
              demoProject.analysisResult.detection_method === 'manual' && demoProject.analysisResult.primary_industry
                ? demoProject.analysisResult.primary_industry
                : 'auto',
            )
            setDeliverables(demoProject.deliverables)
            setSources(savedWorkspace.sources.length > 0 ? savedWorkspace.sources : demoProject.sources ?? [])
            setDecisions(savedWorkspace.decisions.length > 0 ? savedWorkspace.decisions : demoProject.decisions ?? [])
            setReanalysisNeeded(Boolean(savedWorkspace.reanalysisNeeded))
            setSelectedQuestionIds(
              demoProject.selectedQuestionIds && Object.keys(demoProject.selectedQuestionIds).length > 0
                ? demoProject.selectedQuestionIds
                : Object.fromEntries((demoProject.analysisResult.questions ?? []).map((question) => [question.id, true])),
            )
            setClarificationLog(demoProject.clarificationLog ?? [])
            setDraftText(demoProject.originalRequest)
            setReviewId(demoProject.id)
            setProjectMeta({
              id: demoProject.id,
              name: demoProject.name,
              description: demoProject.description,
              summary: demoProject.analysisResult.brief?.summary || '',
              projectType: demoProject.projectType,
              createdAt: demoProject.createdAt,
              updatedAt: demoProject.updatedAt,
              version: demoProject.analysisVersion,
              method: demoProject.analysisResult.analysis_mode ?? 'deterministic',
              readinessLabel: demoProject.readinessLabel,
            })
            setTab(isValidWorkflowTab(demoTabParam) ? demoTabParam : 'overview')
            setLoading(false)
            return
          }
        } else {
          const remoteProjects = await loadCloudProjects(activeSession.user.id)
          replaceProjects(activeSession.user.id, remoteProjects)
          setProjects(remoteProjects)
          setHistory(remoteProjects.filter((project) => project.inReviewHistory).map((project) => ({
            id: project.id,
            title: project.name,
            savedAt: project.updatedAt,
            analysis: project.analysisResult,
            customDeliverables: project.deliverables,
          })))
          try {
            setLegacyReviews(readLocalReviewsForMigration())
          } catch (localReadError) {
            setLegacyReviews([])
            setMigrationNotice(localReadError instanceof Error ? localReadError.message : 'Local review history could not be read.')
          }

          const params = new URLSearchParams(window.location.search)
          const requestedProjectId = params.get('project')
          const requestedTab = params.get('tab')
          const requestedProject = requestedProjectId
            ? remoteProjects.find((p) => p.id === requestedProjectId)
            : null

          if (requestedProject) {
            setPrivateSession(false)
            setAnalysis(requestedProject.analysisResult)
            setOriginalBrief(
              requestedProject.originalBrief ??
              (requestedProject.analysisResult.brief
                ? JSON.parse(JSON.stringify(requestedProject.analysisResult.brief))
                : null)
            )
            setOriginalQuestions(
              (requestedProject.analysisResult.questions ?? []).map((question) => ({
                ...question,
              }))
            )
            setDeliverables(requestedProject.deliverables)
            setSources(requestedProject.sources ?? [])
            setDecisions(requestedProject.decisions ?? [])
            setReanalysisNeeded(false)
            setProjectMeta({
              id: requestedProject.id,
              name: requestedProject.name,
              description: requestedProject.description,
              summary: requestedProject.description,
              projectType: requestedProject.projectType,
              createdAt: requestedProject.createdAt,
              updatedAt: requestedProject.updatedAt,
              version: 1,
              method: activeSession.preferences.defaultAnalysisEngine,
              readinessLabel: requestedProject.readinessLabel,
            })
            setTab(isValidWorkflowTab(requestedTab) ? requestedTab : 'overview')
            setLoading(false)
            return
          }

          await loadSample('deterministic', activeSession.user.id, activeSession.isDemo)
          if (isValidWorkflowTab(requestedTab)) {
            setTab(requestedTab)
          }
          return
        }
        await loadSample('deterministic', activeSession.user.id, activeSession.isDemo)
        const demoParams = new URLSearchParams(window.location.search)
        const demoTab = demoParams.get('tab')
        const demoProject = demoParams.get('project')
        if (isValidWorkflowTab(demoTab)) {
          setTab(demoTab)
        } else if (demoProject) {
          setTab('overview')
        }
      } catch (initError) {
        initializedSessionRef.current = null
        setError(describePersistenceError(initError, 'Unable to load your BriefReady workspace.'))
        setLoading(false)
      }
    })()
  }, [auth.loading, auth.session, demoMode, loadSample, router])

  useEffect(() => {
    if (!analysis || privateSession || reviewId === 'sample-demo' || !session.isDemo) return
    updateProject(reviewId, { deliverables })
    const updated = saveReview({
      id: reviewId,
      title: analysis.brief?.title || 'Untitled request',
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      analysis,
      customDeliverables: deliverables,
    })
    setHistory(updated)
  }, [analysis, deliverables, privateSession, reviewId, session.isDemo])

  useEffect(() => {
    if (!projectMeta) return
    if (session.isDemo || projectMeta.id === 'sample-demo') {
      setVersionEvents(listProjectActivity(projectMeta.id))
      return
    }

    let active = true
    void loadCloudProjectVersions(projectMeta.id)
      .then((rows) => {
        if (active) setVersionEvents(rows.map((row, index) => projectVersionToEvent(row, rows[index + 1])))
      })
      .catch((versionError: unknown) => {
        if (active) setError(`Unable to load project versions: ${describePersistenceError(versionError, 'Unable to load project versions.')}`)
      })
    return () => {
      active = false
    }
  }, [projectMeta?.id, session.isDemo])

  useEffect(() => {
    if (
      !analysis ||
      !projectMeta ||
      !session.authenticated ||
      session.isDemo ||
      privateSession ||
      projectMeta.id === 'sample-demo'
    ) return

    const existing = projectsRef.current.find((project) => project.id === projectMeta.id)
    const project: Project = {
      id: projectMeta.id,
      ownerId: session.user.id,
      name: projectMeta.name,
      description: projectMeta.description,
      projectType: projectMeta.projectType,
      readinessLabel: projectMeta.readinessLabel,
      createdAt: existing?.createdAt ?? projectMeta.createdAt,
      updatedAt: existing?.updatedAt ?? projectMeta.updatedAt,
      archivedAt: existing?.archivedAt ?? null,
      analysisVersion: projectMeta.version,
      projectVersion: existing?.projectVersion ?? 1,
      originalRequest: analysis.original_text,
      analysisResult: analysis,
      originalBrief,
      selectedQuestionIds,
      deliverables,
      clarificationLog,
      sources,
      decisions,
      inReviewHistory: existing?.inReviewHistory ?? true,
      legacyId: existing?.legacyId ?? null,
    }
    const saveSignature = getProjectSaveSignature(project)
    // A failed save is not repeated until the project data changes.
    if (lastFailedSaveRef.current?.signature === saveSignature) return
    setSaveStatus((current) => (current === 'saving' ? current : 'unsaved'))
    lastSavePayloadRef.current = project
    const saveTimer = window.setTimeout(() => {
      const generation = ++saveGenerationRef.current
      const projectId = project.id
      activeProjectIdRef.current = projectMeta.id
      setSaveStatus('saving')
      setLastSaveError(null)
      void saveCloudProject(session.user.id, project)
        .then((savedProject) => {
          if (saveGenerationRef.current !== generation) return
          if (activeProjectIdRef.current !== projectId) return
          replaceProjects(session.user.id, [
            ...projectsRef.current.filter((item) => item.id !== savedProject.id),
            savedProject,
          ])
          projectsRef.current = listProjects(session.user.id, true)
          setProjects(projectsRef.current)
          setHistory((current) => {
            if (!savedProject.inReviewHistory) return current.filter((item) => item.id !== savedProject.id)
            const review = {
              id: savedProject.id,
              title: savedProject.name,
              savedAt: savedProject.updatedAt,
              analysis: savedProject.analysisResult,
              customDeliverables: savedProject.deliverables,
            }
            return [review, ...current.filter((item) => item.id !== savedProject.id)].slice(0, 100)
          })
          lastFailedSaveRef.current = null
          setError(null)
          setSaveStatus('saved')
        })
        .catch((saveError: unknown) => {
          if (saveGenerationRef.current !== generation) return
          const msg = describePersistenceError(saveError)
          lastFailedSaveRef.current = { signature: saveSignature, message: msg }
          setError(`Project save failed: ${msg}`)
          setLastSaveError(msg)
          setSaveStatus('error')
        })
    }, 400)
    return () => window.clearTimeout(saveTimer)
  }, [
    analysis,
    clarificationLog,
    decisions,
    deliverables,
    originalBrief,
    projectMeta,
    selectedQuestionIds,
    privateSession,
    session,
    sources,
  ])

  const runAnalysisForSources = useCallback(
    async (
      analysisSources: AnalysisSource[],
      targetMode: AnalysisMode,
      override?: IndustryId,
    ): Promise<AnalyzeResponse> => {
      if (targetMode === 'deterministic') {
        const parts: SourcePart[] = []
        let budget = 24
        for (const source of analysisSources) {
          for (const chunk of chunkSourceText(source.text)) {
            if (budget <= 0) break
            budget -= 1
            const result = analyzeDeterministic(chunk, undefined, override)
            parts.push({
              sourceId: source.id,
              sourceName: source.name,
              sourceType: source.type,
              sourceText: source.text,
              result,
            })
          }
        }
        if (parts.length === 0) throw new Error('Add at least one readable source before analysis.')
        return mergeSourceAnalyses(analysisSources, parts)
      }
      return analyzeSourcesSmart(
        analysisSources.map((source) => ({ id: source.id, name: source.name, type: source.type, text: source.text })),
        override,
      )
    },
    [],
  )

  const linkSourceRequirements = useCallback((result: AnalyzeResponse, list: SourceRecord[]): SourceRecord[] => {
    return list.map((source) => ({
      ...source,
      linkedRequirementIds: result.items
        .filter((item) => (item.source_refs ?? []).some((ref) => ref.source_id === source.id))
        .map((item) => item.id),
    }))
  }, [])

  const extractIntoList = useCallback(
    async (files: File[], list: SourceRecord[], setList: (next: SourceRecord[]) => void, keepForRetry: boolean) => {
      for (const file of files) {
        const placeholderId = makeSourceId()
        const lower = file.name.toLowerCase()
        const type: SourceRecord['type'] = lower.endsWith('.pdf') ? 'pdf' : lower.endsWith('.docx') ? 'docx' : lower.endsWith('.eml') ? 'email' : 'text'
        const placeholder: SourceRecord = {
          id: placeholderId,
          name: file.name,
          type,
          content: '',
          createdAt: new Date().toISOString(),
          status: 'processing',
          sizeBytes: file.size,
          linkedRequirementIds: [],
        }
        setList([...list, placeholder])
        list = [...list, placeholder]
        const extracted = await extractSourceFile(file)
        const finalRecord: SourceRecord = { ...extracted, id: placeholderId, name: cleanSourceLabel(extracted.name, extracted.content, extracted.type) }
        const fingerprint = sourceContentFingerprint(finalRecord.content)
        const duplicate = finalRecord.status === 'ready' && Boolean(fingerprint) && list.some(
          (source) => source.id !== placeholderId && source.status === 'ready' && sourceContentFingerprint(source.content) === fingerprint,
        )
        if (duplicate) {
          list = list.filter((source) => source.id !== placeholderId)
          setList(list)
          continue
        }
        list = list.map((source) => (source.id === placeholderId ? finalRecord : source))
        setList(list)
        if (finalRecord.status === 'error' && keepForRetry) sourceFilesRef.current[placeholderId] = file
      }
    },
    [],
  )

  const addNewAnalysisFiles = async (files: File[]) => {
    await extractIntoList(files, newSources, setNewSources, true)
  }

  const addNewAnalysisText = (name: string, content: string, type: 'text' | 'email') => {
    let finalContent = content
    if (type === 'email' && /^(?:subject|from|to|date|sent):/im.test(content)) {
      const parsed = parseEml(content, name || 'Client email')
      if (parsed.content.trim()) finalContent = parsed.content
    }
    const finalName = cleanSourceLabel(name, finalContent, type)
    const record: SourceRecord = {
      id: makeSourceId(),
      name: finalName,
      type,
      content: finalContent,
      createdAt: new Date().toISOString(),
      status: 'ready',
      sizeBytes: finalContent.length,
      linkedRequirementIds: [],
    }
    setNewSources((prev) => {
      const fingerprint = sourceContentFingerprint(finalContent)
      if (fingerprint && prev.some((source) => source.status === 'ready' && sourceContentFingerprint(source.content) === fingerprint)) return prev
      return [...prev, record]
    })
  }

  const removeNewAnalysisSource = (id: string) => {
    delete sourceFilesRef.current[id]
    setNewSources((prev) => prev.filter((source) => source.id !== id))
  }

  const retryNewAnalysisSource = async (id: string) => {
    const file = sourceFilesRef.current[id]
    if (!file) return
    setNewSources((prev) => prev.map((source) => (source.id === id ? { ...source, status: 'processing', error: undefined } : source)))
    const extracted = await extractSourceFile(file)
    setNewSources((prev) => prev.map((source) => (source.id === id ? { ...extracted, id } : source)))
  }

  const runAnalysisWithMode = async (targetMode: AnalysisMode) => {
    const trimmed = draftText.trim()
    const usableSources = newSources.filter((source) => source.status === 'ready' && source.content.trim())
    if (!trimmed && usableSources.length === 0) {
      setError('Paste a client project request or add a source first.')
      return
    }
    setAnalyzing(true)
    setError(null)
    try {
      const override = industryOverride === 'auto' ? undefined : industryOverride
      let result: AnalyzeResponse
      let nextSources: SourceRecord[] | undefined
      if (usableSources.length === 0) {
        if (targetMode === 'deterministic') {
          result = analyzeDeterministic(trimmed, undefined, override)
        } else {
          // Server pipeline: Gemini proposes, the Evidence Gate verifies (server/analysis.ts).
          result = await analyzeSmart(trimmed, override)
        }
      } else {
        const analysisSources: AnalysisSource[] = []
        const sourceRecords: SourceRecord[] = []
        const seenFingerprints = new Set<string>()
        const addRecord = (record: SourceRecord) => {
          const fingerprint = sourceContentFingerprint(record.content)
          if (fingerprint && seenFingerprints.has(fingerprint)) return
          if (fingerprint) seenFingerprints.add(fingerprint)
          analysisSources.push({ id: record.id, name: record.name, type: record.type, text: record.content })
          sourceRecords.push(record)
        }
        for (const source of usableSources) addRecord(source)
        if (trimmed) {
          // Do not ingest the same email twice when it is both pasted and added as an email source.
          const pastedFingerprint = sourceContentFingerprint(trimmed)
          if (!pastedFingerprint || !seenFingerprints.has(pastedFingerprint)) {
            addRecord({
              id: makeSourceId(),
              name: 'Pasted client request',
              type: 'text',
              content: trimmed,
              createdAt: new Date().toISOString(),
              status: 'ready',
              sizeBytes: trimmed.length,
              linkedRequirementIds: [],
            })
          }
        }
        result = await runAnalysisForSources(analysisSources, targetMode, override)
        nextSources = linkSourceRequirements(result, sourceRecords)
      }
      if (projectName.trim() && result.brief) {
        result = { ...result, brief: { ...result.brief, title: projectName.trim() } }
      }
      const existingProjectId = isEditingRequest ? projectMeta?.id : undefined
      applyResult(
        result,
        true,
        projectName,
        !existingProjectId,
        session.user.id,
        session.isDemo,
        existingProjectId,
        nextSources,
      )
      if (usableSources.length > 0) setNewSources([])
      setSourceOpen(false)
      setTab('overview')
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href)
        url.searchParams.set('tab', 'overview')
        window.history.replaceState({ tab: 'overview' }, '', url.toString())
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.detail
          : err instanceof Error
            ? err.message
            : 'Analysis failed. Please try again.'
      setError(msg)
    } finally {
      setAnalyzing(false)
    }
  }

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault()
    void runAnalysisWithMode(mode)
  }

  const handleUseOfflineAnalysis = () => {
    setMode('deterministic')
    void runAnalysisWithMode('deterministic')
  }

  const addActiveSourceRecords = async (files: File[]) => {
    await extractIntoList(files, sources, setSources, true)
    setReanalysisNeeded(true)
  }

  const addActiveTextSource = (name: string, content: string, type: 'text' | 'email') => {
    let finalContent = content
    if (type === 'email' && /^(?:subject|from|to|date|sent):/im.test(content)) {
      const parsed = parseEml(content, name || 'Client email')
      if (parsed.content.trim()) finalContent = parsed.content
    }
    const finalName = cleanSourceLabel(name, finalContent, type)
    const record: SourceRecord = {
      id: makeSourceId(),
      name: finalName,
      type,
      content: finalContent,
      createdAt: new Date().toISOString(),
      status: 'ready',
      sizeBytes: finalContent.length,
      linkedRequirementIds: [],
    }
    const fingerprint = sourceContentFingerprint(finalContent)
    const alreadyExists = Boolean(
      fingerprint && sources.some((source) => source.status === 'ready' && sourceContentFingerprint(source.content) === fingerprint),
    )
    if (alreadyExists) return
    setSources((prev) => {
      if (fingerprint && prev.some((source) => source.status === 'ready' && sourceContentFingerprint(source.content) === fingerprint)) return prev
      return [...prev, record]
    })
    setReanalysisNeeded(true)
  }

  const renameSource = (id: string, name: string) => {
    setSources((prev) => prev.map((source) => (source.id === id ? { ...source, name } : source)))
  }

  const removeSource = (id: string) => {
    if (!window.confirm('Remove this source? Requirements that depend only on it will become Unclear until you reanalyse.')) return
    delete sourceFilesRef.current[id]
    setSources((prev) => prev.filter((source) => source.id !== id))
    setAnalysis((prev) => (prev ? normalizeAnalysis(invalidateSourceEvidence(prev, id)) : prev))
    setReanalysisNeeded(true)
    if (projectMeta?.id) {
      recordActivity({
        id: `act-${Date.now()}`,
        projectId: projectMeta.id,
        type: 'metadata',
        title: 'Source removed',
        description: 'Removed a source and invalidated evidence that depended only on it.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      })
    }
  }

  const reanalyseSources = async (industryForRun?: IndustryId | 'auto') => {
    const ready = sources.filter((source) => source.status === 'ready' && source.content.trim())
    if (ready.length === 0) {
      if (analysis) setDraftText(analysis.original_text)
      return
    }
    setReanalyzingSources(true)
    setReanalysisError(null)
    try {
      const targetMode: AnalysisMode = analysis?.analysis_mode ?? mode
      const override = industryForRun && industryForRun !== 'auto' ? industryForRun : undefined
      const seenFingerprints = new Set<string>()
      const uniqueReady: SourceRecord[] = []
      for (const source of ready) {
        const fingerprint = sourceContentFingerprint(source.content)
        if (fingerprint && seenFingerprints.has(fingerprint)) continue
        if (fingerprint) seenFingerprints.add(fingerprint)
        uniqueReady.push({ ...source, name: cleanSourceLabel(source.name, source.content, source.type) })
      }
      const analysisSources: AnalysisSource[] = uniqueReady.map((source) => ({
        id: source.id,
        name: source.name,
        type: source.type,
        text: source.content,
      }))
      const result = await runAnalysisForSources(analysisSources, targetMode, override)
      const nextSources = linkSourceRequirements(result, uniqueReady)
      const confirmedDeliverables: DeliverableEntry[] = result.deliverables_checklist.map((label) => {
        const existing = deliverables.find((item) => item.label === label)
        return existing
          ? { ...existing, source: 'confirmed' as const }
          : { label, checked: false, source: 'confirmed' as const }
      })
      const nextDeliverables: DeliverableEntry[] = confirmedDeliverables.concat(
        deliverables.filter((item) => item.source === 'custom' && !result.deliverables_checklist.includes(item.label)),
      )
      applyResult(
        result,
        true,
        projectName,
        false,
        session.user.id,
        session.isDemo,
        projectMeta?.id,
        nextSources,
        nextDeliverables,
      )
      setSources(nextSources)
      if (projectMeta?.id) {
        recordActivity({
          id: `act-${Date.now()}`,
          projectId: projectMeta.id,
          type: 'analysis',
          title: 'Multi-source reanalysis',
          description: `Reanalysed ${nextSources.length} source${nextSources.length === 1 ? '' : 's'}.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        })
      }
    } catch (err) {
      setReanalysisError(err instanceof ApiError ? err.detail : err instanceof Error ? err.message : 'Source reanalysis failed.')
    } finally {
      setReanalyzingSources(false)
      setAnalyzing(false)
    }
  }

  const recordDecision = useCallback((input: DecisionInput) => {
    setDecisions((prev) => upsertDecision(prev, input))
  }, [])

  const saveDecisionFromForm = (values: DecisionFormValues, existingId?: string) => {
    if (existingId) {
      const now = new Date().toISOString()
      setDecisions((prev) =>
        prev.map((decision) => {
          if (decision.id !== existingId) return decision
          const changed =
            decision.currentValue !== values.currentValue ||
            decision.approvalStatus !== values.approvalStatus ||
            decision.description !== values.description ||
            decision.title !== values.title
          if (!changed && values.requirementIds.join(',') === decision.requirementIds.join(',')) return decision
          return {
            ...decision,
            title: values.title,
            description: values.description,
            previousValue: decision.currentValue || values.previousValue,
            currentValue: values.currentValue,
            requirementIds: values.requirementIds,
            approvalStatus: values.approvalStatus,
            updatedAt: now,
            history: [
              ...decision.history,
              {
                id: `rev-${Date.now().toString(36)}`,
                timestamp: now,
                author: session.user.name,
                previousValue: decision.currentValue,
                currentValue: values.currentValue,
                approvalStatus: values.approvalStatus,
                note: 'Edited in Decision Log.',
              },
            ],
          }
        }),
      )
      return
    }
    recordDecision({
      title: values.title,
      description: values.description,
      previousValue: values.previousValue,
      currentValue: values.currentValue,
      requirementIds: values.requirementIds,
      author: session.user.name,
      authorRole: 'freelancer',
      approvalStatus: values.approvalStatus === 'client_confirmed' && !analysis?.items.some((i) => values.requirementIds.includes(i.id) && i.status === 'Confirmed')
        ? 'pending_approval'
        : values.approvalStatus,
      origin: 'manual',
      note: 'Added manually in Decision Log.',
    })
  }

  const handleIndustryReanalysis = async (nextIndustry: IndustryId | 'auto') => {
    if (!analysis || !window.confirm(
      'Reanalysis will refresh generated findings. Edited brief fields, edited matching questions, custom questions, and matching checklist progress will be preserved where possible. Continue?',
    )) return
    if (sources.some((source) => source.status === 'ready' && source.content.trim())) {
      setAnalyzing(true)
      await reanalyseSources(nextIndustry)
      return
    }

    setAnalyzing(true)
    setReanalysisError(null)
    try {
      const currentMode = analysis.analysis_mode ?? 'deterministic'
      const override = nextIndustry === 'auto' ? undefined : nextIndustry
      const generated = currentMode === 'ai'
        ? await analyzeSmart(analysis.original_text, override)
        : analyzeDeterministic(analysis.original_text, undefined, override)
      const generatedBrief = generated.brief ? JSON.parse(JSON.stringify(generated.brief)) as Brief : null
      const generatedQuestions = generated.questions.map((question) => ({ ...question }))
      const mergedQuestions = preserveQuestionEdits(analysis.questions, originalQuestions, generatedQuestions)
      const result: AnalyzeResponse = {
        ...generated,
        brief: preserveBriefEdits(analysis.brief, originalBrief, generated.brief),
        questions: mergedQuestions,
      }
      const existingDeliverables = new Map(deliverables.map((item) => [item.label, item]))
      const confirmedLabels = new Set(result.deliverables_checklist)
      const nextDeliverables: DeliverableEntry[] = [
        ...result.deliverables_checklist.map((label) => ({
          label,
          checked: existingDeliverables.get(label)?.checked ?? false,
          source: 'confirmed' as const,
        })),
        ...deliverables.filter((item) => item.source === 'custom' && !confirmedLabels.has(item.label)),
      ]
      const oldQuestions = new Map(
        analysis.questions.map((question) => [question.qkey ?? question.id, question]),
      )
      const nextSelection: Record<string, boolean> = {}
      mergedQuestions.forEach((question) => {
        const old = oldQuestions.get(question.qkey ?? question.id)
        nextSelection[question.id] = old ? selectedQuestionIds[old.id] !== false : true
      })

      const readiness = getReadiness(result)
      const nextVersion = (projectMeta?.version ?? 0) + 1
      const meta = deriveProjectMetadata(result, {
        id: projectMeta?.id,
        overrideName: projectMeta?.name,
        overrideDescription: projectMeta?.description,
        readinessLabel: readiness.label,
        version: nextVersion,
      })
      if (projectMeta) meta.createdAt = projectMeta.createdAt

      setAnalysis(result)
      setOriginalBrief(generatedBrief)
      setOriginalQuestions(generatedQuestions)
      setIndustryOverride(result.detection_method === 'manual' && result.primary_industry ? result.primary_industry : 'auto')
      setDeliverables(nextDeliverables)
      setSelectedQuestionIds(nextSelection)
      setProjectMeta(meta)
      if (projectMeta?.id) {
        updateProject(projectMeta.id, {
          name: meta.name,
          description: meta.description,
          projectType: meta.projectType,
          readinessLabel: meta.readinessLabel,
          analysisVersion: nextVersion,
          originalRequest: result.original_text,
          analysisResult: result,
          deliverables: nextDeliverables,
        })
        setProjects(listProjects(session.user.id, true))
        recordActivity({
          id: `act-${Date.now()}`,
          projectId: projectMeta.id,
          type: 'analysis',
          title: 'Industry intelligence reanalysis',
          description: `Reanalysed the request for ${industryOptions.find((option) => option.id === result.primary_industry)?.name ?? 'the selected industry'}.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          version: nextVersion,
        })
      }
      setReanalysisError(null)
    } catch (err) {
      const message = err instanceof ApiError
        ? err.detail
        : err instanceof Error
          ? err.message
          : 'Industry reanalysis failed.'
      setReanalysisError(message)
    } finally {
      setAnalyzing(false)
    }
  }

  const persistProjectChange = useCallback(
    (project: Project | undefined) => {
      if (!project || project.id === 'sample-demo' || session.isDemo) return
      const saveSignature = getProjectSaveSignature(project)
      if (lastFailedSaveRef.current?.signature === saveSignature) return
      projectsRef.current = listProjects(session.user.id, true)
      setProjects(projectsRef.current)
      lastSavePayloadRef.current = project
      const generation = ++saveGenerationRef.current
      setSaveStatus('saving')
      setLastSaveError(null)
      void saveCloudProject(session.user.id, project)
        .then((savedProject) => {
          if (saveGenerationRef.current !== generation) return
          if (activeProjectIdRef.current && activeProjectIdRef.current !== savedProject.id) return
          replaceProjects(session.user.id, [
            ...projectsRef.current.filter((item) => item.id !== savedProject.id),
            savedProject,
          ])
          projectsRef.current = listProjects(session.user.id, true)
          setProjects(projectsRef.current)
          lastFailedSaveRef.current = null
          setSaveStatus('saved')
        })
        .catch((saveError: unknown) => {
          if (saveGenerationRef.current !== generation) return
          const msg = describePersistenceError(saveError)
          lastFailedSaveRef.current = { signature: saveSignature, message: msg }
          setError(`Project save failed: ${msg}`)
          setLastSaveError(msg)
          setSaveStatus('error')
        })
    },
    [session.isDemo, session.user.id],
  )

  const importLocalReviews = async () => {
    if (!session.authenticated || session.isDemo || legacyReviews.length === 0) return
    setImportingLocalData(true)
    setMigrationNotice(null)
    const imported: Project[] = []
    try {
      for (const review of legacyReviews) {
        const checklist =
          review.customDeliverables ??
          review.analysis.deliverables_checklist.map((label) => ({
            label,
            checked: false,
            source: 'confirmed' as const,
          }))
        const selected = Object.fromEntries(review.analysis.questions.map((question) => [question.id, true]))
        const project = createProjectFromAnalysis({
          ownerId: session.user.id,
          analysis: review.analysis,
          overrideName: review.title,
          readinessLabel: getReadiness(review.analysis).label,
          deliverables: checklist,
          originalBrief: review.analysis.brief,
          selectedQuestionIds: selected,
          inReviewHistory: true,
          legacyId: review.id,
        })
        imported.push(await saveCloudProject(session.user.id, project))
      }
      replaceProjects(session.user.id, [
        ...projectsRef.current.filter((project) => project.id !== 'sample-demo'),
        ...imported,
        ...projectsRef.current.filter((project) => project.id === 'sample-demo'),
      ])
      projectsRef.current = listProjects(session.user.id, true)
      setProjects(projectsRef.current)
      setHistory((current) => [
        ...imported.filter((project) => project.inReviewHistory).map(projectToSavedReview),
        ...current.filter((review) => !imported.some((project) => project.id === review.id)),
      ])
      setLegacyReviews([])
      setMigrationNotice(`Imported ${imported.length} local review${imported.length === 1 ? '' : 's'}. Your browser copy was kept as a backup.`)
      setError(null)
    } catch (importError) {
      if (imported.length > 0) {
        replaceProjects(session.user.id, [
          ...projectsRef.current.filter((project) => project.id !== 'sample-demo'),
          ...imported,
          ...projectsRef.current.filter((project) => project.id === 'sample-demo'),
        ])
        projectsRef.current = listProjects(session.user.id, true)
        setProjects(projectsRef.current)
      }
      setError(`Local import stopped safely: ${describePersistenceError(importError, 'Unable to save the imported review.')}`)
    } finally {
      setImportingLocalData(false)
    }
  }

  const hideReviewFromHistory = async (projectId: string) => {
    if (session.isDemo) {
      setHistory(deleteReview(projectId))
      return
    }
    const project = projectsRef.current.find((item) => item.id === projectId)
    if (!project) return
    try {
      const saved = await saveCloudProject(session.user.id, { ...project, inReviewHistory: false })
      replaceProjects(session.user.id, [
        ...projectsRef.current.filter((item) => item.id !== saved.id),
        saved,
      ])
      projectsRef.current = listProjects(session.user.id, true)
      setProjects(projectsRef.current)
      setHistory((current) => current.filter((item) => item.id !== saved.id))
    } catch (historyError) {
      setError(`Unable to update review history: ${describePersistenceError(historyError, 'Unable to update review history.')}`)
    }
  }

  const clearReviewHistory = async () => {
    if (session.isDemo) {
      clearHistory()
      setHistory([])
      return
    }
    const visibleReviews = projectsRef.current.filter(
      (project) => project.inReviewHistory && project.id !== 'sample-demo',
    )
    try {
      const hidden = await Promise.all(
        visibleReviews.map((project) => saveCloudProject(session.user.id, { ...project, inReviewHistory: false })),
      )
      replaceProjects(session.user.id, [
        ...projectsRef.current.filter((project) => project.id === 'sample-demo'),
        ...projectsRef.current.filter((project) => !visibleReviews.some((review) => review.id === project.id)),
        ...hidden,
      ])
      projectsRef.current = listProjects(session.user.id, true)
      setProjects(projectsRef.current)
      setHistory([])
    } catch (historyError) {
      setError(`Unable to clear review history: ${describePersistenceError(historyError, 'Unable to clear review history.')}`)
    }
  }

  const selectRequirement = useCallback((id: string) => {
    setSelectedReqId(id)
    setSourceOpen(true)
    setIsEditingRequest(false)
    requestAnimationFrame(() => {
      inspectorSourceRef.current?.querySelector(`[data-ref="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }, [])

  const selectContradiction = useCallback((id: string) => {
    const sourceRef = `contra:${id}:a`
    setSelectedReqId(sourceRef)
    setSourceOpen(true)
    setIsEditingRequest(false)
    requestAnimationFrame(() => {
      inspectorSourceRef.current?.querySelector(`[data-ref="${sourceRef}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }, [])

  useEffect(() => {
    if (tab === 'requirements') setSourceOpen(true)
  }, [tab])

  const inspectorSegments = useMemo(() => {
    if (!analysis) return []
    const spans = analysis.items
      .filter((i) => (i.status === 'Confirmed' || i.status === 'Unclear') && i.source_quote)
      .map((i) => ({
        quote: i.source_quote as string,
        refId: i.id,
        start: i.char_start,
        end: i.char_end,
        priority: 1,
      }))
    for (const c of analysis.contradictions) {
      spans.push({ quote: c.quote_a, refId: `contra:${c.id}:a`, start: c.char_start_a, end: c.char_end_a, priority: 2 })
      spans.push({ quote: c.quote_b, refId: `contra:${c.id}:b`, start: c.char_start_b, end: c.char_end_b, priority: 2 })
    }
    return segmentSource(analysis.original_text, spans)
  }, [analysis])

  const selectedQuestions = useMemo(
    () => (analysis?.questions ?? []).filter((q) => selectedQuestionIds[q.id] !== false),
    [analysis, selectedQuestionIds],
  )

  const unresolvedCount = useMemo(
    () => (analysis?.items ?? []).filter((i) => i.status === 'Unclear' || i.status === 'Missing').length,
    [analysis],
  )

  const sidebarItems: SidebarItem[] = [
    { id: 'projects', label: 'My Projects', icon: FolderKanban, count: projects.filter((p) => !p.archivedAt).length || undefined, group: 'Workspace' },
    { id: 'overview', label: 'Overview', icon: LayoutGrid, group: 'Workspace' },
    { id: 'sources', label: 'Source Library', icon: FileStack, count: sources.length || undefined, group: 'Workspace' },
    { id: 'requirements', label: 'Requirement Review', icon: ClipboardCheck, count: unresolvedCount || undefined, group: 'Workspace' },
    { id: 'evidence', label: 'Evidence & Verify', icon: Columns2, group: 'Workspace' },
    { id: 'brief', label: 'Project Brief', icon: FileText, group: 'Workspace' },
    { id: 'deliverables', label: 'Deliverables Checklist', icon: ListChecks, count: deliverables.length || undefined, group: 'Workspace' },
    { id: 'questions', label: 'Clarification Questions', icon: MessageSquareText, count: analysis?.questions.length || undefined, group: 'Client Collaboration' },
    { id: 'client-collaboration', label: 'Client Collaboration', icon: CircleHelp, count: clientPendingCount || undefined, group: 'Client Collaboration' },
    { id: 'decisions', label: 'Decision Log', icon: Gavel, count: decisions.filter((d) => d.approvalStatus === 'pending_approval' || d.approvalStatus === 'proposed').length || undefined, group: 'Client Collaboration' },
    { id: 'readiness', label: 'Project Readiness', icon: ShieldAlert, group: 'Project Intelligence' },
    { id: 'scope-changes', label: 'Scope Changes', icon: GitCompareArrows, group: 'Project Intelligence' },
    { id: 'dependency-map', label: 'Dependency Map', icon: Network, group: 'Project Intelligence' },
    { id: 'industry', label: 'Industry Intelligence', icon: Building2, group: 'Project Intelligence' },
    { id: 'communication', label: 'Client Communication', icon: Mail, group: 'Output & Integrations' },
    { id: 'exports', label: 'Reports & Exports', icon: Download, group: 'Output & Integrations' },
    { id: 'history', label: 'Activity & History', icon: History, group: 'Output & Integrations' },
    { id: 'integrations', label: 'Integrations', icon: Plug, group: 'Output & Integrations' },
  ]


  const refreshCollaborationSummary = useCallback(async () => {
    if (session.isDemo || !projectMeta?.id) {
      setCollabResponses([])
      setCollabBriefs([])
      setCollabApprovals([])
      setClientPendingCount(0)
      return
    }
    try {
      const bundle = await loadProjectCollaborationBundle(projectMeta.id)
      setCollabResponses(bundle.responses)
      setCollabBriefs(bundle.briefs)
      setCollabApprovals(bundle.approvals.map((a) => ({ publishedBriefId: a.publishedBriefId, approvalStatus: a.approvalStatus })))
      const pending =
        bundle.responses.filter((r) => r.status === 'awaiting_review').length +
        bundle.feedback.filter((f) => f.freelancerStatus === 'pending').length +
        bundle.changeRequests.filter((c) => c.status === 'Submitted' || c.status === 'Under review').length
      setClientPendingCount(pending)
    } catch {
      // keep existing state on transient error
    }
  }, [session.isDemo, projectMeta?.id])

  useEffect(() => {
    void refreshCollaborationSummary()
  }, [refreshCollaborationSummary])

  const effectiveAnsweredQuestionIds = useMemo(() => {
    const map: Record<string, boolean> = { ...answeredQuestionIds }
    for (const q of analysis?.questions ?? []) {
      const stableId = questionStableId(q)
      const answered = Boolean(answeredQuestionIds[q.id] || (stableId && answeredQuestionIds[stableId]))
      if (
        answered ||
        clarificationLog.some(
          (l) =>
            questionMatchesId(q, l.questionId) ||
            (Boolean(q.qkey) && l.questionKey === q.qkey) ||
            l.id.startsWith(`${q.id}-`) ||
            l.question === q.question,
        ) ||
        collabResponses.some(
          (r) =>
            r.status === 'accepted' &&
            responseMatchesQuestion(r, q),
        )
      ) {
        map[q.id] = true
        if (stableId) map[stableId] = true
      }
    }
    return map
  }, [answeredQuestionIds, analysis?.questions, clarificationLog, collabResponses])

  // Apply accepted client answers once they arrive or after a page refresh.
  // The helper is idempotent, so resolved questions stay resolved without duplicate decisions.
  useEffect(() => {
    const accepted = collabResponses.filter((r) => r.status === 'accepted')
    if (accepted.length === 0) return
    setAnalysis((prev) => {
      if (!prev) return prev
      let next = prev
      let anyChanged = false
      for (const response of accepted) {
        const question = findQuestionForResponse(next, response)
        const result = applyAcceptedClarification(next, response, question)
        if (result.changed) {
          next = result.analysis
          anyChanged = true
        }
      }
      return anyChanged ? next : prev
    })
  }, [collabResponses, analysis])

  const activeCollabBrief = collabBriefs.find((b) => b.isActive) ?? collabBriefs[0] ?? null
  const clientApproved = Boolean(
    activeCollabBrief &&
      collabApprovals.some(
        (a) => a.publishedBriefId === activeCollabBrief.id && a.approvalStatus === 'approved',
      ),
  )
  const readiness = analysis
    ? getReadiness(analysis, resolvedContradictions, effectiveAnsweredQuestionIds, clientApproved)
    : null

  // Keep the sidebar card and My Projects list in step with the live readiness.
  useEffect(() => {
    if (!readiness) return
    setProjectMeta((prev) =>
      prev && prev.readinessLabel !== readiness.label ? { ...prev, readinessLabel: readiness.label } : prev,
    )
    if (projectMeta?.id) {
      updateProject(projectMeta.id, { readinessLabel: readiness.label })
      setProjects(listProjects(session.user.id, true))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readiness?.label, projectMeta?.id, session.user.id])

  useEffect(() => {
    if (tab !== 'verification') return
    setTab('evidence')
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', 'evidence')
      window.history.replaceState(null, '', url.toString())
    } catch {
      // Ignore history errors in restricted environments.
    }
  }, [tab])

  const selectTab = (next: WorkflowTab) => {
    setTab(next)
    if (next === 'requirements') {
      setSourceOpen(true)
    } else {
      setSourceOpen(false)
    }
    setMobileNavOpen(false)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', next)
      if (projectMeta?.id) {
        url.searchParams.set('project', projectMeta.id)
      }
      window.history.pushState({ tab: next }, '', url.toString())
    }
  }

  useEffect(() => {
    const onPopState = () => {
      const param = new URLSearchParams(window.location.search).get('tab') as WorkflowTab | null
      if (param) setTab(param)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-14 items-center border-b border-white/10', collapsed ? 'justify-center px-2' : 'justify-between px-4')}>
        {!collapsed && <Logo href="/" />}
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden size-7 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white lg:inline-flex"
        >
          {collapsed ? <PanelLeftOpen className="size-4" aria-hidden="true" /> : <PanelLeftClose className="size-4" aria-hidden="true" />}
        </button>
      </div>

      {/* Sidebar Project Identity Card */}
      {projectMeta && (
        <div className={cn('px-3 pt-3 pb-2', collapsed && 'px-2')}>
          {collapsed ? (
            <div
              title={`${projectMeta.name} — ${projectMeta.description}`}
              className="flex h-9 w-full items-center justify-center rounded-md border border-white/10 bg-white/[0.06] text-white/85"
            >
              <FileText className="size-4" aria-hidden="true" />
            </div>
          ) : (
            <div className="rounded-md border border-white/10 bg-white/[0.06] px-3 py-2.5">
              <p className="truncate text-xs font-semibold text-white" title={projectMeta.name}>
                {projectMeta.name}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/65">
                {projectMeta.description}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-medium text-white/55">
                <span
                  aria-hidden="true"
                  className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[9px] font-bold leading-none text-[#0B1F3A]"
                >
                  !
                </span>
                {projectMeta.readinessLabel}
              </p>
            </div>
          )}
        </div>
      )}

      <nav aria-label="Workspace navigation" className={cn('flex-1 space-y-5 overflow-y-auto py-2', collapsed ? 'px-2' : 'px-3')}>
        {(['Workspace', 'Client Collaboration', 'Project Intelligence', 'Output & Integrations'] as const).map((group) => (
          <div key={group} className="space-y-1">
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                {group}
              </p>
            )}
            <ul className="space-y-0.5">
              {sidebarItems
                .filter((item) => item.group === group)
                .map((item) => {
                  const active = tab === item.id
  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => selectTab(item.id)}
                        title={collapsed ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors',
                          collapsed && 'justify-center px-0',
                          active
                            ? 'bg-white/12 font-medium text-white'
                            : 'text-white/70 hover:bg-white/8 hover:text-white',
                        )}
                      >
                        <item.icon className="size-4 shrink-0" aria-hidden="true" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {!collapsed && item.count !== undefined && (
                          <span className="ml-auto font-mono text-[11px] tabular-nums text-white/55">
                            {item.count}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn('border-t border-white/10 p-3', collapsed && 'px-2')}>
        <button
          type="button"
          onClick={() => {
            setProjectName('')
            setDraftText('')
            setError(null)
            selectTab('new-analysis')
          }}
          title={collapsed ? 'New Analysis' : undefined}
          className={cn(
            'flex h-9 w-full items-center justify-center gap-2 rounded-md border border-white/15 bg-white/[0.08] text-xs font-medium text-white transition-colors hover:bg-white/[0.14]',
            collapsed && 'px-0',
          )}
        >
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span>New Analysis</span>}
        </button>
      </div>

      {/* Bottom Profile Button & Compact Account Menu */}
      <div className={cn('relative border-t border-white/10 p-2.5', collapsed && 'px-2')}>
        {profileMenuOpen && !collapsed && (
          <div className="mb-2 rounded-md border border-white/15 bg-[#08172B] p-1.5 text-xs shadow-lg">
            <div className="border-b border-white/10 px-2.5 py-1.5">
              <p className="truncate font-medium text-white">{session.user.name}</p>
              <p className="truncate text-[10px] text-white/60">{session.user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false)
                selectTab('profile')
              }}
              className="mt-1 flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-white/80 hover:bg-white/10 hover:text-white"
            >
              <User className="size-3.5" aria-hidden="true" />
              My Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false)
                selectTab('preferences')
              }}
              className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-white/80 hover:bg-white/10 hover:text-white"
            >
              <Sliders className="size-3.5" aria-hidden="true" />
              Preferences
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false)
                selectTab('account')
              }}
              className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-white/80 hover:bg-white/10 hover:text-white"
            >
              <Settings className="size-3.5" aria-hidden="true" />
              Account &amp; Security
            </button>
            <button
              type="button"
              onClick={async () => {
                setProfileMenuOpen(false)
                try {
                  if (session.isDemo) signOutDemo()
                  else await signOut()
                  router.replace('/login')
                } catch (signOutError) {
                  setError(signOutError instanceof Error ? signOutError.message : 'Unable to sign out.')
                }
              }}
              className="mt-1 flex w-full items-center gap-2 rounded border-t border-white/10 px-2.5 pt-2 pb-1 text-left text-[#FF879D] hover:bg-white/10"
            >
              Sign Out
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setProfileMenuOpen((o) => !o)}
          title={collapsed ? `${session.user.name} (Profile)` : undefined}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/10',
            collapsed && 'justify-center px-0',
          )}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-[11px] font-semibold text-white">
            {session.user.name
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-white">{session.user.name}</span>
                <span className="block truncate text-[10px] text-white/60">Demo Freelancer</span>
              </span>
              <ChevronUp className={cn('size-3.5 text-white/60 transition-transform', profileMenuOpen && 'rotate-180')} aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  )

 const renderProjectLibrary = () => (
  <MyProjects
    projects={projects}
    activeProjectId={projectMeta?.id ?? null}
    onOpenProject={(id) => {
      const p = projects.find((x) => x.id === id)
      if (!p) return

      setPrivateSession(false)
      setAnalysis(p.analysisResult)
      setOriginalBrief(
        p.originalBrief ??
        (p.analysisResult.brief
          ? JSON.parse(JSON.stringify(p.analysisResult.brief))
          : null)
      )
      setOriginalQuestions(
        (p.analysisResult.questions ?? []).map((question) => ({
          ...question,
        }))
      )
      setIndustryOverride(
        p.analysisResult.detection_method === 'manual' &&
        p.analysisResult.primary_industry
          ? p.analysisResult.primary_industry
          : 'auto',
      )
      setDeliverables(p.deliverables)
      {
        const localWorkspace = p.sources?.length || p.decisions?.length
          ? { sources: p.sources ?? [], decisions: p.decisions ?? [] }
          : loadLocalWorkspaceData(p.id)
        setSources(localWorkspace.sources)
        setDecisions(localWorkspace.decisions)
        setReanalysisNeeded(false)
      }
      setSelectedQuestionIds(
        p.selectedQuestionIds &&
        Object.keys(p.selectedQuestionIds).length > 0
          ? p.selectedQuestionIds
          : Object.fromEntries(
              (p.analysisResult.questions ?? []).map(
                (question) => [question.id, true]
              )
            ),
      )
      setClarificationLog(p.clarificationLog)
      setResolvedContradictions({})
      setAnsweredQuestionIds({})
      setDraftText(p.originalRequest)
      setReviewId(p.id)

      setProjectMeta({
        id: p.id,
        name: p.name,
        description: p.description,
        summary: p.analysisResult.brief?.summary || '',
        projectType: p.projectType,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        version: p.analysisVersion,
        method: p.analysisResult.analysis_mode ?? 'deterministic',
        readinessLabel: p.readinessLabel,
      })

      selectTab('overview')
    }}
    onNewAnalysis={() => {
      setProjectName('')
      setDraftText('')
      setIndustryOverride('auto')
      setError(null)
      setReanalysisError(null)
      selectTab('new-analysis')
    }}
    onRenameProject={(id, name) => {
      const updated = updateProject(id, { name })

      if (updated) {
        setProjects((current) =>
          current.map((project) =>
            project.id === id ? updated : project
          )
        )
        persistProjectChange(updated)
      }

      if (projectMeta?.id === id) {
        setProjectMeta((prev) =>
          prev ? { ...prev, name } : prev
        )
      }
    }}
    onArchiveProject={(id) => {
      const updated = updateProject(id, {
        archivedAt: new Date().toISOString(),
      })

      if (updated) {
        setProjects((current) =>
          current.map((project) =>
            project.id === id ? updated : project
          )
        )
        persistProjectChange(updated)
      }
    }}
    onRestoreProject={(id) => {
      const updated = updateProject(id, {
        archivedAt: null,
      })

      if (updated) {
        setProjects((current) =>
          current.map((project) =>
            project.id === id ? updated : project
          )
        )
        persistProjectChange(updated)
      }
    }}
    onDeleteProject={(id) => {
      deleteProject(id)

      setProjects((current) =>
        current.filter((project) => project.id !== id)
      )
      setHistory((current) =>
        current.filter((review) => review.id !== id)
      )

      if (projectMeta?.id === id) {
        setProjectMeta(null)
        setAnalysis(null)
        setDraftText('')
        selectTab('projects')
      }

      if (!session.isDemo && id !== 'sample-demo') {
        void deleteCloudProject(session.user.id, id).catch(
          (deleteError: unknown) => {
            setError(
              deleteError instanceof Error
                ? `Project delete failed: ${deleteError.message}`
                : 'Project delete failed.'
            )
          }
        )
      }
    }}
  />
)

  if (!ready) return <div className="flex min-h-svh items-center justify-center bg-background"><Loader2 className="size-6 animate-spin text-[#3B5BDB]" aria-hidden="true" /></div>

  return (
    <div className={cn('flex min-h-svh bg-background text-foreground', darkMode ? 'dark' : 'light')}>
      {/* Persistent Left Sidebar (Desktop) */}
      <aside
        className={cn(
          'sticky top-0 hidden h-svh shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:block',
          sidebarCollapsed ? 'w-16' : 'w-[240px]',
        )}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="absolute inset-0 bg-[#0B1F3A]/50"
          />
          <div className="relative h-full w-64 bg-[#0B1F3A] text-white shadow-xl">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main Content + Header */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cn('sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1 md:px-6 dark:bg-card', ['overview', 'requirements', 'evidence', 'deliverables', 'brief', 'questions', 'client-collaboration', 'sources', 'decisions', 'dependency-map', 'industry', 'integrations'].includes(tab) ? 'bg-[#EAF2FF]' : 'bg-card')}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="inline-flex size-8 items-center justify-center rounded-lg border border-border text-foreground hover:bg-accent lg:hidden"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              {tab === 'overview' ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span>Projects</span><span aria-hidden="true">›</span><span className="max-w-[240px] truncate text-foreground">{projectMeta?.name || 'BriefReady'}</span>
                </p>
              ) : !(tab === 'readiness' || tab === 'scope-changes' || tab === 'communication' || tab === 'exports' || tab === 'history' || tab === 'requirements' || tab === 'evidence' || tab === 'deliverables' || tab === 'brief' || tab === 'questions' || tab === 'client-collaboration' || tab === 'sources' || tab === 'decisions' || tab === 'dependency-map' || tab === 'industry' || tab === 'integrations') ? (
                <>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="max-w-[200px] truncate sm:max-w-xs">{projectMeta?.name || 'BriefReady'}</span>
                    <span aria-hidden="true">/</span>
                    <span className="text-foreground">{TAB_META[tab].title}</span>
                  </p>
                  <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">{TAB_META[tab].title}</h1>
                </>
              ) : null}
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 lg:flex-nowrap">
            <div role="group" aria-label="Color theme" className="inline-flex h-9 items-center gap-0.5 rounded-lg border border-[#D6E4F5] bg-white p-0.5 shadow-[0_1px_3px_rgba(15,23,42,0.035)] dark:border-white/10 dark:bg-background">
              <button type="button" onClick={() => darkMode && toggleTheme()} aria-pressed={!darkMode} aria-label="Light mode" title="Light mode" className={cn('inline-flex size-7 items-center justify-center rounded-md transition-colors', !darkMode ? 'bg-[#EAF2FF] text-[#174B88] dark:bg-white/10 dark:text-blue-200' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5')}>
                <Sun className="size-3.5" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => !darkMode && toggleTheme()} aria-pressed={darkMode} aria-label="Dark mode" title="Dark mode" className={cn('inline-flex size-7 items-center justify-center rounded-md transition-colors', darkMode ? 'bg-[#0D1F36] text-white dark:bg-blue-500/20 dark:text-blue-100' : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5')}>
                <Moon className="size-3.5" aria-hidden="true" />
              </button>
            </div>
            {analysis && ((tab === 'requirements' || tab === 'evidence' || tab === 'deliverables' || tab === 'brief') || (!session.isDemo && projectMeta?.id && projectMeta.id !== 'sample-demo' && saveStatus !== 'idle')) && (
              <span
                role="status"
                className={cn(
                  'inline-flex h-9 shrink-0 items-center border px-2 text-[11px] font-medium',
                  tab === 'requirements' ? 'gap-1.5 rounded-md px-2.5 font-semibold' : 'rounded-md',
                  saveStatus === 'error'
                    ? tab === 'requirements' ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'border-destructive/40 bg-destructive/10 text-destructive'
                    : saveStatus === 'saving'
                      ? 'border-border bg-muted text-muted-foreground'
                      : saveStatus === 'unsaved'
                        ? tab === 'requirements' ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : tab === 'requirements' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                )}
                title={lastSaveError ?? undefined}
              >
                {tab === 'requirements' && <CheckCircle2 className="size-3.5" aria-hidden="true" />}
                {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'unsaved' ? 'Unsaved' : saveStatus === 'error' ? 'Save failed' : 'Saved'}
              </span>
            )}
            {analysis && tab !== 'overview' && tab !== 'requirements' && tab !== 'evidence' && tab !== 'deliverables' && tab !== 'brief' && tab !== 'questions' && tab !== 'client-collaboration' && tab !== 'sources' && tab !== 'decisions' && tab !== 'dependency-map' && tab !== 'industry' && tab !== 'integrations' && (
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1E40AF]"
              >
                Share with Client
              </button>
            )}
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D6E4F5] bg-white px-2.5 text-xs font-medium text-foreground shadow-[0_1px_3px_rgba(15,23,42,0.035)] hover:bg-[#F7FAFF] dark:border-white/10 dark:bg-card dark:hover:bg-accent"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to site
            </Link>
            <label className="sr-only" htmlFor="analysis-mode">
              Analysis mode
            </label>
            <select
              id="analysis-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as AnalysisMode)}
              className="h-9 rounded-md border border-[#D6E4F5] bg-white px-2.5 text-xs font-medium text-foreground shadow-[0_1px_3px_rgba(15,23,42,0.035)] focus:border-[#3B5BDB] focus:outline-none dark:border-white/10 dark:bg-input"
            >
              <option value="deterministic">Offline Analysis (Deterministic)</option>
              <option value="ai">Smart Analysis (AI-Assisted, Gemini)</option>
            </select>

            {(INSPECTOR_ALLOWED_TABS.has(tab) || tab === 'evidence') && (
              <button
                type="button"
                onClick={() => tab === 'evidence' ? setEvidenceSourceOpen((o) => !o) : setSourceOpen((o) => !o)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D6E4F5] bg-white px-2.5 text-xs font-medium text-foreground shadow-[0_1px_3px_rgba(15,23,42,0.035)] hover:bg-[#F7FAFF] dark:border-white/10 dark:bg-card dark:hover:bg-accent"
              >
                {(tab === 'evidence' ? evidenceSourceOpen : sourceOpen) ? <PanelLeftClose className="size-3.5 rotate-180" aria-hidden="true" /> : <PanelLeftOpen className="size-3.5 rotate-180" aria-hidden="true" />}
                <span>{(tab === 'evidence' ? evidenceSourceOpen : sourceOpen) ? 'Hide inspector' : 'Show inspector'}</span>
              </button>
            )}
          </div>
        </header>

        {error && (
          <div role="alert" className="border-b border-[#B4233A]/30 bg-[#B4233A]/10 px-4 py-2.5 text-xs text-[#B4233A] md:px-6">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                {error}
              </span>
              <button
                type="button"
                onClick={() => loadSample(mode)}
                className="rounded border border-[#B4233A]/40 px-2.5 py-1 text-[11px] font-medium hover:bg-[#B4233A]/10"
              >
                Load sample
              </button>
            </div>
          </div>
        )}

        <div className={cn(
          'flex flex-1 flex-col gap-5 px-4 pb-4 pt-2 md:px-6 md:pb-6 md:pt-2',
            tab === 'requirements'
            ? sourceOpen
              ? 'gap-3 bg-[#EAF2FF] dark:bg-background lg:grid lg:grid-cols-[minmax(0,1.62fr)_minmax(320px,1fr)] lg:items-start'
              : 'gap-3 bg-[#EAF2FF] dark:bg-background lg:grid lg:grid-cols-1 lg:items-start'
            : ['overview', 'evidence', 'deliverables', 'brief', 'questions', 'client-collaboration', 'sources', 'decisions', 'dependency-map', 'industry', 'integrations'].includes(tab)
              ? 'bg-[#EAF2FF] dark:bg-background lg:flex-row lg:items-start lg:gap-5'
              : 'lg:flex-row lg:items-start lg:gap-5',
        )}>
          {tab === 'requirements' && (
            <section aria-labelledby="requirement-review-banner-title" className="relative isolate col-span-full overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#051A3B_0%,#0A2D5D_43%,#14539A_75%,#0649F5_125%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
              <svg aria-hidden="true" viewBox="0 0 900 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-90">
                <path d="M345 202C518 184 618 148 715 96c72-39 121-86 185-102v210H345Z" fill="#0A3B78" fillOpacity=".42" />
                <path d="M424 205c141-27 227-74 310-127 68-43 108-75 166-89" fill="none" stroke="#2B75CE" strokeOpacity=".42" strokeWidth="2" />
                <path d="M526 204c114-35 186-80 262-134 46-33 82-60 121-74" fill="none" stroke="#4D91E4" strokeOpacity=".26" strokeWidth="1.2" />
                <path d="M640 204c82-38 142-85 208-137 27-21 45-36 61-48" fill="none" stroke="#75A9E9" strokeOpacity=".2" strokeWidth="1" />
              </svg>
              <div className="relative flex min-h-[76px] flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-blue-100/85 sm:text-[12px]">
                    <span>Projects</span><ChevronUp className="size-3 rotate-90" aria-hidden="true" />
                    <span className="max-w-[240px] truncate underline decoration-white/35 underline-offset-2">{projectMeta?.name || analysis?.brief?.title || 'Current project'}</span><ChevronUp className="size-3 rotate-90" aria-hidden="true" />
                    <span className="text-white">Requirement review</span>
                  </nav>
                  <h1 id="requirement-review-banner-title" className="text-[28px] font-bold leading-none tracking-[-0.035em] sm:text-[30px]">Requirement review</h1>
                  <p className="mt-2 max-w-3xl text-[13px] leading-snug text-blue-50/90 sm:text-[14px]">Inspect every extracted requirement, supporting evidence, contradictions, and missing information.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-blue-300/20 bg-[#0649F5] px-4 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(3,17,50,0.24)] transition hover:bg-[#1558FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Share2 className="size-4" aria-hidden="true" /> Share with Client
                </button>
              </div>
            </section>
          )}
          {tab === 'requirements' && (session.isDemo || !isSupabaseConfigured()) && (
            <div className="col-span-full rounded-lg border border-[#DCE5F2] bg-white/75 px-3.5 py-2 text-[11px] font-medium text-[#607791] dark:border-white/10 dark:bg-white/[0.025] dark:text-slate-400">
              Local Demo Mode — Changes are saved on this device only and will not sync across devices.
            </div>
          )}
          {/* Centre Region — Main Workspace */}
          <main className={cn('flex min-w-0 flex-1 flex-col', tab === 'requirements' ? 'gap-3' : 'gap-5')}>
            {tab !== 'requirements' && tab !== 'evidence' && tab !== 'deliverables' && tab !== 'brief' && tab !== 'questions' && tab !== 'client-collaboration' && tab !== 'sources' && tab !== 'decisions' && tab !== 'dependency-map' && tab !== 'industry' && tab !== 'integrations' && (session.isDemo || !isSupabaseConfigured()) && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                Local Demo Mode — Your changes are saved on this device only and will not sync across devices.
              </div>
            )}
            {loading ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-card py-20 text-center">
                <Loader2 className="size-6 animate-spin text-[#3B5BDB]" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">Loading requirement review...</p>
              </div>
            ) : tab === 'projects' ? (
              renderProjectLibrary()
            ) : !analysis ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">No analysis loaded</p>
                <p className="text-xs text-muted-foreground">Paste a client request and click &ldquo;Review this request&rdquo;.</p>
              </div>
            ) : (
              <>
                {!(tab === 'overview' || tab === 'new-analysis' || tab === 'readiness' || tab === 'scope-changes' || tab === 'communication' || tab === 'exports' || tab === 'history' || tab === 'requirements' || tab === 'evidence' || tab === 'deliverables' || tab === 'brief' || tab === 'questions' || tab === 'client-collaboration' || tab === 'sources' || tab === 'decisions' || tab === 'dependency-map' || tab === 'industry' || tab === 'integrations') && (
                  <div className="border-b border-border pb-3">
                    <h2 className="text-[22px] font-semibold tracking-tight text-foreground">{TAB_META[tab].title}</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">{TAB_META[tab].subtitle}</p>
                  </div>
                )}

                {tab === 'profile' && (
                  <ProfileView
                    session={session}
                    projects={projects}
                    onSaveProfile={async (patch) => {
                      if (session.isDemo) {
                        setSession(updateDemoProfile(patch))
                        return
                      }
                      await saveUserProfile(session.user.id, patch)
                      await auth.refreshSession()
                    }}
                  />
                )}

                {tab === 'preferences' && (
                  <PreferencesView
                    preferences={session.preferences}
                    onSavePreferences={async (patch) => {
                      if (session.isDemo) {
                        setSession(updateDemoPreferences(patch))
                      } else {
                        const next = { ...session.preferences, ...patch }
                        await saveUserPreferences(session.user.id, next)
                        await auth.refreshSession()
                      }
                      if (patch.defaultAnalysisEngine) setMode(patch.defaultAnalysisEngine)
                    }}
                  />
                )}

                {tab === 'account' && (
                  <AccountSettingsView
                    session={session}
                    onResetDemoData={() => {
                      resetDemoProjects()
                      clearHistory()
                      setProjects([])
                      setHistory([])
                      void loadSample('deterministic', session.user.id, true)
                      selectTab('projects')
                    }}
                    onSignOut={async () => {
                      try {
                        if (session.isDemo) signOutDemo()
                        else await signOut()
                        router.replace('/login')
                      } catch (signOutError) {
                        setError(signOutError instanceof Error ? signOutError.message : 'Unable to sign out.')
                      }
                    }}
                  />
                )}

                {tab === 'new-analysis' && (
                  <NewAnalysisView
                    projectName={projectName}
                    onProjectNameChange={setProjectName}
                    draftText={draftText}
                    onDraftTextChange={setDraftText}
                    mode={mode}
                    onModeChange={setMode}
                    industryOverride={industryOverride}
                    onIndustryOverrideChange={setIndustryOverride}
                    industryOptions={industryOptions}
                    examples={examples}
                    analyzing={analyzing}
                    error={error}
                    onLoadSample={() => {
                      const sample = getDeterministicSample()
                      setDraftText(sample.original_text)
                    }}
                    onSubmit={handleAnalyze}
                    sources={newSources}
                    onAddFiles={(files) => void addNewAnalysisFiles(files)}
                    onAddTextSource={addNewAnalysisText}
                    onRemoveSource={removeNewAnalysisSource}
                    onRetrySource={(id) => void retryNewAnalysisSource(id)}
                    onFallbackToOffline={handleUseOfflineAnalysis}
                  />
                )}

                {tab === 'sources' && (
                  <div className="flex min-w-0 flex-col gap-3">
                    <SourceLibrary
                      sources={sources}
                      analysis={analysis}
                      reanalysisNeeded={reanalysisNeeded}
                      reanalyzing={reanalyzingSources || analyzing}
                      onAddFiles={(files) => void addActiveSourceRecords(files)}
                      onAddText={addActiveTextSource}
                      onRename={renameSource}
                      onRemove={removeSource}
                      onReanalyze={() => { setAnalyzing(true); void reanalyseSources() }}
                      onSelectRequirement={(id) => { selectRequirement(id); selectTab('requirements') }}
                    />
                  </div>
                )}

                {tab === 'decisions' && (
                  <div className="flex min-w-0 flex-col gap-3">
                    <DecisionLog
                      decisions={decisions}
                      analysis={analysis}
                      author={session.user.name}
                      onSave={saveDecisionFromForm}
                      onSelectRequirement={(id) => { selectRequirement(id); selectTab('requirements') }}
                    />
                  </div>
                )}

                {tab === 'dependency-map' && (
                  <div className="flex min-w-0 flex-col gap-3">
                    <DependencyMap
                      analysis={analysis}
                      deliverables={deliverables}
                      resolvedContradictions={resolvedContradictions}
                      onSelectRequirement={(id) => { selectRequirement(id); selectTab('requirements') }}
                      onNavigate={(next) => selectTab(next as WorkflowTab)}
                    />
                  </div>
                )}

                {tab === 'industry' && (
                  <div className="flex min-w-0 flex-col gap-3">
                    <IndustryIntelligenceView
                      analysis={analysis}
                      industryOptions={industryOptions}
                      selectedIndustry={industryOverride}
                      onIndustryReanalysis={(next) => { void handleIndustryReanalysis(next) }}
                      reanalyzing={reanalyzingSources || analyzing}
                      reanalysisError={reanalysisError}
                    />
                  </div>
                )}

                {tab === 'integrations' && projectMeta && (
                  <div className="flex min-w-0 flex-col gap-3">
                    <IntegrationsPage
                      projectId={projectMeta.id}
                      analysis={analysis}
                      projectName={projectMeta.name}
                      freelancerName={session.user.name}
                      deliverables={deliverables}
                      selectedQuestions={selectedQuestions}
                      decisions={decisions}
                    />
                  </div>
                )}

                {tab === 'overview' && projectMeta && (
                  <Overview
                    analysis={analysis}
                    projectMeta={projectMeta}
                    industryOptions={industryOptions}
                    readiness={readiness}
                    resolvedContradictions={resolvedContradictions}
                    reanalyzing={analyzing}
                    reanalysisError={reanalysisError}
                    onReanalyzeIndustry={handleIndustryReanalysis}
                    onUpdateMeta={(name, description) => {
                      setProjectMeta((prev) => (prev ? { ...prev, name, description } : prev))
                      setAnalysis((prev) =>
                        prev && prev.brief ? { ...prev, brief: { ...prev.brief, title: name } } : prev,
                      )
                    }}
                    deliverables={deliverables}
                    activityEvents={versionEvents}
                    onShare={() => setShareModalOpen(true)}
                    onSelectRequirement={(id) => {
                      selectRequirement(id)
                      selectTab('requirements')
                    }}
                    onSelectContradiction={(id) => {
                      setSelectedReqId(id)
                      selectTab('requirements')
                    }}
                    onNavigate={selectTab}
                  />
                )}

                {tab === 'requirements' && (
                  <div className="flex min-w-0 flex-col gap-3">
                    <RequirementReview
                      items={analysis.items}
                      contradictions={analysis.contradictions}
                      selectedId={selectedReqId}
                      resolved={resolvedContradictions}
                      onSelect={selectRequirement}
                      onSelectContradiction={selectContradiction}
                      onToggleResolved={(id) => {
                        const contradiction = analysis.contradictions.find((c) => c.id === id)
                        const nextResolved = !resolvedContradictions[id]
                        setResolvedContradictions((prev) => ({ ...prev, [id]: nextResolved }))
                        if (contradiction) {
                          recordDecision(decisionFromContradiction(contradiction, session.user.name, nextResolved))
                        }
                      }}
                      sources={sources}
                    />
                  </div>
                )}

                {(tab === 'evidence' || tab === 'verification') && (
                  <EvidenceVerification
                    analysis={analysis}
                    resolvedContradictions={resolvedContradictions}
                    projectName={projectMeta?.name || analysis.brief?.title || 'Current project'}
                    sourceOpen={evidenceSourceOpen}
                    onShare={() => setShareModalOpen(true)}
                    sources={sources}
                  />
                )}

                {tab === 'questions' && (
                  <Questions
                    projectName={projectMeta?.name || analysis.brief?.title || 'Current project'}
                    onShare={() => setShareModalOpen(true)}
                    questions={analysis.questions}
                    selectedIds={selectedQuestionIds}
                    onToggleSelect={(id) =>
                      setSelectedQuestionIds((prev) => ({ ...prev, [id]: prev[id] === false }))
                    }
                    onUpdateQuestion={(id, text) => {
                      setAnalysis((prev) =>
                        prev
                          ? {
                              ...prev,
                              questions: prev.questions.map((q) => (q.id === id ? { ...q, question: text } : q)),
                            }
                          : prev,
                      )
                    }}
                    onAddQuestion={(text) => {
                      const newQ: ClarificationQuestion = {
                        id: `custom-${Date.now()}`,
                        question: text,
                        scope_impact: 2,
                        dependency_impact: 2,
                        rework_risk: 2,
                        priority_score: 6,
                        priority_label: 'Medium',
                        linked_item_id: null,
                      }
                      setAnalysis((prev) =>
                        prev ? { ...prev, questions: [...prev.questions, newQ] } : prev,
                      )
                      setSelectedQuestionIds((prev) => ({ ...prev, [newQ.id]: true }))
                    }}
                    clarificationLog={clarificationLog}
                    onRecordClarification={(entry, questionId) => {
                      const matchedQuestion = analysis?.questions.find((q) => q.id === questionId || questionMatchesId(q, entry.questionId))
                      const stableQuestionId = entry.questionId || questionStableId(matchedQuestion) || questionId
                      setClarificationLog((prev) => {
                        const filtered = prev.filter((item) => item.question !== entry.question)
                        return [entry, ...filtered]
                      })
                      setAnsweredQuestionIds((prev) => ({
                        ...prev,
                        [questionId]: true,
                        ...(stableQuestionId ? { [stableQuestionId]: true } : {}),
                      }))
                      const linkedRequirementId = matchedQuestion?.linked_item_id ?? null
                      recordDecision(decisionFromClarification({
                        question: entry.question,
                        reply: entry.clientReply,
                        previousStatus: entry.previousStatus,
                        requirementId: linkedRequirementId,
                        author: 'Client',
                        clientConfirmed: true,
                        sourceRefs: decisionSourceRefsFromAnalysis(analysis, linkedRequirementId ?? questionId),
                      }))
                    }}
                    clientResponses={collabResponses}
                    publishedBriefs={collabBriefs}
                    focusedQuestionId={focusedQuestionId}
                    onReviewInCollaboration={(responseId) => {
                      setFocusedResponseId(responseId)
                      selectTab('client-collaboration')
                    }}
                  />
                )}

                {tab === 'brief' && (
                  <StructuredBrief
                    brief={analysis.brief}
                    originalBrief={originalBrief}
                    items={analysis.items}
                    projectName={projectMeta?.name || analysis.brief?.title || 'Current project'}
                    onShare={() => setShareModalOpen(true)}
                    onChangeBrief={(nextBrief) =>
                      setAnalysis((prev) => (prev ? { ...prev, brief: nextBrief } : prev))
                    }
                  />
                )}

                {tab === 'deliverables' && (
                  <Deliverables
                    deliverables={deliverables}
                    onChange={setDeliverables}
                    projectName={projectMeta?.name || analysis.brief?.title || 'Current project'}
                    onShare={() => setShareModalOpen(true)}
                    analysis={analysis}
                    decisions={decisions}
                  />
                )}

                {tab === 'readiness' && readiness && analysis && (
                  <ProjectReadiness
                    readiness={readiness}
                    unresolvedContradictions={analysis.contradictions.filter((c) => !resolvedContradictions[c.id] && !c.resolution)}
                    unansweredHighQuestions={analysis.questions.filter(
                      (q) =>
                        q.priority_label === 'High' &&
                        !effectiveAnsweredQuestionIds[q.id] &&
                        !(q.qkey && effectiveAnsweredQuestionIds[`q:${q.qkey}`]),
                    )}
                    clearedCount={
                      analysis.contradictions.filter((c) => Boolean(resolvedContradictions[c.id]) || Boolean(c.resolution)).length +
                      analysis.questions.filter((q) => q.priority_label === 'High' && Boolean(effectiveAnsweredQuestionIds[q.id])).length
                    }
                    documentation={readiness.documentation}
                    development={readiness.development}
                    clientApproval={readiness.clientApproval}
                    missingDecisionCount={readiness.blockers.filter((b) => b.includes('missing decision')).length > 0 ? 1 : 0}
                    onNavigate={selectTab}
                  />
                )}

                {tab === 'client-collaboration' && (
                  <ClientCollaboration
                    projectId={projectMeta?.id ?? null}
                    projectName={projectMeta?.name ?? 'Active Project'}
                    onShare={() => setShareModalOpen(true)}
                    isDemo={Boolean(session.isDemo)}
                    focusedResponseId={focusedResponseId}
                    onNavigateToQuestions={(questionId) => {
                      setFocusedQuestionId(questionId ?? null)
                      selectTab('questions')
                    }}
                    onPendingCountChange={setClientPendingCount}
                    onClientDecision={(payload) => {
                      const matchedQuestion = payload.kind === 'clarification'
                        ? analysis?.questions.find(
                            (q) =>
                              questionMatchesId(q, payload.questionId ?? payload.requirementId) ||
                              q.question === payload.title,
                          )
                        : undefined
                      const linkedRequirementId =
                        payload.kind === 'clarification'
                          ? matchedQuestion?.linked_item_id ?? null
                          : payload.requirementId ?? null
                      const decisionOrigin = payload.kind === 'clarification' ? 'clarification' : 'feedback'
                      const duplicateDecision = decisions.some(
                        (d) =>
                          d.origin === decisionOrigin &&
                          d.currentValue === payload.currentValue &&
                          d.title === payload.title,
                      )
                      if (duplicateDecision) return
                      recordDecision({
                        title: payload.title,
                        description: `Client ${payload.kind === 'clarification' ? 'clarification response' : 'requirement feedback'} accepted by the freelancer.`,
                        previousValue: payload.previousValue,
                        currentValue: payload.currentValue,
                        requirementIds: linkedRequirementId ? [linkedRequirementId] : [],
                        sourceRefs:
                          payload.kind === 'clarification' && matchedQuestion
                            ? decisionSourceRefsFromAnalysis(analysis, matchedQuestion.linked_item_id ?? matchedQuestion.id)
                            : [],
                        author: payload.author,
                        authorRole: 'client',
                        approvalStatus: 'client_confirmed',
                        origin: payload.kind === 'clarification' ? 'clarification' : 'feedback',
                        note: 'Created from an accepted client response in Client Collaboration.',
                      })
                    }}
                    onAnalyzeScopeChange={(requestText) => {
                      const key = `briefready:scope-changes:${projectMeta?.id ?? 'demo'}`
                      try {
                        window.localStorage.setItem(
                          key,
                          JSON.stringify({ updateText: requestText, updateMode: 'incremental', result: null }),
                        )
                      } catch {
                        // ignore
                      }
                      setTab('scope-changes')
                    }}
                  />
                )}
                {tab === 'scope-changes' && (
                  <ScopeChanges
                    baseline={analysis}
                    projectId={projectMeta?.id ?? null}
                    projectName={projectMeta?.name ?? 'Active Project'}
                    baselineVersion={`v${projectMeta?.version ?? 1}`}
                    lastSavedAt={projectMeta?.updatedAt ?? 'Unsaved session'}
                    ownerId={session.user.id}
                    isDemo={session.isDemo}
                    onAcceptScopeChange={(item: ScopeComparisonItem, version: string) => {
                      recordDecision(decisionFromScopeItem({
                        requirementName: item.requirementName,
                        classification: item.classification,
                        originalValue: item.originalValue,
                        updatedValue: item.updatedValue,
                        author: session.user.name,
                        baselineVersion: version,
                      }))
                      setScopeSummary(`Accepted scope change: ${item.requirementName} (${item.classification}). Previous value: ${item.originalValue}. Current value: ${item.updatedValue}.`)
                    }}
                    onDecisionChange={(items) => {
                      const changed = items.filter((i) => i.classification !== 'Unchanged' && i.decision !== 'Pending review')
                      setScopeSummary(changed.length > 0
                        ? `Scope decisions recorded (${changed.length}): ${changed.slice(0, 5).map((i) => `${i.requirementName} — ${i.decision} (${i.classification})`).join('; ')}.`
                        : null)
                    }}
                  />
                )}

                {tab === 'communication' && projectMeta && (
                  <CommunicationStudio
                    analysis={analysis}
                    projectMeta={projectMeta}
                    session={session}
                    selectedQuestions={selectedQuestions}
                    onOpenQuestions={() => selectTab('questions')}
                  />
                )}

                {tab === 'exports' && projectMeta && (
                  <ExportCentre
                    analysis={analysis}
                    projectMeta={projectMeta}
                    session={session}
                    deliverables={deliverables}
                    selectedQuestions={selectedQuestions}
                    clarificationLog={clarificationLog}
                    decisions={decisions}
                  />
                )}

                {tab === 'history' && (
                  <>
                  {projectMeta && (
                    <ProjectHistory
                      projectMeta={projectMeta}
                      events={versionEvents}
                      legacyHistory={[]}
                    />
                  )}
                  <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-foreground">Review History</h2>
                        <p className="text-xs text-muted-foreground">
                          {session.isDemo
                            ? 'Saved locally in this browser.'
                            : 'Saved to your account and available across devices.'}
                          {' '}Smart Analysis sends request text to Gemini for extraction.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {!session.isDemo && legacyReviews.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void importLocalReviews()}
                            disabled={importingLocalData}
                            className="rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
                          >
                            {importingLocalData ? 'Importing…' : `Import ${legacyReviews.length} local review${legacyReviews.length === 1 ? '' : 's'}`}
                          </button>
                        )}
                        <label className="inline-flex items-center gap-1.5 text-xs text-foreground">
                          <input
                            type="checkbox"
                            checked={privateSession}
                            onChange={(e) => setPrivateSession(e.target.checked)}
                            className="accent-[#0B1F3A]"
                          />
                          Session-only (don&apos;t save)
                        </label>
                        {history.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void clearReviewHistory()}
                            className="text-xs text-[#B4233A] hover:underline"
                          >
                            Clear all
                          </button>
                        )}
                      </div>
                    </div>
                    {migrationNotice && (
                      <p role="status" className="mt-3 rounded border border-[#1F8A4C]/30 bg-[#1F8A4C]/10 p-2 text-xs text-[#1F8A4C]">
                        {migrationNotice}
                      </p>
                    )}
                    {history.length === 0 ? (
                      <p className="mt-4 text-xs text-muted-foreground">No saved reviews yet.</p>
                    ) : (
                      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                        {history.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-md border border-border bg-input px-3 py-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                const project = projects.find((candidate) => candidate.id === item.id)
                                if (project) {
                                  setPrivateSession(false)
                                  setAnalysis(project.analysisResult)
                                  setOriginalBrief(project.originalBrief ?? (project.analysisResult.brief ? JSON.parse(JSON.stringify(project.analysisResult.brief)) : null))
                                  setOriginalQuestions(project.analysisResult.questions.map((question) => ({ ...question })))
                                  setSelectedQuestionIds(
                                    Object.keys(project.selectedQuestionIds).length > 0
                                      ? project.selectedQuestionIds
                                      : Object.fromEntries(project.analysisResult.questions.map((question) => [question.id, true])),
                                  )
                                  setDeliverables(project.deliverables)
                                  {
                                    const localWorkspace = project.sources?.length || project.decisions?.length
                                      ? { sources: project.sources ?? [], decisions: project.decisions ?? [] }
                                      : loadLocalWorkspaceData(project.id)
                                    setSources(localWorkspace.sources)
                                    setDecisions(localWorkspace.decisions)
                                    setReanalysisNeeded(false)
                                  }
                                  setClarificationLog(project.clarificationLog)
                                  setDraftText(project.originalRequest)
                                  setReviewId(project.id)
                                  setProjectMeta({
                                    id: project.id,
                                    name: project.name,
                                    description: project.description,
                                    summary: project.analysisResult.brief?.summary || '',
                                    projectType: project.projectType,
                                    createdAt: project.createdAt,
                                    updatedAt: project.updatedAt,
                                    version: project.analysisVersion,
                                    method: project.analysisResult.analysis_mode ?? 'deterministic',
                                    readinessLabel: project.readinessLabel,
                                  })
                                  selectTab('overview')
                                } else {
                                  applyResult(item.analysis, false)
                                  setReviewId(item.id)
                                  if (Array.isArray(item.customDeliverables)) setDeliverables(item.customDeliverables)
                                  selectTab('overview')
                                }
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="truncate font-medium text-foreground">{item.title}</p>
                              <p className="text-[10px] text-muted-foreground">Saved {item.savedAt}</p>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${item.title}`}
                              onClick={() => void hideReviewFromHistory(item.id)}
                              className="text-muted-foreground hover:text-[#B4233A]"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  </>
                )}
              </>
            )}
          </main>

          {/* Right Region — Contextual Inspector */}
          {INSPECTOR_ALLOWED_TABS.has(tab) && sourceOpen && (
            <aside aria-label="Contextual inspector" className={cn(
              'flex w-full shrink-0 flex-col',
              tab === 'requirements' ? 'min-w-0 gap-3 lg:sticky lg:top-[4.25rem] lg:w-full' : 'gap-4 lg:sticky lg:top-[4.25rem] lg:w-[360px]',
            )}>
              {analysis && !isEditingRequest ? (
                <div className={cn(
                  tab === 'requirements'
                    ? 'flex min-w-0 flex-col gap-2.5 rounded-[14px] border border-[#DCE5F2] bg-card p-4 shadow-[0_3px_12px_rgba(13,31,54,0.055)] dark:border-white/10'
                    : 'flex flex-col gap-3 rounded-lg border border-border bg-card p-4',
                )}>
                  <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
                    {tab === 'requirements' ? (
                      <span className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.015em] text-[#0D1F36] dark:text-white"><FileText className="size-4 text-[#476A93] dark:text-blue-200" aria-hidden="true" />Original client request</span>
                    ) : <span className="text-xs font-semibold text-foreground">Original client request</span>}
                    <button
                      type="button"
                      onClick={() => setIsEditingRequest(true)}
                      className={cn(
                        tab === 'requirements'
                          ? 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCE5F0] bg-white px-2.5 text-[11px] font-semibold text-[#254362] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:bg-[#F6F9FC] dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10'
                          : 'inline-flex h-7 items-center gap-1 rounded border border-border bg-secondary px-2 text-[11px] font-medium text-foreground hover:bg-accent',
                      )}
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                      Edit request
                    </button>
                  </div>

                  {/* Compact status legend */}
                  <div className={cn(
                    tab === 'requirements'
                      ? 'flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-medium text-[#62758C] dark:text-slate-400'
                      : 'flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground',
                  )}>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-3.5 rounded-[2px] bg-[#A7E8AC]" aria-hidden="true" />
                      Confirmed
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-3.5 rounded-[2px] bg-[#F5DE80]" aria-hidden="true" />
                      Unclear
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-3.5 rounded-[2px] bg-[#FCA5A5]" aria-hidden="true" />
                      Missing
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-3.5 rounded-[2px] bg-[#D8B4FE]" aria-hidden="true" />
                      Contradiction
                    </span>
                  </div>

                  {/* Read-only highlighted source document */}
                  <div
                    ref={inspectorSourceRef}
                    className={cn(
                      tab === 'requirements'
                        ? 'requirement-review-scrollbar max-h-[44svh] min-h-[250px] overflow-y-auto rounded-lg border border-border bg-input p-3.5 text-[14px] leading-[1.65] text-foreground'
                        : 'max-h-[46svh] overflow-y-auto rounded-md border border-border bg-input p-4 text-[13px] leading-8 text-foreground',
                    )}
                  >
                    <p className="whitespace-pre-wrap">
                      {inspectorSegments.map((seg, idx) => {
                        if (!seg.refId) return <span key={idx}>{seg.text}</span>
                        const isContra = seg.refId.startsWith('contra:')
                        const item = !isContra ? analysis.items.find((i) => i.id === seg.refId) : null
                        const isSelected = seg.refId === selectedReqId
                        const highlightClass = isContra
                          ? 'marker-contradiction'
                          : item?.status === 'Confirmed'
                            ? 'marker-confirmed'
                            : 'marker-unclear'
                        return (
                          <button
                            key={`${seg.refId}-${idx}`}
                            type="button"
                            data-ref={seg.refId}
                            onClick={() => {
                              if (isContra) {
                                if (tab === 'requirements') setSelectedReqId(seg.refId!)
                                return
                              }
                              setSelectedReqId(seg.refId!)
                              if (tab !== 'requirements' && tab !== 'evidence') {
                                setTab('requirements')
                              }
                            }}
                            className={cn(
                              'inline text-left',
                              highlightClass,
                              isSelected && 'marker-selected',
                            )}
                          >
                            {seg.text}
                          </button>
                        )
                      })}
                    </p>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    handleAnalyze(e)
                    setIsEditingRequest(false)
                  }}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="request-input" className="text-xs font-semibold text-foreground">
                      Original client request
                    </label>
                    <span className="font-mono text-[11px] text-muted-foreground">{draftText.length} / 4000</span>
                  </div>
                  <textarea
                    id="request-input"
                    rows={8}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Paste the client email or chat message here..."
                    className="w-full rounded-md border border-border bg-input p-3 text-[13px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          loadSample(mode)
                          setIsEditingRequest(false)
                        }}
                        disabled={loading || analyzing}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-accent"
                      >
                        <RotateCcw className="size-3" aria-hidden="true" />
                        Sample
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftText('')}
                        className="inline-flex h-8 items-center rounded-md border border-border bg-card px-2.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        Clear
                      </button>
            {analysis && (
                        <button
                          type="button"
                          onClick={() => setIsEditingRequest(false)}
                          className="inline-flex h-8 items-center rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={analyzing || !draftText.trim() || draftText.length > 4000}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
                    >
                      {analyzing && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                      {analyzing ? 'Analyzing...' : 'Review this request'}
                    </button>
                  </div>

                  {examples.length > 0 && (
                    <div className="border-t border-border pt-2.5">
                      <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">Example requests:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {examples.map((ex, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setDraftText(ex.text)}
                            className="rounded border border-border bg-input px-2 py-1 text-[11px] text-foreground hover:border-[#1D4ED8] hover:bg-accent"
                          >
                            {ex.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              )}

              {analysis && tab === 'requirements' && (
                <section aria-labelledby="context-summary-heading" className="order-3 rounded-[14px] border border-[#DCE5F2] bg-white p-4 shadow-[0_3px_12px_rgba(13,31,54,0.05)] dark:border-white/10 dark:bg-card">
                  <h2 id="context-summary-heading" className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em] text-[#0D1F36] dark:text-white"><Columns2 className="size-4 text-[#456A95] dark:text-blue-200" aria-hidden="true" />Context summary</h2>
                  <dl className="mt-2.5 divide-y divide-[#E8EDF4] dark:divide-white/10">
                    <div className="flex items-center justify-between gap-3 py-2 first:pt-1.5">
                      <dt className="flex items-center gap-2.5 text-[12px] font-medium text-[#344B66] dark:text-slate-200"><span className="flex size-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><CheckCircle2 className="size-3.5" aria-hidden="true" /></span>Confirmed</dt>
                      <dd className="font-mono text-[14px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{analysis.items.filter((item) => item.status === 'Confirmed').length}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="flex items-center gap-2.5 text-[12px] font-medium text-[#344B66] dark:text-slate-200"><span className="flex size-6 items-center justify-center rounded-md bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300"><CircleHelp className="size-3.5" aria-hidden="true" /></span>Unclear / Missing</dt>
                      <dd className="font-mono text-[14px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">{unresolvedCount}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2 last:pb-0">
                      <dt className="flex items-center gap-2.5 text-[12px] font-medium text-[#344B66] dark:text-slate-200"><span className="flex size-6 items-center justify-center rounded-md bg-purple-50 text-purple-700 dark:bg-purple-400/10 dark:text-purple-300"><Zap className="size-3.5" aria-hidden="true" /></span>Contradictions</dt>
                      <dd className="font-mono text-[14px] font-semibold tabular-nums text-purple-700 dark:text-purple-300">{analysis.contradictions.length}</dd>
                    </div>
                  </dl>
                </section>
              )}

              {analysis && selectedReqId && (() => {
                const sel = analysis.items.find((i) => i.id === selectedReqId)
                if (!sel) return null
                return (
                  <div className={cn('rounded-lg border border-border bg-card p-4 text-xs', tab === 'requirements' && 'order-2 rounded-[14px] border-[#DCE5F2] bg-white text-[#172B46] shadow-[0_3px_12px_rgba(13,31,54,0.05)] dark:border-white/10 dark:bg-card dark:text-foreground')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">{sel.id} · {sel.category}</span>
                      <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1D4ED8]">{sel.status}</span>
                    </div>
                    <p className="mt-2 text-sm font-medium text-foreground">{sel.text}</p>
                    {sel.source_quote && (
                      <p className="mt-2 rounded border border-border bg-input p-2 italic text-muted-foreground">
                        &ldquo;{sel.source_quote}&rdquo;
                      </p>
                    )}
                    {(sel.source_refs ?? []).length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Supporting evidence</p>
                        {(sel.source_refs ?? []).map((ref, refIdx) => (
                          <div key={`${ref.source_id}-${refIdx}`} className="rounded border border-border bg-input p-2">
                            <p className="text-[10px] font-semibold text-[#315C91] dark:text-blue-200">
                              {shortSourceTitle(ref.source_name, ref.source_type)}{ref.locator ? ` · ${ref.locator}` : ''}
                            </p>
                            {ref.quote && <p className="mt-0.5 whitespace-pre-wrap break-words text-[10px] italic text-muted-foreground">&ldquo;{ref.quote}&rdquo;</p>}
                          </div>
                        ))}
                      </div>
                    )}
                    {sel.reason && <p className="mt-2 text-muted-foreground">{sel.reason}</p>}
                    <button
                      type="button"
                      onClick={() => {
                        setAssistPrompt('Why was this requirement classified this way?')
                        setAssistOpen(true)
                      }}
                      className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                    >
                      Ask BriefAssist to explain
                    </button>
                  </div>
                )
              })()}

            {analysis && tab !== 'requirements' && (
              <div className="rounded-lg border border-border bg-card p-4 text-xs">
                <p className="font-semibold text-foreground">Context summary</p>
                <dl className="mt-2 space-y-1.5 text-muted-foreground">
                  <div className="flex justify-between">
                    <dt>Confirmed</dt>
                    <dd className="font-mono font-medium text-[#1F8A4C]">
                      {analysis.items.filter((item) => item.status === 'Confirmed').length}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Unclear / Missing</dt>
                    <dd className="font-mono font-medium text-[#A15C00]">{unresolvedCount}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Contradictions</dt>
                    <dd className="font-mono font-medium text-[#7A2CC0]">{analysis.contradictions.length}</dd>
                  </div>
                </dl>
              </div>
            )}
            </aside>
          )}
        </div>
      </div>

      <BriefAssist
        context={{
          tab,
          projectTitle: analysis?.brief?.title || 'BriefReady Workspace',
          mode,
          selectedItem: analysis?.items.find((i) => i.id === selectedReqId) ?? null,
          statusCounts: analysis?.status_counts ?? {},
          totalItems: analysis?.items.length ?? 0,
          evidenceCoveragePct: analysis?.evidence_coverage_pct ?? 0,
          contradictions: analysis?.contradictions ?? [],
          questionCount: analysis?.questions.length ?? 0,
          highPriorityCount: (analysis?.questions ?? []).filter((q) => q.priority_label === 'High').length,
          deliverablesCompleted: deliverables.filter((d) => d.checked).length,
deliverablesTotal: deliverables.length,
deliverableEntries: deliverables,
clarificationLog: clarificationLog,
analysis: analysis,
resolvedContradictionIds: resolvedContradictions,
          readinessLabel: readiness?.label ?? 'Pending analysis',
          readinessDetail: readiness?.detail ?? 'Run an analysis to assess project readiness.',
          sources: sources.map((source) => ({ id: source.id, name: source.name, type: source.type, content: source.content })),
          decisions,
          scopeSummary,
        }}
        open={assistOpen}
        onOpenChange={setAssistOpen}
        pendingPrompt={assistPrompt}
        onConsumePendingPrompt={() => setAssistPrompt(null)}
        onNavigate={(targetTab) => selectTab(targetTab as WorkflowTab)}
        onSelectEvidence={(id) => {
          selectRequirement(id)
          selectTab('requirements')
        }}
      />
      {analysis && (
        <ShareWithClientModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          projectId={projectMeta?.id ?? null}
          ownerId={session.user.id}
          projectName={projectMeta?.name ?? 'Active Project'}
          projectDescription={projectMeta?.description ?? ''}
          versionNumber={projectMeta?.version ?? 1}
          analysis={analysis}
          deliverables={deliverables.map((d, idx) => ({ id: String(idx), title: String((d as any).text ?? (d as any).label ?? (d as any).title ?? '') }))}
          isDemo={Boolean(session.isDemo)}
        />
      )}
    </div>
  )
}
