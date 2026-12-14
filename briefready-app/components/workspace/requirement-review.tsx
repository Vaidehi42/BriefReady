'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type Contradiction, type RequirementItem } from '@/lib/api'
import { STATUS_META, STATUS_ORDER, type Status } from '@/lib/status'
import { cn } from '@/lib/utils'

export function RequirementReview({
  items,
  contradictions = [],
  selectedId,
  onSelect,
  onSelectContradiction,
}: {
  items: RequirementItem[]
  contradictions?: Contradiction[]
  selectedId: string | null
  onSelect: (id: string) => void
  onSelectContradiction?: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<Status | 'all' | 'contradictions'>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const tableRef = useRef<HTMLTableSectionElement>(null)

  useEffect(() => {
    if (!selectedId) return
    requestAnimationFrame(() => {
      tableRef.current
        ?.querySelector(`[data-req-row="${selectedId}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }, [selectedId])

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category))).sort(),
    [items],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter !== 'all' && normalizeStatus(item.status) !== statusFilter) return false
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (q) {
        const hay = `${item.text} ${item.source_quote ?? ''} ${item.reason ?? ''} ${item.category}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, query, statusFilter, categoryFilter])

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar: Search + Status + Category */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search requirements or quotes..."
            aria-label="Search requirements"
            className="h-8 w-full rounded-md border border-border bg-card pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-card p-0.5" role="group" aria-label="Filter by status">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={cn(
                'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                statusFilter === 'all' ? 'bg-[#0B1F3A] text-white' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              All ({items.length})
            </button>
            {STATUS_ORDER.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={cn(
                  'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                  statusFilter === s ? 'bg-[#0B1F3A] text-white' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {STATUS_META[s].label} ({items.filter((i) => normalizeStatus(i.status) === s).length})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setStatusFilter('contradictions')}
              className={cn(
                'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                statusFilter === 'contradictions'
                  ? 'bg-purple-700 text-white'
                  : 'text-purple-700 hover:bg-purple-500/10 dark:text-purple-300',
              )}
            >
              Contradictions ({contradictions.length})
            </button>
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-8 rounded-md border border-border bg-card px-2 text-[11px] font-medium text-foreground focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Compact Data Table */}
      {statusFilter === 'contradictions' ? (
        <div className="space-y-3">
          {contradictions.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              No contradictions detected in this project.
            </div>
          ) : (
            contradictions.map((c, idx) => (
              <div
                key={`${c.topic}-${idx}`}
                onClick={() => onSelectContradiction?.(c.id)}
                className={cn(
                  'rounded-lg border border-purple-500/40 bg-purple-500/5 p-4 text-sm transition-colors',
                  onSelectContradiction && 'cursor-pointer hover:bg-purple-500/10',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-500/10 px-2.5 py-0.5 text-xs font-semibold text-purple-700 dark:text-purple-300">
                    Contradiction · {c.topic}
                  </span>
                </div>
                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  <div className="rounded border border-border bg-card p-2.5 text-xs">
                    <div className="font-semibold text-muted-foreground">Statement A</div>
                    <p className="mt-1 italic text-foreground">&ldquo;{c.quote_a}&rdquo;</p>
                  </div>
                  <div className="rounded border border-border bg-card p-2.5 text-xs">
                    <div className="font-semibold text-muted-foreground">Statement B</div>
                    <p className="mt-1 italic text-foreground">&ldquo;{c.quote_b}&rdquo;</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-input text-[11px] font-medium text-muted-foreground">
                <th className="w-14 px-3 py-2">ID</th>
                <th className="px-3 py-2">Requirement</th>
                <th className="w-36 px-3 py-2">Category</th>
                <th className="w-28 px-3 py-2">Status</th>
                <th className="hidden px-3 py-2 md:table-cell">Evidence / Reason</th>
              </tr>
            </thead>
            <tbody ref={tableRef} className="divide-y divide-[#E2E8F0]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-xs text-muted-foreground">
                    No requirements match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const active = item.id === selectedId
                  return (
                    <tr
                      key={item.id}
                      data-req-row={item.id}
                      onClick={() => onSelect(item.id)}
                      className={cn(
                        'cursor-pointer transition-colors',
                        active ? 'bg-[#DBEAFE]/45' : 'hover:bg-input',
                      )}
                    >
                      <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">{item.id}</td>
                      <td className="px-3 py-2.5 font-medium text-foreground">{item.text}</td>
                      <td className="px-3 py-2.5 text-muted-foreground">{item.category}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={normalizeStatus(item.status)} />
                      </td>
                      <td className="hidden max-w-xs truncate px-3 py-2.5 text-muted-foreground md:table-cell">
                        {item.source_quote ? `“${item.source_quote}”` : item.reason || '—'}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  )
}
