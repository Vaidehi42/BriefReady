'use client'

import { useEffect, useRef, useState } from 'react'
import { useInView, useReducedMotion } from 'framer-motion'
import { Pause, Play } from 'lucide-react'
import { StatusBadge, SampleDataTag } from '@/components/brand/status-badge'
import { SAMPLE_SOURCE, SAMPLE_REQUIREMENTS, SAMPLE_QUESTIONS } from '@/lib/sample-data'
import { STATUS_ORDER } from '@/lib/status'

function RawBrief() {
  return (
    <div className="flex h-full flex-col bg-[#173963] p-5 text-white md:p-7">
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
    <div className="light flex h-full flex-col gap-4 bg-white p-5 text-[#0B1F3A] md:p-7">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Structured brief</p>
          <p className="font-heading text-lg font-semibold">Harbor & Pine — Website</p>
        </div>
        <span className="font-mono text-xs text-muted-foreground">{SAMPLE_REQUIREMENTS.length} requirements</span>
      </div>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {STATUS_ORDER.map((s) => (
          <div key={s} className="flex flex-col gap-2">
            <StatusBadge status={s} className="w-fit" />
            <ul className="flex flex-col gap-1.5">
              {SAMPLE_REQUIREMENTS.filter((r) => r.status === s)
                .slice(0, 3)
                .map((r) => (
                  <li key={r.id} className="text-xs leading-snug md:text-sm">
                    {r.title}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Ask the client first</p>
        <p className="text-sm leading-relaxed">{SAMPLE_QUESTIONS[0].question}</p>
      </div>
    </div>
  )
}

export function BeforeAfter() {
  const [split, setSplit] = useState(50)
  const [autoPaused, setAutoPaused] = useState(false)
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const splitRef = useRef(split)
  const sectionRef = useRef<HTMLElement>(null)
  const inView = useInView(sectionRef, { margin: '-15% 0px -15%' })
  const reduced = useReducedMotion()

  useEffect(() => {
    if (!inView || autoPaused || reduced) return
    let frame = 0
    let segment = 0
    let segmentStart = performance.now()
    let from = splitRef.current
    const segments: Array<{ type: 'move' | 'pause'; to?: number; duration: number }> = [
      { type: 'move', to: 85, duration: 3500 },
      { type: 'pause', duration: 800 },
      { type: 'move', to: 15, duration: 3500 },
      { type: 'pause', duration: 800 },
      { type: 'move', to: 85, duration: 3500 },
    ]

    const tick = (now: number) => {
      const current = segments[segment]
      const elapsed = now - segmentStart
      if (elapsed >= current.duration) {
        if (current.type === 'move' && typeof current.to === 'number') from = current.to
        segment = (segment + 1) % segments.length
        if (segments[segment].type === 'move') from = splitRef.current
        segmentStart = now
      } else if (current.type === 'move' && typeof current.to === 'number') {
        const progress = elapsed / current.duration
        const eased = 1 - Math.pow(1 - progress, 3)
        const next = from + (current.to - from) * eased
        splitRef.current = next
        setSplit(next)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [inView, autoPaused, reduced])

  useEffect(() => () => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
  }, [])

  const manualInteraction = () => {
    setAutoPaused(true)
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current)
    inactivityTimer.current = setTimeout(() => {
      if (inView && !reduced) setAutoPaused(false)
    }, 5000)
  }

  return (
    <section ref={sectionRef} id="comparison" className="border-t border-[#29476B] bg-[#0B1F3A] py-20 text-white md:py-28">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 md:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-3xl">
            <p className="eyebrow mb-4 text-[#93C5FD]">The transformation</p>
            <h2 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
              Before clarity. <em className="font-normal text-[#93C5FD]" style={{ fontFamily: 'Georgia, serif' }}>After BriefReady.</em>
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#C3D2E5] md:text-lg">
              Same client request. Fewer assumptions. A clearer starting point.
            </p>
          </div>
          <SampleDataTag className="w-fit" label="Illustrative example" />
        </div>

        <div className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-xl border border-[#47658A] shadow-[0_24px_70px_-30px_rgba(0,0,0,.65)] focus-within:ring-2 focus-within:ring-[#93C5FD]">
          <div className="grid min-h-[520px] [&>*]:col-start-1 [&>*]:row-start-1 md:min-h-[500px]">
            <RawBrief />
            <div style={{ clipPath: `inset(0 0 0 ${split}%)` }} className="h-full">
              <StructuredBrief />
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-px bg-[#93C5FD]"
            style={{ left: `${split}%` }}
          >
            <span className="absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-2 rounded-full border-4 border-white bg-[#1D4ED8] text-white shadow-[0_8px_24px_rgba(11,31,58,.35)]">
              <span aria-hidden="true" className="-ml-1 text-lg leading-none">‹</span>
              <span aria-hidden="true" className="-mr-1 text-lg leading-none">›</span>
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
            onPointerDown={manualInteraction}
            onKeyDown={manualInteraction}
            onChange={(e) => {
              const next = Number(e.target.value)
              splitRef.current = next
              setSplit(next)
              manualInteraction()
            }}
            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between p-4 font-mono text-[11px] uppercase tracking-widest">
            <span className="rounded-sm border border-[#365474]/40 bg-[#0B1F3A] px-3 py-1.5 text-white">Before</span>
            <span className="rounded-sm border border-[#1D4ED8]/30 bg-white px-3 py-1.5 text-[#0B1F3A]">After</span>
          </div>
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setAutoPaused((paused) => !paused)}
            disabled={Boolean(reduced)}
            className="inline-flex items-center gap-2 rounded-full border border-[#365474] bg-[#173963] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={autoPaused ? 'Play automatic slider movement' : 'Pause automatic slider movement'}
          >
            {autoPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
            {autoPaused ? 'Play' : 'Pause'}
          </button>
        </div>
      </div>
    </section>
  )
}
