import { jsPDF } from 'jspdf'
import type { AnalyzeResponse, ClarificationQuestion } from './api'
import type { ClarificationLogEntry, DeliverableEntry } from './export'
import type { ProjectMetadata } from './project-meta'

export type ReportType = 'client' | 'internal' | 'deliverables' | 'clarifications'

export interface ReportOptions {
  includeOverview: boolean
  includeChecklist: boolean
  includePending: boolean
  includeQuestions: boolean
  includeOriginalRequest: boolean
  includeBranding: boolean
  freelancerName?: string
  freelancerRole?: string
  studioName?: string
}

async function loadFontBase64(url: string): Promise<string | null> {
  try {
    if (typeof window === 'undefined') return null
    const res = await fetch(url)
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    const bytes = new Uint8Array(buf)
    let binary = ''
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
    }
    return btoa(binary)
  } catch {
    return null
  }
}

async function registerUnicodeFont(doc: jsPDF): Promise<string> {
  const [reg, bold] = await Promise.all([
    loadFontBase64('/fonts/NotoSans-Regular.ttf'),
    loadFontBase64('/fonts/NotoSans-Bold.ttf'),
  ])
  if (!reg) return 'helvetica'
  doc.addFileToVFS('NotoSans-Regular.ttf', reg)
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal')
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'italic')
  if (bold) {
    doc.addFileToVFS('NotoSans-Bold.ttf', bold)
    doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold')
  }
  return 'NotoSans'
}

