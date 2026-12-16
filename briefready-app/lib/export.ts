import type { AnalyzeResponse, ClarificationQuestion } from './api'

export interface AcceptanceCriterion {
  id: string
  text: string
  satisfied: boolean
  approved: boolean
  source: 'generated' | 'manual'
  createdAt: string
}

export interface DeliverableEntry {
  label: string
  checked: boolean
  source: 'confirmed' | 'custom'
  /** Acceptance criteria are persisted with the deliverable. */
  criteria?: AcceptanceCriterion[]
  /** Formal client acceptance is separate from internal completion. */
  clientAccepted?: boolean
}

export interface ClarificationLogEntry {
  id: string
  /** Stable clarification identity published to the client portal. */
  questionId?: string
  questionKey?: string
  question: string
  clientReply: string
  previousStatus: string
  updatedStatus: string
  timestamp: string
}

export function buildClientBriefMarkdown(params: {
  analysis: AnalyzeResponse
  deliverables: DeliverableEntry[]
  selectedQuestions: ClarificationQuestion[]
}): string {
  const { analysis, deliverables, selectedQuestions } = params
  const brief = analysis.brief

  const lines: string[] = [
    `# ${brief?.title || 'Project Brief'}`,
    '',
    `- **Industry:** ${analysis.primary_industry_name || 'General project'}${analysis.secondary_industry_names?.length ? ` · Also relevant: ${analysis.secondary_industry_names.join(', ')}` : ''}`,
    brief?.summary ? `${brief.summary}\n` : '',
  ]

  if (brief?.sections?.length) {
    for (const sec of brief.sections) {
      lines.push(`## ${sec.heading}`)
      for (const f of sec.fields) {
        lines.push(`- **${f.label}:** ${f.value} _(${f.status})_`)
      }
      lines.push('')
    }
  }

  if (deliverables.length > 0) {
    lines.push('## Deliverables checklist')
    for (const d of deliverables) {
      const box = d.checked ? '[x]' : '[ ]'
      const tag = d.source === 'custom' ? ' _(added)_' : ''
      lines.push(`- ${box} ${d.label}${tag}`)
      for (const criterion of d.criteria ?? []) {
        if (!criterion.approved) continue
        lines.push(`  - ${criterion.satisfied ? '[x]' : '[ ]'} ${criterion.text}`)
      }
    }
    lines.push('')
  }

  if (brief?.to_be_confirmed?.length) {
    lines.push('## Unresolved decisions (To be confirmed)')
    for (const item of brief.to_be_confirmed) {
      lines.push(`- ${item}`)
    }
    lines.push('')
  }

  if (selectedQuestions.length > 0) {
    lines.push('## Questions for the client')
    selectedQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **[${q.priority_label}]** ${q.question}`)
    })
    lines.push('')
  }

  return lines.join('\n').trim()
}

export function buildInternalReportMarkdown(params: {
  analysis: AnalyzeResponse
  deliverables: DeliverableEntry[]
  selectedQuestions: ClarificationQuestion[]
  clarificationLog?: ClarificationLogEntry[]
  decisions?: Array<{ title: string; previousValue: string; currentValue: string; approvalStatus: string; author: string; updatedAt: string }>
}): string {
  const { analysis, deliverables, selectedQuestions, clarificationLog = [], decisions = [] } = params
  const modeLabel =
    analysis.analysis_mode === 'ai'
      ? 'AI-assisted (Gemini extraction + server-side Verification Gate)'
      : 'Deterministic rule engine (in-browser, no credentials)'

  const confirmed = analysis.items.filter((i) => i.status === 'Confirmed')
  const unclear = analysis.items.filter((i) => i.status === 'Unclear')
  const missing = analysis.items.filter((i) => i.status === 'Missing')
  const suggested = analysis.items.filter((i) => i.status === 'Suggested')

  const lines: string[] = [
    `# Internal Evidence Verification Report — ${analysis.brief?.title || 'Client Request'}`,
    '',
    `- **Primary industry:** ${analysis.primary_industry_name || 'General project'}`,
    ...(analysis.secondary_industry_names?.length ? [`- **Secondary domains:** ${analysis.secondary_industry_names.join(', ')}`] : []),
    ...(analysis.knowledge_pack_version
      ? [`- **Industry detection:** ${analysis.detection_method || 'automatic'} · Knowledge pack ${analysis.knowledge_pack_version}`]
      : []),
    `- **Analysis method:** ${modeLabel}`,
    `- **Evidence coverage:** ${confirmed.length > 0 ? `${Math.round(analysis.evidence_coverage_pct)}%` : 'N/A (no confirmed items)'}`,
    `  - _Note: Evidence coverage measures the percentage of Confirmed items backed by an exact quote from the original request. It does not measure AI accuracy or project completion._`,
    `- **Manual review required:** ${analysis.needs_manual_review ? 'Yes' : 'No'}`,
    '',
    '## Original client request',
    '```',
    analysis.original_text,
    '```',
    '',
    `## What the client confirmed (${confirmed.length})`,
    ...(confirmed.length
      ? confirmed.map(
          (i) => `- **${i.text}** (${i.category}) — Quote: "${i.source_quote ?? 'None'}"`,
        )
      : ['- None']),
    '',
    `## Needs clarification (${unclear.length})`,
    ...(unclear.length
      ? unclear.map(
          (i) => `- **${i.text}** (${i.category}) — ${i.reason || 'Needs clarification'}${i.source_quote ? ` | Quote: "${i.source_quote}"` : ''}`,
        )
      : ['- None']),
    '',
    `## Missing decisions (${missing.length})`,
    ...(missing.length
      ? missing.map((i) => `- **${i.text}** (${i.category}) — ${i.reason || 'Not specified in request'}`)
      : ['- None']),
    '',
    `## Optional suggestions (${suggested.length})`,
    ...(suggested.length
      ? suggested.map((i) => `- **${i.text}** (${i.category}) — ${i.reason || 'Optional recommendation'}`)
      : ['- None']),
    '',
    `## Contradictions (${analysis.contradictions.length})`,
    ...(analysis.contradictions.length
      ? analysis.contradictions.map(
          (c) =>
            `- **${c.topic}**\n  - Statement A: "${c.quote_a}"\n  - Statement B: "${c.quote_b}"${c.resolution ? `\n  - Resolution: ${c.resolution}` : ''}`,
        )
      : ['- None detected']),
    '',
    `## Priority-ranked questions (${selectedQuestions.length})`,
    ...(selectedQuestions.length
      ? selectedQuestions.map(
          (q, idx) =>
            `${idx + 1}. **[${q.priority_label} · ${q.priority_score}/9]** ${q.question} (S:${q.scope_impact} D:${q.dependency_impact} R:${q.rework_risk})`,
        )
      : ['- None selected']),
    '',
    `## Deliverables checklist (${deliverables.length})`,
    ...(deliverables.length
      ? deliverables.map((d) => `- ${d.checked ? '[x]' : '[ ]'} ${d.label} (${d.source})`)
      : ['- None']),
    '',
  ]

  if (decisions.length > 0) {
    lines.push('## Decision log')
    for (const decision of decisions) {
      lines.push(`- **${decision.title}** — ${decision.previousValue} → ${decision.currentValue} (${decision.approvalStatus}, ${decision.author}, ${decision.updatedAt})`)
    }
    lines.push('')
  }

  if (clarificationLog.length > 0) {
    lines.push('## Client clarification history')
    for (const entry of clarificationLog) {
      lines.push(
        `- **${entry.timestamp}** — Question: "${entry.question}" | Reply: "${entry.clientReply}" (${entry.previousStatus} -> ${entry.updatedStatus})`,
      )
    }
    lines.push('')
  }

  lines.push(
    '## Known limitations',
    '- Automated extraction and verification assist human review; they do not replace human judgment or constitute legal approval.',
  )

  return lines.join('\n').trim()
}
