'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { SAMPLE_SOURCE, SAMPLE_REQUIREMENTS, SAMPLE_QUESTIONS } from '@/lib/sample-data'
import { STATUS_META, STATUS_ORDER, type Status } from '@/lib/status'
import { segmentSource } from '@/lib/highlight'
import { StatusBadge } from '@/components/brand/status-badge'

export function LandingPreview() {
  const [tab, setTab] = useState<'review' | 'questions'>('review')
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [selectedId, setSelectedId] = useState(SAMPLE_REQUIREMENTS[0].id)
  const sourceRef = useRef<HTMLDivElement>(null)

  const visibleRequirements = SAMPLE_REQUIREMENTS.filter((r) => filter === 'all' || r.status === filter)

  const segments = useMemo(() => {
    const spans = visibleRequirements.flatMap((requirement) =>
      requirement.status === 'missing' || requirement.status === 'suggested'
        ? []
        : requirement.quotes.map((quote) => ({ quote, refId: requirement.id })),
    )
    return segmentSource(SAMPLE_SOURCE, spans)
  }, [visibleRequirements])

  const selectRequirement = (id: string) => {
    setSelectedId(id)
    requestAnimationFrame(() => {
      sourceRef.current?.querySelector(`[data-source-ref="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  const selectSource = (id: string) => {
    setSelectedId(id)
    setFilter('all')
    requestAnimationFrame(() => {
      document.querySelector(`[data-requirement="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  return <section id="try-it" className="light bg-white py-20 text-[#0B1F3A] md:py-28">
    <div className="mx-auto max-w-7xl px-5 md:px-8">
      <div className="grid items-end gap-6 md:grid-cols-2">
        <div><p className="eyebrow mb-4 text-[#1D4ED8]">Explore the product</p><h2 className="text-4xl font-semibold tracking-tight md:text-6xl">A request is only <em className="font-normal text-[#1D4ED8]" style={{fontFamily:'Georgia, serif'}}>the beginning.</em></h2></div>
        <p className="text-lg leading-relaxed text-[#405A7A]">Explore a sample analysis, then open the workspace to analyse your own client request.</p>
      </div>
      <div className="mt-10 overflow-hidden rounded-xl border border-[#D5DEEA] shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5DEEA] px-5 py-4"><span className="font-mono text-xs uppercase tracking-widest text-[#405A7A]">Interactive sample · not a live analysis</span><Link href="/workspace?demo=1" className="rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white">Open interactive demo →</Link></div>
        <div className="grid md:grid-cols-2">
          <div ref={sourceRef} className="border-b border-[#D5DEEA] p-6 md:max-h-[560px] md:overflow-y-auto md:border-b-0 md:border-r md:p-8">
            <p className="eyebrow mb-4 text-[#405A7A]">Original request</p>
            <p className="whitespace-pre-wrap text-[15px] leading-8 text-[#405A7A]">
              {segments.map((segment, index) => {
                if (!segment.refId) return <span key={index}>{segment.text}</span>
                const requirement = SAMPLE_REQUIREMENTS.find((item) => item.id === segment.refId)
                if (!requirement) return <span key={index}>{segment.text}</span>
                const contradiction = segment.refId === 'R-08'
                const marker = contradiction
                  ? 'bg-[#F2A4BC] text-[#14161B]'
                  : requirement.status === 'confirmed'
                    ? 'bg-[#A7E8AC] text-[#14161B]'
                    : 'bg-[#F5DE80] text-[#14161B]'
                return (
                  <button
                    key={`${segment.refId}-${index}`}
                    type="button"
                    data-source-ref={segment.refId}
                    onClick={() => selectSource(segment.refId!)}
                    className={`cursor-pointer rounded-[2px] px-0.5 py-0.5 text-left ${marker} ${selectedId === segment.refId ? 'outline outline-1 outline-offset-2 outline-[#0B1F3A]' : ''}`}
                  >
                    {segment.text}
                  </button>
                )
              })}
            </p>
          </div>
          <div className="min-w-0 p-6 md:p-8">
            <div className="mb-5 flex gap-3 border-b border-[#D5DEEA]">{(['review','questions'] as const).map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>setTab(t)} className={`border-b-2 px-2 pb-3 text-sm font-medium capitalize ${tab===t?'border-[#1D4ED8] text-[#1D4ED8]':'border-transparent text-[#405A7A]'}`}>{t}</button>)}</div>
            {tab === 'review' ? (
              <>
                <div className="mb-4 grid grid-cols-4 gap-2" aria-label="Sample analysis summary">
                  {STATUS_ORDER.map((status) => (
                    <div key={status} className="rounded-md border border-[#D5DEEA] px-2 py-2 text-center">
                      <p className="text-lg font-semibold">{SAMPLE_REQUIREMENTS.filter((r) => r.status === status).length}</p>
                      <p className="text-[10px] text-[#405A7A]">{STATUS_META[status].label}</p>
                    </div>
                  ))}
                </div>
                <div className="mb-4 flex flex-wrap gap-2">
                  {(['all', ...STATUS_ORDER] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={filter === status}
                      onClick={() => setFilter(status)}
                      className={`rounded-md border px-3 py-2 text-xs ${filter === status ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white' : 'border-[#D5DEEA] text-[#0B1F3A]'}`}
                    >
                      {status === 'all' ? 'All' : STATUS_META[status].label} · {status === 'all' ? SAMPLE_REQUIREMENTS.length : SAMPLE_REQUIREMENTS.filter((r) => r.status === status).length}
                    </button>
                  ))}
                </div>
                <ul className="max-h-[380px] overflow-y-auto divide-y divide-[#D5DEEA]">
                  {SAMPLE_REQUIREMENTS.filter((r) => filter === 'all' || r.status === filter).map((requirement) => (
                    <li key={requirement.id} data-requirement={requirement.id}>
                      <button
                        type="button"
                        onClick={() => selectRequirement(requirement.id)}
                        className={`flex w-full flex-col gap-2 px-2 py-3 text-left ${selectedId === requirement.id ? 'bg-[#F1F6FE]' : 'hover:bg-[#F8FAFC]'}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-[10px] text-[#405A7A]">{requirement.id}</span>
                          <StatusBadge status={requirement.status} />
                        </div>
                        <p className="text-sm font-semibold">{requirement.title}</p>
                        {requirement.quotes.length > 0 ? (
                          <p className="border-l-2 border-[#93C5FD] pl-2 text-xs leading-relaxed text-[#405A7A]">
                            “{requirement.quotes[0]}”
                          </p>
                        ) : (
                          <p className="text-xs leading-relaxed text-[#405A7A]">
                            {requirement.status === 'missing'
                              ? 'No direct source evidence; this information was not provided.'
                              : 'No direct client statement; this is a recommendation, not a confirmed fact.'}
                          </p>
                        )}
                        <p className="text-xs leading-relaxed text-[#405A7A]">{requirement.rationale}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <ul className="max-h-[380px] overflow-y-auto divide-y divide-[#D5DEEA]">
                {SAMPLE_QUESTIONS.map((question) => (
                  <li key={question.id} className="py-3">
                    <p className="font-mono text-[10px] uppercase text-[#405A7A]">{question.priority} · {question.id}</p>
                    <p className="mt-1 text-sm font-medium">{question.question}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <Link href="/workspace" className="mt-6 inline-flex rounded-md bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white">Analyse your own request →</Link>
    </div>
  </section>
}
