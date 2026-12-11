'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GitPullRequest,
  History,
  LayoutDashboard,
  Loader2,
  MessageSquareMore,
  Send,
} from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { cn } from '@/lib/utils'

type ClientTab = 'overview' | 'brief' | 'questions' | 'changes' | 'activity'

interface PortalPayload {
  projectId: string
  clientEmail: string
  brief: {
    id: string
    versionNumber: number
    title: string
    objective: string
    scopeSummary: string
    requirements: Array<{ id: string; category: string; text: string; status: string }>
    deliverables: Array<{ id: string; title: string }>
    budgetText: string | null
    timelineText: string | null
    revisionPolicy: string | null
    assumptions: string[]
    sharedQuestions: Array<{ id: string; question: string; client_friendly?: string; priority?: string }>
  }
  responses: Array<{ id: string; questionId: string; questionText: string; answerText: string; status: string; createdAt: string }>
  feedback: Array<{ id: string; requirementId: string; requirementText: string; feedbackType: string; comment: string; freelancerStatus: string; createdAt: string }>
  changeRequests: Array<{ id: string; title: string; description: string; reason: string; status: string; createdAt: string }>
  approvals: Array<{ id: string; publishedBriefId: string; approvalStatus: string; comment: string; approvedAt: string }>
  activity: Array<{ id: string; summary: string; createdAt: string }>
}

