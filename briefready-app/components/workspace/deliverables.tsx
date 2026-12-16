'use client'

import { useState } from 'react'
import { Check, CheckCircle2, ChevronDown, ClipboardCheck, Copy, Layers3, Plus, Trash2, CircleDashed, Share2, Sparkles, BadgeCheck } from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import { generateAcceptanceCriteria, makeCriterion } from '@/lib/acceptance'
import type { AcceptanceCriterion, DeliverableEntry } from '@/lib/export'
import { cn } from '@/lib/utils'

export function Deliverables({
  deliverables,
  onChange,
  projectName,
  onShare,
  analysis,
  decisions = [],
}: {
  deliverables: DeliverableEntry[]
  onChange: (next: DeliverableEntry[]) => void
  projectName: string
  onShare: () => void
  analysis?: AnalyzeResponse | null
  decisions?: Array<{ id?: string; title: string; currentValue: string; approvalStatus: string; requirementIds?: string[] }>
}) {
  const [newLabel, setNewLabel] = useState('')
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const [newCriterion, setNewCriterion] = useState<Record<number, string>>({})
  const completed = deliverables.filter((item) => item.checked).length
  const completionPct = deliverables.length ? Math.round((completed / deliverables.length) * 100) : 0
  const acceptedCount = deliverables.filter((item) => item.clientAccepted).length

  const toggle = (idx: number) => {
    onChange(deliverables.map((item, i) => (i === idx ? { ...item, checked: !item.checked } : item)))
  }

  const updateLabel = (idx: number, label: string) => {
    onChange(deliverables.map((item, i) => (i === idx ? { ...item, label } : item)))
  }

  const remove = (idx: number) => onChange(deliverables.filter((_, i) => i !== idx))

  const addCustom = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = newLabel.trim()
    if (!trimmed) return
    onChange([...deliverables, { label: trimmed, checked: false, source: 'custom' }])
    setNewLabel('')
  }

  const updateDeliverable = (idx: number, patch: Partial<DeliverableEntry>) => {
    onChange(deliverables.map((item, i) => (i === idx ? { ...item, ...patch } : item)))
  }

  const updateCriteria = (idx: number, criteria: AcceptanceCriterion[]) => {
    updateDeliverable(idx, { criteria })
  }

  const generateCriteria = (idx: number) => {
    if (!analysis) return
    const generated = generateAcceptanceCriteria(deliverables[idx], analysis, deliverables, decisions)
    const existing = deliverables[idx].criteria ?? []
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    const existingTexts = new Set(existing.map((c) => normalize(c.text)))
    const next = [...existing, ...generated.filter((c) => !existingTexts.has(normalize(c.text)))]
    updateCriteria(idx, next)
    setExpanded((prev) => ({ ...prev, [idx]: true }))
  }

  const addCriterion = (idx: number) => {
    const text = (newCriterion[idx] ?? '').trim()
    if (!text) return
    updateCriteria(idx, [...(deliverables[idx].criteria ?? []), makeCriterion(text)])
    setNewCriterion((prev) => ({ ...prev, [idx]: '' }))
  }

  const copyChecklist = async () => {
    try {
      const text = deliverables
        .map((item) => {
          const lines = [`- [${item.checked ? 'x' : ' '}] ${item.label}${item.source === 'custom' ? ' (added)' : ''}${item.clientAccepted ? ' (client accepted)' : ''}`]
          for (const criterion of item.criteria ?? []) {
            if (!criterion.approved) continue
            lines.push(`  - [${criterion.satisfied ? 'x' : ' '}] ${criterion.text}`)
          }
          return lines.join('\n')
        })
        .join('\n')
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard access can be unavailable in insecure contexts.
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <section aria-labelledby="deliverables-banner-title" className="relative isolate overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <svg aria-hidden="true" viewBox="0 0 900 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-90">
          <path d="M345 202C518 184 618 148 715 96c72-39 121-86 185-102v210H345Z" fill="#0A3B78" fillOpacity=".42" />
          <path d="M424 205c141-27 227-74 310-127 68-43 108-75 166-89" fill="none" stroke="#2B75CE" strokeOpacity=".42" strokeWidth="2" />
          <path d="M526 204c114-35 186-80 262-134 46-33 82-60 121-74" fill="none" stroke="#4D91E4" strokeOpacity=".26" strokeWidth="1.2" />
          <path d="M640 204c82-38 142-85 208-137 27-21 45-36 61-48" fill="none" stroke="#75A9E9" strokeOpacity=".2" strokeWidth="1" />
        </svg>
        <div className="relative flex min-h-[76px] flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-blue-100/85 sm:text-[12px]">
              <span>Projects</span><span aria-hidden="true">›</span>
              <span className="max-w-[240px] truncate underline decoration-white/35 underline-offset-2">{projectName}</span><span aria-hidden="true">›</span>
              <span className="text-white">Deliverables checklist</span>
            </nav>
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white shadow-inner"><ClipboardCheck className="size-6" aria-hidden="true" /></span>
              <span className="h-10 w-px shrink-0 bg-blue-100/50" aria-hidden="true" />
              <div className="min-w-0">
                <h1 id="deliverables-banner-title" className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Deliverables checklist</h1>
                <p className="mt-1 text-[13px] leading-snug text-blue-50/90 sm:text-[14px]">Track confirmed deliverables separately from manually added tasks.</p>
              </div>
            </div>
          </div>
          <button type="button" onClick={onShare} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-blue-300/20 bg-[#0649F5] px-4 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(3,17,50,0.24)] transition hover:bg-[#1558FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:self-center">
            <Share2 className="size-4" aria-hidden="true" /> Share with Client
          </button>
        </div>
      </section>

      <section aria-label="Deliverables completion" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-stretch">
        <div className="flex min-h-[72px] items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><CheckCircle2 className="size-5" aria-hidden="true" /></span>
          <div><p className="font-mono text-[24px] font-bold leading-none tabular-nums text-[#0D1F36] dark:text-white">{completed} / {deliverables.length}</p><p className="mt-1 text-[12px] text-[#64748B] dark:text-slate-400">Completed internally</p></div>
        </div>
        <div className="flex min-h-[72px] items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300"><CircleDashed className="size-5" aria-hidden="true" /></span>
          <div><p className="font-mono text-[24px] font-bold leading-none tabular-nums text-[#0D1F36] dark:text-white">{completionPct}%</p><p className="mt-1 text-[12px] text-[#64748B] dark:text-slate-400">Internal completion</p></div>
        </div>
        <div className="flex min-h-[72px] items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-400/10 dark:text-purple-300"><BadgeCheck className="size-5" aria-hidden="true" /></span>
          <div><p className="font-mono text-[24px] font-bold leading-none tabular-nums text-[#0D1F36] dark:text-white">{acceptedCount} / {deliverables.length}</p><p className="mt-1 text-[12px] text-[#64748B] dark:text-slate-400">Client accepted</p></div>
        </div>
        <div className="flex items-center justify-start lg:justify-end">
          <button type="button" onClick={() => void copyChecklist()} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#DCE5F2] bg-white px-4 text-[13px] font-semibold text-[#173554] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition hover:bg-[#F8FAFD] focus-visible:outline-2 focus-visible:outline-[#3975BF] dark:border-white/10 dark:bg-card dark:text-slate-100 dark:hover:bg-white/5">
            {copied ? <Check className="size-4 text-emerald-600" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy checklist'}
          </button>
        </div>
      </section>

      {deliverables.length > 0 && <div className="flex gap-1" aria-label={`${completed} of ${deliverables.length} deliverables complete`} role="img">
        {deliverables.map((item, idx) => <span key={`${item.label}-${idx}`} className={cn('h-2 min-w-0 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none', item.checked ? 'bg-[#1D4ED8]' : 'bg-[#DCE5F2] dark:bg-slate-700')} />)}
      </div>}

      <section aria-label="Deliverables checklist items" className="overflow-hidden rounded-[14px] border border-[#DCE5F2] bg-white shadow-[0_3px_12px_rgba(13,31,54,0.05)] dark:border-white/10 dark:bg-card">
        {deliverables.length > 0 ? (
          <ul className="divide-y divide-[#E7ECF3] dark:divide-white/10">
            {deliverables.map((item, idx) => {
              const criteria = item.criteria ?? []
              const satisfiedCount = criteria.filter((c) => c.satisfied).length
              const approvedCount = criteria.filter((c) => c.approved).length
              const isOpen = Boolean(expanded[idx])
              return (
                <li key={`${item.source}-${idx}`} className="min-w-0 px-4 py-2.5 sm:px-5">
                  <div className="group flex min-w-0 items-start gap-3 sm:items-center">
                    <button type="button" role="checkbox" aria-checked={item.checked} aria-label={`Mark "${item.label}" as ${item.checked ? 'incomplete' : 'complete'}`} onClick={() => toggle(idx)} className={cn('mt-0.5 flex size-[19px] shrink-0 items-center justify-center rounded-[5px] border transition-colors sm:mt-0', item.checked ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white' : 'border-[#AAB9CA] bg-white text-transparent hover:border-[#3975BF] dark:border-slate-500 dark:bg-card')}>
                      {item.checked && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                    </button>
                    <textarea rows={1} value={item.label} ref={(node) => { if (node) { node.style.height = 'auto'; node.style.height = `${node.scrollHeight}px` } }} onChange={(event) => { updateLabel(idx, event.target.value); event.currentTarget.style.height = 'auto'; event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px` }} aria-label="Deliverable item" className={cn('min-h-6 min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-0.5 text-[14px] leading-5 text-[#0D1F36] focus:outline-none dark:text-slate-100', item.checked && 'text-[#718096] line-through decoration-[#94A3B8] dark:text-slate-400')} />
                    <span className={cn('mt-0.5 shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold sm:mt-0', item.source === 'confirmed' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' : 'bg-[#EEF3F8] text-[#64748B] dark:bg-white/5 dark:text-slate-300')}>
                      {item.source === 'confirmed' ? 'Confirmed' : 'User added'}
                    </span>
                    <button type="button" onClick={() => remove(idx)} aria-label={`Delete "${item.label}"`} className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-[#718096] transition hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-[#3975BF] dark:hover:bg-red-400/10 dark:hover:text-red-300 sm:mt-0">
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-8 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1 font-medium text-[#315C91] hover:underline dark:text-blue-200"
                    >
                      <ChevronDown className={cn('size-3.5 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
                      Acceptance criteria
                      {criteria.length > 0 && <span className="rounded bg-[#EEF4FC] px-1.5 py-0.5 font-mono text-[10px] text-[#315C91] dark:bg-white/10 dark:text-blue-200">{satisfiedCount}/{criteria.length} satisfied{approvedCount > 0 ? ` · ${approvedCount} approved` : ''}</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDeliverable(idx, { clientAccepted: !item.clientAccepted })}
                      aria-pressed={Boolean(item.clientAccepted)}
                      className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold', item.clientAccepted ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300' : 'border-border bg-card text-muted-foreground hover:bg-accent')}
                    >
                      <BadgeCheck className="size-3" aria-hidden="true" />
                      {item.clientAccepted ? 'Client accepted' : 'Mark client accepted'}
                    </button>
                  </div>

                  {isOpen && (
                    <div className="mt-2 rounded-lg border border-[#DCE5F2] bg-[#F8FAFD] p-3 dark:border-white/10 dark:bg-input/40">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Acceptance criteria · {satisfiedCount}/{criteria.length} satisfied</p>
                        <button type="button" onClick={() => generateCriteria(idx)} disabled={!analysis} className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-medium text-foreground hover:bg-accent disabled:opacity-50">
                          <Sparkles className="size-3" aria-hidden="true" /> Generate criteria
                        </button>
                      </div>
                      {criteria.length === 0 ? (
                        <p className="mt-2 text-[11px] text-muted-foreground">No acceptance criteria yet. Generate grounded proposals from the analysis, or add your own.</p>
                      ) : (
                        <ul className="mt-2 space-y-1.5">
                          {criteria.map((criterion, cIdx) => (
                            <li key={criterion.id} className="flex items-start gap-2 rounded-md border border-[#E3EAF2] bg-white px-2.5 py-2 text-xs dark:border-white/10 dark:bg-card">
                              <input
                                type="checkbox"
                                checked={criterion.satisfied}
                                onChange={(e) => updateCriteria(idx, criteria.map((c) => (c.id === criterion.id ? { ...c, satisfied: e.target.checked } : c)))}
                                aria-label={`Criterion satisfied: ${criterion.text}`}
                                className="mt-0.5 accent-[#1D4ED8]"
                              />
                              <input
                                value={criterion.text}
                                onChange={(e) => updateCriteria(idx, criteria.map((c) => (c.id === criterion.id ? { ...c, text: e.target.value } : c)))}
                                aria-label="Acceptance criterion text"
                                className="min-w-0 flex-1 border-0 bg-transparent text-xs text-foreground focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => updateCriteria(idx, criteria.map((c) => (c.id === criterion.id ? { ...c, approved: !c.approved } : c)))}
                                aria-pressed={criterion.approved}
                                title={criterion.approved ? 'Approved for client-facing documentation' : 'Proposal: click to approve'}
                                className={cn('shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold', criterion.approved ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' : 'border-border bg-card text-muted-foreground')}
                              >
                                {criterion.approved ? 'Approved' : criterion.source === 'generated' ? 'Proposal' : 'Add to export'}
                              </button>
                              <button type="button" onClick={() => updateCriteria(idx, criteria.filter((c) => c.id !== criterion.id))} aria-label={`Delete criterion ${cIdx + 1}`} className="shrink-0 text-muted-foreground hover:text-destructive">
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="mt-2 flex gap-1.5">
                        <input
                          type="text"
                          value={newCriterion[idx] ?? ''}
                          onChange={(e) => setNewCriterion((prev) => ({ ...prev, [idx]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCriterion(idx) } }}
                          placeholder="Add an acceptance criterion..."
                          aria-label="New acceptance criterion"
                          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-card px-2.5 text-xs text-foreground placeholder:text-muted-foreground"
                        />
                        <button type="button" onClick={() => addCriterion(idx)} disabled={!(newCriterion[idx] ?? '').trim()} className="inline-flex h-8 items-center gap-1 rounded-md bg-[#0D1F36] px-2.5 text-[11px] font-semibold text-white disabled:opacity-50 dark:bg-[#1D4ED8]">
                          <Plus className="size-3.5" aria-hidden="true" /> Add criterion
                        </button>
                      </div>
                      <p className="mt-1.5 text-[10px] text-muted-foreground">Generated criteria are proposals until you approve them. Internal completion is separate from formal client acceptance.</p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="px-5 py-5 text-[13px] text-[#64748B] dark:text-slate-400">No deliverables yet. Add one below to start your checklist.</p>
        )}
        <form onSubmit={addCustom} className="flex flex-col gap-2 border-t border-[#E7ECF3] bg-[#FBFCFE] px-4 py-3 dark:border-white/10 dark:bg-white/[0.02] sm:flex-row sm:px-5">
          <input type="text" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} placeholder="Add a custom deliverable..." aria-label="New deliverable" className="h-10 min-w-0 flex-1 rounded-lg border border-[#DCE5F2] bg-white px-3 text-[13px] text-[#0D1F36] placeholder:text-[#8493A5] focus:border-[#7EA2D0] focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-white/10 dark:bg-background dark:text-foreground dark:focus:ring-blue-400/10" />
          <button type="submit" disabled={!newLabel.trim()} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0D1F36] px-4 text-[12px] font-semibold text-white transition hover:bg-[#173554] disabled:opacity-50 dark:bg-[#1D4ED8] dark:hover:bg-blue-700">
            <Plus className="size-4" aria-hidden="true" /> Add
          </button>
        </form>
      </section>
      <div className="h-10 shrink-0" aria-hidden="true" />
    </div>
  )
}
