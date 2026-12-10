'use client'

import { motion } from 'framer-motion'
import { Download, FileText, GitCompareArrows, ListChecks, MessageSquareText, Quote } from 'lucide-react'
import { SectionHeading } from './section-heading'

const FEATURES = [
  { icon: Quote, title: 'Evidence traceability', body: 'Click any requirement to jump to the exact words in the original request.' },
  { icon: GitCompareArrows, title: 'Contradiction detection', body: 'Conflicting statements are shown side by side with both sources.' },
  { icon: MessageSquareText, title: 'Prioritised questions', body: 'Scored by scope impact, dependency impact and rework risk.' },
  { icon: FileText, title: 'Editable structured brief', body: 'Edit locally. Manual edits are marked and never promoted to Confirmed.' },
  { icon: ListChecks, title: 'Deliverables checklist', body: 'Track deliverables returned by the analysis in your browser session.' },
  { icon: Download, title: 'Markdown export', body: 'Copy, download as Markdown or print to PDF from your browser.' },
]

export function Features() {
  return (
    <section id="features" className="border-t border-border py-24 md:py-32">
      <div className="mx-auto flex max-w-7xl flex-col gap-14 px-5 md:px-8">
        <SectionHeading eyebrow="Features" title="Everything between the first email and the first commit." />
        <dl className="grid gap-x-10 border-t border-border md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: (i % 3) * 0.08, duration: 0.5 }}
              className="flex gap-4 border-b border-border py-7"
            >
              <f.icon className="mt-1 size-5 shrink-0 text-highlight" aria-hidden="true" />
              <div className="flex flex-col gap-1.5">
                <dt className="font-heading text-lg font-medium">{f.title}</dt>
                <dd className="text-sm leading-relaxed text-muted-foreground">{f.body}</dd>
              </div>
            </motion.div>
          ))}
        </dl>
      </div>
    </section>
  )
}
