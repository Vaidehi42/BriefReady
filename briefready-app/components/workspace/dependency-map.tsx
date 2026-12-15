'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, GitBranch } from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import { buildDependencyGraph, type DependencyNodeKind, type DependencyNodeStatus } from '@/lib/dependency'
import type { DeliverableEntry } from '@/lib/export'
import { cn } from '@/lib/utils'

const KIND_LABEL: Record<DependencyNodeKind, string> = {
  requirement: 'Requirements',
  clarification: 'Clarifications',
  deliverable: 'Deliverables',
  contradiction: 'Contradictions',
}

const STATUS_BADGE: Record<DependencyNodeStatus, string> = {
  Confirmed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
  Unclear: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  Missing: 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300',
  Suggested: 'bg-purple-100 text-purple-800 dark:bg-purple-400/15 dark:text-purple-300',
  Open: 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300',
  Resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
  Complete: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
  Pending: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300',
}

export function DependencyMap({
  analysis,
  deliverables,
  resolvedContradictions,
  onSelectRequirement,
  onNavigate,
}: {
  analysis: AnalyzeResponse
  deliverables: DeliverableEntry[]
  resolvedContradictions: Record<string, boolean>
  onSelectRequirement: (id: string) => void
  onNavigate: (tab: string) => void
}) {
  const graph = useMemo(
    () => buildDependencyGraph(analysis, deliverables, resolvedContradictions),
    [analysis, deliverables, resolvedContradictions],
  )
  const [kindFilter, setKindFilter] = useState<'all' | DependencyNodeKind>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'confirmed'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const visibleNodes = useMemo(() => {
    return graph.nodes.filter((node) => {
      if (kindFilter !== 'all' && node.kind !== kindFilter) return false
      if (statusFilter === 'confirmed' && node.status !== 'Confirmed' && node.status !== 'Complete' && node.status !== 'Resolved') return false
      if (statusFilter === 'open' && (node.status === 'Confirmed' || node.status === 'Complete' || node.status === 'Resolved')) return false
      return true
    })
  }, [graph.nodes, kindFilter, statusFilter])

  const visibleIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes])
  const visibleEdges = useMemo(
    () => graph.edges.filter((edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to)),
    [graph.edges, visibleIds],
  )

  const columns: DependencyNodeKind[] = kindFilter === 'all' ? ['clarification', 'requirement', 'deliverable'] : [kindFilter]
  const columnX: Record<string, number> = { clarification: 16, requirement: 350, deliverable: 700, contradiction: 700 }
  const cardWidth: Record<string, number> = { clarification: 270, requirement: 280, deliverable: 250, contradiction: 250 }
  const cardHeight = 58
  const gap = 14

  const layout = useMemo(() => {
    const positions: Record<string, { x: number; y: number; w: number; h: number }> = {}
    for (const kind of columns) {
      const nodes = visibleNodes.filter((n) => n.kind === kind)
      nodes.forEach((node, index) => {
        positions[node.id] = {
          x: columnX[kind],
          y: 16 + index * (cardHeight + gap),
          w: cardWidth[kind],
          h: cardHeight,
        }
      })
    }
    return positions
  }, [columns, visibleNodes])

  const canvasHeight = Math.max(
    300,
    ...columns.map((kind) => 16 + visibleNodes.filter((n) => n.kind === kind).length * (cardHeight + gap) + 20),
  )

  const selected = graph.nodes.find((n) => n.id === selectedId) ?? null
  const connections = selected
    ? graph.edges.filter((e) => e.from === selected.id || e.to === selected.id)
    : []

  const statuses: Array<'all' | 'open' | 'confirmed'> = ['all', 'open', 'confirmed']

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <section className="relative overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-[11px] font-medium text-blue-100/85">
          <span>Projects</span><span aria-hidden="true">›</span><span className="text-white">Dependency Map</span>
        </nav>
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Requirement Dependency Map</h1>
        <p className="mt-1 text-[13px] leading-snug text-blue-50/90">See how requirements, clarifications and deliverables connect. Inferred links are marked Suggested.</p>
      </section>

      <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[#DCE5F2] bg-white px-3 py-2.5 text-xs dark:border-white/10 dark:bg-card">
        <span className="font-medium text-muted-foreground">Show:</span>
        {(['all', 'requirement', 'clarification', 'deliverable', 'contradiction'] as const).map((kind) => (
          <button key={kind} type="button" onClick={() => setKindFilter(kind)} aria-pressed={kindFilter === kind} className={cn('rounded-full border px-2.5 py-1 text-[11px] font-medium', kindFilter === kind ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white' : 'border-border bg-card text-muted-foreground hover:bg-accent')}>
            {kind === 'all' ? `All (${graph.nodes.length})` : `${KIND_LABEL[kind]} (${graph.nodes.filter((n) => n.kind === kind).length})`}
          </button>
        ))}
        <span className="ml-auto font-medium text-muted-foreground">Status:</span>
        {statuses.map((status) => (
          <button key={status} type="button" onClick={() => setStatusFilter(status)} aria-pressed={statusFilter === status} className={cn('rounded-full border px-2.5 py-1 text-[11px] font-medium', statusFilter === status ? 'border-[#1D4ED8] bg-[#DBEAFE] text-[#1D4ED8] dark:bg-blue-400/10' : 'border-border bg-card text-muted-foreground hover:bg-accent')}>
            {status === 'all' ? 'All' : status === 'open' ? 'Open only' : 'Confirmed only'}
          </button>
        ))}
      </div>

      {visibleNodes.length === 0 ? (
        <div className="rounded-[14px] border border-[#DCE5F2] bg-white px-5 py-10 text-center dark:border-white/10 dark:bg-card">
          <GitBranch className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-foreground">No project items match these filters</p>
          <p className="mt-1 text-xs text-muted-foreground">Adjust the filters or add requirements and deliverables to build the map.</p>
        </div>
      ) : (
        <section aria-label="Dependency graph" className="overflow-x-auto rounded-[14px] border border-[#DCE5F2] bg-white p-2 shadow-[0_3px_12px_rgba(13,31,54,0.05)] dark:border-white/10 dark:bg-card">
          <div className="relative min-w-[960px]" style={{ height: canvasHeight }}>
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {visibleEdges.map((edge) => {
                const from = layout[edge.from]
                const to = layout[edge.to]
                if (!from || !to) return null
                const x1 = from.x + from.w
                const y1 = from.y + from.h / 2
                const x2 = to.x < x1 ? to.x + to.w : to.x
                const y2 = to.y + to.h / 2
                const midX = (x1 + x2) / 2
                const active = selectedId && (edge.from === selectedId || edge.to === selectedId)
                return (
                  <path
                    key={edge.id}
                    d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={edge.inferred ? '#C084FC' : active ? '#1D4ED8' : '#94A3B8'}
                    strokeWidth={active ? 2 : 1.2}
                    strokeDasharray={edge.inferred ? '4 4' : undefined}
                    opacity={selectedId && !active ? 0.25 : 0.8}
                  />
                )
              })}
            </svg>
            {visibleNodes.map((node) => {
              const pos = layout[node.id]
              if (!pos) return null
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedId(selectedId === node.id ? null : node.id)}
                  title={node.detail}
                  style={{ left: pos.x, top: pos.y, width: pos.w, height: pos.h }}
                  className={cn(
                    'absolute flex flex-col justify-center gap-0.5 rounded-lg border bg-white px-2.5 text-left shadow-sm transition dark:bg-[#101B2D]',
                    selectedId === node.id ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/25' : 'border-[#DCE5F2] hover:border-[#7EA2D0] dark:border-white/10',
                  )}
                >
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-[11px] font-semibold text-foreground">{node.kind === 'requirement' ? (node.requirementId ? `${node.requirementId} · ` : '') : ''}{node.label}</span>
                    <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold', STATUS_BADGE[node.status])}>{node.status}</span>
                  </span>
                  <span className="truncate text-[10px] text-muted-foreground">{node.detail}</span>
                  {node.requirementId ? <ArrowRight className="absolute -right-1.5 top-1/2 hidden" aria-hidden="true" /> : null}
                </button>
              )
            })}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-5 bg-slate-400" aria-hidden="true" /> Explicit relationship</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-5 border-t-2 border-dashed border-purple-400" aria-hidden="true" /> Suggested (inferred)</span>
        <span>Click a node to inspect its links.</span>
      </div>

      {selected && (
        <section className="rounded-[14px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{selected.kind}</p>
              <h2 className="mt-0.5 text-sm font-semibold text-foreground">{selected.label}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{selected.detail}</p>
            </div>
            {selected.kind === 'requirement' && selected.requirementId && (
              <button type="button" onClick={() => onSelectRequirement(selected.requirementId!)} className="rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF]">Open in Requirement Review</button>
            )}
            {selected.kind === 'clarification' && (
              <button type="button" onClick={() => onNavigate('questions')} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent">Open Clarification Questions</button>
            )}
            {selected.kind === 'deliverable' && (
              <button type="button" onClick={() => onNavigate('deliverables')} className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent">Open Deliverables Checklist</button>
            )}
          </div>
          {connections.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">No linked items were found for this node.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
              {connections.map((edge) => {
                const otherId = edge.from === selected.id ? edge.to : edge.from
                const other = graph.nodes.find((n) => n.id === otherId)
                if (!other) return null
                return (
                  <li key={edge.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-foreground">{other.label}</span>
                      <span className="ml-2 text-muted-foreground">{edge.label}{edge.inferred ? ' · Suggested' : ''}</span>
                    </span>
                    {other.kind === 'requirement' && other.requirementId && (
                      <button type="button" onClick={() => onSelectRequirement(other.requirementId!)} className="shrink-0 text-[11px] font-medium text-primary hover:underline">Open requirement</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