export async function generateProjectPdf(params: {
  reportType: ReportType
  analysis: AnalyzeResponse
  projectMeta: ProjectMetadata
  deliverables: DeliverableEntry[]
  selectedQuestions: ClarificationQuestion[]
  clarificationLog: ClarificationLogEntry[]
  options: ReportOptions
}): Promise<void> {
  const { reportType, analysis, projectMeta, deliverables, selectedQuestions, clarificationLog, options } = params
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const fontFamily = await registerUnicodeFont(doc)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 16
  const maxWidth = pageWidth - margin * 2
  let y = 0

  const docLabels: Record<ReportType, string> = {
    client: 'Client-Facing Project Brief',
    internal: 'Internal Evidence Verification Report',
    deliverables: 'Deliverables Checklist',
    clarifications: 'Clarification Questions Report',
  }

  // Navy Header
  doc.setFillColor(11, 31, 58) // #0B1F3A
  doc.rect(0, 0, pageWidth, 32, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(10)
  doc.text('BRIEFREADY', margin, 11)
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(9)
  doc.text(docLabels[reportType], pageWidth - margin, 11, { align: 'right' })

  doc.setFont(fontFamily, 'bold')
  doc.setFontSize(16)
  doc.text(projectMeta.name, margin, 21)
  doc.setFont(fontFamily, 'normal')
  doc.setFontSize(9)
  doc.text(`${projectMeta.createdAt}  ·  v${projectMeta.version}`, margin, 27)

  y = 42

  const ensureSpace = (needed = 12) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage()
      y = 18
    }
  }

  const addHeading = (title: string) => {
    ensureSpace(14)
    doc.setFont(fontFamily, 'bold')
    doc.setFontSize(11)
    doc.setTextColor(11, 31, 58)
    doc.text(title, margin, y)
    y += 2
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, y, pageWidth - margin, y)
    y += 5
  }

  const addParagraph = (text: string, color: [number, number, number] = [24, 33, 47], italic = false) => {
    doc.setFont(fontFamily, italic ? 'italic' : 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(color[0], color[1], color[2])
    const lines = doc.splitTextToSize(text, maxWidth) as string[]
    for (const line of lines) {
      ensureSpace(6)
      doc.text(line, margin, y)
      y += 4.8
    }
    y += 1.5
  }

  if (options.includeOverview && analysis.brief) {
    addHeading('1. Project Overview')
    addParagraph(projectMeta.description)
    addParagraph(
      `Industry: ${analysis.primary_industry_name || 'General project'}${analysis.secondary_industry_names?.length ? ` · Also relevant: ${analysis.secondary_industry_names.join(', ')}` : ''}`,
      [71, 85, 105],
    )
    if (analysis.brief.summary) addParagraph(analysis.brief.summary, [71, 85, 105])
  }

  if (reportType === 'client' && analysis.brief) {
    for (const sec of analysis.brief.sections) {
      addHeading(sec.heading)
      for (const f of sec.fields) {
        addParagraph(`${f.label}: ${f.value} (${f.status})`)
      }
    }
  }

  if (reportType === 'internal') {
    const confirmed = analysis.items.filter((i) => i.status === 'Confirmed')
    const unclear = analysis.items.filter((i) => i.status === 'Unclear')
    const missing = analysis.items.filter((i) => i.status === 'Missing')
    const coverage = confirmed.length > 0 ? `${Math.round(analysis.evidence_coverage_pct)}%` : 'N/A'

    addHeading('Evidence Verification Summary')
    addParagraph(
      `Primary industry: ${analysis.primary_industry_name || 'General project'}${analysis.secondary_industry_names?.length ? ` | Secondary domains: ${analysis.secondary_industry_names.join(', ')}` : ''}`,
      [71, 85, 105],
    )
    addParagraph(`Method: ${projectMeta.method === 'ai' ? 'AI-assisted (Gemini)' : 'Deterministic (In-browser)'} | Evidence coverage: ${coverage}`)

    if (confirmed.length > 0) {
      addHeading(`Confirmed Requirements (${confirmed.length})`)
      for (const i of confirmed) {
        addParagraph(`• ${i.text} (${i.category})`)
        if (i.source_quote) addParagraph(`  Quote: "${i.source_quote}"`, [71, 85, 105], true)
      }
    }
    if (unclear.length > 0) {
      addHeading(`Unclear Requirements (${unclear.length})`)
      for (const i of unclear) {
        addParagraph(`• ${i.text} — ${i.reason || 'Needs clarification'}`)
      }
    }
    if (missing.length > 0) {
      addHeading(`Missing Decisions (${missing.length})`)
      for (const i of missing) {
        addParagraph(`• ${i.text}`)
      }
    }
    if (analysis.contradictions.length > 0) {
      addHeading(`Contradictions (${analysis.contradictions.length})`)
      for (const c of analysis.contradictions) {
        addParagraph(`• ${c.topic}: "${c.quote_a}" vs "${c.quote_b}"`, [180, 35, 58])
      }
    }
    if (options.includeOriginalRequest) {
      addHeading('Original Client Request')
      addParagraph(analysis.original_text, [71, 85, 105])
    }
  }

  if ((reportType === 'deliverables' || options.includeChecklist) && deliverables.length > 0) {
    addHeading('Deliverables Checklist')
    for (const d of deliverables) {
      addParagraph(`${d.checked ? '[x]' : '[ ]'} ${d.label}${d.source === 'custom' ? ' (added)' : ''}`)
    }
  }

  if ((reportType === 'clarifications' || options.includeQuestions) && selectedQuestions.length > 0) {
    addHeading('Clarification Questions')
    selectedQuestions.forEach((q, idx) => {
      addParagraph(`${idx + 1}. [${q.priority_label}] ${q.question}`)
    })
  }

  if (clarificationLog.length > 0 && reportType === 'internal') {
    addHeading('Client Clarification History')
    for (const entry of clarificationLog) {
      addParagraph(`• ${entry.timestamp} — Q: ${entry.question} | Reply: "${entry.clientReply}"`)
    }
  }

  if (options.includeBranding && options.freelancerName) {
    addHeading('Prepared By')
    addParagraph(
      [options.freelancerName, options.freelancerRole, options.studioName].filter(Boolean).join(' · '),
      [71, 85, 105],
    )
  }

  // Page numbers footer
  const pageCount = doc.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFont(fontFamily, 'normal')
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184)
    doc.text(`BriefReady · ${projectMeta.name}`, margin, pageHeight - 8)
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' })
  }

  const slug = projectMeta.name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'BriefReady'
  const typeSlug =
    reportType === 'client'
      ? 'Project-Brief'
      : reportType === 'internal'
        ? 'Evidence-Report'
        : reportType === 'deliverables'
          ? 'Deliverables'
          : 'Clarifications'
  doc.save(`${slug}_${typeSlug}_v${projectMeta.version}.pdf`)
}
