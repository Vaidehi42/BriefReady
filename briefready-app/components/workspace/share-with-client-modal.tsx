'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, Link2, Loader2, ShieldOff, Users, X } from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import { questionStableId } from '@/lib/question-ids'
import {
  createClientInvitation,
  loadProjectCollaborationBundle,
  publishClientBrief,
  revokeClientInvitation,
  type ClientInvitation,
} from '@/lib/supabase/client-portal-repository'

interface ShareWithClientModalProps {
  open: boolean
  onClose: () => void
  projectId: string | null
  ownerId: string
  projectName: string
  projectDescription: string
  versionNumber: number
  analysis: AnalyzeResponse
  deliverables: Array<{ id: string; title: string }>
  isDemo: boolean
}

export function ShareWithClientModal({
  open,
  onClose,
  projectId,
  ownerId,
  projectName,
  projectDescription,
  versionNumber,
  analysis,
  deliverables,
  isDemo,
}: ShareWithClientModalProps) {
  const [modalTab, setModalTab] = useState<'invite' | 'access'>('invite')
  const [clientEmail, setClientEmail] = useState('')
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Record<string, boolean>>({})
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invitations, setInvitations] = useState<ClientInvitation[]>([])
  const [loadingInvites, setLoadingInvites] = useState(false)
  const [publishedVersion, setPublishedVersion] = useState(versionNumber)
  const [hasPublishedBrief, setHasPublishedBrief] = useState(false)

  useEffect(() => {
    if (!open) return
    const defaults: Record<string, boolean> = {}
    for (const q of analysis.questions ?? []) {
      defaults[q.id] = true
    }
    setSelectedQuestionIds(defaults)
    setInviteLink(null)
    setError(null)
    setPublishedVersion(versionNumber)
    setHasPublishedBrief(false)

    if (projectId && !isDemo) {
      setLoadingInvites(true)
      void loadProjectCollaborationBundle(projectId)
        .then((bundle) => {
          setInvitations(bundle.invitations)
          const latestVersion = bundle.briefs.reduce((max, b) => Math.max(max, b.versionNumber), 0)
          setHasPublishedBrief(bundle.briefs.length > 0)
          // Publishing creates a new immutable snapshot. Never reuse an old version number.
          setPublishedVersion(Math.max(versionNumber, latestVersion + 1))
        })
        .catch(() => setInvitations([]))
        .finally(() => setLoadingInvites(false))
    }
  }, [open, projectId, isDemo, analysis.questions])

  if (!open) return null

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo || !projectId) {
      setError('Save this project to your account first before inviting a client.')
      return
    }
    const email = clientEmail.trim().toLowerCase()
    if (!email || !email.includes('@')) {
      setError('Enter a valid client email address.')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const sharedQuestions = (analysis.questions ?? [])
        .filter((q) => selectedQuestionIds[q.id])
        .map((q: any) => ({
          id: questionStableId(q),
          question: q.question,
          client_friendly: q.client_friendly || q.client_question || q.question,
          priority: q.priority || q.impact || 'medium',
        }))

      const briefAny = analysis.brief as any
      const published = await publishClientBrief({
        projectId,
        ownerId,
        versionNumber: publishedVersion,
        title: projectName,
        objective: briefAny?.summary || briefAny?.objective || projectDescription,
        scopeSummary: (Array.isArray(briefAny?.in_scope) ? briefAny.in_scope.join(' • ') : briefAny?.scope) || projectDescription,
        requirements: analysis.items
          .filter((i) => i.status === 'Confirmed' || i.status === 'Unclear')
          .map((i) => ({ id: i.id, category: i.category, text: i.text, status: i.status })),
        deliverables,
        budgetText: briefAny?.budget_note || briefAny?.budget || null,
        timelineText: briefAny?.timeline_note || briefAny?.timeline || null,
        revisionPolicy: briefAny?.revision_note || briefAny?.revisions || null,
        assumptions: briefAny?.open_questions ?? briefAny?.assumptions ?? [],
        sharedQuestions,
      })

      const { invitation, token } = await createClientInvitation({
        projectId,
        ownerId,
        clientEmail: email,
        publishedBriefId: published.id,
      })

      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      setInviteLink(`${origin}/invite/${token}`)
      setInvitations((prev) => [invitation, ...prev])
      setHasPublishedBrief(true)
      setPublishedVersion(publishedVersion + 1)
      setClientEmail('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create client invitation.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopy = async () => {
    if (!inviteLink) return
    await navigator.clipboard.writeText(inviteLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleRevoke = async (id: string) => {
    try {
      await revokeClientInvitation(id)
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === id ? { ...inv, revokedAt: new Date().toISOString() } : inv)),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke invitation.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-base font-semibold">Share with Client</h2>
            <p className="text-xs text-muted-foreground">
              {projectName} · {hasPublishedBrief ? `Next published snapshot: v${publishedVersion}` : `Publish brief v${publishedVersion}`}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal" className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-3 flex gap-2 border-b border-border pb-3 text-xs">
          <button
            type="button"
            onClick={() => setModalTab('invite')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${modalTab === 'invite' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}
          >
            <Link2 className="size-3.5" />
            Create Invitation
          </button>
          <button
            type="button"
            onClick={() => setModalTab('access')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${modalTab === 'access' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}
          >
            <Users className="size-3.5" />
            Manage Access ({invitations.length})
          </button>
        </div>

        {error && <p className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        {modalTab === 'invite' ? (
          <form onSubmit={handleGenerateInvite} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Client email address</label>
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="client@company.com"
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>

            {(analysis.questions ?? []).length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium">Clarification questions to share</p>
                <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-background p-2.5">
                  {(analysis.questions ?? []).map((q) => (
                    <label key={q.id} className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedQuestionIds[q.id])}
                        onChange={(e) =>
                          setSelectedQuestionIds((prev) => ({ ...prev, [q.id]: e.target.checked }))
                        }
                        className="mt-0.5 rounded border-border"
                      />
                      <span className="text-foreground">{(q as any).client_friendly || (q as any).client_question || q.question}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="size-3.5 animate-spin" /> : <Link2 className="size-3.5" />}
              {hasPublishedBrief ? `Publish updated brief v${publishedVersion}` : `Publish Brief v${publishedVersion}`} &amp; Generate Link
            </button>
            {hasPublishedBrief && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                This creates a new active snapshot. Earlier published versions and client approvals stay unchanged.
              </p>
            )}

            {inviteLink && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Secure single-use invitation link ready:</p>
                <div className="flex items-center gap-2">
                  <input type="text" readOnly value={inviteLink} className="h-8 flex-1 rounded border border-border bg-background px-2 font-mono text-[11px]" />
                  <button type="button" onClick={() => void handleCopy()} className="inline-flex h-8 items-center gap-1 rounded bg-primary px-2.5 text-xs font-medium text-primary-foreground">
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </form>
        ) : (
          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
            {loadingInvites ? (
              <p className="py-6 text-center text-xs text-muted-foreground">Loading invitations...</p>
            ) : invitations.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No client invitations created yet.</p>
            ) : (
              invitations.map((inv) => {
                const status = inv.revokedAt ? 'Revoked' : inv.acceptedAt ? 'Accepted' : 'Pending'
                return (
                  <div key={inv.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{inv.clientEmail}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {status} · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                    {!inv.revokedAt && (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(inv.id)}
                        className="inline-flex items-center gap-1 rounded border border-rose-500/30 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-500/10"
                      >
                        <ShieldOff className="size-3" />
                        Revoke
                      </button>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
}
