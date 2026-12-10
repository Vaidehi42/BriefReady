'use client'

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type AnalyzeResponse } from '@/lib/api'
import { cn } from '@/lib/utils'

const DEMO_EXAMPLES = [
  {
    label: 'Valid supporting evidence',
    quote: 'Budget is $3,500.',
    outcome: 'Confirmed',
    explanation: 'Exact substring verified in original request with no hedging or negation.',
  },
  {
    label: 'Unsupported claim',
    quote: '(No matching quote in source)',
    outcome: 'Downgraded → Unclear',
    explanation: 'Any Confirmed candidate without a verified source quote is automatically downgraded.',
  },
  {
    label: 'Negated requirement',
    quote: 'No blog needed.',
    outcome: 'Confirmed (Out of scope)',
    explanation: 'Negation detector routes "blog" to Out of scope instead of Features.',
  },
  {
    label: 'Conditional requirement',
    quote: 'maybe online orders if possible',
    outcome: 'Downgraded → Unclear',
    explanation: 'Hedge words ("maybe", "if possible") prevent confirmation.',
  },
  {
    label: 'Contradictory requirements',
    quote: 'WordPress or Shopify / client & builder both write text',
    outcome: 'Flagged as Contradiction',
    explanation: 'Both conflicting quotes are preserved and neither is treated as confirmed.',
  },
]

export function VerificationGate({ analysis }: { analysis: AnalyzeResponse }) {
  const [showDemo, setShowDemo] = useState(false)

  const confirmed = analysis.items.filter((i) => i.status === 'Confirmed')
  const flagged = analysis.items.filter((i) => i.status === 'Unclear' || i.status === 'Missing')
  const coverage = confirmed.length > 0 ? `${Math.round(analysis.evidence_coverage_pct)}%` : 'N/A'

  return (
    <div className="flex flex-col gap-5">
      {/* Pipeline diagram */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Verification pipeline</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-foreground">
          {[
            'Original request',
            'Requirement extraction',
            'Evidence validation',
            'Ambiguity & contradiction checks',
            'Final classification',
          ].map((step, i, arr) => (
            <div key={step} className="flex items-center gap-2">
              <span className="rounded-md border border-border bg-input px-2.5 py-1.5">{step}</span>
              {i < arr.length - 1 && <span className="text-muted-foreground">→</span>}
            </div>
          ))}
        </div>
      </section>

      {/* Diagnostics */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Analysis method</p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {analysis.analysis_mode === 'ai' ? 'AI-assisted (Gemini + Evidence Gate)' : 'Deterministic (In-browser)'}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Accepted (Confirmed)</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#1F8A4C]">{confirmed.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Flagged (Unclear / Missing)</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#A15C00]">{flagged.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4 shadow-hairline">
          <p className="text-xs text-muted-foreground">Evidence coverage</p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">{coverage}</p>
        </div>
      </div>

      {analysis.needs_manual_review && (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#A15C00]/30 bg-[#A15C00]/10 p-4 text-xs text-[#A15C00]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <span className="font-semibold">Manual review required:</span> No confirmed or unclear items could be verified automatically.
          </div>
        </div>
      )}

      {/* Accepted vs Flagged */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CheckCircle2 className="size-4 text-[#1F8A4C]" aria-hidden="true" />
            Accepted requirements ({confirmed.length})
          </h3>
          {confirmed.length === 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">No confirmed requirements yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E1E6EE] text-xs">
              {confirmed.map((item) => (
                <li key={item.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{item.text}</span>
                    <StatusBadge status={normalizeStatus(item.status)} />
                  </div>
                  {item.source_quote && (
                    <p className="mt-1 italic text-muted-foreground">Verified quote: &ldquo;{item.source_quote}&rdquo;</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ShieldCheck className="size-4 text-[#A15C00]" aria-hidden="true" />
            Flagged requirements ({flagged.length})
          </h3>
          {flagged.length === 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">No flagged requirements.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E1E6EE] text-xs">
              {flagged.map((item) => (
                <li key={item.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{item.text}</span>
                    <StatusBadge status={normalizeStatus(item.status)} />
                  </div>
                  {item.reason && <p className="mt-1 text-muted-foreground">{item.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Optional Demonstration Mode */}
      <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Verification Gate demonstration</h3>
            <p className="text-xs text-muted-foreground">Illustrative examples separate from your active project analysis.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowDemo((s) => !s)}
            className="rounded-md border border-border bg-input px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
          >
            {showDemo ? 'Hide examples' : 'Show examples'}
          </button>
        </div>

        {showDemo && (
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {DEMO_EXAMPLES.map((ex) => (
              <li key={ex.label} className={cn('rounded-md border border-border bg-input p-3 text-xs')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{ex.label}</span>
                  <span className="font-mono text-[10px] text-[#3B5BDB]">{ex.outcome}</span>
                </div>
                <p className="mt-1 italic text-muted-foreground">&ldquo;{ex.quote}&rdquo;</p>
                <p className="mt-1 text-foreground">{ex.explanation}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
