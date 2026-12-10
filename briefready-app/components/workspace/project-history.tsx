'use client'

import { useState } from 'react'
import { Clock, FileText, GitCommit, MessageSquareText, Pencil } from 'lucide-react'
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Active project</p>
          <h2 className="text-base font-semibold text-foreground">{projectMeta.name}</h2>
        </div>

        <div className="inline-flex flex-wrap rounded-md border border-border bg-input p-0.5 text-xs">
          {(['all', 'analysis', 'scope_change', 'metadata'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className={cn(
                'rounded px-2.5 py-1 font-medium capitalize transition-colors',
                filter === t ? 'bg-[#0B1F3A] text-white' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t === 'all' ? 'All events' : TYPE_META[t].label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-card px-6 py-12 text-center text-xs text-muted-foreground">
          No activity recorded for this project yet. Events are recorded when you run an analysis, log a client reply, or update project details.
        </div>
      ) : (
        <ol className="relative space-y-3 border-l border-border pl-5">
          {filtered.map((ev) => {
            const Icon = TYPE_META[ev.type]?.icon ?? GitCommit
            return (
              <li key={ev.id} className="relative rounded-lg border border-border bg-card p-4">
                <span className="absolute -left-[27px] top-4 flex size-4 items-center justify-center rounded-full border border-border bg-card text-[#1D4ED8]">
                  <Icon className="size-2.5" aria-hidden="true" />
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{ev.title}</span>
                    {ev.version !== undefined && (
                      <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1D4ED8]">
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
