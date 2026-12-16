'use client'

import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, FileText, GitBranch, Layers3, ListTree, Quote, Share2, Target, TrendingUp, Zap } from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type AnalyzeResponse } from '@/lib/api'
import { segmentSource, type HighlightSpan } from '@/lib/highlight'
import { shortSourceTitle } from '@/lib/source-types'
import { STATUS_META, STATUS_ORDER, type Status } from '@/lib/status'
import { buildVerificationSummary } from '@/lib/verification'
import { cn } from '@/lib/utils'

const HIGHLIGHT: Record<Status, { idle: string; active: string }> = {
  confirmed: { idle: 'marker-confirmed', active: 'marker-confirmed marker-selected' },
  unclear: { idle: 'marker-unclear', active: 'marker-unclear marker-selected' },
  missing: { idle: 'marker-unclear', active: 'marker-unclear marker-selected' },
  suggested: { idle: 'marker-unclear', active: 'marker-unclear marker-selected' },
}

const PIPELINE_STEPS = [
  'Original request',
  'Requirement extraction',
  'Evidence validation',
  'Ambiguity & contradiction checks',
  'Final classification',
]

export function EvidenceVerification({
  analysis,
  resolvedContradictions = {},
  projectName,
  sourceOpen,
  onShare,
  sources = [],
}: {
  analysis: AnalyzeResponse
  resolvedContradictions?: Record<string, boolean>
  projectName: string
  sourceOpen: boolean
  onShare: () => void
  sources?: Array<{ id: string; name: string }>
}) {
  const { items, contradictions = [], original_text: originalText } = analysis

  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? '')
  const [selectedContradictionId, setSelectedContradictionId] = useState<string | null>(null)
  const [filter, setFilter] = useState<Status | 'all' | 'contradictions'>('all')
  const [sourceFilter, setSourceFilter] = useState<string>('all')
  const [mobilePane, setMobilePane] = useState<'source' | 'requirements'>('requirements')
  const sourceRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const byId = useMemo(() => Object.fromEntries(items.map((r) => [r.id, r])), [items])
  const verification = useMemo(
    () => buildVerificationSummary(analysis, resolvedContradictions),
    [analysis, resolvedContradictions],
  )

  const segments = useMemo(() => {
    const spans: HighlightSpan[] = items
      .filter((r) => r.source_quote && normalizeStatus(r.status) !== 'missing')
      .map((r) => ({
        quote: r.source_quote as string,
        refId: r.id,
        start: r.char_start,
        end: r.char_end,
        priority: 1,
      }))
    for (const c of contradictions) {
      spans.push({ quote: c.quote_a, refId: `contra:${c.id}:a`, start: c.char_start_a, end: c.char_end_a, priority: 2 })
      spans.push({ quote: c.quote_b, refId: `contra:${c.id}:b`, start: c.char_start_b, end: c.char_end_b, priority: 2 })
    }
    return segmentSource(originalText, spans)
  }, [originalText, items, contradictions])

  const sourceOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const source of sources) map.set(source.id, shortSourceTitle(source.name))
    for (const item of items) {
      for (const ref of item.source_refs ?? []) {
        if (!map.has(ref.source_id)) map.set(ref.source_id, shortSourceTitle(ref.source_name, ref.source_type))
      }
    }
    for (const contradiction of contradictions) {
      for (const ref of contradiction.source_refs ?? []) {
        if (!map.has(ref.source_id)) map.set(ref.source_id, shortSourceTitle(ref.source_name, ref.source_type))
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [items, contradictions, sources])

  const visible = items.filter((r) => {
    if (filter === 'contradictions') return false
    if (filter !== 'all' && normalizeStatus(r.status) !== filter) return false
    if (sourceFilter !== 'all') {
      const refs = r.source_refs ?? []
      if (refs.length > 0) return refs.some((ref) => ref.source_id === sourceFilter)
      return normalizeStatus(r.status) !== 'confirmed'
    }
    return true
  })
  const visibleContradictions = sourceFilter === 'all'
    ? contradictions
    : contradictions.filter((c) => {
        const refs = c.source_refs ?? []
        return refs.some((ref) => ref.source_id === sourceFilter)
      })
  const effectiveSelectedId = byId[selectedId] ? selectedId : (visible[0]?.id ?? items[0]?.id ?? '')

  const selectFromList = (id: string) => {
    setFilter('all')
    setSelectedId(id)
    requestAnimationFrame(() =>
      sourceRef.current?.querySelector(`[data-ref="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    )
  }

  const selectFromSource = (id: string) => {
    setFilter('all')
    setSelectedId(id)
    requestAnimationFrame(() =>
      listRef.current?.querySelector(`[data-req="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
    )
  }

  const selectContradiction = (id: string) => {
    setFilter('contradictions')
    setSelectedContradictionId(id)
    requestAnimationFrame(() => {
      const source = sourceRef.current
      const quote = Array.from(source?.querySelectorAll<HTMLElement>('[data-ref]') ?? []).find(
        (element) => element.dataset.ref === `contra:${id}:a`,
      )
      quote?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      listRef.current?.querySelector(`[data-contra="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  const confirmedCount = items.filter((i) => i.status === 'Confirmed').length
  const flaggedCount = items.filter((i) => i.status === 'Unclear' || i.status === 'Missing').length
  const coverage = confirmedCount > 0 ? `${Math.round(analysis.evidence_coverage_pct ?? 0)}%` : 'N/A'
  const blockedItems = verification.items.filter((item) => item.blocked)

  if (items.length === 0 && !originalText) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-14 text-center shadow-hairline">
        <FileText className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm font-medium text-navy">No evidence to explore</p>
        <p className="max-w-md text-xs text-muted-foreground">
          Paste a client request or load the sample demo to inspect extracted requirements and evidence.
        </p>
      </div>
    )
  }

  return (
    <div className="evidence-dashboard flex min-w-0 flex-1 flex-col gap-3">
      <section aria-labelledby="evidence-banner-title" className="relative isolate overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <svg aria-hidden="true" viewBox="0 0 900 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-90">
          <path d="M345 202C518 184 618 148 715 96c72-39 121-86 185-102v210H345Z" fill="#0A3B78" fillOpacity=".42" />
          <path d="M424 205c141-27 227-74 310-127 68-43 108-75 166-89" fill="none" stroke="#2B75CE" strokeOpacity=".42" strokeWidth="2" />
          <path d="M526 204c114-35 186-80 262-134 46-33 82-60 121-74" fill="none" stroke="#4D91E4" strokeOpacity=".26" strokeWidth="1.2" />
          <path d="M640 204c82-38 142-85 208-137 27-21 45-36 61-48" fill="none" stroke="#75A9E9" strokeOpacity=".2" strokeWidth="1" />
        </svg>
        <div className="relative flex min-h-[76px] flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-blue-100/85 sm:text-[12px]">
              <span>Projects</span><ArrowLeft className="size-3 rotate-180" aria-hidden="true" />
              <span className="max-w-[240px] truncate underline decoration-white/35 underline-offset-2">{projectName}</span><ArrowLeft className="size-3 rotate-180" aria-hidden="true" />
              <span className="text-white">Evidence &amp; verification</span>
            </nav>
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white shadow-inner"><Layers3 className="size-6" aria-hidden="true" /></span>
              <span className="h-10 w-px shrink-0 bg-blue-100/50" aria-hidden="true" />
              <div className="min-w-0">
                <h1 id="evidence-banner-title" className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Evidence &amp; verification</h1>
                <p className="mt-1 text-[13px] leading-snug text-blue-50/90 sm:text-[14px]">Trace every claim back to the original request and see how the verification gate checked it.</p>
              </div>
            </div>
          </div>
          <button type="button" onClick={onShare} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-blue-300/20 bg-[#0649F5] px-4 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(3,17,50,0.24)] transition hover:bg-[#1558FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:self-center">
            <Share2 className="size-4" aria-hidden="true" /> Share with Client
          </button>
        </div>
      </section>
      {/* Verification summary (from the old Verification Gate tab) */}
      <section className="rounded-[14px] border border-[#DCE5F2] bg-white px-4 py-3 shadow-[0_3px_12px_rgba(13,31,54,0.045)] dark:border-white/10 dark:bg-card">
        <p className="flex items-center gap-2 text-[14px] font-bold uppercase tracking-[0.045em] text-[#0D1F36] dark:text-white"><GitBranch className="size-4 text-[#264E86] dark:text-blue-200" aria-hidden="true" />Verification pipeline</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-[#172B46] dark:text-slate-100 lg:flex-nowrap">
          {PIPELINE_STEPS.map((step, i, arr) => (
            <div key={step} className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="flex min-h-9 min-w-0 flex-1 items-center justify-center rounded-lg border border-[#DCE5F2] bg-[#F8FAFD] px-2 text-center leading-tight dark:border-white/10 dark:bg-white/[0.025]">{step}</span>
              {i < arr.length - 1 && <span className="text-muted-foreground">→</span>}
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex min-h-[72px] items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-400/10 dark:text-purple-300"><Zap className="size-[18px]" aria-hidden="true" /></span>
          <div className="min-w-0"><p className="text-[11px] text-[#64748B] dark:text-slate-400">Analysis method</p><p className="mt-0.5 text-[13px] font-semibold leading-tight text-[#0D1F36] dark:text-white">{analysis.analysis_mode === 'ai' ? 'AI-assisted (Gemini + Evidence Gate)' : 'Deterministic (In-browser)'}</p></div>
        </div>
        <div className="flex min-h-[72px] items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><CheckCircle2 className="size-[18px]" aria-hidden="true" /></span>
          <div><p className="text-[11px] text-[#64748B] dark:text-slate-400">Accepted (Confirmed)</p><p className="font-mono text-[22px] font-bold leading-none tabular-nums text-emerald-700 dark:text-emerald-300">{confirmedCount}</p></div>
        </div>
        <div className="flex min-h-[72px] items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300"><AlertTriangle className="size-[18px]" aria-hidden="true" /></span>
          <div><p className="text-[11px] text-[#64748B] dark:text-slate-400">Flagged (Unclear / Missing)</p><p className="font-mono text-[22px] font-bold leading-none tabular-nums text-amber-700 dark:text-amber-300">{flaggedCount}</p></div>
        </div>
        <div className="flex min-h-[72px] items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300"><Layers3 className="size-[18px]" aria-hidden="true" /></span>
          <div><p className="text-[11px] text-[#64748B] dark:text-slate-400">Evidence coverage</p><p className="font-mono text-[22px] font-bold leading-none tabular-nums text-[#0D1F36] dark:text-white">{coverage}</p></div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-[12px] font-semibold text-[#475569] dark:text-slate-300"><TrendingUp className="size-4 text-[#315C91]" aria-hidden="true" />Verification readiness</p><p className="font-mono text-[25px] font-bold leading-none tabular-nums text-[#0D1F36] dark:text-white">{verification.verificationReadinessPct}%</p></div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">Supported claims versus unresolved blockers; separate from evidence coverage.</p>
        </div>
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-[12px] font-semibold text-[#475569] dark:text-slate-300"><Target className="size-4 text-[#315C91]" aria-hidden="true" />Requirement clarity</p><p className="font-mono text-[25px] font-bold leading-none tabular-nums text-[#0D1F36] dark:text-white">{verification.clarityPct}%</p></div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">Confirmed requirements among non-suggested items.</p>
        </div>
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(13,31,54,0.04)] dark:border-white/10 dark:bg-card">
          <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-2 text-[12px] font-semibold text-[#475569] dark:text-slate-300"><Zap className="size-4 text-purple-600" aria-hidden="true" />Contradiction resolution</p><p className="font-mono text-[25px] font-bold leading-none tabular-nums text-[#0D1F36] dark:text-white">{verification.contradictionResolutionPct}%</p></div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">Resolved conflicts out of all detected conflicts.</p>
        </div>
      </div>

      {verification.blockers.length > 0 ? (
        <details className="group overflow-hidden rounded-[12px] border border-[#E9D9B6] bg-[#FFFCF6] shadow-[0_2px_8px_rgba(75,59,27,0.035)] dark:border-amber-400/20 dark:bg-amber-400/[0.035]">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 marker:hidden [&::-webkit-details-marker]:hidden">
            <AlertTriangle className="size-[18px] shrink-0 text-[#B7791F] dark:text-amber-300" aria-hidden="true" />
            <span className="min-w-0 flex-1"><span id="verification-blockers-heading" className="block text-[14px] font-semibold text-[#312A1C] dark:text-amber-100">Blocked from final documentation</span><span className="mt-0.5 block text-[11px] leading-relaxed text-[#75664E] dark:text-amber-100/70">{verification.blockers.join(' · ')}</span></span>
            <ChevronDown className="size-4 shrink-0 text-[#8A7655] transition-transform group-open:rotate-180 dark:text-amber-200/70" aria-hidden="true" />
          </summary>
          <div className="border-t border-[#E9D9B6]/80 px-4 py-2.5 dark:border-amber-400/10">
            <div className="min-w-0">
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{verification.blockers.join(' · ')}</p>
              {blockedItems.length > 0 && (
                <ul className="divide-y divide-[#E9D9B6]/70 dark:divide-amber-400/10">
                  {blockedItems.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-foreground">{item.title}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{item.detail}</p>
                      </div>
                      {item.requirementId && (
                        <button type="button" onClick={() => selectFromList(item.requirementId!)} className="shrink-0 text-[11px] font-medium text-primary hover:underline">
                          Inspect requirement
                        </button>
                      )}
                      {item.contradictionId && (
                        <button type="button" onClick={() => selectContradiction(item.contradictionId!)} className="shrink-0 text-[11px] font-medium text-primary hover:underline">
                          Inspect source conflict
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </details>
      ) : items.length > 0 ? (
        <p role="status" className="rounded-lg border border-confirmed/30 bg-confirmed/5 px-4 py-3 text-xs text-confirmed">
          No evidence verification blockers remain in the current analysis.
        </p>
      ) : null}

      {analysis.needs_manual_review && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#A15C00]/30 bg-[#A15C00]/10 p-4 text-xs text-[#A15C00]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <span className="font-semibold">Manual review required:</span> No confirmed or unclear items could be verified automatically.
          </div>
        </div>
      )}

      {/* Source + requirements split pane (from the old Evidence Explorer tab) */}
      {sourceOpen && <div role="tablist" aria-label="Evidence panes" className="grid grid-cols-2 rounded-md border border-border bg-card p-0.5 lg:hidden">
        {(
          [
            ['requirements', 'Requirements', ListTree],
            ['source', 'Original text', FileText],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={mobilePane === id}
            onClick={() => setMobilePane(id)}
            className={cn(
              'flex h-9 items-center justify-center gap-1.5 rounded-[5px] text-[13px] font-medium transition-colors',
              mobilePane === id ? 'bg-[#0D1F36] text-white dark:bg-[#1D4ED8] dark:text-white' : 'text-muted-foreground',
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>}

      <div className={cn('grid min-w-0 overflow-hidden rounded-[14px] border border-[#DCE5F2] bg-white shadow-[0_3px_12px_rgba(13,31,54,0.055)] dark:border-white/10 dark:bg-card lg:h-[min(64svh,48rem)] lg:min-h-[34rem]', sourceOpen ? 'lg:grid-cols-[minmax(0,0.46fr)_minmax(0,0.54fr)]' : 'lg:grid-cols-1')}>
        {sourceOpen && <section
          aria-labelledby="source-heading"
          className={cn('min-h-0 flex-col border-[#DCE5F2] lg:flex lg:border-r dark:border-white/10', mobilePane === 'source' ? 'flex' : 'hidden')}
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5F2] px-4 py-3 dark:border-white/10">
            <h2 id="source-heading" className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em] text-[#0D1F36] dark:text-white">
              <FileText className="size-4 text-[#476A93] dark:text-blue-200" aria-hidden="true" />
              Original client request
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-medium text-[#62758C] dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-3 rounded-[2px] bg-[#A7E8AC]" aria-hidden="true" />
                Confirmed
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-3 rounded-[2px] bg-[#F5DE80]" aria-hidden="true" />
                Unclear
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-3 rounded-[2px] bg-[#FCA5A5]" aria-hidden="true" />
                Missing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-3 rounded-[2px] bg-[#D8B4FE]" aria-hidden="true" />
                Contradiction
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">{originalText.length} chars</span>
            </div>
          </header>
          <div ref={sourceRef} className="requirement-review-scrollbar min-h-0 flex-1 overflow-y-auto bg-[#F8FAFD] dark:bg-background/60">
            <div className="mx-auto max-w-[62ch] px-4 py-4 md:px-5">
              <p className="whitespace-pre-wrap text-[14px] leading-[1.75] text-[#334155] dark:text-slate-300">
                {segments.map((seg, i) => {
                  if (!seg.refId) return <span key={i}>{seg.text}</span>
                  const isContra = seg.refId.startsWith('contra:')
                  if (isContra) {
                    const contradictionId = seg.refId.split(':')[1]
                    return <button key={`${seg.refId}-${i}`} type="button" data-ref={seg.refId} onClick={() => selectContradiction(contradictionId)} className={cn('marker-contradiction inline rounded-[3px] text-left', selectedContradictionId === contradictionId && 'ring-2 ring-purple-500/50')}>{seg.text}</button>
                  }
                  const req = byId[seg.refId]
                  if (!req) return <span key={i}>{seg.text}</span>
                  const norm = normalizeStatus(req.status)
                  const isSelected = seg.refId === effectiveSelectedId
                  return (
                    <button
                      key={`${seg.refId}-${i}`}
                      type="button"
                      data-ref={seg.refId}
                      onClick={() => selectFromSource(seg.refId!)}
                      className={cn('inline rounded-[3px] text-left transition-shadow focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600', isSelected ? `${HIGHLIGHT[norm].active} ring-2 ring-[#245D9C]/45` : HIGHLIGHT[norm].idle)}
                    >
                      {seg.text}
                    </button>
                  )
                })}
              </p>
            </div>
          </div>
        </section>}

        <section
          aria-labelledby="reqs-heading"
          className={cn('min-h-0 min-w-0 flex-col lg:flex', mobilePane === 'requirements' || !sourceOpen ? 'flex' : 'hidden')}
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5F2] px-4 py-3 dark:border-white/10">
            <h2 id="reqs-heading" className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em] text-[#0D1F36] dark:text-white">
              <Layers3 className="size-4 text-[#476A93] dark:text-blue-200" aria-hidden="true" />
              {filter === 'contradictions' ? `Contradictions (${contradictions.length})` : `Extracted requirements (${items.length})`}
            </h2>
            <div className="flex w-full flex-wrap items-center gap-1.5 md:w-auto" role="group" aria-label="Filter by status">
              {sourceOptions.length > 1 && (
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  aria-label="Filter by source"
                  className="h-7 rounded-md border border-border bg-card px-2 text-[10px] font-medium text-foreground"
                >
                  <option value="all">All sources</option>
                  {sourceOptions.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
                </select>
              )}
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={cn(
                  'shrink-0 rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B6BEA]',
                  filter === 'all'
                    ? 'border-[#0D1F36] bg-[#0D1F36] text-white dark:border-[#3B6BEA] dark:bg-[#1D4ED8] dark:text-white'
                    : 'border-[#DCE5F2] bg-white text-muted-foreground hover:bg-[#F5F8FC] dark:border-white/10 dark:bg-card dark:hover:border-white/20 dark:hover:bg-white/5',
                )}
              >
                All ({items.length})
              </button>
              {STATUS_ORDER.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFilter(s)}
                  className={cn(
                    'shrink-0 rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B6BEA]',
                    filter === s
                      ? 'border-[#0D1F36] bg-[#0D1F36] text-white dark:border-[#3B6BEA] dark:bg-[#1D4ED8] dark:text-white'
                      : 'border-[#DCE5F2] bg-white text-muted-foreground hover:bg-[#F5F8FC] dark:border-white/10 dark:bg-card dark:hover:border-white/20 dark:hover:bg-white/5',
                  )}
                >
                  {STATUS_META[s].label} ({items.filter((item) => normalizeStatus(item.status) === s).length})
                </button>
              ))}
              <button
                type="button"
                onClick={() => setFilter('contradictions')}
                className={cn(
                  'shrink-0 rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B6BEA]',
                  filter === 'contradictions'
                    ? 'border-purple-700 bg-purple-700 text-white dark:border-[#3B6BEA] dark:bg-[#1D4ED8] dark:text-white'
                    : 'border-purple-200 bg-purple-50/70 text-purple-800 hover:bg-purple-100 dark:border-purple-400/20 dark:bg-purple-400/10 dark:text-purple-200 dark:hover:bg-purple-400/15',
                )}
              >
                Contradictions ({contradictions.length})
              </button>
            </div>
          </header>

          <ul ref={listRef} className="requirement-review-scrollbar min-h-0 flex-1 divide-y divide-[#E7ECF3] overflow-y-auto dark:divide-white/10">
            {filter === 'contradictions' ? (
              visibleContradictions.length === 0 ? (
                <li className="px-5 py-10 text-center text-xs text-muted-foreground">No contradictions detected.</li>
              ) : visibleContradictions.map((contradiction) => (
                <li key={contradiction.id} data-contra={contradiction.id}>
                  <button
                    type="button"
                    onClick={() => selectContradiction(contradiction.id)}
                    className={cn('flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-purple-50/70 dark:hover:bg-purple-950/20', selectedContradictionId === contradiction.id && 'bg-purple-50/80 dark:bg-purple-950/30')}
                  >
                    <span className="inline-flex w-fit items-center rounded-full border border-purple-300 bg-purple-100 px-2 py-0.5 text-[11px] font-medium text-purple-900 dark:border-purple-700 dark:bg-purple-950/40 dark:text-purple-200">
                      Contradiction · {contradiction.topic}
                    </span>
                    <span className="grid w-full gap-2 text-xs leading-relaxed sm:grid-cols-2">
                      <span className="rounded border border-border bg-card p-2.5 text-foreground">
                        {contradiction.source_ref_a && <span className="mb-1 block text-[10px] font-semibold not-italic text-purple-700 dark:text-purple-300">{contradiction.source_ref_a.source_name}{contradiction.source_ref_a.locator ? ` · ${contradiction.source_ref_a.locator}` : ''}</span>}
                        “{contradiction.quote_a}”
                      </span>
                      <span className="rounded border border-border bg-card p-2.5 text-foreground">
                        {contradiction.source_ref_b && <span className="mb-1 block text-[10px] font-semibold not-italic text-purple-700 dark:text-purple-300">{contradiction.source_ref_b.source_name}{contradiction.source_ref_b.locator ? ` · ${contradiction.source_ref_b.locator}` : ''}</span>}
                        “{contradiction.quote_b}”
                      </span>
                    </span>
                  </button>
                </li>
              ))
            ) : visible.length === 0 ? (
              <li className="px-5 py-10 text-center text-xs text-muted-foreground">No requirements match this filter.</li>
            ) : (
              visible.map((req) => {
                const norm = normalizeStatus(req.status)
                const active = req.id === effectiveSelectedId
                const allRefs = req.source_refs ?? []
                const matching = sourceFilter === 'all' ? allRefs : allRefs.filter((ref) => ref.source_id === sourceFilter)
                const orderedRefs = [...matching, ...allRefs.filter((ref) => !matching.includes(ref))]
                const primary = orderedRefs[0]
                const displayQuote = primary?.quote ?? req.source_quote
                return (
                  <li key={req.id} data-req={req.id} className="px-2 py-1.5">
                    <div
                      className={cn(
                        'flex w-full flex-col gap-2 rounded-[10px] border px-3 py-3 transition-colors',
                        active ? 'border-[#C8DDF7] bg-[#EAF2FF] shadow-[inset_3px_0_#3975BF] dark:border-blue-300/15 dark:bg-blue-300/10' : 'border-transparent hover:border-[#E5EBF3] hover:bg-[#F8FAFD] dark:hover:border-white/10 dark:hover:bg-white/[0.025]',
                      )}
                    >
                      <button type="button" onClick={() => selectFromList(req.id)} className="flex w-full flex-col gap-2 text-left">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] text-muted-foreground">{req.id}</span>
                            <span className="rounded-md border border-[#E3EAF2] bg-[#F7F9FC] px-1.5 py-0.5 text-[10px] font-medium text-[#526984] dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                              {req.category}
                            </span>
                          </div>
                          <StatusBadge status={norm} />
                        </div>
                        <p className="text-[13px] font-semibold leading-snug text-[#172B46] dark:text-slate-100">{req.text}</p>
                        {displayQuote && (
                          <p className="flex items-start gap-1.5 rounded-md border border-[#E3EAF2] bg-[#F8FAFD] px-2.5 py-1.5 text-[11px] italic leading-relaxed text-[#526984] dark:border-white/10 dark:bg-white/[0.025] dark:text-slate-400">
                            <Quote className="mt-0.5 size-3 shrink-0 text-[#3975BF]" aria-hidden="true" />
                            <span className="line-clamp-2">&ldquo;{displayQuote}&rdquo;</span>
                          </p>
                        )}
                        {req.reason && <p className="text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">{req.reason}</p>}
                      </button>
                      {(primary || displayQuote) && (
                        <div className="flex flex-wrap items-center gap-1">
                          {primary && (
                            <button
                              type="button"
                              onClick={() => setSourceFilter(primary.source_id)}
                              title={primary.locator ?? undefined}
                              className="inline-flex max-w-full items-center gap-1 rounded border border-[#DCE5F2] bg-[#F8FAFD] px-1.5 py-0.5 text-[10px] font-medium text-[#315C91] hover:bg-[#EAF2FF] dark:border-white/10 dark:bg-white/5 dark:text-blue-200"
                            >
                              <span className="truncate">{shortSourceTitle(primary.source_name, primary.source_type)}</span>
                              {primary.locator && <span className="shrink-0 text-muted-foreground">{primary.locator}</span>}
                            </button>
                          )}
                          {orderedRefs.length > 1 && <span className="text-[10px] text-muted-foreground">+{orderedRefs.length - 1} source{orderedRefs.length - 1 === 1 ? '' : 's'}</span>}
                          <details className="w-full">
                            <summary className="cursor-pointer select-none text-[10px] font-medium text-[#315C91] hover:underline dark:text-blue-300">View source context &rarr;</summary>
                            <div className="mt-1.5 space-y-1.5 rounded-md border border-[#E3EAF2] bg-[#F8FAFD] p-2 dark:border-white/10 dark:bg-white/[0.025]">
                              {orderedRefs.length === 0 && displayQuote && <p className="whitespace-pre-wrap break-words text-[10px] italic text-[#526984] dark:text-slate-400">&ldquo;{displayQuote}&rdquo;</p>}
                              {orderedRefs.map((ref, refIdx) => (
                                <div key={`${ref.source_id}-${refIdx}`} className="space-y-0.5">
                                  <p className="text-[10px] font-semibold text-[#315C91] dark:text-blue-200">{shortSourceTitle(ref.source_name, ref.source_type)}{ref.locator ? ` · ${ref.locator}` : ''}{sourceFilter !== 'all' && ref.source_id === sourceFilter ? ' · selected source' : ''}</p>
                                  {ref.quote && <p className="whitespace-pre-wrap break-words text-[10px] italic leading-relaxed text-[#526984] dark:text-slate-400">&ldquo;{ref.quote}&rdquo;</p>}
                                </div>
                              ))}
                            </div>
                          </details>
                        </div>
                      )}
                    </div>
                  </li>
                )
              })
            )}
          </ul>
        </section>
      </div>
    </div>
  )
}
