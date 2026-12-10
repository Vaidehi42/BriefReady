'use client'

import { useState } from 'react'
import { Check, Copy, Download, FileCheck2, FileText, Printer } from 'lucide-react'
import { StatusBadge } from '@/components/brand/status-badge'
import { normalizeStatus, type AnalyzeResponse, type ClarificationQuestion } from '@/lib/api'
import type { DemoSession } from '@/lib/auth-service'
import {
  buildClientBriefMarkdown,
  buildInternalReportMarkdown,
  type ClarificationLogEntry,
  type DeliverableEntry,
} from '@/lib/export'
import { generateProjectPdf, type ReportOptions, type ReportType } from '@/lib/pdf-export'
import type { ProjectMetadata } from '@/lib/project-meta'
import { cn } from '@/lib/utils'
import { ToolbarButton } from './panel'

export function ExportCentre({
  analysis,
  projectMeta,
  session,
  deliverables,
  selectedQuestions,
  clarificationLog,
}: {
  analysis: AnalyzeResponse
  projectMeta: ProjectMetadata
  session: DemoSession
  deliverables: DeliverableEntry[]
  selectedQuestions: ClarificationQuestion[]
  clarificationLog: ClarificationLogEntry[]
}) {
  const [reportType, setReportType] = useState<ReportType>('client')
  const [copied, setCopied] = useState(false)
  const [options, setOptions] = useState<ReportOptions>({
    includeOverview: true,
    includeChecklist: true,
    includePending: true,
    includeQuestions: true,
    includeOriginalRequest: true,
    includeBranding: true,
    freelancerName: session.user.name,
    freelancerRole: session.profile.profession,
    studioName: session.profile.businessName,
  })

  const markdown =
    reportType === 'internal'
      ? buildInternalReportMarkdown({ analysis, deliverables, selectedQuestions, clarificationLog })
      : buildClientBriefMarkdown({ analysis, deliverables, selectedQuestions })

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdown)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore
    }
  }

  const handleDownloadMd = () => {
    const slug = projectMeta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'briefready'
    const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug}-${reportType}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadPdf = () => {
    generateProjectPdf({
      reportType,
      analysis,
      projectMeta,
      deliverables,
      selectedQuestions,
      clarificationLog,
      options,
    })
  }

  const confirmed = analysis.items.filter((i) => i.status === 'Confirmed')
  const unclear = analysis.items.filter((i) => i.status === 'Unclear')

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Report type" className="inline-flex flex-wrap rounded-md border border-[#E2E8F0] bg-white p-0.5">
          {(
            [
              ['client', 'Client-facing brief'],
              ['internal', 'Evidence report'],
              ['deliverables', 'Deliverables'],
              ['clarifications', 'Clarifications'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={reportType === id}
              onClick={() => setReportType(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors',
                reportType === id ? 'bg-[#0B1F3A] text-white' : 'text-[#64748B] hover:text-[#0F172A]',
              )}
            >
              <FileCheck2 className="size-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToolbarButton variant="primary" onClick={handleDownloadPdf}>
            <Download className="size-3.5" aria-hidden="true" />
            Download PDF
          </ToolbarButton>
          <ToolbarButton onClick={() => window.print()}>
            <Printer className="size-3.5" aria-hidden="true" />
            Print
          </ToolbarButton>
          <ToolbarButton onClick={handleCopyMarkdown}>
            {copied ? <Check className="size-3.5 text-[#1F8A4C]" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy Markdown'}
          </ToolbarButton>
          <ToolbarButton onClick={handleDownloadMd}>
            <FileText className="size-3.5" aria-hidden="true" />
            .md
          </ToolbarButton>
        </div>
      </div>

      {/* Section Customisation */}
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-[#0F172A]">
        <span className="font-medium text-[#64748B]">Include:</span>
        {(
          [
            ['includeOverview', 'Overview'],
            ['includeChecklist', 'Checklist'],
            ['includeQuestions', 'Questions'],
            ['includeBranding', 'Freelancer branding'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={options[key]}
              onChange={(e) => setOptions((o) => ({ ...o, [key]: e.target.checked }))}
              className="accent-[#0B1F3A]"
            />
            {label}
          </label>
        ))}
      </div>

      {/* Formatted A4 Business Document Preview */}
      <div className="rounded-lg bg-[#F1F5F9] p-4 md:p-8">
        <article className="mx-auto max-w-[780px] overflow-hidden rounded-md border border-[#E2E8F0] bg-white shadow-sm">
          {/* Navy Document Header */}
          <header className="bg-[#0B1F3A] px-8 py-6 text-white">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-white/70">
              <span className="font-semibold text-white">BriefReady</span>
              <span>
                {reportType === 'client'
                  ? 'Client-Facing Project Brief'
                  : reportType === 'internal'
                    ? 'Internal Evidence Verification Report'
                    : reportType === 'deliverables'
                      ? 'Deliverables Checklist'
                      : 'Clarification Questions Report'}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-semibold tracking-tight">{projectMeta.name}</h2>
            <p className="mt-1 text-xs text-white/75">
              {projectMeta.createdAt} · Version {projectMeta.version}
            </p>
          </header>

          <div className="space-y-6 px-8 py-7 text-sm text-[#18212F]">
            {options.includeOverview && (
              <section className="space-y-1.5">
                <h3 className="border-b border-[#E2E8F0] pb-1 text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]">
                  Project Overview
                </h3>
                <p className="text-sm text-[#18212F]">{projectMeta.description}</p>
                <p className="text-xs text-[#475569]">
                  Industry: {analysis.primary_industry_name || 'General project'}
                  {analysis.secondary_industry_names?.length
                    ? ` · Also relevant: ${analysis.secondary_industry_names.join(', ')}`
                    : ''}
                </p>
                {analysis.brief?.summary && <p className="text-xs text-[#475569]">{analysis.brief.summary}</p>}
              </section>
            )}

            {reportType === 'client' && analysis.brief && (
              <div className="space-y-5">
                {analysis.brief.sections.map((sec) => (
                  <section key={sec.id} className="space-y-2">
                    <h3 className="border-b border-[#E2E8F0] pb-1 text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]">
                      {sec.heading}
                    </h3>
                    <div className="divide-y divide-[#E2E8F0]">
                      {sec.fields.map((f) => (
                        <div key={f.id} className="flex items-center justify-between gap-4 py-2 text-xs">
                          <div>
                            <span className="font-medium text-[#475569]">{f.label}: </span>
                            <span className="text-[#18212F]">{f.value}</span>
                          </div>
                          <StatusBadge status={normalizeStatus(f.status)} />
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {reportType === 'internal' && (
              <div className="space-y-5 text-xs">
                <section className="space-y-2">
                  <h3 className="border-b border-[#E2E8F0] pb-1 font-semibold uppercase tracking-wider text-[#0B1F3A]">
                    Confirmed Requirements ({confirmed.length})
                  </h3>
                  <ul className="space-y-1.5">
                    {confirmed.map((i) => (
                      <li key={i.id}>
                        <span className="font-medium">{i.text}</span>
                        {i.source_quote && <span className="ml-2 italic text-[#475569]">&ldquo;{i.source_quote}&rdquo;</span>}
                      </li>
                    ))}
                  </ul>
                </section>
                {unclear.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="border-b border-[#E2E8F0] pb-1 font-semibold uppercase tracking-wider text-[#0B1F3A]">
                      Unclear Requirements ({unclear.length})
                    </h3>
                    <ul className="space-y-1">
                      {unclear.map((i) => (
                        <li key={i.id}>
                          <span className="font-medium">{i.text}</span> — <span className="text-[#475569]">{i.reason}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

            {(reportType === 'deliverables' || options.includeChecklist) && deliverables.length > 0 && (
              <section className="space-y-2">
                <h3 className="border-b border-[#E2E8F0] pb-1 text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]">
                  Deliverables Checklist
                </h3>
                <ul className="space-y-1 text-xs">
                  {deliverables.map((d, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <span className="font-mono">{d.checked ? '[x]' : '[ ]'}</span>
                      <span className={d.checked ? 'line-through text-[#64748B]' : ''}>{d.label}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(reportType === 'clarifications' || options.includeQuestions) && selectedQuestions.length > 0 && (
              <section className="space-y-2">
                <h3 className="border-b border-[#E2E8F0] pb-1 text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]">
                  Clarification Questions ({selectedQuestions.length})
                </h3>
                <ol className="list-decimal space-y-1 pl-4 text-xs">
                  {selectedQuestions.map((q) => (
                    <li key={q.id}>
                      <span className="font-medium">[{q.priority_label}]</span> {q.question}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {options.includeBranding && options.freelancerName && (
              <footer className="border-t border-[#E2E8F0] pt-4 text-xs text-[#475569]">
                Prepared by <strong className="text-[#0B1F3A]">{options.freelancerName}</strong>
                {options.freelancerRole ? ` · ${options.freelancerRole}` : ''}
                {options.studioName ? ` · ${options.studioName}` : ''}
              </footer>
            )}
          </div>
        </article>
      </div>
    </div>
  )
}
