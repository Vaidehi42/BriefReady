'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GitPullRequest,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageSquareMore,
  Send,
} from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { useAuth } from '@/components/auth/auth-provider'
import { signOut } from '@/lib/auth-service'
import { getSupabaseClient } from '@/lib/supabase/client'
import {
  loadProjectCollaborationBundle,
  type BriefApproval,
  type ClientChangeRequest,
  type ClientClarificationResponse,
  type ClientRequirementFeedback,
  type CollaborationActivity,
  type PublishedBrief,
} from '@/lib/supabase/client-portal-repository'
import { cn } from '@/lib/utils'

type ClientTab = 'overview' | 'brief' | 'questions' | 'changes' | 'activity'

export function ClientDashboard({ projectId }: { projectId: string }) {
  const router = useRouter()
  const auth = useAuth()
  const [tab, setTab] = useState<ClientTab>('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [briefs, setBriefs] = useState<PublishedBrief[]>([])
  const [responses, setResponses] = useState<ClientClarificationResponse[]>([])
  const [feedback, setFeedback] = useState<ClientRequirementFeedback[]>([])
  const [changeRequests, setChangeRequests] = useState<ClientChangeRequest[]>([])
  const [approvals, setApprovals] = useState<BriefApproval[]>([])
  const [activity, setActivity] = useState<CollaborationActivity[]>([])

  // Interactive form states
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({})
  const [feedbackComment, setFeedbackComment] = useState<Record<string, string>>({})
  const [crTitle, setCrTitle] = useState('')
  const [crDescription, setCrDescription] = useState('')
  const [crReason, setCrReason] = useState('')
  const [approvalComment, setApprovalComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = async () => {
    const bundle = await loadProjectCollaborationBundle(projectId)
    setBriefs(bundle.briefs)
    setResponses(bundle.responses)
    setFeedback(bundle.feedback)
    setChangeRequests(bundle.changeRequests)
    setApprovals(bundle.approvals)
    setActivity(bundle.activity.filter((a) => a.visibleToClient))
  }

  useEffect(() => {
    if (auth.loading) return
    if (!auth.session) {
      router.replace(`/login?next=${encodeURIComponent(`/client/projects/${projectId}`)}`)
      return
    }
    let active = true
    setLoading(true)
    void reload()
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load project.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [auth.loading, auth.session, projectId, router])

  const activeBrief = useMemo(() => briefs.find((b) => b.isActive) ?? briefs[0] ?? null, [briefs])
  const currentApproval = useMemo(
    () => (activeBrief ? approvals.find((a) => a.publishedBriefId === activeBrief.id && a.approvalStatus === 'approved') : null),
    [activeBrief, approvals],
  )

  const unansweredCount = useMemo(() => {
    if (!activeBrief) return 0
    const answeredIds = new Set(responses.map((r) => r.questionId))
    return activeBrief.sharedQuestions.filter((q) => !answeredIds.has(q.id)).length
  }, [activeBrief, responses])

  const handleSubmitAnswer = async (questionId: string, questionText: string) => {
    if (!activeBrief || !auth.session) return
    if (responses.some((r) => r.publishedBriefId === activeBrief.id && r.questionId === questionId)) {
      setError('This clarification question already has a submitted response.')
      return
    }
    const answer = (answerDrafts[questionId] ?? '').trim()
    if (!answer) return
    setSubmitting(true)
    setNotice(null)
    setError(null)
    try {
      const supabase = getSupabaseClient()
      const { error: err } = await (supabase as any).from('client_clarification_responses').insert({
        project_id: projectId,
        published_brief_id: activeBrief.id,
        question_id: questionId,
        question_text: questionText,
        answer_text: answer,
        client_user_id: auth.session.user.id,
      })
      if (err) throw new Error(err.message)

      await (supabase as any).from('collaboration_activity').insert({
        project_id: projectId,
        actor_user_id: auth.session.user.id,
        actor_role: 'client',
        event_type: 'clarification_answered',
        summary: `Client answered: "${questionText.slice(0, 60)}"`,
        visible_to_client: true,
      })
      setAnswerDrafts((prev) => ({ ...prev, [questionId]: '' }))
      await reload()
      setNotice('Response submitted for freelancer review.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit answer.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequirementFeedback = async (
    reqId: string,
    reqText: string,
    type: 'confirmed' | 'correction_suggested' | 'clarification_needed',
  ) => {
    if (!activeBrief || !auth.session) return
    setSubmitting(true)
    setNotice(null)
    try {
      const supabase = getSupabaseClient()
      const { error: err } = await (supabase as any).from('client_requirement_feedback').insert({
        project_id: projectId,
        published_brief_id: activeBrief.id,
        requirement_id: reqId,
        requirement_text: reqText,
        feedback_type: type,
        comment: (feedbackComment[reqId] ?? '').trim(),
        client_user_id: auth.session.user.id,
      })
      if (err) throw new Error(err.message)
      setFeedbackComment((prev) => ({ ...prev, [reqId]: '' }))
      await reload()
      setNotice('Feedback recorded.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit feedback.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeBrief || !auth.session || !crTitle.trim() || !crDescription.trim()) return
    setSubmitting(true)
    setNotice(null)
    try {
      const supabase = getSupabaseClient()
      const { error: err } = await (supabase as any).from('client_change_requests').insert({
        project_id: projectId,
        published_brief_id: activeBrief.id,
        client_user_id: auth.session.user.id,
        title: crTitle.trim(),
        description: crDescription.trim(),
        reason: crReason.trim(),
        status: 'Submitted',
      })
      if (err) throw new Error(err.message)

      await (supabase as any).from('collaboration_activity').insert({
        project_id: projectId,
        actor_user_id: auth.session.user.id,
        actor_role: 'client',
        event_type: 'scope_change_requested',
        summary: `Requested scope change: ${crTitle.trim()}`,
        visible_to_client: true,
      })
      setCrTitle('')
      setCrDescription('')
      setCrReason('')
      await reload()
      setNotice('Scope change request submitted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit change request.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleApproveBrief = async (approvalStatus: 'approved' | 'corrections_requested') => {
    if (!activeBrief || !auth.session) return
    setSubmitting(true)
    setNotice(null)
    try {
      const supabase = getSupabaseClient()
      const { error: err } = await (supabase as any).from('brief_approvals').insert({
        project_id: projectId,
        published_brief_id: activeBrief.id,
        client_user_id: auth.session.user.id,
        approval_status: approvalStatus,
        comment: approvalComment.trim(),
      })
      if (err) throw new Error(err.message)

      await (supabase as any).from('collaboration_activity').insert({
        project_id: projectId,
        actor_user_id: auth.session.user.id,
        actor_role: 'client',
        event_type: approvalStatus === 'approved' ? 'brief_approved' : 'corrections_requested',
        summary:
          approvalStatus === 'approved'
            ? `Approved brief v${activeBrief.versionNumber}.`
            : `Requested corrections on brief v${activeBrief.versionNumber}.`,
        visible_to_client: true,
      })
      setApprovalComment('')
      await reload()
      setNotice(approvalStatus === 'approved' ? `Brief v${activeBrief.versionNumber} approved.` : 'Corrections requested.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record brief approval.')
    } finally {
      setSubmitting(false)
    }
  }

  if (auth.loading || loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white text-[#0F172A]">
        <Loader2 className="size-6 animate-spin text-[#1D4ED8]" aria-hidden="true" />
        <p className="mt-3 text-sm text-[#64748B]">Loading Client Dashboard...</p>
      </div>
    )
  }

  if (!activeBrief) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center text-[#0F172A]">
        <p className="text-base font-semibold">No published brief available</p>
        <p className="mt-1 text-sm text-[#64748B]">Your freelancer has not published a client brief for this project yet, or your access was revoked.</p>
        <button
          type="button"
          onClick={() => router.push('/client/projects')}
          className="mt-4 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Client Projects
        </button>
      </div>
    )
  }

  const navItems: Array<{ key: ClientTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'brief', label: 'Project Brief', icon: FileText },
    { key: 'questions', label: 'Clarification Questions', icon: MessageSquareMore, badge: unansweredCount },
    { key: 'changes', label: 'Change Requests', icon: GitPullRequest, badge: changeRequests.length },
    { key: 'activity', label: 'Activity & History', icon: History },
  ]

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-6">
        <div className="flex items-center gap-3">
          <Logo href="/" />
          <span className="rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            Client Portal
          </span>
          <span className="hidden text-sm font-medium text-[#334155] md:inline">/ {activeBrief.title}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push('/client/projects')}
            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
          >
            Switch Project
          </button>
          <button
            type="button"
            onClick={async () => {
              await signOut()
              router.replace('/login')
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
          >
            <LogOut className="size-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-6">
        {/* Sub-navigation */}
        <nav className="mb-6 flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition',
                  tab === item.key ? 'bg-[#0B1F3A] text-white' : 'bg-white text-[#475569] hover:bg-[#F1F5F9]',
                )}
              >
                <Icon className="size-3.5" />
                {item.label}
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="rounded-full bg-[#1D4ED8] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {error && <div className="mb-4 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs text-[#881337]">{error}</div>}
        {notice && <div className="mb-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#166534]">{notice}</div>}

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D4ED8]">
                    Published Brief v{activeBrief.versionNumber} · active snapshot
                  </span>
                  <h1 className="mt-2 text-2xl font-semibold text-[#0B1F3A]">{activeBrief.title}</h1>
                  <p className="mt-1 text-sm text-[#64748B]">{activeBrief.objective || activeBrief.scopeSummary}</p>
                </div>
                <span className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold',
                  currentApproval ? 'bg-[#D1FAE5] text-[#065F46]' : 'bg-[#FEF3C7] text-[#92400E]',
                )}>
                  {currentApproval ? `Approved (v${activeBrief.versionNumber})` : 'Awaiting your approval'}
                </span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Shared requirements</p><p className="mt-1 font-mono text-xl font-semibold">{activeBrief.requirements.length}</p></div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Unanswered questions</p><p className="mt-1 font-mono text-xl font-semibold text-[#D97706]">{unansweredCount}</p></div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Feedback submitted</p><p className="mt-1 font-mono text-xl font-semibold">{feedback.length}</p></div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Open change requests</p><p className="mt-1 font-mono text-xl font-semibold">{changeRequests.length}</p></div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <h2 className="text-sm font-semibold text-[#0B1F3A]">Action Required</h2>
              <ul className="mt-3 space-y-2 text-xs text-[#334155]">
                {unansweredCount > 0 && (
                  <li className="flex items-center justify-between rounded-lg bg-[#FEFCE8] px-3 py-2">
                    <span>Answer {unansweredCount} outstanding clarification question(s)</span>
                    <button type="button" onClick={() => setTab('questions')} className="font-semibold text-[#1D4ED8]">Answer now →</button>
                  </li>
                )}
                {!currentApproval && (
                  <li className="flex items-center justify-between rounded-lg bg-[#EFF6FF] px-3 py-2">
                    <span>Review and approve Published Brief v{activeBrief.versionNumber}</span>
                    <button type="button" onClick={() => setTab('brief')} className="font-semibold text-[#1D4ED8]">Review brief →</button>
                  </li>
                )}
                {unansweredCount === 0 && currentApproval && (
                  <li className="text-[#64748B]">No pending actions. You are up to date.</li>
                )}
              </ul>
            </div>
          </div>
        )}

        {tab === 'brief' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <h2 className="text-lg font-semibold text-[#0B1F3A]">Published Project Brief (v{activeBrief.versionNumber})</h2>
              <p className="text-sm text-[#475569]">{activeBrief.scopeSummary}</p>
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                {activeBrief.budgetText && <div className="rounded-lg bg-[#F8FAFC] p-3"><strong>Budget:</strong> {activeBrief.budgetText}</div>}
                {activeBrief.timelineText && <div className="rounded-lg bg-[#F8FAFC] p-3"><strong>Timeline:</strong> {activeBrief.timelineText}</div>}
                {activeBrief.revisionPolicy && <div className="rounded-lg bg-[#F8FAFC] p-3"><strong>Revisions:</strong> {activeBrief.revisionPolicy}</div>}
              </div>

              <div className="space-y-2 pt-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">Shared Requirements</h3>
                {activeBrief.requirements.map((req) => (
                  <div key={req.id} className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[#0F172A]">{req.text}</span>
                      <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-medium text-[#475569]">{req.status}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={feedbackComment[req.id] ?? ''}
                        onChange={(e) => setFeedbackComment((prev) => ({ ...prev, [req.id]: e.target.value }))}
                        placeholder="Optional correction or comment..."
                        className="h-7 flex-1 rounded border border-[#CBD5E1] px-2 text-xs"
                      />
                      <button type="button" disabled={submitting} onClick={() => void handleRequirementFeedback(req.id, req.text, 'confirmed')} className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 font-medium text-[#166534]">Confirm</button>
                      <button type="button" disabled={submitting} onClick={() => void handleRequirementFeedback(req.id, req.text, 'correction_suggested')} className="rounded border border-[#FEF08A] bg-[#FEFCE8] px-2.5 py-1 font-medium text-[#854D0E]">Suggest correction</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Version-specific Brief Approval */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="size-4 text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0B1F3A]">Review &amp; Approve Brief (v{activeBrief.versionNumber})</h3>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                Approving records your confirmation of this exact published brief snapshot (v{activeBrief.versionNumber}). If a revised brief is published later, it will require a new approval.
              </p>
              {currentApproval ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#F0FDF4] p-3 text-xs font-medium text-[#166534]">
                  <CheckCircle2 className="size-4" />
                  Approved on {new Date(currentApproval.approvedAt).toLocaleString()}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <textarea
                    value={approvalComment}
                    onChange={(e) => setApprovalComment(e.target.value)}
                    rows={2}
                    placeholder="Optional approval notes or requested corrections..."
                    className="w-full rounded-lg border border-[#CBD5E1] p-2.5 text-xs"
                  />
                  <div className="flex gap-2">
                    <button type="button" disabled={submitting} onClick={() => void handleApproveBrief('approved')} className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]">
                      Approve Brief v{activeBrief.versionNumber}
                    </button>
                    <button type="button" disabled={submitting} onClick={() => void handleApproveBrief('corrections_requested')} className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]">
                      Request Corrections
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'questions' && (
          <div className="space-y-4">
            {activeBrief.sharedQuestions.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
                No clarification questions have been published for this brief.
              </div>
            ) : (
              activeBrief.sharedQuestions.map((q) => {
                const existing = responses.filter((r) => r.publishedBriefId === activeBrief.id && r.questionId === q.id)
                const hasResponse = existing.length > 0
                const statusLabel = (status: ClientClarificationResponse['status']) =>
                  status === 'accepted'
                    ? 'Accepted by freelancer'
                    : status === 'needs_clarification'
                      ? 'Further clarification requested'
                      : 'Submitted — pending freelancer review'
                return (
                  <div key={q.id} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A]">{q.client_friendly || q.question}</p>
                      {hasResponse && (
                        <span className={cn(
                          'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                          existing.some((ans) => ans.status === 'accepted')
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : existing.some((ans) => ans.status === 'needs_clarification')
                              ? 'bg-amber-500/15 text-amber-700'
                              : 'bg-blue-500/15 text-blue-700',
                        )}>
                          {statusLabel(existing[0].status)}
                        </span>
                      )}
                    </div>
                    {existing.map((ans) => (
                      <div key={ans.id} className="rounded-lg bg-[#F8FAFC] p-3 text-xs">
                        <p className="text-[#0F172A]">{ans.answerText}</p>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          Submitted {new Date(ans.createdAt).toLocaleString()} · Status: {statusLabel(ans.status)}
                        </p>
                      </div>
                    ))}
                    {hasResponse ? (
                      <p className="text-[11px] text-[#64748B]">
                        This question already has a response. You cannot submit a duplicate answer.
                      </p>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={answerDrafts[q.id] ?? ''}
                          onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Type your answer..."
                          className="h-9 flex-1 rounded-lg border border-[#CBD5E1] px-3 text-xs"
                        />
                        <button
                          type="button"
                          disabled={submitting || !(answerDrafts[q.id] ?? '').trim()}
                          onClick={() => void handleSubmitAnswer(q.id, q.client_friendly || q.question)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                        >
                          <Send className="size-3.5" />
                          Submit
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}

        {tab === 'changes' && (
          <div className="space-y-6">
            <form onSubmit={handleSubmitChangeRequest} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#0B1F3A]">Request a Scope Change</h2>
              <input
                type="text"
                value={crTitle}
                onChange={(e) => setCrTitle(e.target.value)}
                placeholder="Short title (e.g., Add online payment integration)"
                className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
              />
              <textarea
                value={crDescription}
                onChange={(e) => setCrDescription(e.target.value)}
                rows={3}
                placeholder="Describe what you would like added, modified, or removed..."
                className="w-full rounded-lg border border-[#CBD5E1] p-3 text-xs"
              />
              <input
                type="text"
                value={crReason}
                onChange={(e) => setCrReason(e.target.value)}
                placeholder="Reason for change (optional)"
                className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
              />
              <button type="submit" disabled={submitting} className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]">
                Submit Change Request
              </button>
            </form>

            <div className="space-y-3">
              {changeRequests.map((cr) => (
                <div key={cr.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0F172A]">{cr.title}</p>
                    <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#1D4ED8]">{cr.status}</span>
                  </div>
                  <p className="mt-1 text-[#475569]">{cr.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'activity' && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#0B1F3A]">Collaboration Activity</h2>
            {activity.length === 0 ? (
              <p className="text-xs text-[#64748B]">No activity recorded yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {activity.map((act) => (
                  <li key={act.id} className="flex items-center justify-between border-b border-[#F1F5F9] pb-2">
                    <span className="text-[#0F172A]">{act.summary}</span>
                    <span className="text-[#64748B]">{new Date(act.createdAt).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
