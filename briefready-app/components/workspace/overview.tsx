'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  History,
  ListChecks,
  Loader2,
  MessageSquareText,
  Pencil,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { normalizeStatus, type AnalyzeResponse, type IndustryId } from '@/lib/api'
import type { ClarificationLogEntry, DeliverableEntry } from '@/lib/export'
import type { ProjectMetadata } from '@/lib/project-meta'
import { STATUS_META, STATUS_ORDER, type Status } from '@/lib/status'
import { cn } from '@/lib/utils'
import { Donut } from './donut'
import { Panel, ToolbarButton } from './panel'
import type { WorkflowTab } from './workspace-shell'

export function Overview({
  analysis,
  projectMeta,
  industryOptions,
  reanalyzing,
  reanalysisError,
  onReanalyzeIndustry,
  onUpdateMeta,
  deliverables,
  clarificationLog,
  onNavigate,
}: {
  analysis: AnalyzeResponse
  projectMeta: ProjectMetadata
  industryOptions: Array<{ id: IndustryId; name: string }>
  reanalyzing: boolean
  reanalysisError: string | null
  onReanalyzeIndustry: (industry: IndustryId | 'auto') => void
  onUpdateMeta: (name: string, description: string) => void
  deliverables: DeliverableEntry[]
  clarificationLog: ClarificationLogEntry[]
  onNavigate: (tab: WorkflowTab) => void
}) {
  const [hoveredStatus, setHoveredStatus] = useState<Status | null>(null)
  const [editingMeta, setEditingMeta] = useState(false)
  const [draftName, setDraftName] = useState(projectMeta.name)
  const [draftDesc, setDraftDesc] = useState(projectMeta.description)
  const [draftIndustry, setDraftIndustry] = useState<IndustryId | 'auto'>(
    analysis.detection_method === 'manual' && analysis.primary_industry ? analysis.primary_industry : 'auto',
  )

  useEffect(() => {
    setDraftIndustry(
      analysis.detection_method === 'manual' && analysis.primary_industry ? analysis.primary_industry : 'auto',
    )
  }, [analysis.detection_method, analysis.primary_industry])

  const industryName = analysis.primary_industry_name ??
    industryOptions.find((option) => option.id === (analysis.primary_industry ?? 'general'))?.name ??
    'General project'
  const hasIndustryMetadata = Boolean(analysis.detection_method || analysis.knowledge_pack_version)
  const secondaryIndustryNames = analysis.secondary_industry_names ??
    (analysis.secondary_industries ?? [])
      .map((id) => industryOptions.find((option) => option.id === id)?.name)
      .filter((name): name is string => Boolean(name))
  const industryGaps = analysis.items.filter(
    (item) => item.industry_id && (item.status === 'Missing' || item.status === 'Unclear'),
  )
  const reanalysisNeeded =
    draftIndustry === 'auto'
      ? analysis.detection_method === 'manual' || !analysis.knowledge_pack_version
      : analysis.primary_industry !== draftIndustry || analysis.detection_method !== 'manual'

  const total = analysis.items.length
  const counts = useMemo(
    () =>
      STATUS_ORDER.map((s) => ({
        s,
        n:
          analysis.status_counts[STATUS_META[s].label] ??
          analysis.items.filter((r) => normalizeStatus(r.status) === s).length,
      })),
    [analysis],
  )

  const confirmedCount = counts.find((c) => c.s === 'confirmed')?.n ?? 0
  const verifiedConfirmedCount = analysis.items.filter(
    (i) => i.status === 'Confirmed' && !!i.source_quote,
  ).length
  const coverageDisplay =
    confirmedCount > 0 ? `${Math.round(analysis.evidence_coverage_pct ?? 0)}%` : 'N/A'

  const highQuestions = analysis.questions.filter((q) => q.priority_label === 'High')
  const mediumQuestions = analysis.questions.filter((q) => q.priority_label === 'Medium')
  const lowQuestions = analysis.questions.filter((q) => q.priority_label === 'Low')
  const answeredCount = clarificationLog.length
  const unansweredCount = Math.max(analysis.questions.length - answeredCount, 0)

  const completedDeliverables = deliverables.filter((d) => d.checked).length
  const pendingDeliverables = deliverables.length - completedDeliverables
  const deliverablesPct =
    deliverables.length > 0 ? Math.round((completedDeliverables / deliverables.length) * 100) : 0

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of analysis.items) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1)
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
  }, [analysis.items])

  const unresolvedCount =
    (counts.find((c) => c.s === 'unclear')?.n ?? 0) +
    (counts.find((c) => c.s === 'missing')?.n ?? 0)

  return (
    <div className="flex flex-col gap-5">
      {/* Project Header */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex max-w-2xl flex-col gap-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Analysis summary · {projectMeta.createdAt}
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-[28px]">
              {projectMeta.name}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {projectMeta.description}. {total} requirements were extracted and checked against exact wording.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ToolbarButton
              onClick={() => {
                setDraftName(projectMeta.name)
                setDraftDesc(projectMeta.description)
                setEditingMeta((e) => !e)
              }}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit details
            </ToolbarButton>
            <ToolbarButton variant="primary" onClick={() => onNavigate('evidence')}>
              Open Evidence Explorer
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </ToolbarButton>
          </div>
        </div>

        {editingMeta && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!draftName.trim()) return
              onUpdateMeta(draftName.trim(), draftDesc.trim())
              setEditingMeta(false)
            }}
            className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2"
          >
            <div className="flex flex-col gap-1">
              <label htmlFor="edit-proj-name" className="text-[11px] font-medium text-muted-foreground">
                Project name
              </label>
              <input
                id="edit-proj-name"
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="h-8 rounded-md border border-border bg-input px-2.5 text-xs text-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="edit-proj-desc" className="text-[11px] font-medium text-muted-foreground">
                Short description
              </label>
              <div className="flex gap-2">
                <input
                  id="edit-proj-desc"
                  type="text"
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  className="h-8 flex-1 rounded-md border border-border bg-input px-2.5 text-xs text-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-8 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
                >
                  Save
                </button>
              </div>
            </div>
          </form>
        )}

        <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-hairline">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-foreground">Industry intelligence</p>
              <p className="text-sm font-medium text-foreground">
                {industryName}
                <span className="ml-2 text-[11px] font-normal text-muted-foreground">
                  · {!hasIndustryMetadata
                    ? 'Not recorded (legacy analysis)'
                    : analysis.detection_method === 'manual' ? 'Manually selected' : 'Automatically detected'}
                </span>
              </p>
              {secondaryIndustryNames.length > 0 && (
                <p className="text-[11px] text-muted-foreground">Also relevant: {secondaryIndustryNames.join(', ')}</p>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="overview-industry" className="text-[11px] font-medium text-muted-foreground">
                  Correct industry
                </label>
                <select
                  id="overview-industry"
                  value={draftIndustry}
                  onChange={(e) => setDraftIndustry(e.target.value === 'auto' ? 'auto' : e.target.value as IndustryId)}
                  className="h-8 rounded-md border border-border bg-input px-2.5 text-xs text-foreground"
                >
                  <option value="auto">Automatic detection</option>
                  {industryOptions.map((option) => (
                    <option key={option.id} value={option.id}>{option.name}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => onReanalyzeIndustry(draftIndustry)}
                disabled={!reanalysisNeeded || reanalyzing}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {reanalyzing ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
                {reanalyzing ? 'Reanalysing...' : 'Reanalyze'}
              </button>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Changing this selection does not alter the analysis until you choose Reanalyze. The original client request remains unchanged.
          </p>
          {industryGaps.length > 0 && (
            <div className="border-t border-border pt-3">
              <p className="text-[11px] font-medium text-foreground">
                Industry-specific gaps ({industryGaps.length})
              </p>
              <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                {industryGaps.slice(0, 4).map((item) => (
                  <li key={item.id}>{item.text}</li>
                ))}
                {industryGaps.length > 4 && <li>+{industryGaps.length - 4} more</li>}
              </ul>
            </div>
          )}
          {reanalysisError && <p role="alert" className="text-xs text-[#B4233A]">{reanalysisError}</p>}
        </section>
      </section>

      {/* Row 1: Requirement Distribution Donut + Evidence Verification Panel */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel title="Requirement distribution" meta={`${total} total`} className="lg:col-span-7">
          <div className="flex flex-col items-center gap-6 p-5 sm:flex-row sm:items-center sm:gap-8">
            <div className="relative">
              <Donut
                label={hoveredStatus ? STATUS_META[hoveredStatus].label : 'requirements'}
                value={hoveredStatus ? (counts.find((c) => c.s === hoveredStatus)?.n ?? 0) : total}
                segments={counts.map(({ s, n }) => ({
                  key: s,
                  value: n,
                  className: STATUS_META[s].stroke,
                  name: STATUS_META[s].label,
                }))}
              />
            </div>

            <div className="w-full space-y-2">
              {counts.map(({ s, n }) => {
                const pct = total > 0 ? Math.round((n / total) * 100) : 0
                return (
                  <button
                    key={s}
                    type="button"
                    onMouseEnter={() => setHoveredStatus(s)}
                    onMouseLeave={() => setHoveredStatus(null)}
                    onClick={() => onNavigate('requirements')}
                    className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent"
                  >
                    <span className={cn('size-2.5 shrink-0 rounded-[2px]', STATUS_META[s].dot)} aria-hidden="true" />
                    <span className="w-24 font-medium text-foreground">{STATUS_META[s].label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className={cn('h-full rounded-full', STATUS_META[s].bar)} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-16 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                      {n} ({pct}%)
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </Panel>

        <Panel title="Evidence verification" meta={coverageDisplay} className="lg:col-span-5">
          <div className="flex h-full flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                  <ShieldCheck className="size-4 text-confirmed" aria-hidden="true" />
                  Source quotation traceability
                </span>
                <span className="font-mono text-sm font-semibold text-foreground">{coverageDisplay}</span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-confirmed transition-all"
                  style={{ width: confirmedCount > 0 ? `${Math.round(analysis.evidence_coverage_pct ?? 0)}%` : '0%' }}
                />
              </div>

              <p className="text-xs text-muted-foreground">
                <strong className="font-mono text-foreground">
                  {verifiedConfirmedCount}/{confirmedCount}
                </strong>{' '}
                confirmed items carry a verified exact quote. Measures quotation traceability, not semantic accuracy.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('verification')}
              className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              Inspect Verification Gate
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </Panel>
      </div>

      {/* Row 2: Clarification Priority Analytics + Deliverables Progress */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel title="Clarification questions" meta={`${analysis.questions.length} total`} className="lg:col-span-6">
          <div className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span>
                Unanswered: <strong className="font-mono text-foreground">{unansweredCount}</strong>
              </span>
              <span>
                Answered: <strong className="font-mono text-[#1F8A4C]">{answeredCount}</strong>
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              {[
                { label: 'High priority (8–9)', count: highQuestions.length, color: 'bg-[#B4233A]' },
                { label: 'Medium priority (6–7)', count: mediumQuestions.length, color: 'bg-[#A15C00]' },
                { label: 'Low priority (3–5)', count: lowQuestions.length, color: 'bg-[#64748B]' },
              ].map((row) => {
                const pct =
                  analysis.questions.length > 0
                    ? Math.round((row.count / analysis.questions.length) * 100)
                    : 0
                return (
                  <div key={row.label} className="flex items-center gap-3">
                    <span className="w-40 text-foreground">{row.label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className={cn('h-full rounded-full', row.color)} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right font-mono text-[11px] text-muted-foreground">{row.count}</span>
                  </div>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('questions')}
              className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Open Clarification Questions
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </Panel>

        <Panel title="Deliverables progress" meta={`${deliverablesPct}% complete`} className="lg:col-span-6">
          <div className="flex h-full flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-foreground">
                  <ListChecks className="size-4 text-[#1D4ED8]" aria-hidden="true" />
                  Checklist completion
                </span>
                <span className="font-mono text-foreground">
                  {completedDeliverables}/{deliverables.length} done ({pendingDeliverables} pending)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-[#1D4ED8] transition-all" style={{ width: `${deliverablesPct}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">
                Tracks confirmed deliverables and manually added tasks separately from requirement confirmation.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('deliverables')}
              className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Open Checklist
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </Panel>
      </div>

      {/* Row 3: High-Priority Decisions + Contradictions */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Panel title="High-priority decisions" meta={`${highQuestions.length} blocking`} className="lg:col-span-7">
          <div className="p-5">
            {highQuestions.length === 0 ? (
              <p className="flex items-center gap-2 text-xs text-[#1F8A4C]">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                No high-priority blockers detected.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E8F0] text-xs">
                {highQuestions.slice(0, 3).map((q) => (
                  <li key={q.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">{q.question}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        Priority {q.priority_score}/9 {q.linked_item_id ? `· ${q.linked_item_id}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('questions')}
                      className="shrink-0 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                    >
                      Answer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        <Panel title="Contradictions" meta={`${analysis.contradictions.length} detected`} className="lg:col-span-5">
          <div className="p-5">
            {analysis.contradictions.length === 0 ? (
              <p className="flex items-center gap-2 text-xs text-[#1F8A4C]">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                No conflicting statements detected.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E8F0] text-xs">
                {analysis.contradictions.slice(0, 3).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="inline-flex items-center gap-2 font-medium text-foreground">
                      <GitCompareArrows className="size-3.5 text-[#7A2CC0]" aria-hidden="true" />
                      {c.topic}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('requirements')}
                      className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                    >
                      Inspect
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>

      {/* Bottom: Category Breakdown + Recommended Next Step */}
      <div className="grid gap-5 lg:grid-cols-12">
        {categoryCounts.length > 0 && (
          <Panel title="Requirements by category" meta={`${categoryCounts.length} categories`} className="lg:col-span-6">
            <div className="space-y-2 p-5 text-xs">
              {categoryCounts.map(([cat, count]) => {
                const pct = total > 0 ? Math.round((count / total) * 100) : 0
                return (
                  <div key={cat} className="flex items-center gap-3">
                    <span className="w-36 truncate text-foreground">{cat}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-[#0B1F3A]" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right font-mono text-[11px] text-muted-foreground">{count}</span>
                  </div>
                )
              })}
            </div>
          </Panel>
        )}

        <Panel
          title="Recommended next step"
          className={categoryCounts.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'}
        >
          <div className="flex flex-col justify-between gap-4 p-5">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {analysis.contradictions.length > 0
                ? `Resolve ${analysis.contradictions.length} contradiction(s) and ${unresolvedCount} unclear/missing items before estimating.`
                : unresolvedCount > 0
                  ? `Review ${unresolvedCount} unresolved requirement(s) and send ${highQuestions.length} high-priority question(s) to the client.`
                  : 'All requirements are confirmed. Review the Project Brief and Deliverables Checklist before exporting.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <ToolbarButton variant="primary" onClick={() => onNavigate('requirements')}>
                Open Requirement Review
              </ToolbarButton>
              <ToolbarButton onClick={() => onNavigate('questions')}>
                <MessageSquareText className="size-3.5" aria-hidden="true" />
                Prepare Questions ({analysis.questions.length})
              </ToolbarButton>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}
