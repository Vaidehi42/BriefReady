'use client'

import { useState } from 'react'
import { Check, Copy, MessageCircleQuestion, MessageSquarePlus, MessageSquareText, Plus } from 'lucide-react'
import type { ClarificationQuestion } from '@/lib/api'
import type { ClarificationLogEntry } from '@/lib/export'
import type { ClientClarificationResponse, PublishedBrief } from '@/lib/supabase/client-portal-repository'
import { cn } from '@/lib/utils'
import { questionMatchesId, questionStableId, responseMatchesQuestion } from '@/lib/question-ids'
import { ToolbarButton } from './panel'
import { WorkspacePageBanner } from './workspace-page-banner'

export type QuestionWordingMode = 'technical' | 'client'
type PriorityBucket = 'P1' | 'P2' | 'P3'

const PRIORITY: Record<PriorityBucket, { label: string; text: string; bar: string }> = {
  P1: { label: 'High priority (8–9) — ask before estimating', text: 'text-missing', bar: 'bg-missing' },
  P2: { label: 'Medium priority (6–7) — needed before design', text: 'text-unclear', bar: 'bg-unclear' },
  P3: { label: 'Low priority (3–5) — nice to clarify', text: 'text-muted-foreground', bar: 'bg-muted-foreground/40' },
}

function toPriorityBucket(label: string): PriorityBucket {
  if (label === 'High') return 'P1'
  if (label === 'Medium') return 'P2'
  return 'P3'
}

export function toTechnicalWording(clientQuestion: string): string {
  const q = clientQuestion.trim()
  if (/payment/i.test(q)) return 'Specify the required payment gateway integration, supported currencies, and merchant account status.'
  if (/platform|tech stack|wordpress|shopify/i.test(q)) return 'Confirm target platform/CMS or custom tech stack constraints.'
  if (/hosting|domain/i.test(q)) return 'Clarify hosting provider, domain ownership, and provisioning responsibility.'
  if (/page/i.test(q)) return 'Define exact page count, sitemap, and required templates.'
  if (/content|text|images|logo/i.test(q)) return 'Confirm content, copywriting, and media asset ownership and delivery timeline.'
  if (/date|deadline|milestone|live by/i.test(q)) return 'Confirm hard launch date, intermediate milestones, and dependency start triggers.'
  if (/budget|cost|price/i.test(q)) return 'Confirm approved budget ceiling, currency, and fixed vs. flexible scope.'
  if (/user|audience|role|log in/i.test(q)) return 'Specify target user personas, authentication method, and role-based permissions.'
  if (/revision/i.test(q)) return 'Define included revision rounds and change-request process.'
  if (/support|maintenance/i.test(q)) return 'Specify post-launch SLA, maintenance scope, and support duration.'
  if (/accessibility|wcag|privacy|cookie/i.test(q)) return 'Confirm WCAG accessibility level and privacy/cookie compliance requirements.'
  return `Clarify technical/scope specification: ${q.replace(/\?$/, '')}.`
}

const VAGUE_REPLY_RE = /\b(maybe|not sure|tbd|later|we'll see|don't know|idk|whatever|up to you)\b/i

