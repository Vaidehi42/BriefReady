'use client'

import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, FileText, ListTree, Quote } from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type AnalyzeResponse } from '@/lib/api'
import { segmentSource, type HighlightSpan } from '@/lib/highlight'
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
}: {
  analysis: AnalyzeResponse
  resolvedContradictions?: Record<string, boolean>
}) {
  const { items, contradictions = [], original_text: originalText } = analysis

  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? '')
  const [filter, setFilter] = useState<Status | 'all'>('all')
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

  const visible = items.filter((r) => filter === 'all' || normalizeStatus(r.status) === filter)
  const effectiveSelectedId = byId[selectedId] ? selectedId : (visible[0]?.id ?? items[0]?.id ?? '')

  const selectFromList = (id: string) => {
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
    requestAnimationFrame(() => {
      const source = sourceRef.current
      const quote = Array.from(source?.querySelectorAll<HTMLElement>('[data-ref]') ?? []).find(
        (element) => element.dataset.ref === `contra:${id}:a`,
      )
      quote?.scrollIntoView({ behavior: 'smooth', block: 'center' })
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
    <div className="flex flex-col gap-5">
      {/* Verification summary (from the old Verification Gate tab) */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Verification pipeline</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-foreground">
          {PIPELINE_STEPS.map((step, i, arr) => (
            <div key={step} className="flex items-center gap-2">
              <span className="rounded-md border border-border bg-input px-2.5 py-1.5">{step}</span>
              {i < arr.length - 1 && <span className="text-muted-foreground">→</span>}
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Analysis method</p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {analysis.analysis_mode === 'ai' ? 'AI-assisted (Gemini + Evidence Gate)' : 'Deterministic (In-browser)'}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Accepted (Confirmed)</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#1F8A4C]">{confirmedCount}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Flagged (Unclear / Missing)</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#A15C00]">{flaggedCount}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Evidence coverage</p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">{coverage}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Verification readiness</p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">{verification.verificationReadinessPct}%</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Supported claims versus unresolved blockers; separate from evidence coverage.</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Requirement clarity</p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">{verification.clarityPct}%</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Confirmed requirements among non-suggested items.</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Contradiction resolution</p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">{verification.contradictionResolutionPct}%</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Resolved conflicts out of all detected conflicts.</p>
        </div>
      </div>

      {verification.blockers.length > 0 ? (
        <section aria-labelledby="verification-blockers-heading" className="rounded-lg border border-unclear/30 bg-card p-4 shadow-hairline">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-unclear" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 id="verification-blockers-heading" className="text-sm font-semibold text-foreground">Blocked from final documentation</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{verification.blockers.join(' · ')}</p>
              {blockedItems.length > 0 && (
                <ul className="mt-3 max-h-72 divide-y divide-border overflow-y-auto">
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
        </section>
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
      <div role="tablist" aria-label="Evidence panes" className="grid grid-cols-2 rounded-md border border-border bg-card p-0.5 lg:hidden">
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
              mobilePane === id ? 'bg-navy text-primary-foreground' : 'text-muted-foreground',
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div className="grid overflow-hidden rounded-lg border border-border bg-card shadow-hairline lg:h-[max(32rem,calc(100svh-14rem))] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="source-heading"
          className={cn('min-h-0 flex-col border-border lg:flex lg:border-r', mobilePane === 'source' ? 'flex' : 'hidden')}
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-2.5">
            <h2 id="source-heading" className="text-[13px] font-semibold text-navy">
              Original client request
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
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
              <span className="font-mono text-[11px] text-muted-foreground">{originalText.length} chars</span>
            </div>
          </header>
          <div ref={sourceRef} className="max-h-[70svh] min-h-0 flex-1 overflow-y-auto bg-background/60 lg:max-h-none">
            <div className="mx-auto max-w-[62ch] px-5 py-7 md:px-8">
              <p className="whitespace-pre-wrap text-[15px] leading-8 text-foreground/75">
                {segments.map((seg, i) => {
                  if (!seg.refId) return <span key={i}>{seg.text}</span>
                  const isContra = seg.refId.startsWith('contra:')
                  if (isContra) {
                    return (
                      <span key={`${seg.refId}-${i}`} data-ref={seg.refId} className="marker-contradiction inline text-left">
                        {seg.text}
                      </span>
                    )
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
                      className={cn('inline text-left', isSelected ? HIGHLIGHT[norm].active : HIGHLIGHT[norm].idle)}
                    >
                      {seg.text}
                    </button>
                  )
                })}
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="reqs-heading"
          className={cn('min-h-0 flex-col lg:flex', mobilePane === 'requirements' ? 'flex' : 'hidden')}
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-2.5">
            <h2 id="reqs-heading" className="text-[13px] font-semibold text-navy">
              Extracted requirements ({visible.length})
            </h2>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={cn(
                  'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                  filter === 'all' ? 'bg-navy text-primary-foreground' : 'text-muted-foreground hover:bg-ice',
                )}
              >
                All
              </button>
              {STATUS_ORDER.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFilter(s)}
                  className={cn(
                    'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                    filter === s ? 'bg-navy text-primary-foreground' : 'text-muted-foreground hover:bg-ice',
                  )}
                >
                  {STATUS_META[s].label}
                </button>
              ))}
            </div>
          </header>

          <ul ref={listRef} className="max-h-[70svh] min-h-0 flex-1 divide-y divide-border overflow-y-auto lg:max-h-none">
            {visible.length === 0 ? (
              <li className="px-5 py-10 text-center text-xs text-muted-foreground">No requirements match this filter.</li>
            ) : (
              visible.map((req) => {
                const norm = normalizeStatus(req.status)
                const active = req.id === effectiveSelectedId
                return (
                  <li key={req.id} data-req={req.id}>
                    <button
                      type="button"
                      onClick={() => selectFromList(req.id)}
                      className={cn(
                        'flex w-full flex-col gap-2 px-5 py-4 text-left transition-colors',
                        active ? 'bg-ice/70' : 'hover:bg-background/60',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-muted-foreground">{req.id}</span>
                          <span className="rounded bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {req.category}
                          </span>
                        </div>
                        <StatusBadge status={norm} />
                      </div>
                      <p className="text-sm font-medium text-navy">{req.text}</p>
                      {req.source_quote && (
                        <p className="flex items-start gap-1.5 rounded border border-border bg-background/70 px-2.5 py-1.5 text-xs italic text-muted-foreground">
                          <Quote className="mt-0.5 size-3 shrink-0 text-primary/60" aria-hidden="true" />
                          <span>&ldquo;{req.source_quote}&rdquo;</span>
                        </p>
                      )}
                      {req.reason && <p className="text-xs leading-relaxed text-muted-foreground">{req.reason}</p>}
                    </button>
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
