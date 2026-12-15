import type { AnalyzeResponse, ClarificationQuestion } from './api'
import { buildClientBriefMarkdown, type DeliverableEntry } from './export'
import type { DecisionRecord } from './workspace-data'

export function buildGmailComposeUrl(params: {
  to?: string
  subject: string
  body: string
}): string {
  const query = new URLSearchParams()
  query.set('view', 'cm')
  query.set('fs', '1')
  if (params.to) query.set('to', params.to)
  query.set('su', params.subject)
  query.set('body', params.body)
  return `https://mail.google.com/mail/?${query.toString()}`
}

export function buildProjectDocumentationMarkdown(params: {
  analysis: AnalyzeResponse
  deliverables: DeliverableEntry[]
  selectedQuestions: ClarificationQuestion[]
  decisions: DecisionRecord[]
  projectName: string
}): string {
  const { analysis, deliverables, selectedQuestions, decisions, projectName } = params
  const base = buildClientBriefMarkdown({ analysis, deliverables, selectedQuestions })
  const approvedDecisions = decisions.filter(
    (d) => d.approvalStatus === 'client_confirmed' || d.approvalStatus === 'approved',
  )
  const parts = [`# ${projectName}`, '', base]
  if (approvedDecisions.length > 0) {
    parts.push(
      '',
      '## Approved decisions',
      ...approvedDecisions.map(
        (d) => `- **${d.title}:** ${d.previousValue || 'Not specified'} → ${d.currentValue} (${d.approvalStatus.replace(/_/g, ' ')})`,
      ),
    )
  }
  return parts.join('\n').trim()
}

export function buildTrelloChecklist(deliverables: DeliverableEntry[]): string {
  const approved = deliverables.filter((d) => d.label.trim())
  if (approved.length === 0) return ''
  return [
    'Approved deliverables checklist',
    '',
    ...approved.map((d) => `- [${d.checked ? 'x' : ' '}] ${d.label}`),
  ].join('\n')
}

export function buildClientEmailDraft(params: {
  analysis: AnalyzeResponse
  projectName: string
  freelancerName: string
}): { subject: string; body: string } {
  const { analysis, projectName, freelancerName } = params
  const missing = analysis.items.filter((i) => i.status === 'Missing').slice(0, 6)
  const unclear = analysis.items.filter((i) => i.status === 'Unclear').slice(0, 6)
  const lines = [
    `Hello,`,
    '',
    `Thank you for the details for ${projectName}. I have reviewed the requirements.`,
    '',
    analysis.brief?.summary ? `Current understanding: ${analysis.brief.summary}` : '',
    '',
  ]
  if (unclear.length > 0) {
    lines.push('Items that need clarification:')
    lines.push(...unclear.map((item) => `- ${item.text}${item.reason ? ` (${item.reason})` : ''}`))
    lines.push('')
  }
  if (missing.length > 0) {
    lines.push('Decisions still needed:')
    lines.push(...missing.map((item) => `- ${item.text}`))
    lines.push('')
  }
  lines.push('Please confirm these points so I can finalise the project brief.', '', `Best regards,`, freelancerName)
  return {
    subject: `Clarifications needed for ${projectName}`,
    body: lines.filter((line, index, arr) => !(line === '' && arr[index - 1] === '')).join('\n'),
  }
}
