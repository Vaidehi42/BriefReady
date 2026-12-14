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
  Download,
  FileText,
  FolderKanban,
  GitCompareArrows,
  History,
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
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { useAuth } from '@/components/auth/auth-provider'
import {
  ApiError,
  analyzeSmart,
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
import { Contradictions } from './contradictions'
import { Deliverables } from './deliverables'
import { EvidenceExplorer } from './evidence-explorer'
import { ExportCentre } from './export-centre'
import { MyProjects } from './my-projects'
import { NewAnalysisView } from './new-analysis-view'
import { Overview } from './overview'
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
import { VerificationGate } from './verification-gate'

export type WorkflowTab =
  | 'projects'
  | 'new-analysis'
  | 'overview'
  | 'requirements'
  | 'evidence'
  | 'verification'
  | 'questions'
  | 'brief'
  | 'deliverables'
  | 'readiness'
  | 'scope-changes'
  | 'client-collaboration'
  | 'communication'
  | 'exports'
  | 'history'
  | 'profile'
  | 'preferences'
  | 'account'

export type ViewId = WorkflowTab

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
  requirements: {
    title: 'Requirement review',
    subtitle: 'Inspect every extracted requirement, supporting quotation, and detected contradiction.',
  },
  evidence: {
    title: 'Inspect supporting evidence',
    subtitle: 'Click any requirement or highlighted phrase to trace claims back to the original request.',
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
  readiness: {
    title: 'Project readiness',
    subtitle: 'Transparent assessment of blockers, contradictions, and missing decisions.',
  },
  'scope-changes': {
    title: 'Review changes to the agreed scope',
    subtitle: 'Compare your reviewed baseline brief against a subsequent client request.',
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
  group: 'Workspace' | 'Project Intelligence' | 'Output'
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
) {
  const unresolvedContradictions = analysis.contradictions.filter((c) => !resolvedContradictions[c.id])
  const unansweredHigh = analysis.questions.filter(
    (q) => q.priority_label === 'High' && !answeredQuestionIds[q.id],
  )
  const industryBlockers = unansweredHigh.filter((q) => q.qkey?.startsWith('industry:')).length
  const missingCount = analysis.items.filter((i) => i.status === 'Missing').length

  // Both blockers clear: the required output can be produced.
  if (unresolvedContradictions.length === 0 && unansweredHigh.length === 0) {
    return {
      label: 'Required output ready',
      tone: 'border-confirmed/30 bg-confirmed/8 text-confirmed',
      detail: `All contradictions are resolved and all high-priority questions are answered. Use Reports & Exports to produce the required output.${missingCount > 0 ? ` ${missingCount} missing decision(s) still show as "To be confirmed" in the brief.` : ''}`,
    }
  }
  return {
    label: 'Clarification required',
    tone: 'border-missing/30 bg-missing/8 text-missing',
    detail: `${unresolvedContradictions.length} unresolved contradiction(s) and ${unansweredHigh.length} unanswered high-priority question(s)${industryBlockers > 0 ? `, including ${industryBlockers} industry-specific blocker(s)` : ''} must be cleared before the required output is produced.`,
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
        }
        setResolvedContradictions(parsed.resolvedContradictions ?? {})
        setAnsweredQuestionIds(parsed.answeredQuestionIds ?? {})
        if (Array.isArray(parsed.clarificationLog)) {
          setClarificationLog(parsed.clarificationLog)
        }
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

  useEffect(() => {
    if (!projectMeta?.id || projectMeta.id === 'sample-demo' || session.isDemo) return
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
        JSON.stringify({ resolvedContradictions, answeredQuestionIds, clarificationLog }),
      )
    } catch {
      // ignore storage quota errors
    }
  }, [uiStateKey, resolvedContradictions, answeredQuestionIds, clarificationLog])
  const [history, setHistory] = useState<SavedReview[]>([])
  const [versionEvents, setVersionEvents] = useState<ProjectActivityEvent[]>([])
  const [reviewId, setReviewId] = useState<string>(() => `rev-${Date.now()}`)

  const [loading, setLoading] = useState(false)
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
    ) => {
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
      const initialDeliverables: DeliverableEntry[] = data.deliverables_checklist.map((label) => ({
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
  setDemoMode(
    new URLSearchParams(window.location.search).get('demo') === '1'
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
    setLoading(true)

    void (async () => {
      try {
        if (activeSession.isDemo) {
          setHistory(loadHistory())
          setLegacyReviews([])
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

          const VALID_TABS: WorkflowTab[] = [
            'projects', 'new-analysis', 'overview', 'requirements', 'evidence',
            'verification', 'questions', 'client-collaboration', 'brief',
            'deliverables', 'readiness', 'scope-changes', 'communication',
            'exports', 'history', 'profile', 'account',
          ]
          const isValidTab = (t: string | null): t is WorkflowTab =>
            Boolean(t && (VALID_TABS as string[]).includes(t))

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
            setTab(isValidTab(requestedTab) ? requestedTab : 'overview')
            setLoading(false)
            return
          }

          await loadSample('deterministic', activeSession.user.id, activeSession.isDemo)
          if (isValidTab(requestedTab)) {
            setTab(requestedTab)
          }
          return
        }
        await loadSample('deterministic', activeSession.user.id, activeSession.isDemo)
        const demoParams = new URLSearchParams(window.location.search)
        const demoTab = demoParams.get('tab')
        const demoProject = demoParams.get('project')
        const VALID_DEMO_TABS: WorkflowTab[] = [
          'projects', 'new-analysis', 'overview', 'requirements', 'evidence',
          'verification', 'questions', 'client-collaboration', 'brief',
          'deliverables', 'readiness', 'scope-changes', 'communication',
          'exports', 'history', 'profile', 'preferences', 'account',
        ]
        if (demoTab && (VALID_DEMO_TABS as string[]).includes(demoTab)) {
          setTab(demoTab as WorkflowTab)
        } else if (demoProject) {
          setTab('overview')
        }
      } catch (initError) {
        initializedSessionRef.current = null
        setError(initError instanceof Error ? initError.message : 'Unable to load your BriefReady workspace.')
        setLoading(false)
      }
    })()
  }, [auth.loading, auth.session, demoMode, loadSample, router])

  useEffect(() => {
    if (!analysis || privateSession || reviewId === 'sample-demo' || !session.isDemo) return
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
    if (tab !== 'history' || !projectMeta) return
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
        if (active) setError(versionError instanceof Error ? `Unable to load project versions: ${versionError.message}` : 'Unable to load project versions.')
      })
    return () => {
      active = false
    }
  }, [tab, projectMeta?.id, session.isDemo])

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
      inReviewHistory: existing?.inReviewHistory ?? true,
      legacyId: existing?.legacyId ?? null,
    }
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
          setError(null)
          setSaveStatus('saved')
        })
        .catch((saveError: unknown) => {
          if (saveGenerationRef.current !== generation) return
          const msg = saveError instanceof Error ? saveError.message : 'Project save failed.'
          setError(`Project save failed: ${msg}`)
          setLastSaveError(msg)
          setSaveStatus('error')
        })
    }, 400)
    return () => window.clearTimeout(saveTimer)
  }, [
    analysis,
    clarificationLog,
    deliverables,
    originalBrief,
    projectMeta,
    selectedQuestionIds,
    privateSession,
    session,
  ])

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = draftText.trim()
    if (!trimmed) {
      setError('Paste a client project request first.')
      return
    }
    setAnalyzing(true)
    setError(null)
    try {
      let result: AnalyzeResponse
      if (mode === 'deterministic') {
        result = analyzeDeterministic(trimmed, undefined, industryOverride === 'auto' ? undefined : industryOverride)
      } else {
        // Server pipeline: Gemini proposes, the Evidence Gate verifies (server/analysis.ts).
        result = await analyzeSmart(trimmed, industryOverride === 'auto' ? undefined : industryOverride)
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
      )
      setSourceOpen(false)
      setTab('overview')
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

  const handleIndustryReanalysis = async (nextIndustry: IndustryId | 'auto') => {
    if (!analysis || !window.confirm(
      'Reanalysis will refresh generated findings. Edited brief fields, edited matching questions, custom questions, and matching checklist progress will be preserved where possible. Continue?',
    )) return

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
          setSaveStatus('saved')
        })
        .catch((saveError: unknown) => {
          if (saveGenerationRef.current !== generation) return
          const msg = saveError instanceof Error ? saveError.message : 'Project save failed.'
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
      setError(importError instanceof Error ? `Local import stopped safely: ${importError.message}` : 'Local import stopped safely.')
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
      setError(historyError instanceof Error ? `Unable to update review history: ${historyError.message}` : 'Unable to update review history.')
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
      setError(historyError instanceof Error ? `Unable to clear review history: ${historyError.message}` : 'Unable to clear review history.')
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
    { id: 'requirements', label: 'Requirement Review', icon: ClipboardCheck, count: unresolvedCount || undefined, group: 'Workspace' },
    { id: 'evidence', label: 'Evidence Explorer', icon: Columns2, group: 'Workspace' },
    { id: 'verification', label: 'Verification Gate', icon: ShieldCheck, group: 'Workspace' },
    { id: 'brief', label: 'Project Brief', icon: FileText, group: 'Workspace' },
    { id: 'deliverables', label: 'Deliverables Checklist', icon: ListChecks, count: deliverables.length || undefined, group: 'Workspace' },
    { id: 'readiness', label: 'Project Readiness', icon: ShieldAlert, group: 'Project Intelligence' },
    { id: 'scope-changes', label: 'Scope Changes', icon: GitCompareArrows, group: 'Project Intelligence' },
    { id: 'communication', label: 'Client Communication', icon: Mail, group: 'Output' },
    { id: 'exports', label: 'Reports & Exports', icon: Download, group: 'Output' },
    { id: 'history', label: 'Activity & History', icon: History, group: 'Output' },
  ]

  useEffect(() => {
    if (tab === 'questions' || tab === 'client-collaboration') {
      setCollabExpanded(true)
    }
  }, [tab])

  const refreshCollaborationSummary = useCallback(async () => {
    if (session.isDemo || !projectMeta?.id) {
      setCollabResponses([])
      setCollabBriefs([])
      setClientPendingCount(0)
      return
    }
    try {
      const bundle = await loadProjectCollaborationBundle(projectMeta.id)
      setCollabResponses(bundle.responses)
      setCollabBriefs(bundle.briefs)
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
      if (
        clarificationLog.some((l) => l.id.startsWith(`${q.id}-`) || l.question === q.question) ||
        collabResponses.some((r) => r.questionId === q.id && r.status === 'accepted')
      ) {
        map[q.id] = true
      }
    }
    return map
  }, [answeredQuestionIds, analysis?.questions, clarificationLog, collabResponses])

  const readiness = analysis ? getReadiness(analysis, resolvedContradictions, effectiveAnsweredQuestionIds) : null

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
      if (projectMeta?.id && !session.isDemo) {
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
              <p className="mt-1.5 text-[10px] font-medium text-white/55">{projectMeta.readinessLabel}</p>
            </div>
          )}
        </div>
      )}

      <nav aria-label="Workspace navigation" className={cn('flex-1 space-y-5 overflow-y-auto py-2', collapsed ? 'px-2' : 'px-3')}>
        {(['Workspace', 'Project Intelligence', 'Output'] as const).map((group) => (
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
            {group === 'Workspace' && (
              <div className="mt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (collapsed) {
                      selectTab('questions')
                    } else {
                      setCollabExpanded((e) => !e)
                    }
                  }}
                  title={collapsed ? 'Clarifications & Collaboration' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors',
                    collapsed && 'justify-center px-0',
                    tab === 'questions' || tab === 'client-collaboration'
                      ? 'bg-white/12 font-medium text-white'
                      : 'text-white/75 hover:bg-white/8 hover:text-white',
                  )}
                >
                  <MessageSquareText className="size-4 shrink-0" aria-hidden="true" />
                  {!collapsed && (
                    <>
                      <span className="truncate">Clarifications &amp; Collab</span>
                      {!collabExpanded && clientPendingCount > 0 && (
                        <span className="ml-auto rounded-full bg-[#1D4ED8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {clientPendingCount}
                        </span>
                      )}
                      <ChevronDown
                        className={cn(
                          'size-3.5 shrink-0 text-white/55 transition-transform',
                          (!collabExpanded && clientPendingCount > 0) ? 'ml-1' : 'ml-auto',
                          !collabExpanded && '-rotate-90',
                        )}
                        aria-hidden="true"
                      />
                    </>
                  )}
                </button>

                {collabExpanded && !collapsed && (
                  <ul className="mt-1 space-y-0.5 border-l border-white/15 pl-3 ml-3">
                    <li>
                      <button
                        type="button"
                        onClick={() => selectTab('questions')}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12px] transition-colors',
                          tab === 'questions'
                            ? 'bg-white/15 font-medium text-white'
                            : 'text-white/70 hover:bg-white/8 hover:text-white',
                        )}
                      >
                        <span className="truncate">Clarification Questions</span>
                        {(analysis?.questions.length ?? 0) > 0 && (
                          <span className="ml-auto font-mono text-[11px] tabular-nums text-white/55">
                            {analysis?.questions.length}
                          </span>
                        )}
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => selectTab('client-collaboration')}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12px] transition-colors',
                          tab === 'client-collaboration'
                            ? 'bg-white/15 font-medium text-white'
                            : 'text-white/70 hover:bg-white/8 hover:text-white',
                        )}
                      >
                        <span className="truncate">Client Collaboration</span>
                        {clientPendingCount > 0 && (
                          <span className="ml-auto rounded-full bg-[#1D4ED8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                            {clientPendingCount}
                          </span>
                        )}
                      </button>
                    </li>
                  </ul>
                )}
              </div>
            )}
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
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 md:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="inline-flex size-8 items-center justify-center rounded-md border border-border text-foreground lg:hidden"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="truncate max-w-[200px] sm:max-w-xs">{projectMeta?.name || 'BriefReady'}</span>
                <span aria-hidden="true">/</span>
                <span className="text-foreground">{TAB_META[tab].title}</span>
              </p>
              <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">{TAB_META[tab].title}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 lg:flex-nowrap">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex size-8 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent"
            >
              {darkMode ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
            </button>
            {!session.isDemo && projectMeta?.id && projectMeta.id !== 'sample-demo' && saveStatus !== 'idle' && (
              <span
                className={`inline-flex h-8 shrink-0 items-center rounded-md border px-2 text-[11px] font-medium ${
                  saveStatus === 'error'
                    ? 'border-destructive/40 bg-destructive/10 text-destructive'
                    : saveStatus === 'saving'
                      ? 'border-border bg-muted text-muted-foreground'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}
                title={lastSaveError ?? undefined}
              >
                {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Save failed'}
              </span>
            )}
            {analysis && (
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-semibold text-white transition hover:bg-[#1E40AF]"
              >
                Share with Client
              </button>
            )}
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-accent"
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
              className="h-8 rounded-md border border-border bg-input px-2.5 text-xs font-medium text-foreground focus:border-[#3B5BDB] focus:outline-none"
            >
              <option value="deterministic">Offline Analysis (Deterministic)</option>
              <option value="ai">Smart Analysis (AI-Assisted, Gemini)</option>
            </select>

            {INSPECTOR_ALLOWED_TABS.has(tab) && (
              <button
                type="button"
                onClick={() => setSourceOpen((o) => !o)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-accent"
              >
                {sourceOpen ? <PanelLeftClose className="size-3.5 rotate-180" aria-hidden="true" /> : <PanelLeftOpen className="size-3.5 rotate-180" aria-hidden="true" />}
                <span>{sourceOpen ? 'Hide inspector' : 'Show inspector'}</span>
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

        <div className="flex flex-1 flex-col gap-5 p-4 md:p-6 lg:flex-row lg:items-start">
          {/* Centre Region — Main Workspace */}
          <main className="flex min-w-0 flex-1 flex-col gap-5">
            {(session.isDemo || !isSupabaseConfigured()) && (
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
                {tab !== 'overview' && tab !== 'new-analysis' && (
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
                  />
                )}

                {tab === 'overview' && projectMeta && (
                  <Overview
                    analysis={analysis}
                    projectMeta={projectMeta}
                    industryOptions={industryOptions}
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
                    clarificationLog={clarificationLog}
                    onNavigate={selectTab}
                  />
                )}

                {tab === 'requirements' && (
                  <div className="flex flex-col gap-6">
                    <RequirementReview
                      items={analysis.items}
                      contradictions={analysis.contradictions}
                      selectedId={selectedReqId}
                      onSelect={selectRequirement}
                      onSelectContradiction={selectRequirement}
                    />
                    {analysis.contradictions.length > 0 && (
                      <section className="flex flex-col gap-3">
                        <h2 className="text-base font-semibold text-foreground">Detected contradictions</h2>
                        <Contradictions
                          contradictions={analysis.contradictions}
                          resolved={resolvedContradictions}
                          onToggleResolved={(id) =>
                            setResolvedContradictions((prev) => ({ ...prev, [id]: !prev[id] }))
                          }
                        />
                      </section>
                    )}
                  </div>
                )}

                {tab === 'evidence' && (
                  <EvidenceExplorer
                    originalText={analysis.original_text}
                    items={analysis.items}
                    contradictions={analysis.contradictions}
                  />
                )}

                {tab === 'verification' && <VerificationGate analysis={analysis} />}

                {tab === 'questions' && (
                  <Questions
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
                      setClarificationLog((prev) => {
                        const filtered = prev.filter((item) => item.question !== entry.question)
                        return [entry, ...filtered]
                      })
                      setAnsweredQuestionIds((prev) => ({ ...prev, [questionId]: true }))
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
                    onChangeBrief={(nextBrief) =>
                      setAnalysis((prev) => (prev ? { ...prev, brief: nextBrief } : prev))
                    }
                  />
                )}

                {tab === 'deliverables' && (
                  <Deliverables deliverables={deliverables} onChange={setDeliverables} />
                )}

                {tab === 'readiness' && readiness && (
                  <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
                    <h2 className="text-base font-semibold text-foreground">Project Readiness</h2>
                    <div className={cn('mt-3 flex items-start gap-2.5 rounded-lg border px-4 py-3 text-xs', readiness.tone)}>
                      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <div>
                        <span className="font-semibold">{readiness.label}:</span> {readiness.detail}
                      </div>
                    </div>
                  </section>
                )}

                {tab === 'client-collaboration' && (
                  <ClientCollaboration
                    projectId={projectMeta?.id ?? null}
                    projectName={projectMeta?.name ?? 'Active Project'}
                    isDemo={Boolean(session.isDemo)}
                    focusedResponseId={focusedResponseId}
                    onNavigateToQuestions={(questionId) => {
                      setFocusedQuestionId(questionId ?? null)
                      selectTab('questions')
                    }}
                    onPendingCountChange={setClientPendingCount}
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
                                  if (item.customDeliverables) setDeliverables(item.customDeliverables)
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
            <aside aria-label="Contextual inspector" className="flex w-full shrink-0 flex-col gap-4 lg:sticky lg:top-[4.25rem] lg:w-[360px]">
              {analysis && !isEditingRequest ? (
                <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
                    <span className="text-xs font-semibold text-foreground">Original client request</span>
                    <button
                      type="button"
                      onClick={() => setIsEditingRequest(true)}
                      className="inline-flex h-7 items-center gap-1 rounded border border-border bg-secondary px-2 text-[11px] font-medium text-foreground hover:bg-accent"
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                      Edit request
                    </button>
                  </div>

                  {/* Compact status legend */}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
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
                    className="max-h-[46svh] overflow-y-auto rounded-md border border-border bg-input p-4 text-[13px] leading-8 text-foreground"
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
                              if (!isContra) {
                                setSelectedReqId(seg.refId!)
                                if (tab !== 'requirements' && tab !== 'evidence') {
                                  setTab('requirements')
                                }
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
                      {!session.isDemo && projectMeta?.id && projectMeta.id !== 'sample-demo' && saveStatus !== 'idle' && (
              <span
                className={`inline-flex h-8 shrink-0 items-center rounded-md border px-2 text-[11px] font-medium ${
                  saveStatus === 'error'
                    ? 'border-destructive/40 bg-destructive/10 text-destructive'
                    : saveStatus === 'saving'
                      ? 'border-border bg-muted text-muted-foreground'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}
                title={lastSaveError ?? undefined}
              >
                {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Save failed'}
              </span>
            )}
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

              {analysis && selectedReqId && (() => {
                const sel = analysis.items.find((i) => i.id === selectedReqId)
                if (!sel) return null
                return (
                  <div className="rounded-lg border border-border bg-card p-4 text-xs">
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

              {!session.isDemo && projectMeta?.id && projectMeta.id !== 'sample-demo' && saveStatus !== 'idle' && (
              <span
                className={`inline-flex h-8 shrink-0 items-center rounded-md border px-2 text-[11px] font-medium ${
                  saveStatus === 'error'
                    ? 'border-destructive/40 bg-destructive/10 text-destructive'
                    : saveStatus === 'saving'
                      ? 'border-border bg-muted text-muted-foreground'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}
                title={lastSaveError ?? undefined}
              >
                {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Save failed'}
              </span>
            )}
            {analysis && (
                <div className="rounded-lg border border-border bg-card p-4 text-xs">
                  <p className="font-semibold text-foreground">Context summary</p>
                  <dl className="mt-2 space-y-1.5 text-muted-foreground">
                    <div className="flex justify-between">
                      <dt>Confirmed</dt>
                      <dd className="font-mono font-medium text-[#1F8A4C]">
                        {analysis.items.filter((i) => i.status === 'Confirmed').length}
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
