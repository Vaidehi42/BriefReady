import type { AnalyzeResponse, RequirementItem } from './api'
import { analyzeDeterministic } from './deterministic-engine'

export type ScopeChangeClassification =
  | 'Added'
  | 'Modified'
  | 'Explicitly Removed'
  | 'Unchanged'
  | 'Not Mentioned in Update'
  | 'Requires Clarification'

export type ScopeComparisonMode = 'incremental' | 'replacement'

export type ImpactLevel =
  | 'No identified impact'
  | 'Low'
  | 'Moderate'
  | 'High'
  | 'Requires estimation'
  | 'Requires clarification'

export type FreelancerDecision =
  | 'Pending review'
  | 'Accept'
  | 'Reject'
  | 'Negotiate'
  | 'Request clarification'

export interface ScopeComparisonItem {
  id: string
  requirementName: string
  category: string
  originalValue: string
  updatedValue: string
  classification: ScopeChangeClassification
  originalQuote: string | null
  updatedQuote: string | null
  explanation: string
  evidenceLimitations: string | null
  clarificationNeeded: string | null
  impactLevel: ImpactLevel
  impactAreas: string[]
  impactExplanation: string
  suggestedQuestion: string | null
  decision: FreelancerDecision
  reviewNote: string
}

export interface ScopeImpactSummary {
  totalCompared: number
  counts: Record<ScopeChangeClassification, number>
  significantChanges: string[]
  deliveryRisks: string[]
  budgetImplications: string[]
  unresolvedQuestions: string[]
  recommendedNextSteps: string[]
  commercialOrScheduleConflict: boolean
  conflictExplanation: string | null
}

export interface ScopeComparisonResult {
  mode: ScopeComparisonMode
  analyzedRequest: string
  baselineVersion: string
  comparedAt: string
  items: ScopeComparisonItem[]
  summary: ScopeImpactSummary
}

interface QuantityMetric {
  key: 'pages' | 'screens' | 'deliverables' | 'revisions' | 'budget' | 'deadline' | 'users'
  label: string
  unit: string
  value: number
  currency?: string
  rawText: string
  quote: string
  claimedPrevious?: number
  isRelativeAdd?: boolean
  keepUnchanged?: boolean
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}

