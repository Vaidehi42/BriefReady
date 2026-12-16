'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Layers3,
  Lightbulb,
  ListChecks,
  PackageCheck,
  Search,
  ShieldAlert,
  UserRound,
  Zap,
} from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type Contradiction, type RequirementItem } from '@/lib/api'
import { shortSourceTitle } from '@/lib/source-types'
import { STATUS_META, STATUS_ORDER, type Status } from '@/lib/status'
import { cn } from '@/lib/utils'

const STATUS_FILTER_ICON: Record<Status, typeof CheckCircle2> = {
  confirmed: CheckCircle2,
  unclear: CircleHelp,
  missing: AlertTriangle,
  suggested: Lightbulb,
}

function CategoryIcon({ category }: { category: string }) {
  const value = category.toLowerCase()
  const Icon = value.includes('deliver')
    ? PackageCheck
    : value.includes('date') || value.includes('time')
      ? CalendarDays
      : value.includes('client') || value.includes('responsib')
        ? UserRound
        : value.includes('constraint')
          ? ShieldAlert
          : value.includes('task')
            ? ListChecks
            : Layers3
  return <Icon className="size-3 shrink-0 text-[#71839A]" aria-hidden="true" />
}

export function RequirementReview({
  items,
  contradictions = [],
  selectedId,
  resolved = {},
  onSelect,
  onSelectContradiction,
  onToggleResolved,
  sources = [],
}: {
  items: RequirementItem[]
  contradictions?: Contradiction[]
  selectedId: string | null
  resolved?: Record<string, boolean>
  onSelect: (id: string) => void
  onSelectContradiction?: (id: string) => void
  onToggleResolved?: (id: string) => void
  sources?: Array<{ id: string; name: string }>
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<Status | 'all' | 'contradictions'>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [sourceFilter, setSourceFilter] = useState<string>('all')
  const tableRef = useRef<HTMLTableSectionElement>(null)

  useEffect(() => {
    if (!selectedId) return
    requestAnimationFrame(() => {
      tableRef.current
        ?.querySelector(`[data-req-row="${selectedId}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }, [selectedId])

  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category))).sort(),
    [items],
  )
  const sourceOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const source of sources) map.set(source.id, shortSourceTitle(source.name))
    for (const item of items) {
      for (const ref of item.source_refs ?? []) {
        if (!map.has(ref.source_id)) map.set(ref.source_id, shortSourceTitle(ref.source_name, ref.source_type))
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [items, sources])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter !== 'all' && statusFilter !== 'contradictions' && normalizeStatus(item.status) !== statusFilter) return false
      if (statusFilter === 'contradictions') return false
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (sourceFilter !== 'all') {
        const refs = item.source_refs ?? []
        if (refs.length > 0) {
          if (!refs.some((ref) => ref.source_id === sourceFilter)) return false
        } else if (item.status === 'Confirmed') {
          return false
        }
      }
      if (q) {
        const hay = `${item.text} ${item.source_quote ?? ''} ${item.reason ?? ''} ${item.category} ${(item.source_refs ?? []).map((ref) => ref.source_name).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, query, statusFilter, categoryFilter, sourceFilter])

  const counts = useMemo(() => ({
    confirmed: items.filter((item) => normalizeStatus(item.status) === 'confirmed').length,
    unclear: items.filter((item) => normalizeStatus(item.status) === 'unclear').length,
    missing: items.filter((item) => normalizeStatus(item.status) === 'missing').length,
    suggested: items.filter((item) => normalizeStatus(item.status) === 'suggested').length,
  }), [items])
  const resolvedCount = contradictions.filter((item) => resolved[item.id]).length

  const openAllContradictions = () => {
    setStatusFilter('contradictions')
    requestAnimationFrame(() => tableRef.current?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <section aria-labelledby="extracted-requirements-title" className="overflow-hidden rounded-[14px] border border-[#DCE5F2] bg-white shadow-[0_3px_12px_rgba(13,31,54,0.055)] dark:border-white/10 dark:bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FC] text-[#315C91] dark:bg-blue-300/10 dark:text-blue-200">
              <Layers3 className="size-[17px]" aria-hidden="true" />
            </span>
            <h2 id="extracted-requirements-title" className="text-[17px] font-semibold tracking-[-0.025em] text-[#0D1F36] dark:text-white">Extracted requirements</h2>
            <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-[#EEF2F8] px-2 text-[12px] font-semibold tabular-nums text-[#435B78] dark:bg-white/10 dark:text-slate-200">{items.length}</span>
          </div>
          <span className="text-[11px] font-medium text-[#8292A5] dark:text-slate-400">Select a row to inspect its source</span>
        </div>

        <div className="px-4 pb-3 sm:px-5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px_190px]">
            <label className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#71839A]" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search requirements or quotes..."
                aria-label="Search requirements"
                className="h-9 w-full rounded-lg border border-[#DCE5F0] bg-white pl-9 pr-3 text-[12px] text-[#172B46] shadow-[0_1px_2px_rgba(15,23,42,0.025)] placeholder:text-[#8A99AB] focus:border-[#7EA2D0] focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-white/10 dark:bg-background dark:text-foreground dark:focus:ring-blue-400/10"
              />
            </label>
            <label className="sr-only" htmlFor="requirement-category-filter">Filter by category</label>
            <select
              id="requirement-category-filter"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter by category"
              className="h-9 min-w-0 rounded-lg border border-[#DCE5F0] bg-white px-3 text-[12px] font-medium text-[#405772] shadow-[0_1px_2px_rgba(15,23,42,0.025)] focus:border-[#7EA2D0] focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-white/10 dark:bg-background dark:text-foreground dark:focus:ring-blue-400/10"
            >
              <option value="all">All categories</option>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <label className="sr-only" htmlFor="requirement-source-filter">Filter by source</label>
            <select
              id="requirement-source-filter"
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value)}
              aria-label="Filter by source"
              className="h-9 min-w-0 rounded-lg border border-[#DCE5F0] bg-white px-3 text-[12px] font-medium text-[#405772] shadow-[0_1px_2px_rgba(15,23,42,0.025)] focus:border-[#7EA2D0] focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-white/10 dark:bg-background dark:text-foreground dark:focus:ring-blue-400/10"
            >
              <option value="all">All sources</option>
              {sourceOptions.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
            </select>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter requirements by status">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              aria-pressed={statusFilter === 'all'}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-semibold transition-colors',
                statusFilter === 'all' ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white shadow-sm' : 'border-[#E0E7F0] bg-white text-[#536982] hover:bg-[#F5F8FC] dark:border-white/10 dark:bg-card dark:text-slate-300 dark:hover:bg-white/5',
              )}
            >
              <Layers3 className="size-3 shrink-0" aria-hidden="true" /> All <span className={cn('tabular-nums', statusFilter === 'all' ? 'text-white/75' : 'text-[#8292A5]')}>{items.length}</span>
            </button>
            {STATUS_ORDER.map((status) => {
              const Icon = STATUS_FILTER_ICON[status]
              const active = statusFilter === status
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-semibold transition-colors',
                    active ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white shadow-sm' : `border-[#E0E7F0] bg-white ${STATUS_META[status].text} hover:bg-[#F7F9FC] dark:border-white/10 dark:bg-card dark:hover:bg-white/5`,
                  )}
                >
                  <Icon className="size-3 shrink-0" aria-hidden="true" /> {STATUS_META[status].label} <span className={cn('tabular-nums', active ? 'text-white/75' : 'opacity-75')}>{counts[status]}</span>
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => setStatusFilter('contradictions')}
              aria-pressed={statusFilter === 'contradictions'}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-semibold text-purple-800 transition-colors dark:text-purple-200',
                statusFilter === 'contradictions' ? 'border-purple-700 bg-purple-700 text-white shadow-sm dark:border-purple-600 dark:bg-purple-700 dark:text-white' : 'border-purple-200 bg-purple-50/70 hover:bg-purple-100/80 dark:border-purple-400/20 dark:bg-purple-400/10 dark:hover:bg-purple-400/15',
              )}
            >
              <Zap className="size-3 shrink-0" aria-hidden="true" /> Contradictions <span className="tabular-nums opacity-75">{contradictions.length}</span>
            </button>
          </div>
        </div>

        <div className="requirement-review-scrollbar max-h-[min(48svh,520px)] overflow-y-auto overflow-x-hidden border-t border-[#E4EAF2] dark:border-white/10">
          {statusFilter === 'contradictions' ? (
            contradictions.length === 0 ? (
              <p className="px-4 py-10 text-center text-[13px] text-[#71839A]">No contradictions detected in this project.</p>
            ) : (
              <div className="divide-y divide-[#ECEFF4] dark:divide-white/10">
                {contradictions.map((contradiction) => (
                  <button
                    key={contradiction.id}
                    type="button"
                    onClick={() => onSelectContradiction?.(contradiction.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-purple-50/60 dark:hover:bg-purple-400/5"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-2"><span className="font-mono text-[10px] text-[#8271AA]">{contradiction.id}</span><span className="truncate text-[13px] font-semibold text-[#27334B] dark:text-slate-100">{contradiction.topic}</span></span>
                      <span className="mt-0.5 block truncate text-[11px] text-[#71839A] dark:text-slate-400">{contradiction.quote_a} · {contradiction.quote_b}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-purple-500" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )
          ) : (
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="sticky top-0 z-[1] bg-[#F1F5FA] text-[10px] font-semibold uppercase tracking-[0.045em] text-[#61758E] dark:bg-[#18283C] dark:text-slate-300">
                <tr className="border-b border-[#DCE5F0] dark:border-white/10">
                  <th className="w-[8%] min-w-10 px-2.5 py-2.5 sm:px-3">ID</th>
                  <th className="w-[27%] px-2.5 py-2.5 sm:px-3">Requirement</th>
                  <th className="w-[21%] px-2.5 py-2.5 sm:px-3">Category</th>
                  <th className="w-[15%] px-2.5 py-2.5 sm:px-3">Status</th>
                  <th className="w-[29%] px-2.5 py-2.5 sm:px-3">Evidence / Reason</th>
                </tr>
              </thead>
              <tbody ref={tableRef} className="divide-y divide-[#E7ECF3] dark:divide-white/10">
                {filtered.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-[12px] text-[#71839A]">No requirements match the current filters.</td></tr>
                ) : filtered.map((item) => {
                  const active = item.id === selectedId
                  const Category = CategoryIcon
                  return (
                    <tr
                      key={item.id}
                      data-req-row={item.id}
                      onClick={() => onSelect(item.id)}
                      className={cn('cursor-pointer transition-colors', active ? 'bg-[#EAF2FF]/80 dark:bg-blue-400/10' : 'hover:bg-[#F8FAFD] dark:hover:bg-white/[0.025]')}
                    >
                      <td className="px-2.5 py-2.5 font-mono text-[10px] font-medium text-[#77899E] sm:px-3">{item.id}</td>
                      <td className="px-2.5 py-2.5 text-[12px] font-semibold leading-snug text-[#172B46] dark:text-slate-100 sm:px-3">{item.text}</td>
                      <td className="px-2.5 py-2.5 sm:px-3"><span className="inline-flex max-w-full items-start gap-1.5 rounded-md border border-[#E3EAF2] bg-[#F7F9FC] px-2 py-1 text-[10px] font-medium leading-snug text-[#526984] dark:border-white/10 dark:bg-white/5 dark:text-slate-300"><Category category={item.category} /><span className="min-w-0 whitespace-normal break-words">{item.category}</span></span></td>
                      <td className="px-2.5 py-2.5 sm:px-3"><StatusBadge status={normalizeStatus(item.status)} /></td>
                      <td className="px-2.5 py-2.5 text-[11px] leading-snug text-[#647B94] sm:px-3 dark:text-slate-400">
                        {(() => {
                          const allRefs = item.source_refs ?? []
                          const matching = sourceFilter === 'all' ? allRefs : allRefs.filter((ref) => ref.source_id === sourceFilter)
                          const orderedRefs = [...matching, ...allRefs.filter((ref) => !matching.includes(ref))]
                          const primary = orderedRefs[0]
                          const displayQuote = primary?.quote ?? item.source_quote
                          if (!displayQuote) {
                            return <span className="line-clamp-2">{item.reason || 'No supporting quotation provided.'}</span>
                          }
                          return (
                            <>
                              <span className="line-clamp-2 italic text-[#405873] dark:text-slate-300">&ldquo;{displayQuote}&rdquo;</span>
                              {primary && (
                                <span className="mt-1 flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(event) => { event.stopPropagation(); setSourceFilter(primary.source_id) }}
                                    title={primary.locator ?? undefined}
                                    className="inline-flex max-w-full items-center gap-1 rounded border border-[#DCE5F2] bg-[#F8FAFD] px-1.5 py-0.5 text-[9px] font-medium text-[#315C91] hover:bg-[#EAF2FF] dark:border-white/10 dark:bg-white/5 dark:text-blue-200"
                                  >
                                    <span className="truncate">{shortSourceTitle(primary.source_name, primary.source_type)}</span>
                                    {primary.locator && <span className="shrink-0 text-[#71839A]">{primary.locator}</span>}
                                  </button>
                                  {orderedRefs.length > 1 && <span className="text-[9px] text-[#71839A]">+{orderedRefs.length - 1} source{orderedRefs.length - 1 === 1 ? '' : 's'}</span>}
                                </span>
                              )}
                              <details className="mt-1.5" onClick={(event) => event.stopPropagation()}>
                                <summary className="cursor-pointer select-none text-[10px] font-medium text-[#315C91] hover:underline dark:text-blue-300">View source context &rarr;</summary>
                                <div className="mt-1.5 space-y-1.5 rounded-md border border-[#E3EAF2] bg-[#F8FAFD] p-2 dark:border-white/10 dark:bg-white/[0.025]">
                                  {orderedRefs.length === 0 && <p className="whitespace-pre-wrap break-words text-[10px] italic text-[#405873] dark:text-slate-300">&ldquo;{displayQuote}&rdquo;</p>}
                                  {orderedRefs.map((ref, refIdx) => (
                                    <div key={`${ref.source_id}-${refIdx}`} className="space-y-0.5">
                                      <p className="text-[10px] font-semibold text-[#315C91] dark:text-blue-200">{shortSourceTitle(ref.source_name, ref.source_type)}{ref.locator ? ` · ${ref.locator}` : ''}{sourceFilter !== 'all' && ref.source_id === sourceFilter ? ' · selected source' : ''}</p>
                                      {ref.quote && <p className="whitespace-pre-wrap break-words text-[10px] italic leading-relaxed text-[#405873] dark:text-slate-300">&ldquo;{ref.quote}&rdquo;</p>}
                                    </div>
                                  ))}
                                </div>
                              </details>
                            </>
                          )
                        })()}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[#E5EBF3] bg-[#FBFCFE] px-4 py-2 text-[10px] text-[#7C8EA3] dark:border-white/10 dark:bg-white/[0.02]">
          <span>Showing {statusFilter === 'contradictions' ? contradictions.length : filtered.length} of {statusFilter === 'contradictions' ? contradictions.length : items.length} {statusFilter === 'contradictions' ? 'contradictions' : 'requirements'}</span>
          <span>Choose a row to locate its source</span>
        </div>
      </section>

      <section aria-labelledby="contradiction-review-title" className="overflow-hidden rounded-[14px] border border-purple-200/90 bg-white shadow-[0_3px_12px_rgba(77,43,137,0.055)] dark:border-purple-400/20 dark:bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 bg-[#FCFAFF] px-4 py-3 dark:border-purple-400/10 dark:bg-purple-400/[0.035] sm:px-5">
          <div className="flex items-center gap-2.5">
            <Zap className="size-[18px] text-purple-700 dark:text-purple-300" aria-hidden="true" />
            <h2 id="contradiction-review-title" className="text-[16px] font-semibold tracking-[-0.02em] text-[#1B2140] dark:text-white">Contradiction review</h2>
            <span className="inline-flex h-6 min-w-7 items-center justify-center rounded-full bg-purple-100 px-2 text-[12px] font-semibold tabular-nums text-purple-800 dark:bg-purple-400/10 dark:text-purple-200">{contradictions.length}</span>
          </div>
          <button type="button" onClick={openAllContradictions} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#174CB4] transition hover:text-[#0B347F] dark:text-blue-300 dark:hover:text-blue-200">
            View all contradictions <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
        {contradictions.length > 0 ? contradictions.map((previewContradiction) => (
          <div key={previewContradiction.id} className="p-3.5 sm:p-4">
            <div className="rounded-[11px] border border-purple-200 bg-[#FBF9FF] p-3 dark:border-purple-400/20 dark:bg-purple-400/[0.035]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-7 min-w-10 items-center justify-center rounded-md border border-purple-300 bg-white px-2 font-mono text-[11px] font-semibold text-purple-800 dark:border-purple-400/20 dark:bg-white/5 dark:text-purple-200">{previewContradiction.id}</span>
                  <span className="truncate text-[13px] font-semibold text-[#252542] dark:text-slate-100">{previewContradiction.topic}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-purple-100 px-2.5 text-[10px] font-semibold text-purple-800 dark:bg-purple-400/10 dark:text-purple-200"><Zap className="size-3" aria-hidden="true" />{resolved[previewContradiction.id] ? 'Resolved' : 'Contradiction'}</span>
                  {onToggleResolved && <button type="button" onClick={() => onToggleResolved(previewContradiction.id)} aria-pressed={!!resolved[previewContradiction.id]} className="inline-flex h-7 items-center gap-1 rounded-md border border-purple-200 bg-white px-2 text-[10px] font-semibold text-[#5E4A83] transition hover:bg-purple-50 dark:border-purple-400/20 dark:bg-white/5 dark:text-purple-200 dark:hover:bg-purple-400/10"><Check className="size-3" aria-hidden="true" />{resolved[previewContradiction.id] ? 'Resolved' : 'Mark resolved'}</button>}
                </div>
              </div>
              <div className="relative mt-2.5 grid gap-2 md:grid-cols-[1fr_34px_1fr] md:items-stretch">
                <button type="button" onClick={() => onSelectContradiction?.(previewContradiction.id)} className="min-w-0 rounded-lg border border-[#E5DDF5] bg-white/80 px-3 py-2.5 text-left transition hover:border-purple-300 hover:bg-white dark:border-purple-400/15 dark:bg-white/[0.025] dark:hover:bg-white/5">
                  <span className="block text-[9px] font-bold uppercase tracking-[0.08em] text-[#7D6A9F]">Statement A{previewContradiction.source_ref_a ? ` · ${previewContradiction.source_ref_a.source_name}${previewContradiction.source_ref_a.locator ? ` · ${previewContradiction.source_ref_a.locator}` : ''}` : ''}</span>
                  <span className="mt-1 block text-[12px] leading-relaxed text-[#263650] dark:text-slate-200">&ldquo;{previewContradiction.quote_a}&rdquo;</span>
                </button>
                <span className="flex items-center justify-center text-[17px] font-medium text-purple-500" aria-hidden="true">≠</span>
                <button type="button" onClick={() => onSelectContradiction?.(previewContradiction.id)} className="min-w-0 rounded-lg border border-[#E5DDF5] bg-white/80 px-3 py-2.5 text-left transition hover:border-purple-300 hover:bg-white dark:border-purple-400/15 dark:bg-white/[0.025] dark:hover:bg-white/5">
                  <span className="block text-[9px] font-bold uppercase tracking-[0.08em] text-[#7D6A9F]">Statement B{previewContradiction.source_ref_b ? ` · ${previewContradiction.source_ref_b.source_name}${previewContradiction.source_ref_b.locator ? ` · ${previewContradiction.source_ref_b.locator}` : ''}` : ''}</span>
                  <span className="mt-1 block text-[12px] leading-relaxed text-[#263650] dark:text-slate-200">&ldquo;{previewContradiction.quote_b}&rdquo;</span>
                </button>
              </div>
            </div>
          </div>
        )) : (
          <div className="flex items-center gap-2.5 px-5 py-5 text-[12px] text-emerald-800 dark:text-emerald-300"><CheckCircle2 className="size-4" aria-hidden="true" />No contradictions detected for this project.</div>
        )}
      </section>
    </div>
  )
}
