'use client'

import { useState } from 'react'
import { Check, Copy, Download, FileText, RotateCcw } from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type Brief, type RequirementItem } from '@/lib/api'
import { ToolbarButton } from './panel'

export function StructuredBrief({
  brief,
  originalBrief,
  items,
  onChangeBrief,
}: {
  brief: Brief | null
  originalBrief: Brief | null
  items: RequirementItem[]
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
  const unresolvedCount = brief.sections
    .flatMap((s) => s.fields)
    .filter((f) => f.value.trim().toLowerCase() === 'to be confirmed').length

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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-navy">Draft project brief</h2>
          <p className="text-xs text-muted-foreground">
            {unresolvedCount} unresolved {unresolvedCount === 1 ? 'field' : 'fields'} · User edits are marked separately from client-confirmed evidence.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-missing" role="status">
            {error}
          </span>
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

      <article className="rounded-lg border border-border bg-card px-5 py-6 shadow-hairline md:px-8">
        <header className="flex flex-col gap-2 border-b border-border pb-5">
          <label htmlFor="brief-title" className="eyebrow text-muted-foreground">
            Project title
          </label>
          <input
            id="brief-title"
            type="text"
            value={brief.title}
            onChange={(e) => onChangeBrief({ ...brief, title: e.target.value })}
            className="w-full rounded border border-transparent bg-transparent text-xl font-semibold tracking-tight text-navy hover:border-border focus:border-primary focus:bg-background/50 focus:px-2 focus:outline-none"
          />
          <label htmlFor="brief-summary" className="eyebrow mt-1 text-muted-foreground">
            Summary
          </label>
          <textarea
            id="brief-summary"
            rows={2}
            value={brief.summary}
            onChange={(e) => onChangeBrief({ ...brief, summary: e.target.value })}
            className="w-full rounded border border-transparent bg-transparent text-sm leading-relaxed text-muted-foreground hover:border-border focus:border-primary focus:bg-background/50 focus:p-2 focus:text-navy focus:outline-none"
          />
        </header>

        <div className="mt-6 flex flex-col gap-6">
          {brief.sections.map((section) => (
            <section key={section.id} className="flex flex-col gap-2.5">
              <h3 className="eyebrow text-navy">{section.heading}</h3>
              <ul className="divide-y divide-border rounded-md border border-border">
                {section.fields.map((field) => {
                  const origVal = originalBrief?.sections
                    .find((s) => s.id === section.id)
                    ?.fields.find((f) => f.id === field.id)?.value
                  const isEdited = origVal !== undefined && origVal !== field.value
                  const quotes = field.source_item_ids
                    .map((id) => itemById[id]?.source_quote)
                    .filter((q): q is string => !!q)

                  return (
                    <li key={field.id} className="flex flex-col gap-2 px-4 py-3">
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
                        className="w-full rounded border border-border/60 bg-background/50 px-2.5 py-1.5 text-sm text-navy focus:border-primary focus:bg-card focus:outline-none"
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
