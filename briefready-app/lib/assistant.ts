import type { AnalysisMode, Contradiction, RequirementItem } from './api'

export interface AssistantContext {
  tab: string
  projectTitle: string
  mode: AnalysisMode
  selectedItem: RequirementItem | null
  statusCounts: Record<string, number>
  totalItems: number
  evidenceCoveragePct: number
  contradictions: Contradiction[]
  questionCount: number
  highPriorityCount: number
  deliverablesCompleted: number
  deliverablesTotal: number
  readinessLabel: string
  readinessDetail: string
}

export interface AssistantMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  evidenceRef?: {
    id: string
    quote: string
    status: RequirementItem['status']
  }
  action?: {
    label: string
    tab: string
  }
  mode: 'offline' | 'ai'
}

export function getSuggestedQuestions(tab: string, hasSelectedItem: boolean): string[] {
  if (hasSelectedItem) {
    return [
      'Why was this requirement classified this way?',
      'What is the supporting evidence?',
      'What should I do next?',
    ]
  }
  switch (tab) {
    case 'new-analysis':
      return [
        'What should I paste here?',
        'How does analysis work?',
        'Deterministic vs AI-assisted?',
      ]
    case 'overview':
      return [
        'What does evidence coverage mean?',
        'Is my project ready?',
        'What should I do next?',
      ]
    case 'requirements':
      return [
        'Difference between Unclear and Missing?',
        'How are contradictions handled?',
        'What should I do next?',
      ]
    case 'evidence':
    case 'verification':
      return [
        'How does evidence verification work?',
        'What does evidence coverage mean?',
        'How are contradictions handled?',
      ]
    case 'questions':
      return [
        'How is question priority calculated?',
        'Technical vs Client-friendly mode?',
        'How do I record a client reply?',
      ]
    case 'brief':
      return ['How do I edit my project brief?', 'What does To be confirmed mean?']
    case 'deliverables':
      return ['How do I use the checklist?']
    case 'scope-changes':
      return ['How do I compare scope changes?']
    case 'exports':
      return ['Which report should I share with my client?']
    default:
      return ['What should I do next?', 'How does evidence verification work?']
  }
}

