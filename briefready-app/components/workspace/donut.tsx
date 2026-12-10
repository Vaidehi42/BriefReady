'use client'

import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

export function Donut({
  segments,
  size = 148,
  thickness = 12,
  label,
  value,
}: {
  segments: { key: string; value: number; className: string; name: string }[]
  size?: number
  thickness?: number
  label: string
  value: React.ReactNode
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0)
  const radius = (size - thickness) / 2
  const circumference = 2 * Math.PI * radius
  const gap = total > 1 ? 3 : 0
  let offset = 0

  return (
    <figure
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${segments.map((s) => `${s.name} ${s.value}`).join(', ')}`}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90" width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness} className="stroke-ice" />
        {segments.map((s, i) => {
          const length = total ? (s.value / total) * circumference : 0
          const dash = Math.max(length - gap, 0)
          const start = offset
          offset += length
          return (
            <motion.circle
              key={s.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={thickness}
              className={cn(s.className)}
              strokeDashoffset={-start}
              initial={{ strokeDasharray: `0 ${circumference}` }}
              animate={{ strokeDasharray: `${dash} ${circumference - dash}` }}
              transition={{ duration: 0.9, delay: 0.1 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
            />
          )
        })}
      </svg>
      <figcaption className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-3xl font-medium tracking-tight text-navy">{value}</span>
        <span className="text-[11px] text-muted-foreground">{label}</span>
      </figcaption>
    </figure>
  )
}
