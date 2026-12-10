'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Ban, Check, CircleDashed, ShieldCheck } from 'lucide-react'
import { SectionHeading } from './section-heading'
import { StatusBadge, SampleDataTag } from '@/components/brand/status-badge'
import { SAMPLE_SOURCE } from '@/lib/sample-data'
import type { Status } from '@/lib/status'
import { cn } from '@/lib/utils'

type Candidate = {
  claim: string
  quote: string | null
  status?: Status
  note: string
}

const CANDIDATES: Candidate[] = [
  {
    claim: 'Customers can order custom cakes online',
    quote: 'we want online ordering for custom cakes',
    status: 'confirmed',
    note: 'Exact span found. Admitted to the brief as Confirmed.',
  },
  {
    claim: 'Site launches on March 15',
    quote: 'ideally by March 15',
    status: 'unclear',
    note: 'Span found, but "ideally" hedges it. Admitted as Unclear with a follow-up question.',
  },
  {
    claim: 'Integrate with Shopify POS',
    quote: null,
    note: 'No sentence in the source mentions Shopify. The claim is blocked before it reaches the brief.',
  },
  {
    claim: 'Embed an Instagram feed',
    quote: 'most people find us on Instagram',
    status: 'suggested',
    note: 'Inferred from context, so it is labelled Suggested — never shown as a client ask.',
  },
  {
    claim: 'Support Spanish and English content',
    quote: null,
    note: 'Zero matching spans. Model output without evidence is discarded.',
  },
]

const STEPS = ['Locate source span', 'Check semantic match', 'Assign classification']

function Excerpt({ quote }: { quote: string | null }) {
  const paragraphs = SAMPLE_SOURCE.split('\n\n').slice(1, 4)
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed">
      {paragraphs.map((p, i) => {
        if (!quote || !p.includes(quote)) {
          return (
            <p key={i} className={cn('text-muted-foreground', !quote && 'opacity-50')}>
              {p}
            </p>
          )
        }
        const [before, after] = p.split(quote)
        return (
          <p key={i} className="text-muted-foreground">
            {before}
            <motion.mark
              initial={{ backgroundSize: '0% 100%' }}
              animate={{ backgroundSize: '100% 100%' }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              style={{
                backgroundImage:
                  'linear-gradient(color-mix(in oklab, var(--primary) 30%, transparent), color-mix(in oklab, var(--primary) 30%, transparent))',
                backgroundRepeat: 'no-repeat',
                backgroundColor: 'transparent',
              }}
              className="text-foreground"
            >
              {quote}
            </motion.mark>
            {after}
          </p>
        )
      })}
    </div>
  )
}

export function VerificationGate() {
  const [selected, setSelected] = useState(0)
  const [stage, setStage] = useState(0)
  const candidate = CANDIDATES[selected]
  const passed = candidate.quote !== null

  useEffect(() => {
    setStage(0)
    const timers = STEPS.map((_, i) => setTimeout(() => setStage(i + 1), 450 * (i + 1)))
    return () => timers.forEach(clearTimeout)
  }, [selected])

  const done = stage >= STEPS.length

  return (
    <section id="gate" className="relative border-t border-border py-24 md:py-32">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 md:px-8 lg:grid-cols-12 lg:gap-16">
        <div className="flex flex-col gap-10 lg:col-span-5">
          <SectionHeading
            eyebrow="The Evidence Verification Gate"
            title="No quote, no confirmation."
            description="Every extracted requirement is checked against the original request. Unsupported requirements are never automatically treated as Confirmed. Pick a claim to run it through the gate."
          />
          <fieldset className="flex flex-col">
            <legend className="mb-3 flex w-full items-center justify-between font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Candidate claims from the model
              <SampleDataTag label="Illustrative example" />
            </legend>
            {CANDIDATES.map((c, i) => (
              <button
                key={c.claim}
                type="button"
                onClick={() => setSelected(i)}
                aria-pressed={selected === i}
                className={cn(
                  'group flex items-center justify-between gap-4 border-b border-border py-3.5 text-left text-sm transition-colors',
                  selected === i ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={cn('h-4 w-0.5 transition-colors', selected === i ? 'bg-primary' : 'bg-transparent')}
                  />
                  {c.claim}
                </span>
                <span className="font-mono text-[11px] uppercase tracking-widest opacity-60">Run</span>
              </button>
            ))}
          </fieldset>
        </div>

        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <span className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                Gate run
              </span>
              <span className="font-mono text-xs text-muted-foreground">client-email.txt</span>
            </div>

            <div className="grid md:grid-cols-2">
              <div className="flex flex-col gap-5 border-b border-border p-5 md:border-b-0 md:border-r">
                <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Claim</p>
                <p className="font-heading text-xl font-medium leading-snug">{candidate.claim}</p>
                <ol className="flex flex-col gap-3" aria-live="polite">
                  {STEPS.map((step, i) => {
                    const complete = stage > i
                    const failed = complete && !passed
                    return (
                      <li key={step} className="flex items-center gap-3 text-sm">
                        {complete ? (
                          failed ? (
                            <Ban className="size-4 text-missing" aria-hidden="true" />
                          ) : (
                            <Check className="size-4 text-confirmed" aria-hidden="true" />
                          )
                        ) : (
                          <CircleDashed
                            className={cn('size-4 text-muted-foreground', stage === i && 'animate-spin')}
                            aria-hidden="true"
                          />
                        )}
                        <span className={complete ? 'text-foreground' : 'text-muted-foreground'}>{step}</span>
                        {failed && i === 0 && <span className="font-mono text-xs text-missing">0 spans</span>}
                      </li>
                    )
                  })}
                </ol>
              </div>
              <div className="p-5">
                <p className="mb-4 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Source evidence</p>
                <Excerpt key={selected} quote={stage >= 1 ? candidate.quote : null} />
              </div>
            </div>

            <div className="min-h-24 border-t border-border p-5">
              <AnimatePresence mode="wait">
                {done && (
                  <motion.div
                    key={selected}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{candidate.note}</p>
                    {passed && candidate.status ? (
                      <StatusBadge status={candidate.status} className="shrink-0" />
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-missing/40 bg-missing/10 px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-missing">
                        Blocked
                      </span>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
