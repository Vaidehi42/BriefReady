'use client'

import Link from 'next/link'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { useAuth } from '@/components/auth/auth-provider'
import { SAMPLE_REQUIREMENTS, SAMPLE_SOURCE } from '@/lib/sample-data'
import { segmentSource } from '@/lib/highlight'

const counts = {
  confirmed: SAMPLE_REQUIREMENTS.filter((item) => item.status === 'confirmed').length,
  unclear: SAMPLE_REQUIREMENTS.filter((item) => item.status === 'unclear').length,
  missing: SAMPLE_REQUIREMENTS.filter((item) => item.status === 'missing').length,
  suggested: SAMPLE_REQUIREMENTS.filter((item) => item.status === 'suggested').length,
}

const sourceParagraphs = SAMPLE_SOURCE.split('\n\n').slice(1, -1)
const evidenceSpans = SAMPLE_REQUIREMENTS.flatMap((item) =>
  item.status === 'missing' || item.status === 'suggested'
    ? []
    : item.quotes.map((quote) => ({ quote, refId: item.id })),
)

function Mark({ children, kind, revealed, delayMs }: { children: React.ReactNode; kind: 'confirmed' | 'unclear' | 'contradiction'; revealed: boolean; delayMs: number }) {
  const colors = {
    confirmed: 'from-[#A7E8AC] to-[#A7E8AC]',
    unclear: 'from-[#F5DE80] to-[#F5DE80]',
    contradiction: 'from-[#F2A4BC] to-[#F2A4BC]',
  }
  return (
    <mark
      className={`box-decoration-clone bg-gradient-to-r ${colors[kind]} text-[#14161B] transition-[background-size] duration-700`}
      style={{
        backgroundSize: revealed ? '100% 100%' : '0% 100%',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'left bottom',
        padding: '0 3px',
        transitionDelay: revealed ? `${delayMs}ms` : '0ms',
      }}
    >
      {children}
    </mark>
  )
}

