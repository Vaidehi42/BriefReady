'use client'

import { Check, CheckCircle2 } from 'lucide-react'
import type { Contradiction } from '@/lib/api'
import { cn } from '@/lib/utils'

export function Contradictions({
  contradictions,
  resolved,
  onToggleResolved,
}: {
  contradictions: Contradiction[]
  resolved: Record<string, boolean>
  onToggleResolved: (id: string) => void
}) {
  const resolvedCount = Object.values(resolved).filter(Boolean).length

  if (contradictions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-14 text-center shadow-hairline">
        <CheckCircle2 className="size-6 text-confirmed" aria-hidden="true" />
        <p className="text-sm font-medium text-navy">No contradictions detected</p>
        <p className="max-w-md text-xs text-muted-foreground">
          No conflicting statements were found in the client request.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
          Pairs of statements in the request that cannot both be true. Resolutions update project readiness and are tracked in this browser session only.
        </p>
        <p className="font-mono text-[11px] text-muted-foreground" aria-live="polite">
          {resolvedCount}/{contradictions.length} marked resolved
        </p>
      </div>

      <ul className="flex flex-col gap-4">
        {contradictions.map((c) => {
          const done = !!resolved[c.id]
          return (
            <li
              key={c.id}
              className={cn(
                'overflow-hidden rounded-lg border border-border bg-card shadow-hairline transition-opacity duration-300',
                done && 'opacity-60',
              )}
            >
              <div className="flex flex-col gap-3 px-5 pb-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="h-4 w-0.5 rounded-full bg-missing" aria-hidden="true" />
                  <h2 className="text-[15px] font-semibold text-navy">{c.topic}</h2>
                  <span className="font-mono text-[11px] text-muted-foreground">{c.id}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleResolved(c.id)}
                  aria-pressed={done}
                  className={cn(
                    'inline-flex h-8 w-fit items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors',
                    done ? 'border-confirmed/30 bg-confirmed/8 text-confirmed' : 'border-border hover:border-primary/30 hover:text-primary',
                  )}
                >
                  <Check className="size-3.5" aria-hidden="true" />
                  {done ? 'Resolved locally' : 'Mark resolved'}
                </button>
              </div>

              <div className="relative mx-5 mb-4 grid overflow-hidden rounded-md border border-border md:grid-cols-2">
                {[
                  ['Statement A', c.quote_a],
                  ['Statement B', c.quote_b],
                ].map(([label, quote], i) => (
                  <blockquote
                    key={label}
                    className={cn('flex flex-col gap-2 bg-background/70 p-4', i === 0 && 'border-b border-border md:border-b-0 md:border-r')}
                  >
                    <p className="eyebrow text-muted-foreground">{label}</p>
                    <p className="text-[15px] leading-relaxed text-navy">&ldquo;{quote}&rdquo;</p>
                  </blockquote>
                ))}
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 hidden size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card font-mono text-xs text-muted-foreground md:flex"
                >
                  ≠
                </span>
              </div>

              {c.resolution && (
                <dl className="grid gap-4 border-t border-border px-5 py-4 text-[13px]">
                  <div className="flex flex-col gap-1">
                    <dt className="eyebrow text-muted-foreground">Resolution</dt>
                    <dd className="leading-relaxed">{c.resolution}</dd>
                  </div>
                </dl>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
