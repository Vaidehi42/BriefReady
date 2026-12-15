'use client'

import type { LucideIcon } from 'lucide-react'
import { Share2 } from 'lucide-react'

export function WorkspacePageBanner({
  title,
  description,
  projectName,
  Icon,
  onShare,
}: {
  title: string
  description: string
  projectName: string
  Icon: LucideIcon
  onShare: () => void
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.16)] sm:px-6 sm:py-[18px]">
      <svg aria-hidden="true" viewBox="0 0 900 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-90">
        <path d="M345 202C518 184 618 148 715 96c72-39 121-86 185-102v210H345Z" fill="#0A3B78" fillOpacity=".42" />
        <path d="M424 205c141-27 227-74 310-127 68-43 108-75 166-89" fill="none" stroke="#2B75CE" strokeOpacity=".42" strokeWidth="2" />
        <path d="M526 204c114-35 186-80 262-134 46-33 82-60 121-74" fill="none" stroke="#4D91E4" strokeOpacity=".26" strokeWidth="1.2" />
      </svg>
      <div className="relative flex min-h-[76px] flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-blue-100/85 sm:text-xs">
            <span>Projects</span><span aria-hidden="true">›</span><span className="max-w-[240px] truncate underline decoration-white/35 underline-offset-2">{projectName}</span><span aria-hidden="true">›</span><span className="text-white">{title}</span>
          </nav>
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white shadow-inner"><Icon className="size-6" aria-hidden="true" /></span>
            <span className="h-10 w-px shrink-0 bg-blue-100/50" aria-hidden="true" />
            <div className="min-w-0"><h1 className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">{title}</h1><p className="mt-1 text-[13px] leading-snug text-blue-50/90 sm:text-sm">{description}</p></div>
          </div>
        </div>
        <button type="button" onClick={onShare} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-blue-300/20 bg-[#0649F5] px-4 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(3,17,50,0.24)] transition hover:bg-[#1558FF] sm:self-center"><Share2 className="size-4" aria-hidden="true" />Share with Client</button>
      </div>
    </section>
  )
}
