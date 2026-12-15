'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileText,
  GitCompareArrows,
  Gauge,
  History,
  Globe2,
  Info,
  Layers3,
  ListChecks,
  Loader2,
  Pencil,
  RefreshCw,
  Share2,
  Sparkles,
  ShieldCheck,
} from 'lucide-react'
import { normalizeStatus, type AnalyzeResponse, type IndustryId } from '@/lib/api'
import type { DeliverableEntry } from '@/lib/export'
import type { ProjectMetadata } from '@/lib/project-meta'
import type { ProjectActivityEvent } from '@/lib/history'
import { STATUS_META, STATUS_ORDER, type Status } from '@/lib/status'
import { buildVerificationSummary } from '@/lib/verification'
import { cn } from '@/lib/utils'
import { Donut } from './donut'
import type { WorkflowTab } from './workspace-shell'

export function Overview({
  analysis,
  projectMeta,
  industryOptions,
  reanalyzing,
  reanalysisError,
  onReanalyzeIndustry,
  onUpdateMeta,
  onShare,
  deliverables = [],
  activityEvents = [],
  readiness,
  resolvedContradictions = {},
  onSelectRequirement,
  onSelectContradiction,
  onNavigate,
}: {
  analysis: AnalyzeResponse
  projectMeta: ProjectMetadata
  industryOptions: Array<{ id: IndustryId; name: string }>
  reanalyzing: boolean
  reanalysisError: string | null
  onReanalyzeIndustry: (industry: IndustryId | 'auto') => void
  onUpdateMeta: (name: string, description: string) => void
  onShare: () => void
  deliverables: DeliverableEntry[]
  activityEvents: ProjectActivityEvent[]
  readiness: { label: string; detail: string; tone: string } | null
  resolvedContradictions: Record<string, boolean>
  onSelectRequirement: (id: string) => void
  onSelectContradiction: (id: string) => void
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
    setDraftName(projectMeta.name)
    setDraftDesc(projectMeta.description)
  }, [projectMeta.name, projectMeta.description])

  useEffect(() => {
    setDraftIndustry(
      analysis.detection_method === 'manual' && analysis.primary_industry ? analysis.primary_industry : 'auto',
    )
  }, [analysis.detection_method, analysis.primary_industry])

  const items = Array.isArray(analysis.items) ? analysis.items : []
  const contradictions = Array.isArray(analysis.contradictions) ? analysis.contradictions : []
  const statusCounts =
    analysis.status_counts && typeof analysis.status_counts === 'object' ? analysis.status_counts : {}
  const options = Array.isArray(industryOptions) ? industryOptions : []
  const secondaryIndustries = Array.isArray(analysis.secondary_industries) ? analysis.secondary_industries : []
  const industryName = analysis.primary_industry_name ??
    options.find((option) => option.id === (analysis.primary_industry ?? 'general'))?.name ??
    'General project'
  const hasIndustryMetadata = Boolean(analysis.detection_method || analysis.knowledge_pack_version)
  const secondaryIndustryNames = Array.isArray(analysis.secondary_industry_names)
    ? analysis.secondary_industry_names
    : secondaryIndustries
        .map((id) => options.find((option) => option.id === id)?.name)
        .filter((name): name is string => Boolean(name))
  const industryGaps = items.filter(
    (item) => item.industry_id && (item.status === 'Missing' || item.status === 'Unclear'),
  )
  const reanalysisNeeded = draftIndustry === 'auto'
    ? analysis.detection_method === 'manual' || !analysis.knowledge_pack_version
    : analysis.primary_industry !== draftIndustry || analysis.detection_method !== 'manual'

  const total = items.length
  const counts = useMemo(
    () => STATUS_ORDER.map((status) => ({
      status,
      count: statusCounts[STATUS_META[status].label] ??
        items.filter((item) => normalizeStatus(item.status) === status).length,
    })),
    [items, statusCounts],
  )
  const countFor = (status: Status) => counts.find((entry) => entry.status === status)?.count ?? 0
  const confirmedCount = countFor('confirmed')
  const verifiedConfirmedCount = items.filter((item) => item.status === 'Confirmed' && Boolean(item.source_quote)).length
  const coverageDisplay = confirmedCount > 0 ? `${Math.round(analysis.evidence_coverage_pct ?? 0)}%` : 'N/A'
  const verification = useMemo(
    () => buildVerificationSummary(analysis, resolvedContradictions),
    [analysis, resolvedContradictions],
  )
  const readinessPct = verification.verificationReadinessPct
  const completedDeliverables = deliverables.filter((item) => item.checked).length
  const deliverablesPct = deliverables.length > 0 ? Math.round((completedDeliverables / deliverables.length) * 100) : 0
  const missingItems = items.filter((item) => item.status === 'Missing')
  const openContradictions = contradictions.filter((item) => !resolvedContradictions[item.id])
  const previewContradictions = openContradictions.slice(0, 4)
  const previewMissingItems = missingItems.slice(0, Math.max(0, 4 - previewContradictions.length))

  const metricCards = [
    {
      label: 'Project readiness',
      value: `${readinessPct}%`,
      note: readiness?.label ?? 'Readiness unavailable',
      icon: Gauge,
      progress: readinessPct,
      action: () => onNavigate('readiness'),
      highlight: true,
      surface: 'bg-[#EDF4FE] border-[#D8E6F7] dark:bg-blue-400/[0.06] dark:border-blue-300/10',
    },
    {
      label: 'Evidence verification',
      value: coverageDisplay,
      note: `${verifiedConfirmedCount} of ${confirmedCount} confirmed quotes verified`,
      icon: ShieldCheck,
      action: () => onNavigate('evidence'),
      surface: 'bg-[#ECF9F4] border-[#D8EEE4] dark:bg-emerald-400/[0.05] dark:border-emerald-300/10',
    },
    {
      label: 'Total requirements',
      value: String(total),
      note: `${confirmedCount} confirmed`,
      icon: Layers3,
      action: () => onNavigate('requirements'),
      surface: 'bg-[#F1F6FC] border-[#DEE8F3] dark:bg-blue-300/[0.045] dark:border-blue-300/10',
    },
    {
      label: 'Contradictions',
      value: String(openContradictions.length),
      note: openContradictions.length ? 'Needs resolution' : 'No open conflicts',
      icon: GitCompareArrows,
      action: () => onNavigate('requirements'),
      accent: 'purple' as const,
      surface: 'bg-[#F5F2FC] border-[#E7DFF5] dark:bg-purple-400/[0.05] dark:border-purple-300/10',
    },
    {
      label: 'Missing information',
      value: String(missingItems.length),
      note: missingItems.length ? 'Requires client input' : 'No missing decisions',
      icon: CircleHelp,
      action: () => onNavigate('requirements'),
      accent: 'rose' as const,
      surface: 'bg-[#FFF1F4] border-[#F5DEE4] dark:bg-rose-400/[0.05] dark:border-rose-300/10',
    },
    {
      label: 'Deliverables progress',
      value: `${deliverablesPct}%`,
      note: `${completedDeliverables} of ${deliverables.length} complete`,
      icon: ListChecks,
      progress: deliverablesPct,
      action: () => onNavigate('deliverables'),
      surface: 'bg-[#EDF4FE] border-[#D8E6F7] dark:bg-blue-400/[0.06] dark:border-blue-300/10',
    },
  ]

  const recentEvents = activityEvents.slice(0, 3)

  return (
    <div className="overview-dashboard flex min-w-0 flex-col gap-3 pb-16 text-[#172B46] dark:text-foreground">
      <section className="overview-banner relative isolate overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_75%,#0649F5_135%)] px-4 py-3.5 text-white shadow-[0_7px_18px_rgba(5,26,59,0.16)] sm:px-5 sm:py-4">
        <svg aria-hidden="true" viewBox="0 0 900 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-90">
          <path d="M345 202C518 184 618 148 715 96c72-39 121-86 185-102v210H345Z" fill="#0A3B78" fillOpacity=".42" />
          <path d="M424 205c141-27 227-74 310-127 68-43 108-75 166-89" fill="none" stroke="#2B75CE" strokeOpacity=".42" strokeWidth="2" />
          <path d="M526 204c114-35 186-80 262-134 46-33 82-60 121-74" fill="none" stroke="#4D91E4" strokeOpacity=".26" strokeWidth="1.2" />
        </svg>
        <div className="relative flex min-h-[68px] flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white shadow-inner"><Globe2 className="size-5" aria-hidden="true" /></span>
            <span className="hidden h-10 w-px shrink-0 bg-blue-100/50 sm:block" aria-hidden="true" />
            <div className="min-w-0">
              <h1 className="text-[26px] font-bold leading-tight tracking-[-0.035em] text-white sm:text-[30px]">{projectMeta.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <p className="max-w-3xl text-[13px] leading-snug text-blue-50/90">{projectMeta.description}</p>
                <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200/25 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-blue-50">
                  {total} extracted {total === 1 ? 'requirement' : 'requirements'}
                </span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:pl-3">
            <button
              type="button"
              onClick={() => {
                setDraftName(projectMeta.name)
                setDraftDesc(projectMeta.description)
                setEditingMeta((value) => !value)
              }}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/75 bg-white px-3.5 text-[13px] font-semibold text-[#0D1F36] shadow-sm transition hover:bg-blue-50 dark:border-white/20 dark:bg-white/95 dark:text-[#0D1F36]"
            >
              <Pencil className="size-3.5" aria-hidden="true" /> Edit details
            </button>
            <button
              type="button"
              onClick={onShare}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0654FF] px-4 text-[13px] font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-offset-2"
            >
              <Share2 className="size-3.5" aria-hidden="true" /> Share with client
            </button>
          </div>
        </div>

        {editingMeta && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!draftName.trim()) return
              onUpdateMeta(draftName.trim(), draftDesc.trim())
              setEditingMeta(false)
            }}
            className="relative mt-4 grid gap-3 border-t border-[#CFDCEC] pt-4 sm:grid-cols-2 dark:border-white/10"
          >
            <label className="flex flex-col gap-1 text-[11px] font-medium text-[#506985] dark:text-slate-300" htmlFor="overview-project-name">
              Project name
              <input id="overview-project-name" type="text" value={draftName} onChange={(event) => setDraftName(event.target.value)} className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none" />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-medium text-[#506985] dark:text-slate-300" htmlFor="overview-project-description">
              Project description
              <span className="flex gap-2">
                <input id="overview-project-description" type="text" value={draftDesc} onChange={(event) => setDraftDesc(event.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none" />
                <button type="submit" className="h-9 rounded-lg bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-blue-800">Save</button>
              </span>
            </label>
          </form>
        )}
      </section>

      <section aria-label="Project summary metrics" className="overview-metrics-grid grid gap-3">
        {metricCards.map((metric) => {
          const Icon = metric.icon
          const accent = metric.accent === 'purple'
            ? 'text-purple-700 dark:text-purple-300'
            : metric.accent === 'rose'
              ? 'text-rose-700 dark:text-rose-300'
              : metric.label === 'Evidence verification'
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-[#48688D] dark:text-blue-200'
          return (
            <button
              type="button"
              key={metric.label}
              onClick={metric.action}
              className={cn(
                'group flex min-h-[110px] min-w-0 flex-col rounded-[12px] border p-3 text-left shadow-[0_2px_5px_rgba(15,23,42,0.035)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_5px_12px_rgba(15,23,42,0.07)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none motion-reduce:transition-none',
                metric.surface,
              )}
            >
              <span className="flex min-w-0 items-start gap-1.5 text-[11px] font-semibold leading-tight tracking-[-0.01em] text-[#405A77] dark:text-slate-200">
                <Icon className={cn('mt-px size-3.5 shrink-0', accent)} aria-hidden="true" />
                <span className="min-w-0 whitespace-normal break-words">{metric.label}</span>
              </span>
              <span className={cn('mt-1.5 font-sans text-[28px] font-semibold leading-none tracking-[-0.035em] tabular-nums text-[#0D1F36] dark:text-white', metric.accent === 'purple' && 'text-purple-800 dark:text-purple-200', metric.accent === 'rose' && 'text-rose-800 dark:text-rose-200')}>
                {metric.value}
              </span>
              {metric.progress !== undefined ? (
                <span className="mt-auto block pt-1.5">
                  <span className="block h-1 overflow-hidden rounded-full bg-white/75 dark:bg-white/10">
                    <span className={cn('block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none', metric.highlight ? 'bg-[#1D4ED8]' : 'bg-[#1D4ED8]')} style={{ width: `${metric.progress}%` }} />
                  </span>
                  <span className="mt-1 block line-clamp-2 text-[10px] leading-tight text-[#637891] dark:text-slate-400">{metric.note}</span>
                </span>
              ) : <span className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-[#70839A] dark:text-slate-400">{metric.note}</span>}
            </button>
          )
        })}
      </section>

      <section aria-labelledby="industry-intelligence-title" className="overflow-hidden rounded-[14px] border border-[#DCE5F0] bg-white px-3 py-3 shadow-[0_3px_10px_rgba(18,42,72,0.04)] sm:px-3.5 dark:border-white/10 dark:bg-card">
        <div className="grid gap-3 lg:grid-cols-[0.72fr_1.12fr_1fr_1.16fr] lg:items-center lg:gap-0">
          <div className="flex min-w-0 items-center gap-2.5 lg:border-r lg:border-[#E5EBF3] lg:pr-3 dark:lg:border-white/10">
            <span className="flex size-[34px] shrink-0 items-center justify-center rounded-lg bg-[#F4EEFC] text-[#8055B7] dark:bg-purple-400/10 dark:text-purple-300"><Sparkles className="size-[18px]" aria-hidden="true" /></span>
            <h2 id="industry-intelligence-title" className="text-[14px] font-semibold leading-tight tracking-[-0.02em] text-[#0D1F36] dark:text-white">Industry intelligence</h2>
          </div>
          <div className="min-w-0 lg:border-r lg:border-[#E5EBF3] lg:px-3 dark:lg:border-white/10">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[14px] font-semibold text-[#172B46] dark:text-white">{industryName}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300"><span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />{!hasIndustryMetadata ? 'Legacy analysis' : analysis.detection_method === 'manual' ? 'Manually selected' : 'Automatically detected'}</span>
            </div>
            {secondaryIndustryNames.length > 0 && <p className="mt-0.5 text-[11px] leading-tight text-[#71839A] dark:text-slate-400"><span className="font-medium text-[#526984] dark:text-slate-300">Also relevant:</span> {secondaryIndustryNames.join(', ')}</p>}
          </div>
          <div className="flex items-center lg:border-r lg:border-[#E5EBF3] lg:px-3 dark:lg:border-white/10">
            <p className="text-[12px] leading-[1.45] text-[#536A84] dark:text-slate-300">Changing this selection does not alter the analysis until you choose Reanalyze. The original client request remains unchanged.</p>
          </div>
          <div className="min-w-0 lg:pl-3">
            <label htmlFor="overview-industry" className="mb-1.5 block text-[11px] font-semibold tracking-[0.01em] text-[#526984] dark:text-slate-300">Correct industry</label>
            <div className="flex min-w-0 gap-2">
              <select id="overview-industry" value={draftIndustry} onChange={(event) => setDraftIndustry(event.target.value === 'auto' ? 'auto' : event.target.value as IndustryId)} className="h-9 min-w-0 flex-1 rounded-lg border border-[#D7E1ED] bg-white px-3 text-[13px] font-medium text-[#203954] shadow-[0_1px_2px_rgba(15,23,42,0.025)] transition focus:border-[#86A9D5] focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-white/10 dark:bg-background dark:text-foreground dark:focus:ring-blue-400/10">
                <option value="auto">Automatic detection</option>
                {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
              <button type="button" onClick={() => onReanalyzeIndustry(draftIndustry)} disabled={!reanalysisNeeded || reanalyzing} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-[12px] font-semibold text-white shadow-[0_2px_5px_rgba(29,78,216,0.16)] transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-[#8BA6D8] disabled:shadow-none dark:disabled:bg-blue-900/60">
                {reanalyzing ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}{reanalyzing ? 'Reanalyzing' : 'Reanalyze'}
              </button>
            </div>
          </div>
        </div>
        {reanalysisError && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{reanalysisError}</p>}
      </section>
      {industryGaps.length > 0 && <section aria-label="Industry-specific gaps" className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-[#DCE5F0] bg-white px-3 py-2 shadow-[0_2px_6px_rgba(18,42,72,0.025)] dark:border-white/10 dark:bg-card">
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold text-[#405C7B] dark:text-slate-300">Industry-specific gaps <span className="font-medium tabular-nums text-[#8798AA] dark:text-slate-400">{industryGaps.length}</span></span>
        <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">{industryGaps.map((item) => <span key={item.id} className="max-w-full rounded-md border border-[#E2E9F1] bg-[#FAFBFD] px-2 py-1 text-[11px] leading-tight font-medium text-[#526984] dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">{item.text}</span>)}</div>
      </section>}
      <div className="overview-two-column-grid grid min-w-0 gap-4">
        <section aria-labelledby="requirement-distribution-title" className="min-w-0 rounded-[14px] border border-[#E1E7F0] bg-white p-4 shadow-[0_2px_4px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#315E96] dark:bg-blue-400/10 dark:text-blue-200"><Layers3 className="size-[19px]" aria-hidden="true" /></span>
              <div className="min-w-0"><h2 id="requirement-distribution-title" className="text-[17px] font-semibold tracking-[-0.02em] text-[#0D1F36] dark:text-white">Requirement distribution</h2>
              <p className="mt-0.5 text-[12px] text-[#647B94] dark:text-slate-400">{total} requirements by current status</p></div>
            </div>
            <button type="button" onClick={() => onNavigate('requirements')} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#EDF4FE] px-2.5 text-[12px] font-semibold text-[#1D4ED8] transition hover:bg-[#E1EDFC] dark:bg-blue-400/10 dark:text-blue-200 dark:hover:bg-blue-400/15">
              View details <ArrowRight className="size-3" aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center sm:gap-3">
            <Donut
              size={168}
              thickness={13}
              label={hoveredStatus ? STATUS_META[hoveredStatus].label : 'Requirements'}
              value={hoveredStatus ? countFor(hoveredStatus) : total}
              segments={counts.map(({ status, count }) => ({ key: status, value: count, className: STATUS_META[status].stroke, name: STATUS_META[status].label }))}
            />
            <div className="w-full min-w-0 flex-1 space-y-0">
              {counts.map(({ status, count }) => {
                const pct = total > 0 ? Math.round((count / total) * 100) : 0
                return (
                  <button
                    key={status}
                    type="button"
                    onMouseEnter={() => setHoveredStatus(status)}
                    onMouseLeave={() => setHoveredStatus(null)}
                    onFocus={() => setHoveredStatus(status)}
                    onBlur={() => setHoveredStatus(null)}
                    onClick={() => onNavigate('requirements')}
                    className="grid w-full grid-cols-[minmax(86px,auto)_minmax(36px,1fr)_auto] items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[11px] transition hover:bg-[#F4F7FB] dark:hover:bg-white/5 sm:gap-2.5 sm:text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap font-medium text-[#243A55] dark:text-slate-200"><span className={cn('size-2.5 shrink-0 rounded-full', STATUS_META[status].dot)} aria-hidden="true" /><span>{STATUS_META[status].label}</span></span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-[#E8EDF4] dark:bg-white/10"><span className={cn('block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none', STATUS_META[status].bar)} style={{ width: `${pct}%` }} /></span>
                    <span className="w-[64px] whitespace-nowrap text-right tabular-nums text-[#61748C] dark:text-slate-400">{count} ({pct}%)</span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        <section aria-labelledby="key-gaps-title" className="min-w-0 rounded-[14px] border border-[#E1E7F0] bg-white p-4 shadow-[0_2px_4px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#F4EEFC] text-[#8055B7] dark:bg-purple-400/10 dark:text-purple-300"><GitCompareArrows className="size-[19px]" aria-hidden="true" /></span>
              <div className="min-w-0"><h2 id="key-gaps-title" className="text-[17px] font-semibold tracking-[-0.02em] text-[#0D1F36] dark:text-white">Key gaps &amp; contradictions</h2>
              <p className="mt-0.5 text-[12px] text-[#647B94] dark:text-slate-400">Items to resolve before finalizing the brief</p></div>
            </div>
            <button type="button" onClick={() => onNavigate('requirements')} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#EDF4FE] px-2.5 text-[12px] font-semibold text-[#1D4ED8] transition hover:bg-[#E1EDFC] dark:bg-blue-400/10 dark:text-blue-200 dark:hover:bg-blue-400/15">
              View all ({openContradictions.length + missingItems.length}) <ArrowRight className="size-3" aria-hidden="true" />
            </button>
          </div>
          <div className="divide-y divide-[#E9EEF5] dark:divide-white/10">
            {previewContradictions.map((item) => (
              <button key={item.id} type="button" onClick={() => onSelectContradiction(item.id)} className="group flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-purple-50/70 dark:hover:bg-purple-400/5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-purple-50 text-purple-700 dark:bg-purple-400/10 dark:text-purple-300"><GitCompareArrows className="size-3" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="text-[13px] font-semibold text-[#172B46] dark:text-slate-100">{item.topic}</span><span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800 dark:bg-purple-400/10 dark:text-purple-200">Contradiction</span></span>
                  <span className="mt-0.5 block truncate text-[12px] leading-tight text-[#647B94] dark:text-slate-400">Conflicting statements need client resolution.</span>
                </span>
                <ChevronRight className="size-3.5 shrink-0 text-[#9AA9BA] transition group-hover:translate-x-0.5 group-hover:text-purple-700" aria-hidden="true" />
              </button>
            ))}
            {previewMissingItems.map((item) => (
              <button key={item.id} type="button" onClick={() => onSelectRequirement(item.id)} className="group flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-rose-50/70 dark:hover:bg-rose-400/5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300"><Info className="size-3" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="text-[13px] font-semibold text-[#172B46] dark:text-slate-100">{item.text}</span><span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-400/10 dark:text-rose-200">Missing</span></span>
                  <span className="mt-0.5 block truncate text-[12px] leading-tight text-[#647B94] dark:text-slate-400">{item.reason || 'Not specified in the client request.'}</span>
                </span>
                <ChevronRight className="size-3.5 shrink-0 text-[#9AA9BA] transition group-hover:translate-x-0.5 group-hover:text-rose-700" aria-hidden="true" />
              </button>
            ))}
            {openContradictions.length === 0 && missingItems.length === 0 && (
              <p className="flex items-center gap-2 px-2 py-7 text-xs text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-4" aria-hidden="true" />No unresolved contradictions or missing requirements.</p>
            )}
          </div>
        </section>
      </div>

      <div className="overview-two-column-grid grid min-w-0 gap-4">
        <section aria-labelledby="recent-activity-title" className="min-w-0 rounded-[14px] border border-[#E1E7F0] bg-white p-4 shadow-[0_2px_4px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#315E96] dark:bg-blue-400/10 dark:text-blue-200"><History className="size-[19px]" aria-hidden="true" /></span>
              <div><h2 id="recent-activity-title" className="text-[17px] font-semibold tracking-[-0.02em] text-[#0D1F36] dark:text-white">Recent activity</h2>
              <p className="mt-0.5 text-[12px] text-[#647B94] dark:text-slate-400">Recorded project updates</p></div>
            </div>
            <button type="button" onClick={() => onNavigate('history')} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#EDF4FE] px-2.5 text-[12px] font-semibold text-[#1D4ED8] transition hover:bg-[#E1EDFC] dark:bg-blue-400/10 dark:text-blue-200 dark:hover:bg-blue-400/15">
              View activity <ArrowRight className="size-3" aria-hidden="true" />
            </button>
          </div>
          {recentEvents.length > 0 ? (
            <ol className="space-y-0">
              {recentEvents.map((event, index) => (
                <li key={event.id} className="relative flex gap-2 pb-1.5 last:pb-0">
                  <span className="relative flex w-7 shrink-0 justify-center">
                    {index < recentEvents.length - 1 && <span className="absolute bottom-0 top-6 w-px bg-[#E1E7F0] dark:bg-white/10" aria-hidden="true" />}
                    <span className="relative z-[1] flex size-6 items-center justify-center rounded-full border-2 border-white bg-[#EDF4FF] text-[#1D4ED8] dark:border-card dark:bg-blue-400/10 dark:text-blue-300">{index === 0 ? <CheckCircle2 className="size-3" aria-hidden="true" /> : <Clock3 className="size-3" aria-hidden="true" />}</span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-3 gap-y-0.5 border-b border-[#E9EEF5] pb-1.5 last:border-0 last:pb-0 dark:border-white/10">
                    <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-[#172B46] dark:text-slate-100">{event.title}</span><span className="mt-0.5 block text-[11px] leading-snug text-[#71839A] dark:text-slate-400">{event.description}</span></span>
                    <time className="shrink-0 text-[11px] font-medium text-[#7B8CA2] dark:text-slate-500">{event.timestamp}</time>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="flex min-h-24 items-center gap-3 rounded-xl bg-[#F7F9FC] px-4 py-4 text-xs text-[#71839A] dark:bg-white/[0.03] dark:text-slate-400">
              <FileText className="size-4 shrink-0" aria-hidden="true" /> No recorded activity is available for this project yet.
            </div>
          )}
        </section>

        <section aria-labelledby="evidence-summary-title" className="flex min-w-0 flex-col rounded-[14px] border border-[#E1E7F0] bg-white p-4 shadow-[0_2px_4px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF2FF] text-[#315E96] dark:bg-blue-400/10 dark:text-blue-200"><ShieldCheck className="size-[19px]" aria-hidden="true" /></span>
              <div><h2 id="evidence-summary-title" className="text-[17px] font-semibold tracking-[-0.02em] text-[#0D1F36] dark:text-white">Evidence verification</h2>
              <p className="mt-0.5 text-[12px] text-[#647B94] dark:text-slate-400">Source quotation traceability</p></div>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3"><span className="text-[12px] font-medium text-[#526984] dark:text-slate-300">Verified exact quotes</span><strong className="text-[24px] font-bold leading-none tracking-tight tabular-nums text-[#0D1F36] dark:text-white">{coverageDisplay}</strong></div>
            <div className="h-1 overflow-hidden rounded-full bg-emerald-50 dark:bg-emerald-400/10"><div className="h-full rounded-full bg-emerald-500 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${confirmedCount > 0 ? Math.round(analysis.evidence_coverage_pct ?? 0) : 0}%` }} /></div>
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-2 dark:border-emerald-400/10 dark:bg-emerald-400/5">
              <p className="text-[11px] leading-snug text-emerald-950 dark:text-emerald-100"><strong className="font-bold">{verifiedConfirmedCount}/{confirmedCount}</strong> confirmed items carry a verified exact quote from the source.</p>
            </div>
            <p className="text-[10px] leading-snug text-[#7B8CA2] dark:text-slate-400">Measures quotation traceability, not semantic accuracy or project readiness.</p>
          </div>
          <button type="button" onClick={() => onNavigate('evidence')} className="mt-2.5 inline-flex h-8 w-fit self-start items-center justify-center gap-2 rounded-lg bg-[#EDF4FE] px-3.5 text-[12px] font-semibold text-[#1D4ED8] transition hover:bg-[#E1EDFC] dark:bg-blue-400/10 dark:text-blue-200 dark:hover:bg-blue-400/15">
            Inspect Evidence &amp; Verify <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </section>
      </div>

    </div>
  )
}