export function answerOffline(
  question: string,
  ctx: AssistantContext,
): Omit<AssistantMessage, 'id' | 'role'> & { matched?: boolean } {
  const q = question.toLowerCase()

  // 1. Selected requirement explanation
  if (
    ctx.selectedItem &&
    (q.includes('why') || q.includes('classified') || q.includes('explain') || q.includes('supporting evidence') || q.includes('flagged'))
  ) {
    const item = ctx.selectedItem
    const quotePart = item.source_quote
      ? `Supporting quotation: "${item.source_quote}".`
      : 'No exact supporting quotation was found in the original request.'
    const reasonPart = item.reason ? `Reason: ${item.reason}` : ''
    return {
      matched: true,
      text: `${item.text} is classified as ${item.status} (${item.category}). ${quotePart} ${reasonPart}`.trim(),
      evidenceRef: item.source_quote
        ? { id: item.id, quote: item.source_quote, status: item.status }
        : undefined,
      action: item.status !== 'Confirmed' ? { label: 'Prepare Clarification Questions', tab: 'questions' } : undefined,
      mode: 'offline',
    }
  }

  // 2. Evidence coverage
  if (q.includes('evidence coverage') || q.includes('coverage')) {
    const confirmed = ctx.statusCounts['Confirmed'] ?? 0
    return {
      text:
        confirmed > 0
          ? `Evidence coverage is ${Math.round(ctx.evidenceCoveragePct)}%. This means ${Math.round(ctx.evidenceCoveragePct)}% of your ${confirmed} Confirmed requirements are backed by an exact quotation from the original request. It measures quotation traceability, not complete semantic accuracy.`
          : 'Evidence coverage is N/A because there are no Confirmed requirements yet.',
      action: { label: 'Open Evidence & Verify', tab: 'evidence' },
      mode: 'offline',
    }
  }

  // 3. Project readiness & next step
  if (q.includes('ready') || q.includes('next')) {
    return {
      text: `Current status: ${ctx.readinessLabel}. ${ctx.readinessDetail}`,
      action:
        ctx.highPriorityCount > 0 || ctx.contradictions.length > 0
          ? { label: 'Open Clarification Questions', tab: 'questions' }
          : { label: 'Open Project Brief', tab: 'brief' },
      mode: 'offline',
    }
  }

  // 4. Unclear vs Missing
  if (q.includes('unclear') && q.includes('missing')) {
    return {
      text: 'Unclear means the client mentioned something, but with vague, conditional, or conflicting wording (e.g. "modern", "maybe"). Missing means an important project decision (like budget, deadline, or hosting) was not mentioned at all.',
      mode: 'offline',
    }
  }

  // 5. Contradictions
  if (q.includes('contradiction')) {
    return {
      text:
        ctx.contradictions.length > 0
          ? `${ctx.contradictions.length} contradiction(s) were detected (${ctx.contradictions.map((c) => c.topic).join(', ')}). Conflicting statements are never marked Confirmed until the client clarifies.`
          : 'No contradictions were detected in the current request.',
      action: { label: 'Inspect in Requirement Review', tab: 'requirements' },
      mode: 'offline',
    }
  }

  // 6. Verification Gate
  if (q.includes('verification') || q.includes('how does analysis work')) {
    return {
      text: 'BriefReady runs a 5-stage pipeline: Original request → Requirement extraction → Evidence validation → Ambiguity & contradiction checks → Final classification. Any Confirmed claim without an exact source quote is downgraded to Unclear.',
      action: { label: 'Open Evidence & Verify', tab: 'evidence' },
      mode: 'offline',
    }
  }

  // 7. Deterministic vs AI-assisted
  if (q.includes('deterministic') || q.includes('ai-assisted')) {
    return {
      text: 'Deterministic mode runs 100% in your browser with zero credentials and zero network calls. AI-Assisted mode runs on the BriefReady server: Gemini proposes requirements, then the same deterministic Evidence Verification Gate checks every quote.',
      mode: 'offline',
    }
  }

  // 8. Question priority & wording modes
  if (q.includes('priority') || q.includes('technical') || q.includes('client-friendly') || q.includes('reply')) {
    return {
      text: 'Question priority is calculated as P = Scope impact (1–3) + Dependency impact (1–3) + Rework risk (1–3). Use the Technical | Client-friendly toggle to switch wording without changing priority, and click "Log client reply" to record answers.',
      action: { label: 'Open Clarification Questions', tab: 'questions' },
      mode: 'offline',
    }
  }

  // 9. Brief, Checklist, Scope Changes, Exports, New Analysis
  if (q.includes('brief') || q.includes('to be confirmed')) {
    return {
      text: 'The Project Brief is populated only from Confirmed requirements. Unresolved fields say "To be confirmed". You can edit any field inline; user edits are clearly marked separately from client-confirmed evidence.',
      action: { label: 'Open Project Brief', tab: 'brief' },
      mode: 'offline',
    }
  }
  if (q.includes('checklist')) {
    return {
      text: `Your Deliverables Checklist has ${ctx.deliverablesCompleted}/${ctx.deliverablesTotal} items completed. Confirmed deliverables are generated automatically; you can also add, edit, or delete custom tasks.`,
      action: { label: 'Open Deliverables Checklist', tab: 'deliverables' },
      mode: 'offline',
    }
  }
  if (q.includes('scope')) {
    return {
      text: 'In Scope Changes, paste an updated client request and choose Incremental update or Complete replacement. BriefReady compares it against your current baseline without overwriting your original brief.',
      action: { label: 'Open Scope Changes', tab: 'scope-changes' },
      mode: 'offline',
    }
  }
  if (q.includes('export') || q.includes('report')) {
    return {
      text: 'Share the Client-facing brief with your client (includes confirmed scope, deliverables, and unresolved decisions). Keep the Internal evidence report for your own audit trail.',
      action: { label: 'Open Reports & Exports', tab: 'exports' },
      mode: 'offline',
    }
  }
  if (q.includes('paste') || q.includes('new analysis')) {
    return {
      text: 'Paste the raw client email, chat message, or brief (up to 4,000 characters), optionally add a project name, and click Analyse Request. You can also load a sample or example request.',
      mode: 'offline',
    }
  }

  return {
    matched: false,
    text: 'In offline mode, BriefAssist can explain your project readiness, evidence coverage, requirement classifications, question priorities, and how to use each workspace section. Try one of the suggested questions below.',
    mode: 'offline',
  }
}
