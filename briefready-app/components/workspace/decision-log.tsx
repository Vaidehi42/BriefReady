'use client'

import { useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown, Clock, History, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import { approvalLabel, type DecisionApprovalStatus, type DecisionRecord } from '@/lib/workspace-data'
import { cn } from '@/lib/utils'

const STATUS_OPTIONS: DecisionApprovalStatus[] = ['client_confirmed', 'approved', 'pending_approval', 'proposed']

const STATUS_CLASS: Record<DecisionApprovalStatus, string> = {
  client_confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-300 dark:border-emerald-400/20',
  approved: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-400/10 dark:text-blue-200 dark:border-blue-400/20',
  pending_approval: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-400/10 dark:text-amber-200 dark:border-amber-400/20',
  proposed: 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-white/5 dark:text-slate-300 dark:border-white/10',
}

export interface DecisionFormValues {
  title: string
  description: string
  previousValue: string
  currentValue: string
  approvalStatus: DecisionApprovalStatus
  requirementIds: string[]
}

const EMPTY_FORM: DecisionFormValues = {
  title: '',
  description: '',
  previousValue: '',
  currentValue: '',
  approvalStatus: 'pending_approval',
  requirementIds: [],
}

export function DecisionLog({
  decisions,
  analysis,
  author,
  onSave,
  onSelectRequirement,
}: {
  decisions: DecisionRecord[]
  analysis: AnalyzeResponse | null
  author: string
  onSave: (values: DecisionFormValues, existingId?: string) => void
  onSelectRequirement: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | DecisionApprovalStatus>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<DecisionFormValues>(EMPTY_FORM)
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return decisions
      .filter((decision) => {
        if (statusFilter !== 'all' && decision.approvalStatus !== statusFilter) return false
        if (q && !`${decision.title} ${decision.description} ${decision.currentValue} ${decision.previousValue} ${decision.author}`.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
  }, [decisions, query, statusFilter])

  const openAdd = () => {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, approvalStatus: 'pending_approval' })
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (decision: DecisionRecord) => {
    setEditingId(decision.id)
    setForm({
      title: decision.title,
      description: decision.description,
      previousValue: decision.previousValue,
      currentValue: decision.currentValue,
      approvalStatus: decision.approvalStatus,
      requirementIds: decision.requirementIds,
    })
    setFormError(null)
    setFormOpen(true)
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.title.trim()) {
      setFormError('Add a decision title.')
      return
    }
    if (!form.currentValue.trim()) {
      setFormError('Add the current decision value.')
      return
    }
    onSave(
      {
        ...form,
        title: form.title.trim(),
        currentValue: form.currentValue.trim(),
        previousValue: form.previousValue.trim(),
      },
      editingId ?? undefined,
    )
    setFormOpen(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const items = analysis?.items ?? []

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <section className="relative overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-[11px] font-medium text-blue-100/85">
              <span>Projects</span><span aria-hidden="true">›</span><span className="text-white">Decision Log</span>
            </nav>
            <h1 className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Decision Log</h1>
            <p className="mt-1 text-[13px] leading-snug text-blue-50/90">Track confirmed project decisions and their revisions.</p>
          </div>
          <button type="button" onClick={openAdd} className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-blue-300/20 bg-[#0649F5] px-3 text-xs font-semibold text-white hover:bg-[#1558FF] sm:self-center">
            <Plus className="size-4" aria-hidden="true" /> Add decision
          </button>
        </div>
      </section>

      <div className="rounded-lg border border-[#DCE5F2] bg-white/80 px-3.5 py-2 text-[11px] text-[#607791] dark:border-white/10 dark:bg-card/80 dark:text-slate-400">
        Manual freelancer decisions stay Pending approval. Only client-confirmed evidence or an accepted client response is marked Client confirmed.
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[#DCE5F2] bg-white px-3 py-2.5 dark:border-white/10 dark:bg-card">
        <label className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search decisions..."
            aria-label="Search decisions"
            className="h-9 w-full rounded-lg border border-border bg-input pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground"
          />
        </label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | DecisionApprovalStatus)}
          aria-label="Filter decisions by status"
          className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
        >
          <option value="all">All statuses ({decisions.length})</option>
          {STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>{approvalLabel(status)} ({decisions.filter((d) => d.approvalStatus === status).length})</option>
          ))}
        </select>
      </div>

      {formOpen && (
        <form onSubmit={submit} className="flex flex-col gap-3 rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">{editingId ? 'Edit decision' : 'New decision'}</h2>
            <button type="button" onClick={() => setFormOpen(false)} aria-label="Close decision form" className="text-muted-foreground hover:text-foreground"><X className="size-4" aria-hidden="true" /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
              Decision title
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Payment method" className="h-9 rounded-md border border-border bg-input px-3 text-sm font-normal text-foreground" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
              Approval status
              <select value={form.approvalStatus} onChange={(e) => setForm({ ...form, approvalStatus: e.target.value as DecisionApprovalStatus })} className="h-9 rounded-md border border-border bg-input px-3 text-sm font-normal text-foreground">
                {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{approvalLabel(status)}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
              Previous decision
              <input value={form.previousValue} onChange={(e) => setForm({ ...form, previousValue: e.target.value })} placeholder="e.g. Unresolved" className="h-9 rounded-md border border-border bg-input px-3 text-sm font-normal text-foreground" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
              Current decision
              <input value={form.currentValue} onChange={(e) => setForm({ ...form, currentValue: e.target.value })} placeholder="e.g. Online payments only" className="h-9 rounded-md border border-border bg-input px-3 text-sm font-normal text-foreground" />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs font-medium text-foreground">
            Description
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Why was this decision made, and what does it affect?" className="rounded-md border border-border bg-input p-2.5 text-sm font-normal text-foreground" />
          </label>
          <div>
            <p className="text-xs font-medium text-foreground">Linked requirements</p>
            <div className="mt-1.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              {items.length === 0 && <span className="text-[11px] text-muted-foreground">No requirements available.</span>}
              {items.map((item) => {
                const selected = form.requirementIds.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setForm({ ...form, requirementIds: selected ? form.requirementIds.filter((id) => id !== item.id) : [...form.requirementIds, item.id] })}
                    className={cn('rounded border px-2 py-1 text-[11px]', selected ? 'border-[#1D4ED8] bg-[#DBEAFE] text-[#1D4ED8] dark:bg-blue-400/10' : 'border-border bg-card text-muted-foreground')}
                  >
                    {item.id}: {item.text.slice(0, 50)}
                  </button>
                )
              })}
            </div>
          </div>
          {formError && <p role="alert" className="text-xs text-destructive">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="h-9 rounded-md border border-border bg-card px-3 text-xs text-foreground">Cancel</button>
            <button type="submit" className="h-9 rounded-md bg-[#1D4ED8] px-4 text-xs font-medium text-white hover:bg-[#1E40AF]">{editingId ? 'Save revision' : 'Add decision'}</button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-[14px] border border-[#DCE5F2] bg-white px-5 py-10 text-center dark:border-white/10 dark:bg-card">
          <p className="text-sm font-medium text-foreground">{decisions.length === 0 ? 'No decisions recorded yet' : 'No decisions match the current filters'}</p>
          <p className="mt-1 text-xs text-muted-foreground">Decisions appear automatically when a contradiction is resolved, a clarification is accepted or a scope change is accepted. You can also add one manually.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((decision) => {
            const linked = decision.requirementIds
              .map((id) => items.find((item) => item.id === id))
              .filter((item): item is NonNullable<typeof item> => Boolean(item))
            const historyOpen = Boolean(expandedHistory[decision.id])
            return (
              <li key={decision.id} className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">{decision.title}</h3>
                      <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold', STATUS_CLASS[decision.approvalStatus])}>
                        {decision.approvalStatus === 'client_confirmed' ? <CheckCircle2 className="size-3" aria-hidden="true" /> : <Clock className="size-3" aria-hidden="true" />}
                        {approvalLabel(decision.approvalStatus)}
                      </span>
                    </div>
                    {decision.description && <p className="mt-1 text-xs text-muted-foreground">{decision.description}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => openEdit(decision)} className="inline-flex h-7 items-center gap-1 rounded border border-border bg-card px-2 text-[11px] text-foreground hover:bg-accent"><Pencil className="size-3" aria-hidden="true" /> Edit</button>
                  </div>
                </div>

                <dl className="mt-3 grid gap-2 rounded-lg border border-border bg-input/60 p-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Previous decision</dt>
                    <dd className="mt-0.5 text-foreground">{decision.previousValue || 'Not specified'}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Current decision</dt>
                    <dd className="mt-0.5 font-medium text-foreground">{decision.currentValue}</dd>
                  </div>
                </dl>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
                  <span>Author: <strong className="font-medium text-foreground">{decision.author}</strong> ({decision.authorRole})</span>
                  <span>Updated: {new Date(decision.updatedAt).toLocaleString()}</span>
                  <button
                    type="button"
                    onClick={() => setExpandedHistory((prev) => ({ ...prev, [decision.id]: !prev[decision.id] }))}
                    aria-expanded={historyOpen}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <History className="size-3" aria-hidden="true" />
                    Decision history ({decision.history.length})
                    <ChevronDown className={cn('size-3 transition-transform', historyOpen && 'rotate-180')} aria-hidden="true" />
                  </button>
                </div>

                {(linked.length > 0 || decision.sourceRefs.length > 0) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {linked.map((item) => (
                      <button key={item.id} type="button" onClick={() => onSelectRequirement(item.id)} className="rounded border border-[#DCE5F2] bg-[#F8FAFD] px-2 py-1 text-[11px] text-[#315C91] hover:bg-[#EAF2FF] dark:border-white/10 dark:bg-white/5 dark:text-blue-200">
                        Linked requirement · {item.id}
                      </button>
                    ))}
                    {decision.sourceRefs.map((ref, index) => (
                      <span key={`${ref.source_id}-${index}`} className="rounded border border-border bg-card px-2 py-1 text-[11px] italic text-muted-foreground">
                        {ref.source_name}{ref.locator ? ` · ${ref.locator}` : ''}{ref.quote ? `: “${ref.quote.slice(0, 70)}${ref.quote.length > 70 ? '...' : ''}”` : ''}
                      </span>
                    ))}
                  </div>
                )}

                {historyOpen && (
                  <ol className="mt-2.5 space-y-1.5 border-l-2 border-[#DCE5F2] pl-3 text-[11px] dark:border-white/10">
                    {[...decision.history].reverse().map((rev) => (
                      <li key={rev.id} className="text-muted-foreground">
                        <span className="font-medium text-foreground">{new Date(rev.timestamp).toLocaleString()}</span> · {rev.author} · {approvalLabel(rev.approvalStatus)}
                        <span className="block">“{rev.previousValue || 'Not specified'}” → “{rev.currentValue || '—'}”{rev.note ? ` — ${rev.note}` : ''}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-[11px] text-muted-foreground">Decisions are stored with the project ({author} is the current author for manual edits).</p>
    </div>
  )
}