function parseNumberToken(token: string): number | null {
  const cleaned = token.replace(/,/g, '').trim().toLowerCase()
  if (/^\d+(\.\d+)?$/.test(cleaned)) return Number(cleaned)
  if (cleaned in NUMBER_WORDS) return NUMBER_WORDS[cleaned]
  return null
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function extractQuantities(text: string): QuantityMetric[] {
  const results: QuantityMetric[] = []
  const sentences = splitSentences(text)
  const numPat = '(\\d[\\d,]*(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty)'

  for (const sentence of sentences) {
    const lower = sentence.toLowerCase()

    // 1. "keep the original budget/deadline unchanged"
    if (/\b(keep|retain|leave|maintain)\b.*\b(budget|price|cost|fee)\b.*\b(unchanged|same|as is|original)\b/i.test(lower)) {
      results.push({
        key: 'budget',
        label: 'Project budget',
        unit: '',
        value: 0,
        rawText: 'Unchanged',
        quote: sentence,
        keepUnchanged: true,
      })
    }
    if (/\b(keep|retain|leave|maintain)\b.*\b(deadline|timeline|schedule|delivery)\b.*\b(unchanged|same|as is|original)\b/i.test(lower)) {
      results.push({
        key: 'deadline',
        label: 'Delivery deadline',
        unit: 'days',
        value: 0,
        rawText: 'Unchanged',
        quote: sentence,
        keepUnchanged: true,
      })
    }

    // 2. "from X to Y" for pages
    const pagesFromTo = new RegExp(`(?:pages?|page count).*?from\\s+${numPat}(?:\\s+pages?)?\\s+to\\s+${numPat}(?:\\s+pages?)?`, 'i').exec(sentence)
      || new RegExp(`from\\s+${numPat}\\s+pages?\\s+to\\s+${numPat}\\s+pages?`, 'i').exec(sentence)
    if (pagesFromTo) {
      const prev = parseNumberToken(pagesFromTo[1])
      const next = parseNumberToken(pagesFromTo[2])
      if (prev !== null && next !== null) {
        results.push({
          key: 'pages',
          label: 'Page count',
          unit: 'pages',
          value: next,
          claimedPrevious: prev,
          rawText: `${next} pages`,
          quote: sentence,
        })
      }
    } else {
      const relPages = new RegExp(`add\\s+${numPat}\\s+(?:more\\s+|additional\\s+|extra\\s+)?pages?`, 'i').exec(sentence)
      if (relPages) {
        const delta = parseNumberToken(relPages[1])
        if (delta !== null) {
          results.push({
            key: 'pages',
            label: 'Page count',
            unit: 'pages',
            value: delta,
            isRelativeAdd: true,
            rawText: `+${delta} pages`,
            quote: sentence,
          })
        }
      } else {
        const simplePages = new RegExp(`${numPat}\\s+pages?\\b`, 'i').exec(sentence)
        if (simplePages) {
          const val = parseNumberToken(simplePages[1])
          if (val !== null) {
            results.push({
              key: 'pages',
              label: 'Page count',
              unit: 'pages',
              value: val,
              rawText: `${val} pages`,
              quote: sentence,
            })
          }
        }
      }
    }

    // 3. Screens
    const screensFromTo = new RegExp(`(?:screens?).*?from\\s+${numPat}(?:\\s+screens?)?\\s+to\\s+${numPat}(?:\\s+screens?)?`, 'i').exec(sentence)
    if (screensFromTo) {
      const prev = parseNumberToken(screensFromTo[1])
      const next = parseNumberToken(screensFromTo[2])
      if (prev !== null && next !== null) {
        results.push({ key: 'screens', label: 'Screen count', unit: 'screens', value: next, claimedPrevious: prev, rawText: `${next} screens`, quote: sentence })
      }
    } else {
      const relScreens = new RegExp(`add\\s+${numPat}\\s+(?:more\\s+|additional\\s+|extra\\s+)?screens?`, 'i').exec(sentence)
      if (relScreens) {
        const delta = parseNumberToken(relScreens[1])
        if (delta !== null) results.push({ key: 'screens', label: 'Screen count', unit: 'screens', value: delta, isRelativeAdd: true, rawText: `+${delta} screens`, quote: sentence })
      } else {
        const simpleScreens = new RegExp(`${numPat}\\s+screens?\\b`, 'i').exec(sentence)
        if (simpleScreens) {
          const val = parseNumberToken(simpleScreens[1])
          if (val !== null) results.push({ key: 'screens', label: 'Screen count', unit: 'screens', value: val, rawText: `${val} screens`, quote: sentence })
        }
      }
    }

    // 4. Revision rounds
    const revFromTo = new RegExp(`(?:revisions?|revision rounds?).*?from\\s+${numPat}(?:\\s+(?:rounds?|revisions?))?\\s+to\\s+${numPat}`, 'i').exec(sentence)
      || new RegExp(`${numPat}\\s+(?:revision\\s+rounds?|rounds?\\s+of\\s+revisions?)\\s+instead\\s+of\\s+${numPat}`, 'i').exec(sentence)
    if (revFromTo) {
      const isInsteadOf = /instead\s+of/i.test(revFromTo[0])
      const prev = parseNumberToken(isInsteadOf ? revFromTo[2] : revFromTo[1])
      const next = parseNumberToken(isInsteadOf ? revFromTo[1] : revFromTo[2])
      if (prev !== null && next !== null) {
        results.push({ key: 'revisions', label: 'Revision rounds', unit: 'rounds', value: next, claimedPrevious: prev, rawText: `${next} rounds`, quote: sentence })
      }
    } else {
      const simpleRev = new RegExp(`${numPat}\\s+(?:rounds?\\s+of\\s+revisions?|revision\\s+rounds?|revisions?)\\b`, 'i').exec(sentence)
      if (simpleRev) {
        const val = parseNumberToken(simpleRev[1])
        if (val !== null) results.push({ key: 'revisions', label: 'Revision rounds', unit: 'rounds', value: val, rawText: `${val} rounds`, quote: sentence })
      }
    }

    // 5. Budget & currency
    const currPat = '([₹$€£])\\s*(\\d[\\d,]*(?:\\.\\d+)?)'
    const budgetFromTo = new RegExp(`from\\s+${currPat}\\s+to\\s+${currPat}`, 'i').exec(sentence)
    if (budgetFromTo) {
      const prev = parseNumberToken(budgetFromTo[2])
      const next = parseNumberToken(budgetFromTo[4])
      if (prev !== null && next !== null) {
        results.push({ key: 'budget', label: 'Project budget', unit: budgetFromTo[3], currency: budgetFromTo[3], value: next, claimedPrevious: prev, rawText: `${budgetFromTo[3]}${next.toLocaleString()}`, quote: sentence })
      }
    } else if (!results.some((r) => r.key === 'budget' && r.quote === sentence)) {
      const simpleBudget = new RegExp(currPat, 'i').exec(sentence)
      if (simpleBudget) {
        const val = parseNumberToken(simpleBudget[2])
        if (val !== null) {
          results.push({ key: 'budget', label: 'Project budget', unit: simpleBudget[1], currency: simpleBudget[1], value: val, rawText: `${simpleBudget[1]}${val.toLocaleString()}`, quote: sentence })
        }
      }
    }

    // 6. Deadline / duration
    const deadlineFromTo = new RegExp(`(?:deadline|timeline|duration).*?from\\s+${numPat}\\s+(days?|weeks?|months?)\\s+to\\s+${numPat}\\s+(days?|weeks?|months?)`, 'i').exec(sentence)
    if (deadlineFromTo) {
      const prev = parseNumberToken(deadlineFromTo[1])
      const next = parseNumberToken(deadlineFromTo[3])
      if (prev !== null && next !== null) {
        results.push({ key: 'deadline', label: 'Delivery deadline', unit: deadlineFromTo[4].toLowerCase(), value: next, claimedPrevious: prev, rawText: `${next} ${deadlineFromTo[4].toLowerCase()}`, quote: sentence })
      }
    } else if (!results.some((r) => r.key === 'deadline' && r.quote === sentence)) {
      const simpleDeadline = new RegExp(`(?:deadline|timeline|within|in)\\s+(?:is\\s+)?${numPat}\\s+(days?|weeks?|months?)`, 'i').exec(sentence)
      if (simpleDeadline) {
        const val = parseNumberToken(simpleDeadline[1])
        if (val !== null) {
          results.push({ key: 'deadline', label: 'Delivery deadline', unit: simpleDeadline[2].toLowerCase(), value: val, rawText: `${val} ${simpleDeadline[2].toLowerCase()}`, quote: sentence })
        }
      }
    }

    // 7. User capacity
    const simpleUsers = new RegExp(`${numPat}\\s+(?:concurrent\\s+)?users?\\b`, 'i').exec(sentence)
    if (simpleUsers) {
      const val = parseNumberToken(simpleUsers[1])
      if (val !== null) results.push({ key: 'users', label: 'User capacity', unit: 'users', value: val, rawText: `${val} users`, quote: sentence })
    }
  }

  // Deduplicate by key (keep first/most specific per key)
  const seen = new Set<string>()
  return results.filter((r) => {
    if (seen.has(r.key)) return false
    seen.add(r.key)
    return true
  })
}

function extractExplicitRemovals(text: string): Array<{ target: string; quote: string }> {
  const removals: Array<{ target: string; quote: string }> = []
  const sentences = splitSentences(text)
  const pattern = /\b(?:remove|drop|exclude|cancel|cut|omit|eliminate|take out|no longer need|don't need|do not need)\s+(?:the\s+)?([a-z0-9][a-z0-9\s/-]{2,45})/gi

  for (const sentence of sentences) {
    let match: RegExpExecArray | null
    pattern.lastIndex = 0
    while ((match = pattern.exec(sentence)) !== null) {
      const target = match[1].replace(/[.,;!?]+$/, '').trim()
      if (target.length >= 3) {
        removals.push({ target, quote: sentence })
      }
    }
  }
  return removals
}

function normalizeLabel(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(the|a|an|with|and|for|of|to|in|on|include|add|build|create|website|app|system|section|feature)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenOverlapScore(a: string, b: string): number {
  const ta = new Set(normalizeLabel(a).split(' ').filter((w) => w.length > 2))
  const tb = new Set(normalizeLabel(b).split(' ').filter((w) => w.length > 2))
  if (ta.size === 0 || tb.size === 0) return 0
  let hits = 0
  for (const t of ta) {
    if (tb.has(t)) hits += 1
  }
  return hits / Math.max(ta.size, tb.size)
}

function isQuantitativeItem(item: RequirementItem): boolean {
  const t = `${item.category} ${item.text}`.toLowerCase()
  return /\b(pages?|screens?|revisions?|rounds?|budget|₹|\$|€|£|deadline|days?|weeks?|months?|users?)\b/.test(t)
}

function assessImpact(
  name: string,
  classification: ScopeChangeClassification,
  originalVal?: string,
  updatedVal?: string,
): { level: ImpactLevel; areas: string[]; explanation: string } {
  const lower = `${name} ${updatedVal ?? ''} ${originalVal ?? ''}`.toLowerCase()

  if (classification === 'Unchanged' || classification === 'Not Mentioned in Update') {
    return {
      level: 'No identified impact',
      areas: [],
      explanation:
        classification === 'Unchanged'
          ? 'Requirement is reaffirmed without changes.'
          : 'Not addressed in the client update; confirm whether original scope still applies.',
    }
  }

  if (classification === 'Requires Clarification') {
    return {
      level: 'Requires clarification',
      areas: ['Scope clarity', 'Timeline', 'Budget'],
      explanation: 'Ambiguous or unverified baseline claim requires client confirmation before estimating impact.',
    }
  }

  if (classification === 'Explicitly Removed') {
    return {
      level: 'Low',
      areas: ['Development workload', 'Deliverables'],
      explanation: `Removing ${name} may reduce implementation work, depending on whether development has already started.`,
    }
  }

  if (/\b(payment|checkout|stripe|razorpay|billing|subscription)\b/.test(lower)) {
    return {
      level: 'High',
      areas: ['Development workload', 'Integrations', 'Security & testing', 'Timeline'],
      explanation: 'Adding payment or billing functionality introduces gateway integration, transaction handling, security validation, and end-to-end testing.',
    }
  }

  if (/\b(reservation|booking|calendar|auth|login|dashboard|admin|inventory|database)\b/.test(lower)) {
    return {
      level: 'Moderate',
      areas: ['Development workload', 'Backend & state', 'Testing'],
      explanation: `${name} adds stateful business logic, data validation, and additional QA coverage.`,
    }
  }

  if (/\b(page|screen|revision|deliverable)\b/.test(lower)) {
    return {
      level: 'Moderate',
      areas: ['Development workload', 'Timeline', 'Commercial terms'],
      explanation: `Changing ${name} (${originalVal ?? '—'} → ${updatedVal ?? '—'}) alters deliverable volume; effort depends on layout reuse and content readiness.`,
    }
  }

  if (/\b(budget|price|cost|₹|\$|€|£)\b/.test(lower)) {
    return {
      level: 'High',
      areas: ['Commercial terms', 'Project margin'],
      explanation: 'Direct budget adjustment affects commercial terms and may require rebalancing deliverables.',
    }
  }

  if (/\b(deadline|timeline|days?|weeks?|months?)\b/.test(lower)) {
    return {
      level: 'Moderate',
      areas: ['Timeline', 'Delivery schedule'],
      explanation: 'Schedule change affects milestone pacing and resource allocation.',
    }
  }

  return {
    level: 'Requires estimation',
    areas: ['Development workload', 'Deliverables'],
    explanation: `${classification === 'Added' ? 'New requirement' : 'Modified requirement'} should be scoped and estimated before acceptance.`,
  }
}

export function compareScope({
  baseline,
  baselineText,
  baselineVersion,
  updateText,
  mode,
}: {
  baseline: AnalyzeResponse
  baselineText: string
  baselineVersion: string
  updateText: string
  mode: ScopeComparisonMode
}): ScopeComparisonResult {
  const trimmedUpdate = updateText.trim()
  const updatedAnalysis = analyzeDeterministic(trimmedUpdate)

  const baseQuantities = extractQuantities(baselineText || baseline.items.map((i) => i.source_quote || i.text).join('. '))
  const updQuantities = extractQuantities(trimmedUpdate)
  const explicitRemovals = extractExplicitRemovals(trimmedUpdate)

  const items: ScopeComparisonItem[] = []
  let idx = 1
  const nextId = () => `sc-${idx++}`

  // 1. Quantitative metrics comparison
  const handledQuantKeys = new Set<string>()
  for (const uq of updQuantities) {
    handledQuantKeys.add(uq.key)
    const bq = baseQuantities.find((b) => b.key === uq.key)

    if (uq.keepUnchanged) {
      if (bq) {
        items.push({
          id: nextId(),
          requirementName: uq.label,
          category: 'Constraints & Commercials',
          originalValue: bq.rawText,
          updatedValue: `${bq.rawText} (unchanged)`,
          classification: 'Unchanged',
          originalQuote: bq.quote,
          updatedQuote: uq.quote,
          explanation: `Client explicitly requested to keep the original ${uq.label.toLowerCase()} unchanged.`,
          evidenceLimitations: null,
          clarificationNeeded: null,
          ...(() => {
            const imp = assessImpact(uq.label, 'Unchanged', bq.rawText, bq.rawText)
            return { impactLevel: imp.level, impactAreas: imp.areas, impactExplanation: imp.explanation }
          })(),
          suggestedQuestion: null,
          decision: 'Pending review',
          reviewNote: '',
        })
      } else {
        items.push({
          id: nextId(),
          requirementName: uq.label,
          category: 'Constraints & Commercials',
          originalValue: 'Not verified in baseline',
          updatedValue: 'Keep original unchanged',
          classification: 'Requires Clarification',
          originalQuote: null,
          updatedQuote: uq.quote,
          explanation: `Client asked to keep ${uq.label.toLowerCase()} unchanged, but no verified baseline value was found.`,
          evidenceLimitations: 'No matching baseline quotation found for this constraint.',
          clarificationNeeded: `Confirm the agreed ${uq.label.toLowerCase()} in writing before proceeding.`,
          ...(() => {
            const imp = assessImpact(uq.label, 'Requires Clarification')
            return { impactLevel: imp.level, impactAreas: imp.areas, impactExplanation: imp.explanation }
          })(),
          suggestedQuestion: `Could you confirm the exact ${uq.label.toLowerCase()} we are keeping unchanged?`,
          decision: 'Pending review',
          reviewNote: '',
        })
      }
      continue
    }

    if (uq.isRelativeAdd) {
      if (bq) {
        const newTotal = bq.value + uq.value
        const newRaw = `${newTotal} ${uq.unit}`
        const imp = assessImpact(uq.label, 'Modified', bq.rawText, newRaw)
        items.push({
          id: nextId(),
          requirementName: uq.label,
          category: 'Quantitative Scope',
          originalValue: bq.rawText,
          updatedValue: newRaw,
          classification: 'Modified',
          originalQuote: bq.quote,
          updatedQuote: uq.quote,
          explanation: `Relative addition of ${uq.value} ${uq.unit} applied to verified baseline (${bq.rawText} → ${newRaw}).`,
          evidenceLimitations: null,
          clarificationNeeded: null,
          impactLevel: imp.level,
          impactAreas: imp.areas,
          impactExplanation: imp.explanation,
          suggestedQuestion: `Adding ${uq.value} ${uq.unit} brings the total to ${newRaw}. Should we adjust the timeline or budget accordingly?`,
          decision: 'Pending review',
          reviewNote: '',
        })
      } else {
        const imp = assessImpact(uq.label, 'Requires Clarification')
        items.push({
          id: nextId(),
          requirementName: uq.label,
          category: 'Quantitative Scope',
          originalValue: 'Not verified in baseline',
          updatedValue: uq.rawText,
          classification: 'Requires Clarification',
          originalQuote: null,
          updatedQuote: uq.quote,
          explanation: `Client requested "${uq.rawText}", but no verified baseline ${uq.label.toLowerCase()} exists to compute the new total.`,
          evidenceLimitations: 'Baseline does not contain a verified starting quantity.',
          clarificationNeeded: `Confirm the starting ${uq.label.toLowerCase()} and the new total.`,
          impactLevel: imp.level,
          impactAreas: imp.areas,
          impactExplanation: imp.explanation,
          suggestedQuestion: `You mentioned adding ${uq.value} ${uq.unit}. What total ${uq.label.toLowerCase()} should we target?`,
          decision: 'Pending review',
          reviewNote: '',
        })
      }
      continue
    }

    if (uq.claimedPrevious !== undefined && !bq) {
      const imp = assessImpact(uq.label, 'Requires Clarification', 'Unverified', uq.rawText)
      items.push({
        id: nextId(),
        requirementName: uq.label,
        category: 'Quantitative Scope',
        originalValue: 'Not verified in baseline',
        updatedValue: uq.rawText,
        classification: 'Requires Clarification',
        originalQuote: null,
        updatedQuote: uq.quote,
        explanation: `Client requested ${uq.rawText} (claiming ${uq.claimedPrevious} ${uq.unit} previously), but the claimed previous value could not be independently verified from the baseline.`,
        evidenceLimitations: `Claimed baseline value (${uq.claimedPrevious} ${uq.unit}) is not present in verified baseline scope.`,
        clarificationNeeded: `Verify whether ${uq.claimedPrevious} ${uq.unit} was previously agreed and confirm impact of moving to ${uq.rawText}.`,
        impactLevel: imp.level,
        impactAreas: imp.areas,
        impactExplanation: imp.explanation,
        suggestedQuestion: `Our baseline record doesn't specify ${uq.claimedPrevious} ${uq.unit}. Can we confirm the starting scope and how ${uq.rawText} affects timeline and cost?`,
        decision: 'Pending review',
        reviewNote: '',
      })
      continue
    }

    if (bq) {
      if (bq.value === uq.value) {
        const imp = assessImpact(uq.label, 'Unchanged', bq.rawText, uq.rawText)
        items.push({
          id: nextId(),
          requirementName: uq.label,
          category: 'Quantitative Scope',
          originalValue: bq.rawText,
          updatedValue: uq.rawText,
          classification: 'Unchanged',
          originalQuote: bq.quote,
          updatedQuote: uq.quote,
          explanation: `${uq.label} matches the verified baseline (${bq.rawText}).`,
          evidenceLimitations: null,
          clarificationNeeded: null,
          impactLevel: imp.level,
          impactAreas: imp.areas,
          impactExplanation: imp.explanation,
          suggestedQuestion: null,
          decision: 'Pending review',
          reviewNote: '',
        })
      } else {
        const imp = assessImpact(uq.label, 'Modified', bq.rawText, uq.rawText)
        items.push({
          id: nextId(),
          requirementName: uq.label,
          category: 'Quantitative Scope',
          originalValue: bq.rawText,
          updatedValue: uq.rawText,
          classification: 'Modified',
          originalQuote: bq.quote,
          updatedQuote: uq.quote,
          explanation: `${uq.label} changed from verified baseline ${bq.rawText} to ${uq.rawText}.`,
          evidenceLimitations: null,
          clarificationNeeded: null,
          impactLevel: imp.level,
          impactAreas: imp.areas,
          impactExplanation: imp.explanation,
          suggestedQuestion: `The ${uq.label.toLowerCase()} changed from ${bq.rawText} to ${uq.rawText}. Can we review how this affects the budget and delivery schedule?`,
          decision: 'Pending review',
          reviewNote: '',
        })
      }
    } else {
      const imp = assessImpact(uq.label, 'Added', '—', uq.rawText)
      items.push({
        id: nextId(),
        requirementName: uq.label,
        category: 'Quantitative Scope',
        originalValue: '—',
        updatedValue: uq.rawText,
        classification: 'Added',
        originalQuote: null,
        updatedQuote: uq.quote,
        explanation: `New quantitative requirement (${uq.rawText}) added in the client update.`,
        evidenceLimitations: null,
        clarificationNeeded: null,
        impactLevel: imp.level,
        impactAreas: imp.areas,
        impactExplanation: imp.explanation,
        suggestedQuestion: `Can we confirm the newly requested ${uq.label.toLowerCase()} (${uq.rawText}) and its impact on scope?`,
        decision: 'Pending review',
        reviewNote: '',
      })
    }
  }

  // 2. Non-quantitative baseline requirements (only Confirmed or Unclear — never Suggested)
  const baseFeatures = baseline.items.filter(
    (i) => (i.status === 'Confirmed' || i.status === 'Unclear') && !isQuantitativeItem(i),
  )
  const updFeatures = updatedAnalysis.items.filter(
    (i) => (i.status === 'Confirmed' || i.status === 'Unclear') && !isQuantitativeItem(i),
  )

  const matchedUpdIds = new Set<string>()

  for (const bf of baseFeatures) {
    // Check explicit removal first
    const removal = explicitRemovals.find((r) => tokenOverlapScore(bf.text, r.target) >= 0.4 || normalizeLabel(bf.text).includes(normalizeLabel(r.target)))
    if (removal) {
      const imp = assessImpact(bf.text, 'Explicitly Removed', bf.text, 'Removed')
      items.push({
        id: nextId(),
        requirementName: bf.text,
        category: bf.category,
        originalValue: bf.text,
        updatedValue: 'Removed by client',
        classification: 'Explicitly Removed',
        originalQuote: bf.source_quote || null,
        updatedQuote: removal.quote,
        explanation: `Client explicitly requested to remove "${removal.target}".`,
        evidenceLimitations: null,
        clarificationNeeded: null,
        impactLevel: imp.level,
        impactAreas: imp.areas,
        impactExplanation: imp.explanation,
        suggestedQuestion: `You asked to remove "${bf.text}". Has work on this already started, or should we descope it completely?`,
        decision: 'Pending review',
        reviewNote: '',
      })
      continue
    }

    // Find best 1-to-1 match in updated features
    const candidates = updFeatures
      .filter((u) => !matchedUpdIds.has(u.id))
      .map((u) => ({ item: u, score: tokenOverlapScore(bf.text, u.text) }))
      .filter((c) => c.score >= 0.45)
      .sort((a, b) => b.score - a.score)

    if (candidates.length > 0) {
      const best = candidates[0]
      matchedUpdIds.add(best.item.id)
      const isExact = normalizeLabel(bf.text) === normalizeLabel(best.item.text)
      const classification: ScopeChangeClassification = isExact ? 'Unchanged' : 'Modified'
      const imp = assessImpact(bf.text, classification, bf.text, best.item.text)
      items.push({
        id: nextId(),
        requirementName: bf.text,
        category: bf.category,
        originalValue: bf.text,
        updatedValue: best.item.text,
        classification,
        originalQuote: bf.source_quote || null,
        updatedQuote: best.item.source_quote || null,
        explanation: isExact
          ? 'Requirement is reaffirmed in the updated request without changes.'
          : 'Requirement appears in the updated request with modified details.',
        evidenceLimitations: null,
        clarificationNeeded: null,
        impactLevel: imp.level,
        impactAreas: imp.areas,
        impactExplanation: imp.explanation,
        suggestedQuestion: isExact ? null : `Can you confirm the updated details for "${bf.text}"?`,
        decision: 'Pending review',
        reviewNote: '',
      })
    } else {
      // Omission in BOTH incremental and replacement modes -> Not Mentioned in Update
      const imp = assessImpact(bf.text, 'Not Mentioned in Update', bf.text, '—')
      items.push({
        id: nextId(),
        requirementName: bf.text,
        category: bf.category,
        originalValue: bf.text,
        updatedValue: '—',
        classification: 'Not Mentioned in Update',
        originalQuote: bf.source_quote || null,
        updatedQuote: null,
        explanation:
          mode === 'replacement'
            ? 'Not mentioned in the replacement brief. Omission alone is not treated as removal.'
            : 'Not mentioned in this incremental update.',
        evidenceLimitations: 'No corresponding updated quotation exists.',
        clarificationNeeded: mode === 'replacement' ? `Confirm whether "${bf.text}" should remain in scope.` : null,
        impactLevel: imp.level,
        impactAreas: imp.areas,
        impactExplanation: imp.explanation,
        suggestedQuestion: mode === 'replacement' ? `Should "${bf.text}" remain part of the project scope?` : null,
        decision: 'Pending review',
        reviewNote: '',
      })
    }
  }

  // 3. Remaining unmatched updated features -> Added (or Requires Clarification if Unclear)
  for (const uf of updFeatures) {
    if (matchedUpdIds.has(uf.id)) continue
    // Skip if it was actually a removal phrase
    if (explicitRemovals.some((r) => normalizeLabel(uf.text).includes(normalizeLabel(r.target)))) continue

    const classification: ScopeChangeClassification = uf.status === 'Unclear' ? 'Requires Clarification' : 'Added'
    const imp = assessImpact(uf.text, classification, '—', uf.text)
    items.push({
      id: nextId(),
      requirementName: uf.text,
      category: uf.category,
      originalValue: '—',
      updatedValue: uf.text,
      classification,
      originalQuote: null,
      updatedQuote: uf.source_quote || null,
      explanation:
        classification === 'Added'
          ? 'New requirement identified in the client update with supporting source quotation.'
          : 'Mentioned in the client update with ambiguous or incomplete wording.',
      evidenceLimitations: uf.status === 'Unclear' ? 'Client wording is too vague to confirm exact scope.' : null,
      clarificationNeeded: uf.status === 'Unclear' ? `Clarify exact expectations for "${uf.text}".` : null,
      impactLevel: imp.level,
      impactAreas: imp.areas,
      impactExplanation: imp.explanation,
      suggestedQuestion: `Can we confirm the acceptance criteria and commercial impact for "${uf.text}"?`,
      decision: 'Pending review',
      reviewNote: '',
    })
  }

  // 3b. Generalized explicit "Add / Include <feature>" clauses not already captured
  for (const sentence of splitSentences(trimmedUpdate)) {
    const addMatch = /^(?:also\s+)?(?:add|include|we\s+need|please\s+add)\s+(.+)$/i.exec(sentence)
    if (!addMatch) continue
    if (/\b\d+\s+(?:more\s+)?(?:pages?|screens?|revisions?|rounds?)\b/i.test(sentence)) continue
    const clauses = addMatch[1]
      .replace(/[.!?]+$/, '')
      .split(/\s*(?:,|;|\band\b)\s*/i)
      .map((c) => c.replace(/^(?:a|an|the)\s+/i, '').trim())
      .filter((c) => c.length >= 4)

    for (const clause of clauses) {
      const normCl = normalizeLabel(clause)
      const alreadyCaptured = items.some((it) => {
        const normIt = normalizeLabel(it.requirementName)
        if (!normIt || !normCl) return false
        return (
          tokenOverlapScore(it.requirementName, clause) >= 0.4 ||
          normIt.includes(normCl) ||
          normCl.includes(normIt)
        )
      })
      if (alreadyCaptured) continue
      const imp = assessImpact(clause, 'Added', '—', clause)
      items.push({
        id: nextId(),
        requirementName: clause.charAt(0).toUpperCase() + clause.slice(1),
        category: 'Functional Scope',
        originalValue: '—',
        updatedValue: clause,
        classification: 'Added',
        originalQuote: null,
        updatedQuote: sentence,
        explanation: 'New requirement explicitly requested in the client update.',
        evidenceLimitations: null,
        clarificationNeeded: null,
        impactLevel: imp.level,
        impactAreas: imp.areas,
        impactExplanation: imp.explanation,
        suggestedQuestion: `Can we confirm the acceptance criteria and commercial impact for "${clause}"?`,
        decision: 'Pending review',
        reviewNote: '',
      })
    }
  }

  // 4. Build overall qualitative summary
  const counts: Record<ScopeChangeClassification, number> = {
    Added: 0,
    Modified: 0,
    'Explicitly Removed': 0,
    Unchanged: 0,
    'Not Mentioned in Update': 0,
    'Requires Clarification': 0,
  }
  for (const item of items) counts[item.classification] += 1

  const addedOrModified = items.filter((i) => i.classification === 'Added' || i.classification === 'Modified')
  const budgetUnchanged = items.some((i) => i.requirementName === 'Project budget' && i.classification === 'Unchanged')
  const deadlineUnchanged = items.some((i) => i.requirementName === 'Delivery deadline' && i.classification === 'Unchanged')
  const commercialOrScheduleConflict = addedOrModified.length > 0 && (budgetUnchanged || deadlineUnchanged)

  const summary: ScopeImpactSummary = {
    totalCompared: items.length,
    counts,
    significantChanges: addedOrModified.map((i) => `${i.requirementName} (${i.classification})`),
    deliveryRisks: commercialOrScheduleConflict
      ? ['Scope expanded while original deadline or budget was requested to remain unchanged.']
      : addedOrModified.length > 0
        ? ['New or modified deliverables may require milestone re-estimation.']
        : [],
    budgetImplications: commercialOrScheduleConflict
      ? ['Additional features or volume without budget adjustment will compress project margin.']
      : [],
    unresolvedQuestions: items.filter((i) => i.clarificationNeeded).map((i) => i.clarificationNeeded as string),
    recommendedNextSteps: [
      ...(counts['Requires Clarification'] > 0 ? ['Resolve unverified or ambiguous items before accepting scope.'] : []),
      ...(commercialOrScheduleConflict ? ['Negotiate budget/timeline adjustment or phase new items into a later milestone.'] : []),
      ...(addedOrModified.length > 0 ? ['Record freelancer review decisions and send a written scope addendum to the client.'] : []),
    ],
    commercialOrScheduleConflict,
    conflictExplanation: commercialOrScheduleConflict
      ? 'Client added or expanded scope while keeping the original budget and/or deadline unchanged.'
      : null,
  }

  return {
    mode,
    analyzedRequest: trimmedUpdate,
    baselineVersion,
    comparedAt: new Date().toISOString(),
    items,
    summary,
  }
}

export function formatScopeChangeReport(
  result: ScopeComparisonResult,
  projectName: string,
  includeInternalNotes = false,
): string {
  const lines: string[] = [
    `# Scope Change Impact Report — ${projectName}`,
    `Baseline Version: ${result.baselineVersion}`,
    `Comparison Mode: ${result.mode === 'incremental' ? 'Incremental Update' : 'Replacement Brief'}`,
    `Compared At: ${new Date(result.comparedAt).toLocaleString()}`,
    '',
    '## Analyzed Client Request',
    result.analyzedRequest,
    '',
    '## Executive Summary',
    `- Total compared: ${result.summary.totalCompared}`,
    `- Added: ${result.summary.counts.Added}`,
    `- Modified: ${result.summary.counts.Modified}`,
    `- Explicitly Removed: ${result.summary.counts['Explicitly Removed']}`,
    `- Unchanged: ${result.summary.counts.Unchanged}`,
    `- Not Mentioned in Update: ${result.summary.counts['Not Mentioned in Update']}`,
    `- Requires Clarification: ${result.summary.counts['Requires Clarification']}`,
  ]

  if (result.summary.commercialOrScheduleConflict && result.summary.conflictExplanation) {
    lines.push('', `**Commercial / Schedule Conflict:** ${result.summary.conflictExplanation}`)
  }

  lines.push('', '## Detailed Changes')
  for (const item of result.items) {
    lines.push(
      `### ${item.requirementName} [${item.classification}]`,
      `- Original: ${item.originalValue}`,
      `- Updated: ${item.updatedValue}`,
      `- Impact: ${item.impactLevel} — ${item.impactExplanation}`,
      `- Decision: ${item.decision}`,
    )
    if (item.originalQuote) lines.push(`- Original Evidence: "${item.originalQuote}"`)
    if (item.updatedQuote) lines.push(`- Updated Evidence: "${item.updatedQuote}"`)
    if (item.suggestedQuestion) lines.push(`- Suggested Question: ${item.suggestedQuestion}`)
    if (includeInternalNotes && item.reviewNote.trim()) lines.push(`- Internal Note: ${item.reviewNote.trim()}`)
    lines.push('')
  }

  return lines.join('\n')
}
