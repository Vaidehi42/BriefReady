'use client'

import { useState } from 'react'
import { SectionHeading } from './section-heading'
import { StatusBadge, SampleDataTag } from '@/components/brand/status-badge'
import { SAMPLE_SOURCE, SAMPLE_REQUIREMENTS, SAMPLE_QUESTIONS } from '@/lib/sample-data'
import { STATUS_ORDER } from '@/lib/status'

const PROBLEMS = [
  { title: 'Vague requirements', body: '"Modern but warm" is not something you can estimate.' },
  { title: 'Hidden assumptions', body: 'Unstated expectations surface after the quote is signed.' },
  { title: 'Missing information', body: 'Payment providers, fulfilment and content owners go unmentioned.' },
  { title: 'Contradictory expectations', body: 'A deposit in one paragraph, full payment in the next.' },
  { title: 'Unnecessary rework', body: 'Building on a guess means rebuilding when the truth arrives.' },
  { title: 'Miscommunication', body: 'Clients and freelancers read the same email differently.' },
]

function RawBrief() {
  return (
    <div className="flex h-full flex-col bg-secondary p-6 md:p-8">
      <div className="mb-6 flex flex-col gap-1 border-b border-border pb-4 font-mono text-xs text-muted-foreground">
        <span>From: dana@harborandpine.com</span>
        <span>Subject: website??</span>
      </div>
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground md:text-base">{SAMPLE_SOURCE}</p>
    </div>
  )
}

function StructuredBrief() {
  return (
    <div className="light flex h-full flex-col gap-6 bg-background p-6 text-foreground md:p-8">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Structured brief</p>
          <p className="font-heading text-lg font-semibold">Harbor & Pine — Website</p>
        </div>
        <span className="font-mono text-xs text-muted-foreground">14 reqs · 3 conflicts</span>
      </div>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {STATUS_ORDER.map((s) => (
          <div key={s} className="flex flex-col gap-2">
            <StatusBadge status={s} className="w-fit" />
            <ul className="flex flex-col gap-1.5">
              {SAMPLE_REQUIREMENTS.filter((r) => r.status === s)
                .slice(0, 3)
                .map((r) => (
                  <li key={r.id} className="text-sm leading-snug">
                    {r.title}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-auto flex flex-col gap-2 border-t border-border pt-4">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Ask the client first</p>
        <p className="text-sm leading-relaxed">{SAMPLE_QUESTIONS[0].question}</p>
      </div>
    </div>
  )
}

export function BeforeAfter() {
  const [split, setSplit] = useState(50)

  return (
    <section id="problem" className="border-t border-border py-24 md:py-32">
      <div className="mx-auto flex max-w-7xl flex-col gap-12 px-5 md:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <SectionHeading
            eyebrow="The problem"
            title="Most rework starts in the first email."
            description="Drag the divider to compare what a client typically sends with the brief BriefReady produces from it."
          />
          <SampleDataTag className="w-fit" label="Illustrative example" />
        </div>

        <ul className="grid grid-cols-1 border-t border-border sm:grid-cols-2 lg:grid-cols-3">
          {PROBLEMS.map((p) => (
            <li key={p.title} className="flex flex-col gap-1 border-b border-border py-4 sm:pr-8">
              <span className="font-heading text-lg font-medium">{p.title}</span>
              <span className="text-sm leading-relaxed text-muted-foreground">{p.body}</span>
            </li>
          ))}
        </ul>

        <div className="relative overflow-hidden rounded-lg border border-border">
          <div className="grid min-h-[640px] [&>*]:col-start-1 [&>*]:row-start-1 md:min-h-[560px]">
            <RawBrief />
            <div style={{ clipPath: `inset(0 0 0 ${split}%)` }} className="h-full">
              <StructuredBrief />
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-px bg-primary"
            style={{ left: `${split}%` }}
          >
            <span className="absolute left-1/2 top-1/2 flex h-10 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-0.5 rounded-sm bg-primary">
              <span className="h-4 w-px bg-primary-foreground" />
              <span className="h-4 w-px bg-primary-foreground" />
            </span>
          </div>

          <label className="sr-only" htmlFor="compare-range">
            Comparison divider position
          </label>
          <input
            id="compare-range"
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between p-4 font-mono text-[11px] uppercase tracking-widest">
            <span className="rounded-sm bg-background px-2 py-1 text-muted-foreground">Before</span>
            <span className="rounded-sm bg-primary px-2 py-1 text-primary-foreground">After</span>
          </div>
        </div>
      </div>
    </section>
  )
}
