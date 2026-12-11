'use client'

import { useEffect, useRef } from 'react'

const THREAD_COUNT = 10
const CYCLE_MS = 7500

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function UntanglingThreads() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let inView = true
    let rafId = 0
    let startTime = performance.now()

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(rect.width * dpr))
      canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting
      },
      { threshold: 0.05 },
    )
    observer.observe(canvas)
    window.addEventListener('resize', resize)

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw)
      if (!inView && !reducedMotion) return

      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (w === 0 || h === 0) return

      ctx.clearRect(0, 0, w, h)

      const phase = reducedMotion ? 0.75 : ((now - startTime) % CYCLE_MS) / CYCLE_MS
      // 0..0.25 tangled, 0.25..0.65 untangling, 0.65..0.85 organized hold, 0.85..1.0 return
      let clarity = 0
      if (phase < 0.2) {
        clarity = 0
      } else if (phase < 0.6) {
        clarity = smoothstep(0.2, 0.6, phase)
      } else if (phase < 0.85) {
        clarity = 1
      } else {
        clarity = 1 - smoothstep(0.85, 1.0, phase)
      }

      const chaos = 1 - clarity
      const padY = h * 0.18
      const usableH = h - padY * 2

      for (let i = 0; i < THREAD_COUNT; i++) {
        const norm = i / (THREAD_COUNT - 1)
        const targetY = padY + norm * usableH
        const seed = i * 1.73 + 0.5

        // Tangled control points
        const startY = targetY + chaos * Math.sin(seed * 2.1 + now * 0.0005) * (usableH * 0.38)
        const cp1Y = targetY + chaos * Math.cos(seed * 3.4 + now * 0.0007) * (usableH * 0.55)
        const cp2Y = targetY + chaos * Math.sin(seed * 4.2 - now * 0.0006) * (usableH * 0.55)
        const endY = targetY + chaos * Math.cos(seed * 1.9 + now * 0.0004) * (usableH * 0.22)

        const isIce = i % 3 === 0
        ctx.beginPath()
        ctx.moveTo(0, startY)
        ctx.bezierCurveTo(w * 0.34, cp1Y, w * 0.66, cp2Y, w, endY)
        ctx.strokeStyle = isIce
          ? `rgba(147, 197, 253, ${0.48 + clarity * 0.42})`
          : `rgba(59, 130, 246, ${0.55 + clarity * 0.4})`
        ctx.lineWidth = isIce ? 1.8 : 2.1
        ctx.stroke()

        // Subtle light pulse traveling along the thread
        if (!reducedMotion) {
          const pulseT = ((now * 0.00038 + i * 0.13) % 1)
          const inv = 1 - pulseT
          const px =
            inv * inv * inv * 0 +
            3 * inv * inv * pulseT * (w * 0.34) +
            3 * inv * pulseT * pulseT * (w * 0.66) +
            pulseT * pulseT * pulseT * w
          const py =
            inv * inv * inv * startY +
            3 * inv * inv * pulseT * cp1Y +
            3 * inv * pulseT * pulseT * cp2Y +
            pulseT * pulseT * pulseT * endY

          const grad = ctx.createRadialGradient(px, py, 0, px, py, 14)
          grad.addColorStop(0, 'rgba(219, 234, 254, 0.95)')
          grad.addColorStop(1, 'rgba(59, 130, 246, 0)')
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(px, py, 14, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    rafId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className="relative h-[280px] w-full md:h-[360px]" aria-hidden="true">
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  )
}
