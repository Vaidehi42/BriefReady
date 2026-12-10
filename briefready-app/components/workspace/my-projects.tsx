'use client'

import { useMemo, useState } from 'react'
import {
  Archive,
  ArrowRight,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import type { Project } from '@/lib/models'
import { cn } from '@/lib/utils'

export function MyProjects({
  projects,
  activeProjectId,
  onOpenProject,
  onNewAnalysis,
  onRenameProject,
  onArchiveProject,
  onRestoreProject,
  onDeleteProject,
}: {
  projects: Project[]
  onOpenProject: (id: string) => void
  activeProjectId?: string | null
  onNewAnalysis: () => void
  onRenameProject: (id: string, name: string) => void
  onArchiveProject: (id: string) => void
  onRestoreProject: (id: string) => void
  onDeleteProject: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [showArchived, setShowArchived] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  const activeProjects = useMemo(() => projects.filter((p) => p.archivedAt === null), [projects])
  const archivedProjects = useMemo(() => projects.filter((p) => p.archivedAt !== null), [projects])
  const attentionCount = activeProjects.filter((p) => p.readinessLabel === 'Clarification required').length
  const readyCount = activeProjects.filter((p) => p.readinessLabel !== 'Clarification required').length

  const visible = useMemo(() => {
    const base = showArchived ? archivedProjects : activeProjects
    const q = query.trim().toLowerCase()
    return base.filter((p) => {
      if (statusFilter !== 'all' && p.readinessLabel !== statusFilter) return false
      if (q && !`${p.name} ${p.description} ${p.projectType}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [activeProjects, archivedProjects, showArchived, query, statusFilter])

  return (
    <div className="-m-4 min-h-[calc(100vh-4.5rem)] bg-[#F8FAFC] px-4 pb-12 text-[#0F172A] md:-m-6 md:px-8 md:pb-16">
      <section className="relative mx-auto max-w-7xl overflow-hidden rounded-b-2xl border-x border-b border-[#E2E8F0] bg-[radial-gradient(circle_at_78%_15%,rgba(219,234,254,0.9),transparent_34%),linear-gradient(135deg,#EFF6FF_0%,#F8FAFC_60%)] px-5 pb-8 pt-8 md:px-10 md:pb-10 md:pt-10">
        <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full border border-white/10 bg-white/[0.03] blur-sm" />
        <div className="pointer-events-none absolute right-16 top-14 size-28 rounded-full border border-[#7C8DFF]/25" />
        <div className="relative max-w-2xl">
          <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#1D4ED8]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            BriefReady project library
          </p>
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Welcome back. Pick up where you left off.</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#475569] md:text-base">
            Your client requirement reviews, verified briefs, and delivery-ready project outputs — all in one place.
          </p>
          <button
            type="button"
            onClick={onNewAnalysis}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-[#0B1F3A] px-4 text-sm font-semibold text-white shadow-lg shadow-black/20 transition hover:bg-[#1D4ED8] hover:text-white"
          >
            <Plus className="size-4" aria-hidden="true" />
            Start a new analysis
          </button>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-6 pt-7">
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5"><p className="text-xs text-[#64748B]">Active projects</p><p className="mt-1 font-mono text-xl font-semibold">{activeProjects.length}</p></div>
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5"><p className="text-xs text-[#64748B]">Requiring attention</p><p className="mt-1 font-mono text-xl font-semibold text-[#FFB4C2]">{attentionCount}</p></div>
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5"><p className="text-xs text-[#64748B]">Ready for review</p><p className="mt-1 font-mono text-xl font-semibold text-[#8EE6B2]">{readyCount}</p></div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Your projects</h2>
            <p className="mt-1 text-sm text-[#64748B]">Select a project to reopen its complete analysis workspace.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-white/45" aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects..." aria-label="Search projects" className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-[#9DAAFF] focus:outline-none" />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by readiness" className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-xs text-white">
              <option value="all">All statuses</option>
              <option value="Clarification required">Clarification required</option>
              <option value="Ready for client review">Ready for client review</option>
              <option value="Required output ready">Required output ready</option>
            </select>
            <button type="button" onClick={() => setShowArchived((s) => !s)} className={cn('inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium', showArchived ? 'border-white bg-[#0B1F3A] text-white' : 'border-[#CBD5E1] bg-white text-[#334155]')}>
              <Archive className="size-3.5" aria-hidden="true" /> Archived ({archivedProjects.length})
            </button>
            <div className="inline-flex rounded-md border border-[#CBD5E1] bg-white p-0.5">
              <button type="button" onClick={() => setViewMode('grid')} aria-label="Grid view" className={cn('rounded p-1', viewMode === 'grid' ? 'bg-[#0B1F3A] text-white' : 'text-[#64748B]')}><LayoutGrid className="size-3.5" aria-hidden="true" /></button>
              <button type="button" onClick={() => setViewMode('list')} aria-label="List view" className={cn('rounded p-1', viewMode === 'list' ? 'bg-[#0B1F3A] text-white' : 'text-[#64748B]')}><List className="size-3.5" aria-hidden="true" /></button>
            </div>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white/[0.04] px-6 py-14 text-center text-sm text-[#64748B]">
            {showArchived ? 'No archived projects.' : 'No matching projects found. Start a new analysis to create one.'}
          </div>
        ) : (
          <div className={cn(viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'flex flex-col gap-2.5')}>
            {!showArchived && (
              <button type="button" onClick={onNewAnalysis} className="group flex min-h-[230px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-[#93C5FD] bg-[#EFF6FF] p-5 text-center transition hover:-translate-y-1 hover:border-[#60A5FA] hover:bg-[#DBEAFE]">
                <span className="flex size-14 items-center justify-center rounded-full bg-[#0B1F3A] text-white shadow-lg shadow-[#3047B8]/20"><Plus className="size-7" aria-hidden="true" /></span>
                <span><span className="block text-base font-semibold">New analysis</span><span className="mt-1 block text-xs text-[#64748B]">Turn a client request into a verified brief</span></span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8]">Create project <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
              </button>
            )}
            {visible.map((p) => (
              <div key={p.id} className="group flex min-h-[230px] flex-col justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.07] p-4 transition hover:-translate-y-1 hover:border-[#94A3B8] hover:bg-[#F1F5F9]">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    {renamingId === p.id ? (
                      <form onSubmit={(e) => { e.preventDefault(); if (renameDraft.trim()) onRenameProject(p.id, renameDraft.trim()); setRenamingId(null) }} className="flex flex-1 gap-1.5">
                        <input type="text" value={renameDraft} onChange={(e) => setRenameDraft(e.target.value)} autoFocus className="h-7 min-w-0 flex-1 rounded border border-[#9DAAFF] bg-white/10 px-2 text-xs text-white focus:outline-none" />
                        <button type="submit" className="rounded bg-white px-2 text-[11px] text-[#0B1F3A]">Save</button>
                      </form>
                    ) : <h3 className="line-clamp-2 text-sm font-semibold text-white">{p.name}</h3>}
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#64748B]">{p.analysisResult.items.length} reqs</span>
                  </div>
                  {p.id === activeProjectId && <span className="inline-block rounded bg-[#C6CEFF]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">Now open</span>}
                  <p className="line-clamp-3 text-xs leading-relaxed text-[#64748B]">{p.description}</p>
                  <p className="text-[11px] font-medium text-[#1D4ED8]">{p.readinessLabel}</p>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-white/45">
                  <span>Updated {p.updatedAt}</span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => onOpenProject(p.id)} className="inline-flex items-center gap-1 rounded bg-[#0B1F3A] px-2.5 py-1 font-medium text-white hover:bg-[#1D4ED8] hover:text-white"><FolderOpen className="size-3" aria-hidden="true" /> Open</button>
                    {!showArchived ? <>
                      <button type="button" onClick={() => { setRenamingId(p.id); setRenameDraft(p.name) }} className="rounded border border-[#CBD5E1] px-2 py-1 hover:bg-white/10">Rename</button>
                      <button type="button" onClick={() => onArchiveProject(p.id)} title="Archive project" aria-label={`Archive ${p.name}`} className="rounded border border-[#CBD5E1] p-1 hover:text-white"><Archive className="size-3" aria-hidden="true" /></button>
                    </> : <button type="button" onClick={() => onRestoreProject(p.id)} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 hover:bg-white/10"><RotateCcw className="size-3" aria-hidden="true" /> Restore</button>}
                    <button type="button" onClick={() => { if (window.confirm(`Delete "${p.name}"?`)) onDeleteProject(p.id) }} title="Delete project" aria-label={`Delete ${p.name}`} className="rounded border border-[#CBD5E1] p-1 hover:text-[#FFB4C2]"><Trash2 className="size-3" aria-hidden="true" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
