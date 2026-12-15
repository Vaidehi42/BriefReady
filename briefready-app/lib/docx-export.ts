import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx'
import type { AnalyzeResponse, ClarificationQuestion } from './api'
import type { ClarificationLogEntry, DeliverableEntry } from './export'
import type { DecisionRecord } from './workspace-data'

export interface DocxExportParams {
  projectName: string
  projectDescription: string
  analysis: AnalyzeResponse
  deliverables: DeliverableEntry[]
  selectedQuestions: ClarificationQuestion[]
  decisions: DecisionRecord[]
  clarificationLog?: ClarificationLogEntry[]
  includeInternalNotes?: boolean
  preparedBy?: string
}

function heading(text: string, level: typeof HeadingLevel.HEADING_1 | typeof HeadingLevel.HEADING_2 = HeadingLevel.HEADING_1): Paragraph {
  return new Paragraph({ text, heading: level, spacing: { before: 240, after: 120 } })
}

function body(text: string, options?: { bold?: boolean; italics?: boolean; muted?: boolean }): Paragraph {
  return new Paragraph({
    spacing: { after: 80 },
    children: [
      new TextRun({
        text,
        bold: options?.bold,
        italics: options?.italics,
      }),
    ],
  })
}

function bullet(text: string): Paragraph {
  return new Paragraph({ text, bullet: { level: 0 }, spacing: { after: 40 } })
}

export async function buildProjectDocx(params: DocxExportParams): Promise<Blob> {
  const {
    projectName,
    projectDescription,
    analysis,
    deliverables,
    selectedQuestions,
    decisions,
    includeInternalNotes = false,
    preparedBy,
  } = params

  const children: Paragraph[] = []

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.TITLE,
      children: [new TextRun({ text: projectName, bold: true, size: 36 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `Project documentation · Version ${analysis.generated_at ? new Date(analysis.generated_at).toLocaleDateString() : new Date().toLocaleDateString()}`,
          size: 20,
        }),
      ],
    }),
  )

  if (projectDescription) children.push(body(projectDescription))

  children.push(heading('Project brief'))
  if (analysis.brief) {
    if (analysis.brief.summary) children.push(body(analysis.brief.summary, { italics: true }))
    for (const section of analysis.brief.sections) {
      children.push(heading(section.heading, HeadingLevel.HEADING_2))
      for (const field of section.fields) {
        children.push(bullet(`${field.label}: ${field.value} (${field.status})`))
      }
    }
    if (analysis.brief.to_be_confirmed.length > 0) {
      children.push(heading('To be confirmed', HeadingLevel.HEADING_2))
      for (const item of analysis.brief.to_be_confirmed) children.push(bullet(item))
    }
  } else {
    children.push(body('No structured brief is available for this project.'))
  }

  children.push(heading('Requirements'))
  const grouped: Array<{ label: string; status: AnalyzeResponse['items'][number]['status'] }> = [
    { label: 'Confirmed requirements', status: 'Confirmed' },
    { label: 'Unclear requirements', status: 'Unclear' },
    { label: 'Missing decisions', status: 'Missing' },
    { label: 'Suggested items', status: 'Suggested' },
  ]
  for (const group of grouped) {
    const items = analysis.items.filter((item) => item.status === group.status)
    if (items.length === 0) continue
    children.push(heading(`${group.label} (${items.length})`, HeadingLevel.HEADING_2))
    for (const item of items) {
      const quote = item.source_quote ? ` — Source: "${item.source_quote}"` : ''
      const sourceName = item.source_refs?.[0]?.source_name ? ` [${item.source_refs[0].source_name}]` : ''
      children.push(bullet(`${item.text}${sourceName}${quote}`))
    }
  }

  if (analysis.contradictions.length > 0) {
    children.push(heading('Contradictions', HeadingLevel.HEADING_2))
    for (const contradiction of analysis.contradictions) {
      children.push(
        bullet(
          `${contradiction.topic}: "${contradiction.quote_a}" versus "${contradiction.quote_b}"${contradiction.resolution ? ` — Resolution: ${contradiction.resolution}` : ''}`,
        ),
      )
    }
  }

  if (selectedQuestions.length > 0) {
    children.push(heading('Clarification questions', HeadingLevel.HEADING_2))
    selectedQuestions.forEach((question, index) => {
      children.push(new Paragraph({ text: `${index + 1}. [${question.priority_label}] ${question.question}`, spacing: { after: 60 } }))
    })
  }

  if (deliverables.length > 0) {
    children.push(heading('Deliverables and acceptance criteria', HeadingLevel.HEADING_2))
    for (const deliverable of deliverables) {
      children.push(
        bullet(
          `${deliverable.checked ? '[x]' : '[ ]'} ${deliverable.label}${deliverable.source === 'custom' ? ' (user added)' : ''}${deliverable.clientAccepted ? ' — Client accepted' : ''}`,
        ),
      )
      for (const criterion of deliverable.criteria ?? []) {
        if (!includeInternalNotes && !criterion.approved) continue
        children.push(
          new Paragraph({
            text: `${criterion.satisfied ? '[x]' : '[ ]'} ${criterion.text}`,
            bullet: { level: 1 },
            spacing: { after: 30 },
          }),
        )
      }
    }
  }

  const visibleDecisions = decisions.filter((decision) =>
    includeInternalNotes
      ? true
      : decision.approvalStatus === 'client_confirmed' || decision.approvalStatus === 'approved',
  )
  if (visibleDecisions.length > 0) {
    children.push(heading('Approved decisions', HeadingLevel.HEADING_2))
    for (const decision of visibleDecisions) {
      children.push(
        body(`${decision.title}: ${decision.previousValue || 'Not specified'} → ${decision.currentValue} (${decision.approvalStatus.replace(/_/g, ' ')})`, { bold: true }),
      )
      if (decision.description) children.push(bullet(decision.description))
      children.push(bullet(`Recorded by ${decision.author} on ${new Date(decision.updatedAt).toLocaleString()}`))
    }
  }

  if (includeInternalNotes && analysis.items.length > 0) {
    children.push(heading('Internal evidence notes', HeadingLevel.HEADING_2))
    for (const item of analysis.items) {
      if (item.reason) children.push(bullet(`${item.id} — ${item.text}: ${item.reason}`))
    }
  }

  if (preparedBy) {
    children.push(new Paragraph({ spacing: { before: 320 }, children: [new TextRun({ text: `Prepared by ${preparedBy}`, italics: true })] }))
  }

  const document = new Document({
    creator: 'BriefReady',
    title: `${projectName} — Project documentation`,
    description: 'Generated from structured BriefReady project data.',
    sections: [{ properties: {}, children }],
  })
  return Packer.toBlob(document)
}

export async function downloadProjectDocx(params: DocxExportParams): Promise<void> {
  const blob = await buildProjectDocx(params)
  const slug = params.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'briefready'
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${slug}-project-documentation.docx`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