export function Questions({
  projectName,
  onShare,
  questions,
  selectedIds,
  onToggleSelect,
  onUpdateQuestion,
  onAddQuestion,
  clarificationLog,
  onRecordClarification,
  clientResponses = [],
  publishedBriefs = [],
  focusedQuestionId = null,
  onReviewInCollaboration,
}: {
  projectName: string
  onShare: () => void
  questions: ClarificationQuestion[]
  selectedIds: Record<string, boolean>
  onToggleSelect: (id: string) => void
  onUpdateQuestion: (id: string, text: string) => void
  onAddQuestion: (text: string) => void
  clarificationLog: ClarificationLogEntry[]
  onRecordClarification: (entry: ClarificationLogEntry, questionId: string) => void
  clientResponses?: ClientClarificationResponse[]
  publishedBriefs?: PublishedBrief[]
  focusedQuestionId?: string | null
  onReviewInCollaboration?: (responseId: string) => void
}) {
  const [wordingMode, setWordingMode] = useState<QuestionWordingMode>('technical')
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityBucket>('all')
  const [copied, setCopied] = useState<string | null>(null)
  const [newQ, setNewQ] = useState('')
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null)
  const [replyDraft, setReplyDraft] = useState('')
  const [replyError, setReplyError] = useState<string | null>(null)

  const getDisplayText = (q: ClarificationQuestion) =>
    wordingMode === 'technical' ? toTechnicalWording(q.question) : q.question

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600)
    } catch {
      // ignore
    }
  }

  const selectedQuestions = questions.filter((q) => selectedIds[q.id] !== false)

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newQ.trim()
    if (!trimmed) return
    onAddQuestion(trimmed)
    setNewQ('')
  }

  const handleSaveReply = (q: ClarificationQuestion) => {
    const trimmed = replyDraft.trim()
    if (!trimmed) {
      setReplyError('Paste the client reply before saving.')
      return
    }
    if (VAGUE_REPLY_RE.test(trimmed)) {
      setReplyError('This reply still contains vague language (e.g. "maybe", "TBD"). Keep the item Unclear or ask for a concrete decision.')
      return
    }
    setReplyError(null)
    onRecordClarification(
      {
        id: `${q.id}-${Date.now()}`,
        questionId: questionStableId(q),
        questionKey: q.qkey,
        question: getDisplayText(q),
        clientReply: trimmed,
        previousStatus: 'Unclear / Missing',
        updatedStatus: 'Clarified by client',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      q.id,
    )
    setReplyDraft('')
    setReplyOpenId(null)
  }

  let index = 0

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <WorkspacePageBanner title="Clarification Questions" description="Prioritised by scope impact, dependency impact, and rework risk." projectName={projectName} Icon={MessageCircleQuestion} onShare={onShare} />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE5F2] bg-white p-2 dark:border-white/10 dark:bg-card">
        {/* Segmented control: Technical | Client-friendly */}
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Question wording mode" className="inline-flex rounded-lg border border-[#DCE5F2] bg-[#F6F8FB] p-0.5 dark:border-white/10 dark:bg-background">
            {(
              [
                ['technical', 'Technical'],
                ['client', 'Client-friendly'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={wordingMode === id}
                onClick={() => setWordingMode(id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                  wordingMode === id ? 'bg-[#0B1F3A] text-white' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="mx-1 hidden h-6 w-px bg-[#DCE5F2] sm:block dark:bg-white/10" aria-hidden="true" />
          <div className="inline-flex rounded-lg border border-[#DCE5F2] bg-[#F6F8FB] p-0.5 dark:border-white/10 dark:bg-background" role="group" aria-label="Filter by priority">
            {(['all', 'P1', 'P2', 'P3'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                  priorityFilter === p ? 'bg-[#EDF1FF] text-[#3B5BDB]' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {p === 'all' ? 'All' : p}
              </button>
            ))}
          </div>
        </div>

        {questions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <ToolbarButton
              onClick={() =>
                copy(
                  'selected',
                  selectedQuestions.map((q, i) => `${i + 1}. ${getDisplayText(q)}`).join('\n'),
                )
              }
            >
              {copied === 'selected' ? <Check className="size-3.5 text-confirmed" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
              {copied === 'selected' ? 'Copied' : `Copy selected (${selectedQuestions.length})`}
            </ToolbarButton>
            <ToolbarButton onClick={() => copy('all', questions.map((q, i) => `${i + 1}. ${getDisplayText(q)}`).join('\n'))}>
              {copied === 'all' ? <Check className="size-3.5 text-confirmed" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
              {copied === 'all' ? 'Copied' : 'Copy all'}
            </ToolbarButton>
          </div>
        )}
      </div>

      {questions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-hairline">
          <MessageSquareText className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-navy">No clarification questions generated</p>
          <p className="max-w-md text-xs text-muted-foreground">
            Add a custom question below if you still want to confirm details with the client.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-hairline">
          {(['P1', 'P2', 'P3'] as const)
            .filter((p) => priorityFilter === 'all' || priorityFilter === p)
            .map((p) => {
              const items = questions.filter((q) => toPriorityBucket(q.priority_label) === p)
              if (items.length === 0) return null
              return (
                <section key={p} aria-labelledby={`prio-${p}`} className={cn('grid border-b border-[#DCE5F2] last:border-b-0 dark:border-white/10 md:grid-cols-[minmax(150px,20%)_1fr]', p === 'P1' ? 'bg-rose-50/35 dark:bg-rose-400/[0.03]' : p === 'P2' ? 'bg-amber-50/35 dark:bg-amber-400/[0.03]' : 'bg-white dark:bg-card')}>
                  <header className={cn('flex items-center gap-2.5 border-b border-[#DCE5F2] px-4 py-3 md:flex-col md:items-start md:gap-1 md:border-b-0 md:border-r md:py-4 dark:border-white/10', p === 'P1' ? 'bg-rose-50/70 dark:bg-rose-400/[0.06]' : p === 'P2' ? 'bg-amber-50/70 dark:bg-amber-400/[0.06]' : 'bg-[#F6F8FB] dark:bg-background')}>
                    <span className="flex items-center gap-2">
                      <span className={cn('h-3.5 w-0.5 rounded-full', PRIORITY[p].bar)} aria-hidden="true" />
                      <span className={cn('font-mono text-sm font-semibold', PRIORITY[p].text)}>{p}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">· {items.length}</span>
                    </span>
                    <h3 id={`prio-${p}`} className="text-xs text-muted-foreground md:pl-2.5">
                      {PRIORITY[p].label}
                    </h3>
                  </header>
                  <ol className="divide-y divide-[#E6EDF6] dark:divide-white/10">
                    {items.map((q) => {
                      index += 1
                      const included = selectedIds[q.id] !== false
                      const isReplying = replyOpenId === q.id
                      const display = getDisplayText(q)
                      const hasAcceptedPortalResponse = clientResponses.some(
                        (r) => r.status === 'accepted' && responseMatchesQuestion(r, q, display),
                      )
                      return (
                        <li key={q.id} className={cn('flex flex-col gap-2 px-4 py-3 sm:px-5', !included && 'opacity-55')}>
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={() => onToggleSelect(q.id)}
                              aria-label={`Include question ${index} in export`}
                              className="mt-1.5 size-4 rounded border-border accent-navy"
                            />
                            <span className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">{String(index).padStart(2, '0')}</span>
                            <div className="flex flex-1 flex-col gap-1.5">
                              {wordingMode === 'client' ? (
                                <input
                                  type="text"
                                  value={q.question}
                                  onChange={(e) => onUpdateQuestion(q.id, e.target.value)}
                                  aria-label={`Question ${index}`}
                                  className="w-full rounded border border-transparent bg-transparent text-[14px] font-medium text-navy hover:border-border focus:border-primary focus:bg-background/50 focus:px-2 focus:outline-none"
                                />
                              ) : (
                                <p className="text-[14px] font-medium text-navy">{display}</p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                <span
                                  className="font-mono"
                                  title="Priority Score = Scope impact (1-3) + Dependency impact (1-3) + Rework risk (1-3)"
                                >
                                  P={q.priority_score}/9 (S:{q.scope_impact} D:{q.dependency_impact} R:{q.rework_risk})
                                </span>
                                {q.linked_item_id && (
                                  <span className="rounded-[3px] bg-ice px-1.5 py-px font-mono text-[10px] text-highlight">
                                    {q.linked_item_id}
                                  </span>
                                )}
                                {(() => {
                                  const matchingResponses = clientResponses
                                    .filter((r) => responseMatchesQuestion(r, q, display))
                                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                                  const portalResp =
                                    matchingResponses.find((r) => r.status === 'accepted') ??
                                    matchingResponses.find((r) => r.status === 'needs_clarification') ??
                                    matchingResponses[0]
                                  const isShared = publishedBriefs.some((b) =>
                                    b.sharedQuestions.some((sq) => questionMatchesId(q, sq.id) || sq.question === q.question),
                                  )
                                  const hasManual = clarificationLog.some(
                                    (l) =>
                                      questionMatchesId(q, l.questionId) ||
                                      (Boolean(q.qkey) && l.questionKey === q.qkey) ||
                                      l.question === q.question ||
                                      l.question === display,
                                  )
                                  const lifecycle = portalResp
                                    ? portalResp.status === 'accepted'
                                      ? 'Resolved'
                                      : portalResp.status === 'needs_clarification'
                                        ? 'Needs further clarification'
                                        : 'Answered — pending review'
                                    : hasManual
                                      ? 'Resolved'
                                      : isShared
                                        ? 'Awaiting client response'
                                        : 'Not shared'
                                  return (
                                    <span
                                      className={cn(
                                        'rounded-full px-2 py-0.5 text-[10px] font-medium',
                                        lifecycle === 'Resolved'
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : lifecycle === 'Answered — pending review'
                                            ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                            : lifecycle === 'Needs further clarification'
                                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                              : 'bg-muted text-muted-foreground',
                                      )}
                                    >
                                      {lifecycle}
                                    </span>
                                  )
                                })()}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isReplying) {
                                      setReplyOpenId(null)
                                    } else {
                                      if (hasAcceptedPortalResponse) return
                                      const existing = clarificationLog.find(
                                        (l) =>
                                          questionMatchesId(q, l.questionId) ||
                                          (Boolean(q.qkey) && l.questionKey === q.qkey) ||
                                          l.id.startsWith(`${q.id}-`) ||
                                          l.question === q.question ||
                                          l.question === display,
                                      )
                                      setReplyDraft(existing?.clientReply ?? '')
                                      setReplyOpenId(q.id)
                                    }
                                    setReplyError(null)
                                  }}
                                  className="inline-flex items-center gap-1 text-primary hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                                  disabled={hasAcceptedPortalResponse}
                                >
                                  <MessageSquarePlus className="size-3" aria-hidden="true" />
                                  {hasAcceptedPortalResponse
                                    ? 'Resolved — answer recorded'
                                    : isReplying
                                      ? 'Cancel'
                                      : 'Log client reply'}
                                </button>
                              </div>
                              {(() => {
                                const matchingResponses = clientResponses
                                  .filter((r) => responseMatchesQuestion(r, q, display))
                                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                                const manualLog = clarificationLog.find(
                                  (l) =>
                                    questionMatchesId(q, l.questionId) ||
                                    (Boolean(q.qkey) && l.questionKey === q.qkey) ||
                                    l.question === q.question ||
                                    l.question === display,
                                )
                                if (matchingResponses.length === 0 && !manualLog) return null
                                return (
                                  <div className="mt-2 flex flex-col gap-2">
                                    {matchingResponses.map((resp) => (
                                      <div
                                        key={resp.id}
                                        className={cn(
                                          'rounded-lg border bg-background/70 p-2.5 text-xs',
                                          resp.status === 'accepted'
                                            ? 'border-emerald-500/40 bg-emerald-500/5'
                                            : questionMatchesId(q, focusedQuestionId)
                                              ? 'border-primary ring-1 ring-primary/30'
                                              : 'border-border',
                                        )}
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                          <span>
                                            Source: Client Portal · {new Date(resp.createdAt).toLocaleString()} ·{' '}
                                            {resp.status === 'accepted'
                                              ? 'Accepted'
                                              : resp.status === 'needs_clarification'
                                                ? 'Further clarification requested'
                                                : 'Pending freelancer review'}
                                          </span>
                                          {onReviewInCollaboration && (
                                            <button
                                              type="button"
                                              onClick={() => onReviewInCollaboration(resp.id)}
                                              className="font-medium text-primary hover:underline"
                                            >
                                              {resp.status === 'accepted' ? 'View in Client Collaboration →' : 'Review in Client Collaboration →'}
                                            </button>
                                          )}
                                        </div>
                                        <p className="mt-1 text-foreground">{resp.answerText}</p>
                                      </div>
                                    ))}
                                    {manualLog && (
                                      <div className="rounded-lg border border-border bg-background/70 p-2.5 text-xs">
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                          <span>Recorded clarification · {manualLog.timestamp}</span>
                                        </div>
                                        <p className="mt-1 text-foreground">{manualLog.clientReply}</p>
                                      </div>
                                    )}
                                  </div>
                                )
                              })()}
                            </div>
                            <button
                              type="button"
                              onClick={() => copy(q.id, display)}
                              aria-label={`Copy question ${index}`}
                              className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-ice hover:text-primary"
                            >
                              {copied === q.id ? <Check className="size-3.5 text-confirmed" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                            </button>
                          </div>

                          {isReplying && !hasAcceptedPortalResponse && (
                            <div className="ml-8 flex flex-col gap-2 rounded-md border border-border bg-background/70 p-3">
                              <label htmlFor={`reply-${q.id}`} className="text-xs font-medium text-navy">
                                Paste client&apos;s answer
                              </label>
                              <textarea
                                id={`reply-${q.id}`}
                                rows={2}
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                placeholder="e.g. Launch date is firm: 14 March 2027."
                                className="w-full rounded border border-border bg-card p-2 text-xs text-navy focus:border-primary focus:outline-none"
                              />
                              {replyError && <p className="text-xs text-missing">{replyError}</p>}
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleSaveReply(q)}
                                  className="inline-flex h-7 items-center rounded bg-navy px-3 text-xs font-medium text-primary-foreground hover:bg-navy/90"
                                >
                                  Save clarification
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                </section>
              )
            })}
        </div>
      )}

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={newQ}
          onChange={(e) => setNewQ(e.target.value)}
          placeholder="Add a custom question for the client..."
          aria-label="New clarification question"
          className="h-9 flex-1 rounded-md border border-border bg-card px-3 text-sm text-navy placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newQ.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-navy px-3.5 text-xs font-medium text-primary-foreground hover:bg-navy/90 disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add question
        </button>
      </form>

      {clarificationLog.length > 0 && (
        <section className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <h3 className="eyebrow mb-3 text-navy">Clarification audit trail ({clarificationLog.length})</h3>
          <ul className="divide-y divide-border text-xs">
            {clarificationLog.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 py-2.5">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="font-medium text-navy">{entry.question}</span>
                  <span className="font-mono text-[10px]">{entry.timestamp}</span>
                </div>
                <p className="text-confirmed">Client reply: &ldquo;{entry.clientReply}&rdquo;</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
