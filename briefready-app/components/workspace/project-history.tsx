'use client'

import { useState } from 'react'
import { Clock, FileText, Folder, GitCommit, History, MessageSquareText, Pencil } from 'lucide-react'
import type { ActivityEventType, ProjectActivityEvent, SavedReview } from '@/lib/history'
import type { ProjectMetadata } from '@/lib/project-meta'
import { cn } from '@/lib/utils'

const TYPE_META: Record<ActivityEventType, { label: string; icon: typeof GitCommit }> = {
  analysis: { label: 'Analysis', icon: GitCommit },
  clarification: { label: 'Clarification', icon: MessageSquareText },
  brief_edit: { label: 'Brief edit', icon: FileText },
  deliverables: { label: 'Deliverables', icon: Clock },
  metadata: { label: 'Details', icon: Pencil },
  scope_change: { label: 'Scope change', icon: GitCommit },
}

export function ProjectHistory({
  projectMeta,
  events,
  legacyHistory,
}: {
  projectMeta: ProjectMetadata
  events: ProjectActivityEvent[]
  legacyHistory: SavedReview[]
}) {
  const [filter, setFilter] = useState<'all' | ActivityEventType>('all')

  const filtered = filter === 'all' ? events : events.filter((e) => e.type === filter)

  return (
    <div className="flex flex-col gap-5 pb-20 sm:pb-8">
      {/* Lavender Hero Banner */}
      <section className="relative overflow-hidden rounded-[14px] border border-[#E4DCF7] bg-gradient-to-r from-[#F3EEFE] via-[#F7F4FE] to-[#FFFFFF] px-6 py-4 dark:border-[#342E4F] dark:from-[#211C33] dark:via-[#1C1A2B] dark:to-[#131C2E]">
        <div className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#EAE2FD] text-[#7C3AED] dark:bg-purple-950/60 dark:text-purple-300">
              <History className="size-5" aria-hidden="true" />
            </span>
            <span className="h-9 w-px shrink-0 bg-[#DFD5F6] dark:bg-purple-900/60" aria-hidden="true" />
            <div className="space-y-0.5">
              <h2 className="text-xl font-bold tracking-tight text-[#0D1F36] dark:text-white sm:text-2xl">
                Activity &amp; History
              </h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
                Chronological timeline of meaningful project actions, versions, and client collaboration.
              </p>
            </div>
          </div>

          <div className="hidden shrink-0 sm:block" aria-hidden="true">
            <svg width="136" height="68" viewBox="0 0 136 68" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 68C36 42 84 36 136 44V68H18Z" fill="#EDE9FE" fillOpacity="0.85" />
              <rect x="52" y="10" width="44" height="48" rx="6" transform="rotate(8 52 10)" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="1.4" />
              <circle cx="62" cy="22" r="2.5" fill="#7C3AED" />
              <rect x="69" y="20.5" width="18" height="3" rx="1.5" transform="rotate(8 69 20.5)" fill="#C4B5FD" />
              <circle cx="60.5" cy="31" r="2.5" fill="#10B981" />
              <rect x="67.5" y="29.5" width="16" height="3" rx="1.5" transform="rotate(8 67.5 29.5)" fill="#DDD6FE" />
              <circle cx="59" cy="40" r="2.5" fill="#3B82F6" />
              <rect x="66" y="38.5" width="14" height="3" rx="1.5" transform="rotate(8 66 38.5)" fill="#EDE9FE" />
              <circle cx="102" cy="45" r="13" fill="#FFFFFF" stroke="#7C3AED" strokeWidth="2" />
              <path d="M102 39V45.5L106 48" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* Active Project Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] px-4 py-3.5 shadow-xs">
        <div className="flex items-center gap-3.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFE] text-[#7C3AED] dark:bg-purple-950/50 dark:text-purple-300">
            <Folder className="size-4" aria-hidden="true" />
          </span>
          <span className="h-7 w-px shrink-0 bg-[var(--readiness-border)]" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Active project</p>
            <h3 className="text-sm font-bold text-foreground">{projectMeta.name}</h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden h-6 w-px bg-[var(--readiness-border)] sm:inline-block" aria-hidden="true" />
          {(['all', 'analysis', 'scope_change', 'metadata'] as const).map((t) => {
            const label =
              t === 'all'
                ? 'All Events'
                : t === 'scope_change'
                  ? 'Scope Change'
                  : TYPE_META[t].label
            return (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={cn(
                  'inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium transition-colors',
                  filter === t
                    ? 'bg-[#0D1F36] text-white dark:bg-[#1D4ED8]'
                    : 'border border-[var(--readiness-border)] bg-[var(--readiness-surface)] text-foreground hover:bg-accent',
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] px-6 py-12 text-center text-xs text-muted-foreground shadow-xs">
          No activity recorded for this project yet. Events are recorded when you run an analysis, log a client reply, or update project details.
        </div>
      ) : (
        <ol className="relative space-y-3 pl-10 before:absolute before:bottom-6 before:left-3.5 before:top-6 before:w-px before:bg-[#E4DCF7] dark:before:bg-[#342E4F]">
          {filtered.map((ev) => {
            const Icon = TYPE_META[ev.type]?.icon ?? GitCommit
            return (
              <li
                key={ev.id}
                className="relative rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-4 shadow-xs"
              >
                <span className="absolute -left-[40px] top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border border-[#E4DCF7] bg-[var(--readiness-surface)] text-[#7C3AED] dark:border-[#342E4F] dark:text-purple-300">
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{ev.title}</span>
                    {ev.version !== undefined && (
                      <span className="rounded-md bg-[#DBEAFE] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                        v{ev.version}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">{ev.timestamp}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{ev.description}</p>
              </li>
            )
          })}
        </ol>
      )}

      {legacyHistory.length > 0 && (
        <section className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-xs font-semibold text-muted-foreground">Legacy unlinked history ({legacyHistory.length})</h3>
          <ul className="mt-2 divide-y divide-[#E2E8F0] text-xs text-muted-foreground">
            {legacyHistory.slice(0, 5).map((item) => (
              <li key={item.id} className="flex justify-between py-1.5">
                <span>{item.title}</span>
                <span className="font-mono text-[10px]">{item.savedAt}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
