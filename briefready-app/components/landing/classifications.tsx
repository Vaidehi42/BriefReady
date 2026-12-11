'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { SectionHeading } from './section-heading'
import { SAMPLE_REQUIREMENTS } from '@/lib/sample-data'
import { STATUS_META, STATUS_ORDER, type Status } from '@/lib/status'
import { cn } from '@/lib/utils'

const ACTIONS: Record<Status, string> = {
  confirmed: 'Goes straight into the structured brief and deliverables checklist.',
  unclear: 'Kept, but paired with a clarification question before it can be estimated.',
  missing: 'Raised as a prioritised question. Linked deliverables are marked as blocked.',
  suggested: 'Shown separately as a recommendation the client can accept or decline.',
}

export function Classifications() {
  const [active, setActive] = useState<Status>('confirmed')
  const meta = STATUS_META[active]
  const examples = SAMPLE_REQUIREMENTS.filter((r) => r.status === active).slice(0, 3)

  return (
    <section id="classifications" className="border-t border-border py-14 md:py-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-14 px-5 md:px-8">
        <SectionHeading
          eyebrow="Four classifications"
          title="Every line of the brief knows how sure it is."
          description="Instead of one confident-sounding summary, BriefReady sorts each requirement by the strength of its evidence."
        />

        <div className="grid gap-10 lg:grid-cols-12">
          <div role="tablist" aria-label="Requirement classifications" className="flex flex-col lg:col-span-5">
            {STATUS_ORDER.map((s) => {
              const m = STATUS_META[s]
              const count = SAMPLE_REQUIREMENTS.filter((r) => r.status === s).length
              const isActive = s === active
              return (
                <button
                  key={s}
                  role="tab"
                  id={`tab-${s}`}
                  aria-selected={isActive}
                  aria-controls={`panel-${s}`}
                  onClick={() => setActive(s)}
                  onMouseEnter={() => setActive(s)}
                  className={cn(
                    'relative flex items-baseline justify-between gap-6 border-b border-border py-3.5 text-left transition-colors',
                    isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="flex items-center gap-4">
                    <span aria-hidden="true" className={cn('size-2.5 rounded-full', m.dot)} />
                    <span className="font-heading text-xl font-medium tracking-tight md:text-2xl">{m.label}</span>
                  </span>
                  <span className="font-mono text-xs">{count} in sample</span>
                  {isActive && (
                    <motion.span
                      layoutId="classification-underline"
                      className={cn('absolute inset-x-0 -bottom-px h-px', m.bar)}
                      aria-hidden="true"
                    />
                  )}
                </button>
              )
            })}
          </div>

          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                id={`panel-${active}`}
                role="tabpanel"
                aria-labelledby={`tab-${active}`}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-full flex-col gap-8 rounded-lg border border-border bg-card p-6 md:p-8"
              >
                <div className="flex flex-col gap-3">
                  <p className={cn('font-mono text-xs uppercase tracking-widest', meta.text)}>Definition</p>
                  <p className="text-pretty font-heading text-lg leading-snug">{meta.summary}</p>
                </div>
                <div className="flex flex-col gap-3">
                  <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">What happens next</p>
                  <p className="leading-relaxed text-muted-foreground">{ACTIONS[active]}</p>
                </div>
                <div className="mt-auto flex flex-col gap-3">
                  <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">From the sample brief</p>
                  <ul className="flex flex-col">
                    {examples.map((r) => (
                      <li key={r.id} className="flex flex-col gap-1 border-t border-border py-3 sm:flex-row sm:items-baseline sm:gap-4">
                        <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">{r.id}</span>
                        <span className="text-sm font-medium">{r.title}</span>
                        <span className="text-sm text-muted-foreground sm:ml-auto sm:text-right">
                          {r.quotes[0] ? `“${r.quotes[0]}”` : 'No source span'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  )
}
