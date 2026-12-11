'use client'

import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ClipboardPaste, FileText, GitCompareArrows, MessageSquareText, ScanSearch, ShieldCheck } from 'lucide-react'
import { SectionHeading } from './section-heading'

const STEPS = [
  { icon: ClipboardPaste, title: 'Paste a request', body: 'Drop in the client’s email or message exactly as it was written.' },
  { icon: ScanSearch, title: 'Extract with AI', body: 'Candidate requirements are extracted and categorised.' },
  { icon: ShieldCheck, title: 'Verify evidence', body: 'Each requirement is checked against a quote from the original text.' },
  { icon: GitCompareArrows, title: 'Find gaps & conflicts', body: 'Missing information and contradictory statements are flagged.' },
  { icon: MessageSquareText, title: 'Generate questions', body: 'Clarification questions are scored and prioritised by impact.' },
  { icon: FileText, title: 'Produce the brief', body: 'An editable structured brief and deliverables checklist are ready to export.' },
]

export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'end 60%'] })
  const progress = useTransform(scrollYProgress, [0, 1], ['0%', '100%'])

  return (
    <section id="how" className="border-t border-border py-24 md:py-32">
      <div className="mx-auto flex max-w-7xl flex-col gap-16 px-5 md:px-8">
        <SectionHeading eyebrow="How It Works" title="Six steps from inbox to a brief you can build from." />

        <div ref={ref} className="relative">
          <div className="absolute left-4 top-0 h-full w-[2px] bg-white/25 lg:left-0 lg:top-4 lg:h-[2px] lg:w-full" aria-hidden="true">
            <motion.div style={{ height: progress }} className="w-[2px] bg-[#60A5FA] lg:hidden" />
            <motion.div style={{ width: progress }} className="hidden h-[2px] bg-[#60A5FA] lg:block" />
          </div>

          <ol className="grid gap-10 lg:grid-cols-6 lg:gap-6">
            {STEPS.map((step, i) => (
              <motion.li
                key={step.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ delay: i * 0.08, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="relative flex flex-col gap-3 pl-12 lg:pl-0 lg:pt-12"
              >
                <span className="absolute left-0 top-0 flex size-8 items-center justify-center rounded-sm border border-border bg-background text-highlight">
                  <step.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs text-muted-foreground">Step {i + 1}</span>
                <h3 className="text-xl font-medium tracking-tight">{step.title}</h3>
                <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
