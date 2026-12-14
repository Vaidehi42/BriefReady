'use client'

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  GitCompareArrows,
  Lightbulb,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import type { AnalyzeResponse } from '@/lib/api'
import { buildVerificationSummary, type VerificationBucket } from '@/lib/verification'
import { cn } from '@/lib/utils'
import type { WorkflowTab } from './workspace-shell'

const BUCKET_META: Record<
  VerificationBucket,
  { label: string; description: string; icon: typeof ShieldCheck; className: string }
> = {
  supported: {
    label: 'Supported by evidence',
    description: 'Explicit client quotation verified in the original request.',
    icon: CheckCircle2,
    className: 'text-confirmed',
  },
  needs_clarification: {
    label: 'Needs clarification',
    description: 'Mentioned by the client, but too vague or incomplete to finalise.',
    icon: CircleHelp,
    className: 'text-unclear',
  },
  missing: {
    label: 'No source evidence',
    description: 'Important decision not stated. Do not invent a quotation.',
    icon: TriangleAlert,
    className: 'text-missing',
  },
  conflict: {
    label: 'Conflicting evidence',
    description: 'Two client statements cannot both be treated as confirmed.',
    icon: GitCompareArrows,
    className: 'text-purple-700 dark:text-purple-300',
  },
  assumption: {
    label: 'Unsupported assumption',
    description: 'Would be treated as confirmed without a verified source quote.',
    icon: AlertTriangle,
    className: 'text-missing',
  },
  suggestion: {
    label: 'Unapproved suggestions',
    description: 'Assistant or industry recommendations, not client evidence.',
    icon: Lightbulb,
    className: 'text-suggested',
  },
}

export function VerificationGate({
  analysis,
  resolvedContradictions = {},
  onSelectRequirement,
  onNavigate,
}: {
  analysis: AnalyzeResponse
  resolvedContradictions?: Record<string, boolean>
  onSelectRequirement?: (id: string) => void
  onNavigate?: (tab: WorkflowTab) => void
}) {
  const summary = useMemo(
    () => buildVerificationSummary(analysis, resolvedContradictions),
    [analysis, resolvedContradictions],
  )
  const [bucket, setBucket] = useState<VerificationBucket | 'blockers'>('blockers')
  const blockedCount = summary.items.filter((item) => item.blocked).length
  const visible = summary.items.filter((item) =>
    bucket === 'blockers' ? item.blocked : item.bucket === bucket,
  )

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Can this be trusted in the final brief?
        </p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">Verification gate</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Requirement Review explains meaning and status. Evidence Explorer shows where a claim came from.
          This gate decides whether a claim has enough supporting evidence to include in final documentation.
        </p>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Verification readiness"
          value={`${summary.verificationReadinessPct}%`}
          hint="Supported claims versus unresolved blockers. Not the same as quote coverage."
        />
        <Metric
          label="Evidence coverage"
          value={summary.evidenceCoveragePct == null ? 'N/A' : `${summary.evidenceCoveragePct}%`}
          hint="Share of Confirmed items with an exact source quotation."
        />
        <Metric label="Requirement clarity" value={`${summary.clarityPct}%`} hint="Confirmed items among non-suggested requirements." />
        <Metric
          label="Contradiction resolution"
          value={`${summary.contradictionResolutionPct}%`}
          hint="Open conflicts still block a trustworthy brief."
        />
      </div>

      {summary.blockers.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-lg border border-unclear/30 bg-unclear/8 p-4 text-sm text-unclear">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">Blocked from final documentation</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{summary.blockers.join(' · ')}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <FilterChip active={bucket === 'blockers'} onClick={() => setBucket('blockers')} label={`Blockers (${blockedCount})`} />
        {(Object.keys(BUCKET_META) as VerificationBucket[]).map((key) => (
          <FilterChip
            key={key}
            active={bucket === key}
            onClick={() => setBucket(key)}
            label={`${BUCKET_META[key].label} (${summary.counts[key]})`}
          />
        ))}
      </div>

      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-hairline">
        <ul className="divide-y divide-border">
          {visible.length === 0 ? (
            <li className="px-5 py-10 text-center text-sm text-muted-foreground">
              Nothing in this verification group.
            </li>
          ) : (
            visible.map((item) => {
              const meta = BUCKET_META[item.bucket]
              const Icon = meta.icon
              return (
                <li key={item.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Icon className={cn('size-4 shrink-0', meta.className)} aria-hidden="true" />
                        <p className="text-sm font-medium text-foreground">{item.title}</p>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
                      {item.quote && (
                        <p className="mt-2 text-xs italic text-foreground">“{item.quote}”</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {item.bucket === 'supported' && <StatusBadge status="confirmed" />}
                      {item.bucket === 'needs_clarification' && <StatusBadge status="unclear" />}
                      {item.bucket === 'missing' && <StatusBadge status="missing" />}
                      {item.bucket === 'suggestion' && <StatusBadge status="suggested" />}
                      {item.bucket === 'conflict' && (
                        <span className="inline-flex items-center rounded-[3px] bg-purple-500/10 px-1.5 py-0.5 text-[11px] font-medium text-purple-700 dark:text-purple-300">
                          Contradiction
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.requirementId && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRequirement?.(item.requirementId!)
                          onNavigate?.('requirements')
                        }}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Inspect requirement
                      </button>
                    )}
                    {item.contradictionId && (
                      <button
                        type="button"
                        onClick={() => onNavigate?.('requirements')}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Review both statements
                      </button>
                    )}
                    {(item.bucket === 'needs_clarification' || item.bucket === 'missing' || item.bucket === 'conflict') && (
                      <button
                        type="button"
                        onClick={() => onNavigate?.('questions')}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Open clarification questions
                      </button>
                    )}
                    {item.bucket === 'suggestion' && (
                      <p className="text-[11px] text-muted-foreground">
                        Approving this in the UI does not convert it into client evidence.
                      </p>
                    )}
                  </div>
                </li>
              )
            })
          )}
        </ul>
      </section>
    </div>
  )
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-foreground">{value}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  )
}

function FilterChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
        active ? 'border-navy bg-navy text-white' : 'border-border bg-card text-muted-foreground hover:text-foreground',
      )}
    >
      {label}
    </button>
  )
}