export default function PasswordlessClientPortalPage() {
  const params = useParams<{ token: string }>()
  const [tab, setTab] = useState<ClientTab>('overview')
  const [data, setData] = useState<PortalPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({})
  const [feedbackComment, setFeedbackComment] = useState<Record<string, string>>({})
  const [crTitle, setCrTitle] = useState('')
  const [crDescription, setCrDescription] = useState('')
  const [crReason, setCrReason] = useState('')
  const [approvalComment, setApprovalComment] = useState('')

  const loadPortal = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/invite/${encodeURIComponent(params.token)}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error || 'Invitation link is invalid or expired.')
        setData(null)
      } else {
        setData(json as PortalPayload)
      }
    } catch {
      setError('Unable to connect to the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [params.token])

  useEffect(() => {
    void loadPortal()
  }, [loadPortal])

  const postAction = async (payload: Record<string, unknown>, successMsg: string) => {
    setSubmitting(true)
    setNotice(null)
    setError(null)
    try {
      const res = await fetch(`/api/invite/${encodeURIComponent(params.token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error || 'Action failed.')
        return false
      }
      setNotice(successMsg)
      await loadPortal()
      return true
    } catch {
      setError('Network error. Please try again.')
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const unansweredCount = useMemo(() => {
    if (!data) return 0
    const answered = new Set(data.responses.map((r) => r.questionId))
    return data.brief.sharedQuestions.filter((q) => !answered.has(q.id)).length
  }, [data])

  const currentApproval = useMemo(
    () => data?.approvals.find((a) => a.approvalStatus === 'approved') ?? null,
    [data],
  )

  const navItems: Array<{ key: ClientTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'brief', label: 'Project Brief', icon: FileText },
    { key: 'questions', label: 'Clarification Questions', icon: MessageSquareMore, badge: unansweredCount },
    { key: 'changes', label: 'Change Requests', icon: GitPullRequest, badge: data?.changeRequests.length },
    { key: 'activity', label: 'Activity & History', icon: History },
  ]

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-6 md:px-10">
        <div className="flex items-center gap-3">
          <Logo href="/" />
          <span className="rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            Client Portal
          </span>
          {data && <span className="hidden text-sm font-medium text-[#334155] md:inline">/ {data.brief.title}</span>}
        </div>
        {data && <span className="hidden text-xs text-[#64748B] sm:inline">Shared with {data.clientEmail}</span>}
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-20">
            <Loader2 className="size-7 animate-spin text-[#1D4ED8]" aria-hidden="true" />
            <p className="mt-3 text-sm text-[#64748B]">Loading your shared project brief...</p>
          </div>
        ) : error && !data ? (
          <div className="mx-auto max-w-md rounded-2xl border border-[#FECDD3] bg-white p-8 text-center shadow-sm">
            <AlertCircle className="mx-auto size-8 text-[#E11D48]" aria-hidden="true" />
            <h1 className="mt-4 text-lg font-semibold text-[#0B1F3A]">Invitation unavailable</h1>
            <p className="mt-2 text-sm text-[#64748B]">{error}</p>
          </div>
        ) : data ? (
          <>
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
            {notice && (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs font-medium text-[#166534]">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D4ED8]">
                        Published Brief v{data.brief.versionNumber}
                      </span>
                      <h1 className="mt-2 text-2xl font-semibold text-[#0B1F3A]">{data.brief.title}</h1>
                      <p className="mt-1 text-sm text-[#64748B]">{data.brief.objective || data.brief.scopeSummary}</p>
                    </div>
                    <span className={cn(
                      'rounded-full px-3 py-1 text-xs font-semibold',
                      currentApproval ? 'bg-[#D1FAE5] text-[#065F46]' : 'bg-[#FEF3C7] text-[#92400E]',
                    )}>
                      {currentApproval ? `Approved (v${data.brief.versionNumber})` : 'Awaiting your approval'}
                    </span>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Shared requirements</p><p className="mt-1 font-mono text-xl font-semibold">{data.brief.requirements.length}</p></div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Unanswered questions</p><p className="mt-1 font-mono text-xl font-semibold text-[#D97706]">{unansweredCount}</p></div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Feedback submitted</p><p className="mt-1 font-mono text-xl font-semibold">{data.feedback.length}</p></div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4"><p className="text-xs text-[#64748B]">Open change requests</p><p className="mt-1 font-mono text-xl font-semibold">{data.changeRequests.length}</p></div>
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
                        <span>Review and approve Published Brief v{data.brief.versionNumber}</span>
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
                  <h2 className="text-lg font-semibold text-[#0B1F3A]">Published Project Brief (v{data.brief.versionNumber})</h2>
                  <p className="text-sm text-[#475569]">{data.brief.scopeSummary}</p>
                  <div className="grid gap-3 text-xs sm:grid-cols-3">
                    {data.brief.budgetText && <div className="rounded-lg bg-[#F8FAFC] p-3"><strong>Budget:</strong> {data.brief.budgetText}</div>}
                    {data.brief.timelineText && <div className="rounded-lg bg-[#F8FAFC] p-3"><strong>Timeline:</strong> {data.brief.timelineText}</div>}
                    {data.brief.revisionPolicy && <div className="rounded-lg bg-[#F8FAFC] p-3"><strong>Revisions:</strong> {data.brief.revisionPolicy}</div>}
                  </div>

                  {data.brief.deliverables.length > 0 && (
                    <div className="pt-2">
                      <h3 className="text-sm font-semibold text-[#0F172A]">Deliverables</h3>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#475569]">
                        {data.brief.deliverables.map((d) => <li key={d.id}>{d.title}</li>)}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-2 pt-2">
                    <h3 className="text-sm font-semibold text-[#0F172A]">Shared Requirements</h3>
                    {data.brief.requirements.map((req) => (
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
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              const ok = await postAction({
                                action: 'feedback',
                                requirementId: req.id,
                                requirementText: req.text,
                                feedbackType: 'confirmed',
                                comment: feedbackComment[req.id] ?? '',
                              }, 'Requirement confirmed.')
                              if (ok) setFeedbackComment((prev) => ({ ...prev, [req.id]: '' }))
                            }}
                            className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 font-medium text-[#166534]"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              const ok = await postAction({
                                action: 'feedback',
                                requirementId: req.id,
                                requirementText: req.text,
                                feedbackType: 'correction_suggested',
                                comment: feedbackComment[req.id] ?? '',
                              }, 'Correction suggestion submitted.')
                              if (ok) setFeedbackComment((prev) => ({ ...prev, [req.id]: '' }))
                            }}
                            className="rounded border border-[#FEF08A] bg-[#FEFCE8] px-2.5 py-1 font-medium text-[#854D0E]"
                          >
                            Suggest correction
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Version-specific Brief Approval */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="size-4 text-[#1D4ED8]" />
                    <h3 className="text-sm font-semibold text-[#0B1F3A]">Review &amp; Approve Brief (v{data.brief.versionNumber})</h3>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Approving records your confirmation of this exact published brief snapshot (v{data.brief.versionNumber}).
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
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={async () => {
                            const ok = await postAction({
                              action: 'approval',
                              approvalStatus: 'approved',
                              comment: approvalComment,
                            }, `Brief v${data.brief.versionNumber} approved.`)
                            if (ok) setApprovalComment('')
                          }}
                          className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                        >
                          Approve Brief v{data.brief.versionNumber}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={async () => {
                            const ok = await postAction({
                              action: 'approval',
                              approvalStatus: 'corrections_requested',
                              comment: approvalComment,
                            }, 'Corrections requested.')
                            if (ok) setApprovalComment('')
                          }}
                          className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                        >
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
                {data.brief.sharedQuestions.length === 0 ? (
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
                    No clarification questions have been published for this brief.
                  </div>
                ) : (
                  data.brief.sharedQuestions.map((q) => {
                    const qText = q.client_friendly || q.question
                    const existing = data.responses.filter((r) => r.questionId === q.id)
                    return (
                      <div key={q.id} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                        <p className="text-sm font-semibold text-[#0F172A]">{qText}</p>
                        {existing.map((ans) => (
                          <div key={ans.id} className="rounded-lg bg-[#F8FAFC] p-3 text-xs">
                            <p className="text-[#0F172A]">{ans.answerText}</p>
                            <p className="mt-1 text-[11px] text-[#64748B]">
                              Submitted {new Date(ans.createdAt).toLocaleString()} · Status: {ans.status.replace('_', ' ')}
                            </p>
                          </div>
                        ))}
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
                            disabled={submitting}
                            onClick={async () => {
                              const answerText = (answerDrafts[q.id] ?? '').trim()
                              if (!answerText) return
                              const ok = await postAction({
                                action: 'answer',
                                questionId: q.id,
                                questionText: qText,
                                answerText,
                              }, 'Response submitted for freelancer review.')
                              if (ok) setAnswerDrafts((prev) => ({ ...prev, [q.id]: '' }))
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                          >
                            <Send className="size-3.5" />
                            Submit
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )}

            {tab === 'changes' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (!crTitle.trim() || !crDescription.trim()) return
                    const ok = await postAction({
                      action: 'change_request',
                      title: crTitle.trim(),
                      description: crDescription.trim(),
                      reason: crReason.trim(),
                    }, 'Scope change request submitted.')
                    if (ok) {
                      setCrTitle('')
                      setCrDescription('')
                      setCrReason('')
                    }
                  }}
                  className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3"
                >
                  <h2 className="text-sm font-semibold text-[#0B1F3A]">Request a Scope Change</h2>
                  <input type="text" value={crTitle} onChange={(e) => setCrTitle(e.target.value)} placeholder="Short title (e.g., Add online payment integration)" className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs" />
                  <textarea value={crDescription} onChange={(e) => setCrDescription(e.target.value)} rows={3} placeholder="Describe what you would like added, modified, or removed..." className="w-full rounded-lg border border-[#CBD5E1] p-3 text-xs" />
                  <input type="text" value={crReason} onChange={(e) => setCrReason(e.target.value)} placeholder="Reason for change (optional)" className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs" />
                  <button type="submit" disabled={submitting} className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]">
                    Submit Change Request
                  </button>
                </form>

                <div className="space-y-3">
                  {data.changeRequests.map((cr) => (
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
                {data.activity.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No activity recorded yet.</p>
                ) : (
                  <ul className="space-y-2.5 text-xs">
                    {data.activity.map((act) => (
                      <li key={act.id} className="flex items-center justify-between border-b border-[#F1F5F9] pb-2">
                        <span className="text-[#0F172A]">{act.summary}</span>
                        <span className="text-[#64748B]">{new Date(act.createdAt).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        ) : null}
      </main>
    </div>
  )
}
