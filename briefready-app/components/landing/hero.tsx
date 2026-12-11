'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import { Pause, Play } from 'lucide-react'

const scenes = [
  { label: 'The problem', first: 'Unclear requests.', second: 'Costly assumptions.', description: 'Unclear requests. Hidden assumptions. Avoidable rework.' },
  { label: 'The intelligence', first: 'Every requirement.', second: 'Understood.', description: 'Confirmed. Unclear. Missing. Suggested.' },
  { label: 'The solution', first: 'Turn client chaos', second: 'into project clarity.', description: 'Evidence-backed briefs. Confident decisions.' },
]

export function Hero() {
  const section = useRef<HTMLElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const inView = useInView(section)
  const reduced = useReducedMotion()
  const [paused, setPaused] = useState(false)
  const [failed, setFailed] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [stage, setStage] = useState(0)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const el = video.current
    if (!el) return
    el.playbackRate = 0.65
    if (!inView || paused || reduced || failed) { el.pause(); return }
    let cancelled = false
    el.play().then(() => { if (!cancelled) setBlocked(false) }).catch(() => { if (!cancelled) setBlocked(true) })
    return () => { cancelled = true; el.pause() }
  }, [inView, paused, reduced, failed])
  const active = failed || reduced || blocked ? 2 : stage
  const scene = scenes[active]
  function sync() {
    const el = video.current
    if (!el || !Number.isFinite(el.duration) || !el.duration) return
    setStage(el.currentTime < 5 ? 0 : el.currentTime < 10 ? 1 : 2)
  }
  function toggle() {
    if (blocked) { setBlocked(false); setPaused(false); void video.current?.play().catch(() => setBlocked(true)); return }
    setPaused(p => !p)
  }
  return (
    <section ref={section} className="landing-hero-section relative flex flex-col items-center overflow-hidden bg-[#0B1F3A] px-0 pb-12 pt-24 md:pb-16 md:pt-28">
      <div className="landing-hero-frame relative isolate aspect-video overflow-hidden bg-[#0B1F3A] text-white">
        {!reduced && !failed && <video ref={video} muted loop playsInline preload="metadata" poster="/briefready-hero-poster.jpg" src="/briefready-hero.mp4" aria-hidden="true" onTimeUpdate={sync} onLoadedData={() => setReady(true)} onError={() => setFailed(true)} className="pointer-events-none absolute inset-0 z-0 h-full w-full origin-bottom scale-[1.16] object-cover opacity-100" />}
        <div className="absolute inset-0 z-10 flex items-start px-[7%] pt-[12%] md:pt-[10%]">
        <div className="max-w-[38rem]">
          <h1 className="sr-only">BriefReady — Turn client chaos into project clarity.</h1>
          <div aria-hidden="true" className="mb-4 min-h-[8rem] sm:min-h-[9rem] lg:min-h-[10rem]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={active} initial={reduced ? false : {opacity:0,y:14}} animate={{opacity:1,y:0}} exit={reduced ? {opacity:1} : {opacity:0,y:-8}} transition={{duration: reduced ? 0 : .32}} className="flex max-w-[38rem] flex-col gap-3 text-white">
                <p className="eyebrow flex items-center gap-3 text-white [text-shadow:0_2px_10px_rgba(11,31,58,.95)]"><span className="h-px w-7 bg-current" /> 0{active+1} / {scene.label}</p>
                <p className="text-balance text-[clamp(1.55rem,3.2vw,3.15rem)] font-semibold leading-[1.02] tracking-[-.04em] [text-shadow:0_2px_6px_rgba(11,31,58,1),0_0_2px_rgba(11,31,58,1),0_0_16px_rgba(11,31,58,.9)] [-webkit-text-stroke:0.9px_rgba(11,31,58,.95)] [paint-order:stroke_fill]">{scene.first}<span className="block font-serif font-normal italic tracking-[-.03em] text-white" style={{fontFamily:'Georgia, serif'}}>{scene.second}</span></p>
                <p className="max-w-md text-sm font-medium leading-relaxed text-white sm:text-base md:text-lg [text-shadow:0_1px_3px_rgba(11,31,58,1),0_2px_8px_rgba(11,31,58,.98),0_0_14px_rgba(11,31,58,.8)] [-webkit-text-stroke:0.45px_rgba(11,31,58,.9)]">{scene.description}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <p className="sr-only">Turn informal client requests into evidence-backed project briefs before development begins.</p>
          <p className="-translate-y-4 mt-6 font-semibold leading-none text-white [text-shadow:0_2px_8px_rgba(11,31,58,.95)] [-webkit-text-stroke:0.6px_rgba(11,31,58,.9)]">
            <span className="block text-[clamp(1rem,2.2vw,1.25rem)] leading-none">Try</span>
            <em className="block font-serif text-[clamp(1.5rem,4.2vw,2.4rem)] font-normal italic leading-none tracking-tight" style={{fontFamily: 'Georgia, serif'}}>BriefReady</em>
          </p>
        </div>
        </div>
        {!reduced && !failed && <div className="absolute inset-x-0 bottom-0 z-20 mx-auto flex items-center justify-end px-[5%] pb-0 md:pb-[4%]">
          <button type="button" onClick={toggle} aria-label={paused || blocked ? 'Play hero video' : 'Pause hero video'} className="flex size-9 items-center justify-center rounded-full border border-[#0B1F3A]/30 bg-white/95 text-[#0B1F3A]">{paused || blocked ? <Play className="size-4"/> : <Pause className="size-4"/>}</button>
        </div>}
      </div>
    </section>
  )
}
