'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  ClipboardCheck,
  FileText,
  GitCompareArrows,
  History,
  Inbox,
  LayoutDashboard,
  Loader2,
  MessageSquareMore,
  RefreshCw,
  UsersRound,
} from 'lucide-react'
import {
  loadProjectCollaborationBundle,
  updateClarificationResponseStatus,
  updateRequirementFeedbackStatus,
  type BriefApproval,
  type ClientChangeRequest,
  type ClientClarificationResponse,
  type ClientInvitation,
  type ClientRequirementFeedback,
  type CollaborationActivity,
  type PublishedBrief,
} from '@/lib/supabase/client-portal-repository'
import { cn } from '@/lib/utils'
import { WorkspacePageBanner } from './workspace-page-banner'

type CollabSubTab =
  | 'overview'
  | 'responses'
  | 'feedback'
  | 'changes'
  | 'approvals'
  | 'activity'

type ResponseFilter = 'all' | 'awaiting_review' | 'accepted' | 'needs_clarification'

export interface ClientCollaborationProps {
  projectId: string | null
  projectName: string
  onShare: () => void
  isDemo: boolean
  focusedResponseId?: string | null
  onNavigateToQuestions: (questionId?: string) => void
  onAnalyzeScopeChange: (requestText: string) => void
  onPendingCountChange?: (count: number) => void
  onClientDecision?: (payload: {
    kind: 'clarification' | 'feedback'
    title: string
    previousValue: string
    currentValue: string
    requirementId?: string | null
    questionId?: string | null
    responseId?: string | null
    author: string
  }) => void
}

