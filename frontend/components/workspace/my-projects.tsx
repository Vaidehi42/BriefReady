'use client'

import { useMemo, useState } from 'react'
import {
  Archive,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import type { Project } from '@/lib/models'
import { cn } from '@/lib/utils'

export function MyProjects({
  projects,
  onOpenProject,
  onNewAnalysis,
  onRenameProject,
  onArchiveProject,
  onRestoreProject,
  onDeleteProject,
}: {
  projects: Project[]
  onOpenProject: (id: string) => void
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">My Projects</h2>
          <p className="text-sm text-[#64748B]">
            Manage active client requirement reviews, briefs, and deliverables.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewAnalysis}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 text-xs font-medium text-white hover:bg-[#1E40AF]"
        >
          <Plus className="size-4" aria-hidden="true" />
          New Analysis
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
          <p className="text-xs text-[#64748B]">Active projects</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#0B1F3A]">{activeProjects.length}</p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
          <p className="text-xs text-[#64748B]">Requiring attention</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#B4233A]">{attentionCount}</p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
          <p className="text-xs text-[#64748B]">Ready for review</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[#1F8A4C]">{readyCount}</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-[#64748B]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects..."
            aria-label="Search projects"
            className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by readiness"
            className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A]"
          >
            <option value="all">All statuses</option>
            <option value="Clarification required">Clarification required</option>
            <option value="Ready for client review">Ready for client review</option>
            <option value="Ready for human approval">Ready for human approval</option>
          </select>

          <button
            type="button"
            onClick={() => setShowArchived((s) => !s)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium',
              showArchived ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white' : 'border-[#E2E8F0] bg-white text-[#64748B]',
            )}
          >
            <Archive className="size-3.5" aria-hidden="true" />
            Archived ({archivedProjects.length})
          </button>

          <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={cn('rounded p-1', viewMode === 'grid' ? 'bg-[#0B1F3A] text-white' : 'text-[#64748B]')}
            >
              <LayoutGrid className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={cn('rounded p-1', viewMode === 'list' ? 'bg-[#0B1F3A] text-white' : 'text-[#64748B]')}
            >
              <List className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Project List / Grid */}
      {visible.length === 0 ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white px-6 py-12 text-center text-xs text-[#64748B]">
          {showArchived ? 'No archived projects.' : 'No matching projects found. Start a new analysis to create one.'}
        </div>
      ) : (
        <div className={cn(viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-2.5')}>
          {visible.map((p) => (
            <div key={p.id} className="flex flex-col justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  {renamingId === p.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (renameDraft.trim()) onRenameProject(p.id, renameDraft.trim())
                        setRenamingId(null)
                      }}
                      className="flex flex-1 gap-1.5"
                    >
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        autoFocus
                        className="h-7 flex-1 rounded border border-[#1D4ED8] px-2 text-xs text-[#0F172A] focus:outline-none"
                      />
                      <button type="submit" className="rounded bg-[#1D4ED8] px-2 text-[11px] text-white">
                        Save
                      </button>
                    </form>
                  ) : (
                    <h3 className="text-sm font-semibold text-[#0B1F3A]">{p.name}</h3>
                  )}
                  <span className="shrink-0 rounded bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B]">
                    {p.analysisResult.items.length} reqs
                  </span>
                </div>
                <p className="line-clamp-2 text-xs text-[#64748B]">{p.description}</p>
                <p className="text-[11px] font-medium text-[#1D4ED8]">{p.readinessLabel}</p>
              </div>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-[11px] text-[#64748B]">
                <span>Updated {p.updatedAt}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenProject(p.id)}
                    className="inline-flex items-center gap-1 rounded bg-[#0B1F3A] px-2.5 py-1 font-medium text-white hover:bg-[#0B1F3A]/90"
                  >
                    <FolderOpen className="size-3" aria-hidden="true" />
                    Open
                  </button>
                  {!showArchived ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(p.id)
                          setRenameDraft(p.name)
                        }}
                        className="rounded border border-[#E2E8F0] px-2 py-1 hover:bg-[#F8FAFC]"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchiveProject(p.id)}
                        title="Archive project"
                        aria-label={`Archive ${p.name}`}
                        className="rounded border border-[#E2E8F0] p-1 hover:text-[#0F172A]"
                      >
                        <Archive className="size-3" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRestoreProject(p.id)}
                      className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2 py-1 hover:bg-[#F8FAFC]"
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Restore
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete "${p.name}"?`)) onDeleteProject(p.id)
                    }}
                    title="Delete project"
                    aria-label={`Delete ${p.name}`}
                    className="rounded border border-[#E2E8F0] p-1 hover:text-[#B4233A]"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
