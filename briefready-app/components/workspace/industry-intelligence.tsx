'use client'

import { useMemo } from 'react'
import { CheckCircle2, CircleHelp, Lightbulb, RefreshCw, Sparkles } from 'lucide-react'
import type { AnalyzeResponse, IndustryId } from '@/lib/api'
import { buildIndustryIntelligence } from '@/lib/industry-intel'
import { cn } from '@/lib/utils'

export function IndustryIntelligenceView({
  analysis,
  industryOptions,
  selectedIndustry,
  onIndustryReanalysis,
  reanalyzing,
  reanalysisError,
}: {
  analysis: AnalyzeResponse
  industryOptions: Array<{ id: IndustryId; name: string }>
  selectedIndustry: IndustryId | 'auto'
  onIndustryReanalysis: (next: IndustryId | 'auto') => void
  reanalyzing: boolean
  reanalysisError: string | null
}) {
  const intel = useMemo(() => buildIndustryIntelligence(analysis, industryOptions), [analysis, industryOptions])

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <section className="relative overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-[11px] font-medium text-blue-100/85">
          <span>Projects</span><span aria-hidden="true">›</span><span className="text-white">Industry Intelligence</span>
        </nav>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Industry Intelligence</h1>
            <p className="mt-1 text-[13px] leading-snug text-blue-50/90">Specialised checks and clarification guidance for the detected industry. Recommendations stay Suggested until client evidence confirms them.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <select
              value={selectedIndustry}
              onChange={(e) => onIndustryReanalysis(e.target.value === 'auto' ? 'auto' : (e.target.value as IndustryId))}
              disabled={reanalyzing}
              aria-label="Industry for reanalysis"
              className="h-9 rounded-lg border border-white/25 bg-white/10 px-2.5 text-xs text-white disabled:opacity-50"
            >
              <option value="auto" className="text-foreground">Detect automatically</option>
              {industryOptions.map((option) => (
                <option key={option.id} value={option.id} className="text-foreground">{option.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onIndustryReanalysis(selectedIndustry)}
              disabled={reanalyzing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-300/20 bg-[#0649F5] px-3 text-xs font-semibold text-white hover:bg-[#1558FF] disabled:opacity-50"
            >
              <RefreshCw className={cn('size-3.5', reanalyzing && 'animate-spin')} aria-hidden="true" />
              {reanalyzing ? 'Reanalysing...' : 'Reanalyse'}
            </button>
          </div>
        </div>
      </section>

      {reanalysisError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{reanalysisError}</p>}

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <p className="text-[11px] text-muted-foreground">Detected industry</p>
          <p className="mt-1 text-lg font-semibold text-foreground">{intel.detectedName}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Detection: {intel.detectionMethod}</p>
        </div>
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <p className="text-[11px] text-muted-foreground">Essential information coverage</p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">{intel.coverage.coveredCount} / {intel.coverage.total}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{intel.coverage.total > 0 ? `${intel.coverage.pct}% covered by confirmed evidence` : 'General project checks only'}</p>
        </div>
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <p className="text-[11px] text-muted-foreground">Open specialised decisions</p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">{intel.missingDecisions.length}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{intel.questions.length} specialised clarification question{intel.questions.length === 1 ? '' : 's'}</p>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <h2 className="text-sm font-semibold text-foreground">Detection rationale</h2>
          <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
            {intel.rationale.map((line, index) => <li key={index}>• {line}</li>)}
          </ul>
          {intel.secondary.length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Also relevant</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {intel.secondary.map((item) => <span key={item.id} className="rounded-full border border-[#DCE5F2] bg-[#F8FAFD] px-2 py-0.5 text-[11px] text-[#315C91] dark:border-white/10 dark:bg-white/5 dark:text-blue-200">{item.name}</span>)}
              </div>
            </div>
          )}
          {intel.related.length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Related industries mentioned in request</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {intel.related.map((item) => <span key={item.id} className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground">{item.name}</span>)}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <h2 className="text-sm font-semibold text-foreground">Requirement coverage</h2>
          {intel.coverage.essential.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">The general pack has no specialised essential-information list. Standard requirement checks apply.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border text-xs">
              {intel.coverage.essential.map((item) => (
                <li key={item.label} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
                  {item.satisfied ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> : <CircleHelp className="mt-0.5 size-3.5 shrink-0 text-amber-600" aria-hidden="true" />}
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{item.label} <span className={cn('ml-1 text-[10px] font-semibold', item.satisfied ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>{item.satisfied ? 'Covered' : 'Open'}</span></p>
                    <p className="text-[11px] text-muted-foreground">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <h2 className="text-sm font-semibold text-foreground">Missing decisions</h2>
          {intel.missingDecisions.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No specialised missing decisions detected in this analysis.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs">
              {intel.missingDecisions.map((item) => (
                <li key={item.id} className="flex items-start gap-2">
                  <span className={cn('mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold', item.status === 'Missing' ? 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300')}>{item.status}</span>
                  <span className="text-foreground">{item.text}{item.reason ? <span className="block text-[11px] text-muted-foreground">{item.reason}</span> : null}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <h2 className="text-sm font-semibold text-foreground">Specialised clarification questions</h2>
          {intel.questions.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No specialised clarification questions are currently open. Check Clarification Questions for the full list.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-xs">
              {intel.questions.map((q) => (
                <li key={q.id} className="rounded-lg border border-border bg-input/60 px-2.5 py-2">
                  <span className="mr-1.5 rounded bg-[#EEF4FC] px-1.5 py-0.5 text-[10px] font-semibold text-[#315C91] dark:bg-white/10 dark:text-blue-200">{q.priority}</span>
                  <span className="text-foreground">{q.question}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <h2 className="text-sm font-semibold text-foreground">Relevant deliverables</h2>
          {intel.deliverables.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No specialised deliverables are defined for this industry pack.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs text-foreground">
              {intel.deliverables.map((item) => <li key={item} className="flex items-start gap-1.5"><Sparkles className="mt-0.5 size-3 shrink-0 text-[#315C91]" aria-hidden="true" />{item}</li>)}
            </ul>
          )}
          {intel.dependencies.length > 0 && (
            <div className="mt-3 border-t border-border pt-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Typical dependencies</p>
              <ul className="mt-1 space-y-1 text-[11px] text-muted-foreground">
                {intel.dependencies.map((item) => <li key={item}>• {item}</li>)}
              </ul>
            </div>
          )}
        </section>

        <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><Lightbulb className="size-4 text-amber-600" aria-hidden="true" /> Suggested best practices</h2>
          <p className="mt-1 text-[11px] text-muted-foreground">These are planning suggestions. They are not confirmed client requirements.</p>
          {intel.bestPractices.length === 0 && intel.risks.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No extra best practices are defined for this pack.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-xs">
              {intel.bestPractices.map((bp) => (
                <li key={bp.id} className="rounded-lg border border-amber-200/70 bg-amber-50/50 px-2.5 py-2 dark:border-amber-400/20 dark:bg-amber-400/5">
                  <p className="font-medium text-foreground">{bp.text}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{bp.reason}</p>
                </li>
              ))}
              {intel.risks.map((risk) => (
                <li key={risk.id} className="rounded-lg border border-border bg-input/60 px-2.5 py-2">
                  <p className="font-medium text-foreground">{risk.text}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{risk.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