export function ClientCollaboration({
  projectId,
  projectName,
  onShare,
  isDemo,
  focusedResponseId = null,
  onNavigateToQuestions,
  onAnalyzeScopeChange,
  onPendingCountChange,
  onClientDecision,
}: ClientCollaborationProps) {
  const [subTab, setSubTab] = useState<CollabSubTab>('responses')
  const [responseFilter, setResponseFilter] = useState<ResponseFilter>('all')
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  const [briefs, setBriefs] = useState<PublishedBrief[]>([])
  const [invitations, setInvitations] = useState<ClientInvitation[]>([])
  const [responses, setResponses] = useState<ClientClarificationResponse[]>([])
  const [feedback, setFeedback] = useState<ClientRequirementFeedback[]>([])
  const [changeRequests, setChangeRequests] = useState<ClientChangeRequest[]>([])
  const [approvals, setApprovals] = useState<BriefApproval[]>([])
  const [activity, setActivity] = useState<CollaborationActivity[]>([])

  const onPendingCountChangeRef = useRef(onPendingCountChange)
  onPendingCountChangeRef.current = onPendingCountChange
  const inFlightRef = useRef(false)
  const loadedProjectRef = useRef<string | null>(null)
  const activeProjectRef = useRef<string | null>(projectId)
  activeProjectRef.current = projectId

  const fetchBundle = useCallback(
    async (isBackground = false) => {
      if (isDemo || !projectId) {
        setBriefs([])
        setInvitations([])
        setResponses([])
        setFeedback([])
        setChangeRequests([])
        setApprovals([])
        setActivity([])
        onPendingCountChangeRef.current?.(0)
        loadedProjectRef.current = null
        return
      }

      if (inFlightRef.current) return
      inFlightRef.current = true

      const isInitialForProject = loadedProjectRef.current !== projectId
      if (isInitialForProject && !isBackground) setLoading(true)
      else setRefreshing(true)
      setError(null)

      try {
        const bundle = await loadProjectCollaborationBundle(projectId)
        if (activeProjectRef.current !== projectId) return

        loadedProjectRef.current = projectId
        setBriefs(bundle.briefs)
        setInvitations(bundle.invitations)
        setResponses(bundle.responses)
        setFeedback(bundle.feedback)
        setChangeRequests(bundle.changeRequests)
        setApprovals(bundle.approvals)
        setActivity(bundle.activity)

        const pending =
          bundle.responses.filter((r) => r.status === 'awaiting_review').length +
          bundle.feedback.filter((f) => f.freelancerStatus === 'pending').length +
          bundle.changeRequests.filter((c) => c.status === 'Submitted' || c.status === 'Under review').length
        onPendingCountChangeRef.current?.(pending)
      } catch (err) {
        if (activeProjectRef.current === projectId) {
          setError(err instanceof Error ? err.message : 'Unable to load client collaboration data.')
        }
      } finally {
        inFlightRef.current = false
        setLoading(false)
        setRefreshing(false)
      }
    },
    [projectId, isDemo],
  )

  useEffect(() => {
    void fetchBundle(false)
  }, [fetchBundle])

  useEffect(() => {
    const onFocus = () => {
      void fetchBundle(true)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [fetchBundle])

  const activeBrief = useMemo(() => briefs.find((b) => b.isActive) ?? briefs[0] ?? null, [briefs])
  const briefVersionMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const b of briefs) map.set(b.id, b.versionNumber)
    return map
  }, [briefs])

  const filteredResponses = useMemo(() => {
    if (responseFilter === 'all') return responses
    return responses.filter((r) => r.status === responseFilter)
  }, [responses, responseFilter])

  const pendingResponsesCount = useMemo(
    () => responses.filter((r) => r.status === 'awaiting_review').length,
    [responses],
  )
  const pendingFeedbackCount = useMemo(
    () => feedback.filter((f) => f.freelancerStatus === 'pending').length,
    [feedback],
  )
  const openChangesCount = useMemo(
    () => changeRequests.filter((c) => c.status === 'Submitted' || c.status === 'Under review').length,
    [changeRequests],
  )
  const connectedClientsCount = useMemo(
    () => invitations.filter((i) => i.acceptedAt && !i.revokedAt).length,
    [invitations],
  )

  const handleReviewResponse = async (
    responseId: string,
    status: 'accepted' | 'needs_clarification',
  ) => {
    const response = responses.find((r) => r.id === responseId)
    if (response?.status === 'accepted') {
      setError('This response has already been accepted. Accepted responses are final.')
      return
    }
    setUpdatingId(responseId)
    setError(null)
    try {
      await updateClarificationResponseStatus(responseId, status)
      if (status === 'accepted' && response) {
        onClientDecision?.({
          kind: 'clarification',
          title: (response.questionText || 'Client clarification').slice(0, 120),
          previousValue: 'Awaiting client clarification',
          currentValue: response.answerText || 'Accepted client response',
          requirementId: response.questionId ?? null,
          questionId: response.questionId ?? null,
          responseId: response.id,
          author: 'Client',
        })
      }
      await fetchBundle(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update response status.')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleReviewFeedback = async (
    feedbackId: string,
    status: 'reviewed' | 'applied',
  ) => {
    setUpdatingId(feedbackId)
    setError(null)
    try {
      await updateRequirementFeedbackStatus(feedbackId, status)
      if (status === 'applied') {
        const entry = feedback.find((f) => f.id === feedbackId)
        if (entry) {
          onClientDecision?.({
            kind: 'feedback',
            title: `Requirement feedback: ${(entry.requirementText || entry.requirementId || 'Requirement').slice(0, 100)}`,
            previousValue: 'Client feedback pending review',
            currentValue: entry.comment || 'Client feedback applied',
            requirementId: entry.requirementId ?? null,
            author: 'Client',
          })
        }
      }
      await fetchBundle(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update feedback status.')
    } finally {
      setUpdatingId(null)
    }
  }

  if (isDemo || !projectId) {
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <WorkspacePageBanner title="Client collaboration" description="Review client clarification answers, requirement feedback, scope requests, and brief approvals." projectName={projectName} Icon={UsersRound} onShare={onShare} />
        <div className="rounded-xl border border-[#DCE5F2] bg-white p-8 text-center dark:border-white/10 dark:bg-card">
          <Inbox className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-foreground">Client Collaboration requires a saved project</h2>
          <p className="mt-1 text-xs text-muted-foreground">Save this project to your authenticated account and share it with a client to receive clarification responses, requirement feedback, and scope change requests.</p>
        </div>
      </div>
    )
  }

  const subTabs: Array<{ key: CollabSubTab; label: string; icon: typeof Inbox; count?: number }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'responses', label: 'Clarification Responses', icon: MessageSquareMore, count: pendingResponsesCount },
    { key: 'feedback', label: 'Requirement Feedback', icon: FileText, count: pendingFeedbackCount },
    { key: 'changes', label: 'Scope Change Requests', icon: GitCompareArrows, count: openChangesCount },
    { key: 'approvals', label: 'Brief Approvals', icon: ClipboardCheck, count: approvals.length },
    { key: 'activity', label: 'Activity History', icon: History },
  ]

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <WorkspacePageBanner title="Client collaboration" description="Review client clarification answers, requirement feedback, scope requests, and brief approvals." projectName={projectName} Icon={UsersRound} onShare={onShare} />
      {/* Top Bar */}
      <div className="flex min-h-[58px] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE5F2] bg-white px-4 py-2.5 shadow-[0_2px_8px_rgba(13,31,54,0.035)] dark:border-white/10 dark:bg-card">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Client Collaboration — {projectName}</h2>
          <p className="text-[11px] text-muted-foreground">
            {activeBrief
              ? `Client portal shows published snapshot v${activeBrief.versionNumber}. Workspace edits are not visible to the client until you publish an updated brief.`
              : 'No client brief published yet. Publish a brief to share it with the client.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onShare}
            className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/15"
          >
            {activeBrief ? `Publish updated brief (v${activeBrief.versionNumber + 1})` : 'Publish brief'}
          </button>
          <button
            type="button"
            onClick={() => void fetchBundle(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>



      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#DCE5F2] pb-2.5 dark:border-white/10">
        {subTabs.map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition',
                subTab === t.key
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {t.label}
              {t.count !== undefined && t.count > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold">
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card py-16">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          <p className="mt-2 text-xs text-muted-foreground">Loading client submissions...</p>
        </div>
      ) : (
        <>
          {subTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Connected clients</p><p className="mt-1 font-mono text-xl font-semibold text-foreground">{connectedClientsCount}</p></div>
                <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Pending responses</p><p className="mt-1 font-mono text-xl font-semibold text-amber-600 dark:text-amber-400">{pendingResponsesCount}</p></div>
                <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Pending corrections</p><p className="mt-1 font-mono text-xl font-semibold text-foreground">{pendingFeedbackCount}</p></div>
                <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Open change requests</p><p className="mt-1 font-mono text-xl font-semibold text-foreground">{openChangesCount}</p></div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Latest brief approval</p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {approvals[0] ? approvals[0].approvalStatus.replace('_', ' ') : 'Awaiting review'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Action Required</h3>
                <ul className="mt-3 space-y-2 text-xs">
                  {pendingResponsesCount > 0 && (
                    <li className="flex items-center justify-between rounded-lg bg-amber-500/10 px-3 py-2">
                      <span>{pendingResponsesCount} clarification response(s) awaiting your review</span>
                      <button type="button" onClick={() => setSubTab('responses')} className="font-semibold text-primary">Review inbox →</button>
                    </li>
                  )}
                  {pendingFeedbackCount > 0 && (
                    <li className="flex items-center justify-between rounded-lg bg-blue-500/10 px-3 py-2">
                      <span>{pendingFeedbackCount} requirement feedback item(s) pending</span>
                      <button type="button" onClick={() => setSubTab('feedback')} className="font-semibold text-primary">Review feedback →</button>
                    </li>
                  )}
                  {openChangesCount > 0 && (
                    <li className="flex items-center justify-between rounded-lg bg-purple-500/10 px-3 py-2">
                      <span>{openChangesCount} scope change request(s) submitted</span>
                      <button type="button" onClick={() => setSubTab('changes')} className="font-semibold text-primary">Inspect requests →</button>
                    </li>
                  )}
                  {pendingResponsesCount === 0 && pendingFeedbackCount === 0 && openChangesCount === 0 && (
                    <li className="text-muted-foreground">No pending client submissions require action right now.</li>
                  )}
                </ul>
              </div>
            </div>
          )}

          {subTab === 'responses' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'all', label: `All responses (${responses.length})` },
                    { key: 'awaiting_review', label: `Awaiting review (${pendingResponsesCount})` },
                    { key: 'accepted', label: `Accepted (${responses.filter((r) => r.status === 'accepted').length})` },
                    { key: 'needs_clarification', label: `Needs clarification (${responses.filter((r) => r.status === 'needs_clarification').length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setResponseFilter(f.key)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition',
                      responseFilter === f.key
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredResponses.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-xs text-muted-foreground">
                  No client clarification responses in this view.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredResponses.map((resp) => {
                    const ver = briefVersionMap.get(resp.publishedBriefId)
                    return (
                      <div
                        key={resp.id}
                        className={cn(
                          'space-y-3 rounded-[14px] border bg-white p-4 shadow-[0_3px_12px_rgba(13,31,54,0.045)] dark:bg-card',
                          focusedResponseId === resp.id ? 'border-primary ring-2 ring-primary/20' : 'border-[#DCE5F2] dark:border-white/10',
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-medium text-muted-foreground">
                              Question · Brief {ver ? `v${ver}` : ''} · {new Date(resp.createdAt).toLocaleString()}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold text-foreground">{resp.questionText}</p>
                          </div>
                          <span className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            resp.status === 'accepted'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : resp.status === 'needs_clarification'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
                          )}>
                            {resp.status.replace('_', ' ')}
                          </span>
                        </div>

                        <div className="rounded-lg border border-[#E3EAF3] bg-[#F3F6FB] p-3 text-[13px] text-foreground dark:border-white/10 dark:bg-background">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Client Answer</p>
                          <p className="mt-1">{resp.answerText}</p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onNavigateToQuestions(resp.questionId)}
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            View in Clarification Questions →
                          </button>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={updatingId === resp.id || resp.status === 'accepted'}
                              onClick={() => void handleReviewResponse(resp.id, 'accepted')}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Check className="size-3.5" />
                              {resp.status === 'accepted' ? 'Accepted' : 'Accept clarification'}
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === resp.id || resp.status === 'needs_clarification'}
                              onClick={() => void handleReviewResponse(resp.id, 'needs_clarification')}
                              className="rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                            >
                              Request further clarification
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {subTab === 'feedback' && (
            <div className="space-y-3">
              {feedback.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-xs text-muted-foreground">
                  No requirement feedback submitted by the client yet.
                </div>
              ) : (
                feedback.map((fb) => (
                  <div key={fb.id} className="rounded-xl border border-border bg-card p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{fb.requirementText}</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">{fb.feedbackType.replace('_', ' ')}</span>
                    </div>
                    {fb.comment && <p className="rounded bg-background p-2 text-foreground">{fb.comment}</p>}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-muted-foreground">{new Date(fb.createdAt).toLocaleString()} · Status: {fb.freelancerStatus}</span>
                      <div className="flex gap-2">
                        <button type="button" disabled={updatingId === fb.id} onClick={() => void handleReviewFeedback(fb.id, 'reviewed')} className="rounded border border-border px-2.5 py-1 hover:bg-accent">Mark Reviewed</button>
                        <button type="button" disabled={updatingId === fb.id} onClick={() => void handleReviewFeedback(fb.id, 'applied')} className="rounded bg-primary px-2.5 py-1 text-primary-foreground">Mark Applied</button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === 'changes' && (
            <div className="space-y-3">
              {changeRequests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-xs text-muted-foreground">
                  No scope change requests submitted by the client yet.
                </div>
              ) : (
                changeRequests.map((cr) => (
                  <div key={cr.id} className="rounded-xl border border-border bg-card p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{cr.title}</span>
                      <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 font-medium text-blue-700 dark:text-blue-300">{cr.status}</span>
                    </div>
                    <p className="text-foreground">{cr.description}</p>
                    {cr.reason && <p className="text-muted-foreground"><strong>Reason:</strong> {cr.reason}</p>}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-muted-foreground">Submitted {new Date(cr.createdAt).toLocaleString()}</span>
                      <button
                        type="button"
                        onClick={() => onAnalyzeScopeChange(`${cr.title}. ${cr.description}`)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:opacity-90"
                      >
                        <GitCompareArrows className="size-3.5" />
                        Analyze Scope Impact
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === 'approvals' && (
            <div className="space-y-3">
              {approvals.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-xs text-muted-foreground">
                  No brief approvals recorded yet.
                </div>
              ) : (
                approvals.map((app) => {
                  const ver = briefVersionMap.get(app.publishedBriefId)
                  const isCurrent = activeBrief?.id === app.publishedBriefId
                  return (
                    <div key={app.id} className="rounded-xl border border-border bg-card p-4 text-xs flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-foreground">
                          Brief {ver ? `v${ver}` : ''} — {app.approvalStatus === 'approved' ? 'Approved' : 'Corrections Requested'}
                          {!isCurrent && <span className="ml-2 text-[11px] font-normal text-muted-foreground">(Older version)</span>}
                        </p>
                        {app.comment && <p className="mt-1 text-muted-foreground">{app.comment}</p>}
                      </div>
                      <span className="text-muted-foreground">{new Date(app.approvedAt).toLocaleString()}</span>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {subTab === 'activity' && (
            <div className="rounded-xl border border-border bg-card p-4">
              {activity.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">No collaboration activity recorded yet.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {activity.map((act) => (
                    <li key={act.id} className="flex items-center justify-between border-b border-border pb-2 last:border-0">
                      <span className="text-foreground">{act.summary}</span>
                      <span className="text-muted-foreground">{new Date(act.createdAt).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
