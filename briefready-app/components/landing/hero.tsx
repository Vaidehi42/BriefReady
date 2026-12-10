'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { HeroFallback } from './hero-fallback'
import { SceneBoundary } from './scene-boundary'

const HeroScene = dynamic(() => import('./hero-scene'), { ssr: false })

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: 0.15 + i * 0.1, duration: 0.7, ease: [0.22, 1, 0.36, 1] as const } }),
}

function supportsRich3D() {
  if (window.matchMedia('(max-width: 1023px)').matches) return false
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

function FallbackTrigger({ onMount }: { onMount: () => void }) {
  useEffect(onMount, [onMount])
  return null
}

export function Hero() {
  const ref = useRef<HTMLElement>(null)
  const reduced = useReducedMotion() ?? false
  const inView = useInView(ref)
  const [rich3D, setRich3D] = useState<boolean | null>(null)

  useEffect(() => {
    setRich3D(supportsRich3D())
  }, [])

  const show3D = rich3D === true && !reduced
  const fallBack = () => setRich3D(false)

  return (
    <section ref={ref} className="relative isolate flex min-h-svh flex-col overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-20 bg-[radial-gradient(55%_55%_at_78%_42%,rgb(29_78_216/0.30),transparent_70%),linear-gradient(180deg,#0b1f3a_0%,#0a1c34_100%)]"
      />
      {show3D && (
        <div className="absolute inset-0 -z-10">
          <SceneBoundary fallback={<FallbackTrigger onMount={fallBack} />}>
            <HeroScene active={inView} />
          </SceneBoundary>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center gap-10 px-5 lg:flex-row lg:items-center lg:justify-between pb-16 pt-28 md:px-8 lg:pt-20">
        <div className="flex max-w-xl flex-col gap-7">
          <motion.p
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={0}
            className="eyebrow inline-flex w-fit items-center gap-2 text-highlight/80"
          >
            <span className="h-px w-6 bg-current" aria-hidden="true" />
            Evidence-verified project briefs
          </motion.p>
          <motion.h1
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={1}
            className="text-balance font-sans text-4xl font-semibold leading-[1.06] tracking-tight sm:text-6xl xl:text-[68px]"
          >
            Clear requirements. <span className="text-highlight">Better projects.</span>
          </motion.h1>
          <motion.p
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={2}
            className="max-w-md text-pretty text-base leading-relaxed text-muted-foreground md:text-[17px]"
          >
            Turn informal client requests into evidence-backed project briefs before development begins.
          </motion.p>
          <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3} className="flex flex-wrap items-center gap-3">
            <Link
              href="/workspace"
              className="group inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.15)] transition-colors hover:bg-[#1e40af] active:translate-y-px"
            >
              Analyse Your Brief
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link
              href="/workspace?demo=1"
              className="inline-flex h-11 items-center gap-2 rounded-md border border-highlight/20 px-5 text-sm font-medium text-foreground transition-colors hover:border-highlight/40 hover:bg-highlight/5"
            >
              Try Interactive Demo
            </Link>
          </motion.div>
        </div>

        {rich3D !== null && !show3D && <HeroFallback />}
      </div>

      {show3D && (
        <div className="eyebrow pointer-events-none mx-auto hidden w-full max-w-7xl grid-cols-2 px-5 pb-8 text-muted-foreground md:px-8 lg:grid">
          <span />
          <span className="flex justify-between">
            <span>Unstructured request</span>
            <span className="text-highlight">Evidence gate</span>
            <span>Structured brief</span>
          </span>
        </div>
      )}
    </section>
  )
}
