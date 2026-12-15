'use client'

import { useState } from 'react'
import { Check, Copy, Download, FileText, RotateCcw, Share2 } from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type Brief, type RequirementItem } from '@/lib/api'
import { ToolbarButton } from './panel'

export function StructuredBrief({
  brief,
  originalBrief,
  items,
  projectName,
  onShare,
  onChangeBrief,
}: {
  brief: Brief | null
  originalBrief: Brief | null
  items: RequirementItem[]
  projectName: string
  onShare: () => void
  onChangeBrief: (next: Brief) => void
}) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  if (!brief) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-14 text-center shadow-hairline">
        <FileText className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm font-medium text-navy">No draft project brief available</p>
        <p className="max-w-md text-xs text-muted-foreground">
          Run an analysis to generate a structured brief from confirmed requirements.
        </p>
      </div>
    )
  }

  const itemById = Object.fromEntries(items.map((i) => [i.id, i]))
  const updateField = (sectionId: string, fieldId: string, value: string) => {
    onChangeBrief({
      ...brief,
      sections: brief.sections.map((s) =>
        s.id === sectionId
          ? { ...s, fields: s.fields.map((f) => (f.id === fieldId ? { ...f, value } : f)) }
          : s,
      ),
    })
  }

  const restoreField = (sectionId: string, fieldId: string) => {
    const orig = originalBrief?.sections
      .find((s) => s.id === sectionId)
      ?.fields.find((f) => f.id === fieldId)
    if (!orig) return
    updateField(sectionId, fieldId, orig.value)
  }

  const markdownText = [
    `# ${brief.title}`,
    brief.summary,
    ...brief.sections.map(
      (s) =>
        `## ${s.heading}\n` +
        s.fields.map((f) => `- **${f.label}:** ${f.value} (${f.status})`).join('\n'),
    ),
    brief.to_be_confirmed.length > 0
      ? `## To be confirmed\n` + brief.to_be_confirmed.map((t) => `- ${t}`).join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  const copyBrief = async () => {
    try {
      await navigator.clipboard.writeText(markdownText)
      setError('')
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setError('Clipboard unavailable in this browser.')
    }
  }

  const download = () => {
    const slug = brief.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'briefready-brief'
    const url = URL.createObjectURL(new Blob([markdownText], { type: 'text/markdown' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <section aria-labelledby="project-brief-banner-title" className="relative isolate overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <svg aria-hidden="true" viewBox="0 0 900 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-90">
          <path d="M345 202C518 184 618 148 715 96c72-39 121-86 185-102v210H345Z" fill="#0A3B78" fillOpacity=".42" />
          <path d="M424 205c141-27 227-74 310-127 68-43 108-75 166-89" fill="none" stroke="#2B75CE" strokeOpacity=".42" strokeWidth="2" />
          <path d="M526 204c114-35 186-80 262-134 46-33 82-60 121-74" fill="none" stroke="#4D91E4" strokeOpacity=".26" strokeWidth="1.2" />
        </svg>
        <div className="relative flex min-h-[76px] flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-blue-100/85 sm:text-[12px]">
              <span>Projects</span><span aria-hidden="true">›</span><span className="max-w-[240px] truncate underline decoration-white/35 underline-offset-2">{projectName}</span><span aria-hidden="true">›</span><span className="text-white">Project brief</span>
            </nav>
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white shadow-inner"><FileText className="size-6" aria-hidden="true" /></span>
              <span className="h-10 w-px shrink-0 bg-blue-100/50" aria-hidden="true" />
              <div className="min-w-0"><h1 id="project-brief-banner-title" className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Project brief</h1><p className="mt-1 text-[13px] leading-snug text-blue-50/90 sm:text-[14px]">Built from confirmed requirements only. Unresolved fields remain marked To be confirmed.</p></div>
            </div>
          </div>
          <button type="button" onClick={onShare} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-blue-300/20 bg-[#0649F5] px-4 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(3,17,50,0.24)] transition hover:bg-[#1558FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:self-center"><Share2 className="size-4" aria-hidden="true" /> Share with Client</button>
        </div>
      </section>



      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DCE5F2] bg-white/80 px-3.5 py-2.5 dark:border-white/10 dark:bg-card/80">
        <p className="text-[12px] leading-relaxed text-[#64748B] dark:text-slate-400">User edits are marked separately from client-confirmed evidence.</p>
        <div className="flex items-center gap-2">
          <span className="text-xs text-missing" role="status">{error}</span>
          <ToolbarButton onClick={copyBrief}>
            {copied ? <Check className="size-3.5 text-confirmed" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy brief'}
          </ToolbarButton>
          <ToolbarButton variant="primary" onClick={download}>
            <Download className="size-3.5" aria-hidden="true" />
            Markdown
          </ToolbarButton>
        </div>
      </div>
      <article className="rounded-[14px] border border-[#DCE5F2] bg-white px-4 py-5 shadow-[0_3px_12px_rgba(13,31,54,0.045)] dark:border-white/10 dark:bg-card sm:px-6">
        <header className="flex flex-col gap-2 border-b border-[#DCE5F2] pb-4 dark:border-white/10">
          <label htmlFor="brief-title" className="eyebrow text-muted-foreground">
            Project title
          </label>
          <input
            id="brief-title"
            type="text"
            value={brief.title}
            onChange={(e) => onChangeBrief({ ...brief, title: e.target.value })}
            className="w-full rounded-md border border-transparent bg-[#F6F8FB] px-3 py-2 text-xl font-semibold tracking-tight text-navy hover:border-[#DCE5F2] focus:border-primary focus:bg-card focus:outline-none dark:bg-background/50"
          />
          <label htmlFor="brief-summary" className="eyebrow mt-1 text-muted-foreground">
            Summary
          </label>
          <textarea
            id="brief-summary"
            rows={2}
            value={brief.summary}
            onChange={(e) => onChangeBrief({ ...brief, summary: e.target.value })}
            className="w-full rounded-md border border-transparent bg-[#F6F8FB] px-3 py-2 text-sm leading-relaxed text-muted-foreground hover:border-[#DCE5F2] focus:border-primary focus:bg-card focus:text-navy focus:outline-none dark:bg-background/50"
          />
        </header>

        <div className="mt-5 flex flex-col gap-5">
          {brief.sections.map((section) => (
            <section key={section.id} className="flex flex-col gap-2.5">
              <h3 className="eyebrow text-navy">{section.heading}</h3>
              <ul className="divide-y divide-[#E6EDF6] rounded-lg border border-[#DCE5F2] dark:divide-white/10 dark:border-white/10">
                {section.fields.map((field) => {
                  const origVal = originalBrief?.sections
                    .find((s) => s.id === section.id)
                    ?.fields.find((f) => f.id === field.id)?.value
                  const isEdited = origVal !== undefined && origVal !== field.value
                  const quotes = field.source_item_ids
                    .map((id) => itemById[id]?.source_quote)
                    .filter((q): q is string => !!q)

                  return (
                    <li key={field.id} className="flex flex-col gap-2 px-3.5 py-3 sm:px-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor={`field-${section.id}-${field.id}`} className="text-xs font-medium text-muted-foreground">
                          {field.label}
                        </label>
                        <div className="flex items-center gap-2">
                          {isEdited && (
                            <>
                              <span className="rounded bg-ice px-1.5 py-0.5 font-mono text-[10px] text-primary">
                                User edited
                              </span>
                              <button
                                type="button"
                                onClick={() => restoreField(section.id, field.id)}
                                title="Restore generated value"
                                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-navy"
                              >
                                <RotateCcw className="size-3" aria-hidden="true" />
                                Restore
                              </button>
                            </>
                          )}
                          <StatusBadge status={normalizeStatus(field.status)} />
                        </div>
                      </div>
                      <input
                        id={`field-${section.id}-${field.id}`}
                        type="text"
                        value={field.value}
                        onChange={(e) => updateField(section.id, field.id, e.target.value)}
                        className="w-full rounded-md border border-[#DCE5F2] bg-[#F6F8FB] px-3 py-2 text-[14px] leading-relaxed text-navy focus:border-primary focus:bg-white focus:outline-none dark:border-white/10 dark:bg-background/50 dark:focus:bg-card"
                      />
                      {quotes.length > 0 && (
                        <p className="text-[11px] italic text-muted-foreground">
                          Source: &ldquo;{quotes[0]}&rdquo;
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </article>
    </div>
  )
}