export function ProductIntroduction() {
  const auth = useAuth()
  const sectionRef = useRef<HTMLElement>(null)
  const inView = useInView(sectionRef, { margin: '-15% 0px -15%' })
  const reduced = useReducedMotion()
  const [cycleTime, setCycleTime] = useState(0)
  const [animatedCounts, setAnimatedCounts] = useState({ confirmed: 0, unclear: 0, missing: 0, suggested: 0 })

  useEffect(() => {
    if (reduced) {
      setCycleTime(10)
      setAnimatedCounts(counts)
      return
    }
    if (!inView) return
    const start = performance.now()
    let lastUpdate = 0
    let frame = 0
    const tick = (now: number) => {
      if (now - lastUpdate >= 33) {
        const elapsed = ((now - start) % 10000) / 1000
        setCycleTime(elapsed)
        lastUpdate = now
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [inView, reduced])

  useEffect(() => {
    if (reduced) return
    if (cycleTime >= 9) {
      setAnimatedCounts({ confirmed: 0, unclear: 0, missing: 0, suggested: 0 })
      return
    }
    if (cycleTime < 5) {
      setAnimatedCounts({ confirmed: 0, unclear: 0, missing: 0, suggested: 0 })
      return
    }
    const progress = Math.min(1, (cycleTime - 5) / 1.5)
    setAnimatedCounts({
      confirmed: Math.round(counts.confirmed * progress),
      unclear: Math.round(counts.unclear * progress),
      missing: Math.round(counts.missing * progress),
      suggested: Math.round(counts.suggested * progress),
    })
  }, [cycleTime, reduced])

  const confirmedVisible = Boolean(reduced) || (cycleTime >= 1.5 && cycleTime < 9)
  const unclearVisible = Boolean(reduced) || (cycleTime >= 1.5 && cycleTime < 9)
  const contradictionVisible = Boolean(reduced) || (cycleTime >= 3.5 && cycleTime < 9)
  const summaryVisible = Boolean(reduced) || (cycleTime >= 5 && cycleTime < 9)
  const scannerVisible = !reduced && cycleTime >= 0.35 && cycleTime < 4.7
  const scanProgress = Math.min(1, Math.max(0, (cycleTime - 0.35) / 4.35))

  return (
    <section ref={sectionRef} id="intro" className="bg-[#0B1F3A] py-20 text-white md:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 md:px-8 lg:grid-cols-[0.82fr_1.18fr] lg:gap-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.7 }}
          className="max-w-xl"
        >
          <p className="eyebrow mb-5 text-[#93C5FD]">EVIDENCE-BACKED PROJECT BRIEFS</p>
          <h2 className="text-balance text-5xl font-semibold leading-[0.98] tracking-[-0.045em] md:text-6xl xl:text-7xl">
            Don&apos;t build<br />on a <em className="font-serif font-normal text-[#93C5FD]" style={{ fontFamily: 'Georgia, serif' }}>guess.</em>
          </h2>
          <p className="mt-7 max-w-lg text-lg leading-relaxed text-[#C3D2E5]">
            Turn vague client requests into clear, evidence-backed project briefs. Know what&apos;s confirmed, what&apos;s unclear and what you need to ask next.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Link
              href={auth.session ? '/projects' : '/register'}
              className="group inline-flex min-h-11 items-center gap-2 rounded-md bg-white px-5 text-sm font-semibold text-[#0B1F3A] transition hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1F3A]"
            >
              Get started <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href="#before-after"
              onClick={(e) => {
                const el = document.getElementById('before-after')
                if (el) {
                  e.preventDefault()
                  el.scrollIntoView({ behavior: 'smooth' })
                }
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#C3D2E5] transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded"
            >
              Explore how it works <ArrowDown className="size-3.5" aria-hidden="true" />
            </a>
          </div>
          <p className="mt-4 text-xs text-[#93C5FD]/75">
            Built for freelancers, independent developers and small teams.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.8, delay: 0.08 }}
          className="relative mx-auto w-full max-w-[620px] pb-10 md:pb-12"
        >
          <div className="relative overflow-hidden rounded-lg border border-[#D5DEEA] bg-white p-5 text-[#0B1F3A] shadow-[0_28px_70px_-32px_rgba(0,0,0,.7)] md:p-8">
            <div className="mb-5 flex items-center justify-between border-b border-[#D5DEEA] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#405A7A]">Client request</p>
                <p className="mt-1 text-sm font-semibold">Harbor &amp; Pine — Website</p>
              </div>
              <p className="font-mono text-[10px] text-[#405A7A]">client-email.txt</p>
            </div>
            <div className="space-y-4 text-[13px] leading-7 text-[#405A7A] md:text-[15px]">
              {sourceParagraphs.map((paragraph, paragraphIndex) => {
                const segments = segmentSource(paragraph, evidenceSpans)
                return (
                  <p key={paragraphIndex}>
                    {segments.map((segment, segmentIndex) => {
                      if (!segment.refId) return <span key={segmentIndex}>{segment.text}</span>
                      const requirement = SAMPLE_REQUIREMENTS.find((item) => item.id === segment.refId)
                      if (!requirement) return <span key={segmentIndex}>{segment.text}</span>
                      const kind = requirement.id === 'R-08'
                        ? 'contradiction'
                        : requirement.status === 'confirmed'
                          ? 'confirmed'
                          : 'unclear'
                      const revealed = kind === 'contradiction'
                        ? contradictionVisible
                        : kind === 'confirmed'
                          ? confirmedVisible
                          : unclearVisible
                      return (
                        <Mark
                          key={`${segment.refId}-${segmentIndex}`}
                          kind={kind}
                          revealed={revealed}
                          delayMs={Math.min(130 * (paragraphIndex * 2 + segmentIndex), 1300)}
                        >
                          {segment.text}
                        </Mark>
                      )
                    })}
                  </p>
                )
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 z-10 h-px bg-[#1D4ED8] shadow-[0_0_9px_2px_rgba(29,78,216,.55)]"
              style={{
                top: `${14 + scanProgress * 82}%`,
                opacity: scannerVisible ? 0.9 : 0,
                transition: 'opacity 240ms ease-out',
              }}
            />
          </div>
          <motion.div
            initial={false}
            animate={
              summaryVisible
                ? inView && !reduced ? { opacity: 1, y: [0, -5, 0] } : { opacity: 1, y: 0 }
                : { opacity: 0, y: 14 }
            }
            transition={
              summaryVisible && inView && !reduced
                ? { opacity: { duration: 0.6 }, y: { duration: 5, repeat: Infinity, ease: 'easeInOut' } }
                : { duration: 0.35 }
            }
            className="absolute -bottom-1 right-2 w-[260px] rounded-lg border border-[#365474] bg-[#173963] p-4 text-white shadow-[0_18px_40px_-18px_rgba(0,0,0,.8)] md:right-[-18px] md:w-[300px]"
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <p className="text-sm font-semibold">Analysis summary</p>
              <span className="font-mono text-[10px] text-[#93C5FD]">{SAMPLE_REQUIREMENTS.length} requirements</span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              {[
                ['Confirmed', animatedCounts.confirmed, '#86EFAC'],
                ['Unclear', animatedCounts.unclear, '#FDE047'],
                ['Missing', animatedCounts.missing, '#FDA4AE'],
                ['Suggested', animatedCounts.suggested, '#93C5FD'],
              ].map(([label, value, color]) => (
                <div key={String(label)}>
                  <p className="text-lg font-semibold" style={{ color: String(color) }}>{String(value)}</p>
                  <p className="mt-0.5 text-[9px] uppercase tracking-wide text-white/65">{String(label)}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 border-t border-white/15 pt-3 text-xs leading-relaxed text-[#C3D2E5]">
              Clarify payment terms before estimating checkout scope.
            </p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
