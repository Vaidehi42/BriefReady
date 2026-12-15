import packs from './engine/industry-packs.json'
import type { AnalyzeResponse, IndustryId } from './api'

interface PackConditional {
  id: string
  label?: string
  category?: string
  reason?: string
  question?: string
}

interface PackBestPractice {
  id: string
  text: string
  reason?: string
  when?: string[]
}

interface PackRisk {
  id: string
  text: string
  reason?: string
}

export interface IndustryPack {
  id: string
  name: string
  deliverable_label?: string
  essential_information?: string[]
  conditional_requirements?: PackConditional[]
  deliverables?: string[]
  best_practices?: PackBestPractice[]
  risks?: PackRisk[]
  dependencies?: string[]
  detection?: { strong?: string[]; deliverables?: string[]; objectives?: string[]; terminology?: string[] }
}

export interface IndustryIntelligence {
  detectedId: IndustryId
  detectedName: string
  detectionMethod: 'automatic' | 'manual'
  rationale: string[]
  secondary: Array<{ id: string; name: string }>
  related: Array<{ id: string; name: string }>
  pack: IndustryPack | null
  coverage: {
    essential: Array<{ label: string; satisfied: boolean; detail: string }>
    coveredCount: number
    total: number
    pct: number
  }
  missingDecisions: Array<{ id: string; text: string; status: string; reason: string | null }>
  questions: Array<{ id: string; question: string; priority: string; linkedItemId: string | null }>
  deliverables: string[]
  bestPractices: Array<{ id: string; text: string; reason: string }>
  risks: Array<{ id: string; text: string; reason: string }>
  dependencies: string[]
}

const ALL_PACKS = (packs.industries ?? []) as unknown as IndustryPack[]

function packById(id: string): IndustryPack | null {
  return ALL_PACKS.find((p) => p.id === id) ?? null
}

function matchesAny(patterns: string[] | undefined, text: string): string[] {
  const out: string[] = []
  for (const pattern of patterns ?? []) {
    try {
      const re = new RegExp(pattern, 'i')
      const match = re.exec(text)
      if (match) out.push(match[0].trim())
    } catch {
      // ignore malformed pattern
    }
  }
  return out
}

export function getIndustryPacks(): IndustryPack[] {
  return ALL_PACKS
}

export function buildIndustryIntelligence(
  analysis: AnalyzeResponse,
  industryOptions: Array<{ id: IndustryId; name: string }> = [],
): IndustryIntelligence {
  const primaryId = analysis.primary_industry ?? 'general'
  const pack = packById(primaryId)
  const secondaryIds = analysis.secondary_industries ?? []
  const secondary = secondaryIds.map((id) => ({
    id,
    name: analysis.secondary_industry_names?.[secondaryIds.indexOf(id)] ?? packById(id)?.name ?? id,
  }))
  const relatedIds = ALL_PACKS.filter((p) => p.id !== primaryId && p.id !== 'general')
    .filter((p) => p.id !== 'general' && !secondaryIds.includes(p.id as IndustryId))
    .filter((p) => {
      const nameWords = p.name.toLowerCase().split(/\s+/)
      return nameWords.some((w) => w.length > 4 && analysis.original_text.toLowerCase().includes(w))
    })
    .slice(0, 3)

  const text = analysis.original_text ?? ''
  const rationale: string[] = []
  if (analysis.detection_method === 'manual') {
    rationale.push(`Selected manually as ${analysis.primary_industry_name ?? pack?.name ?? 'General project'}.`)
  } else if (pack && pack.id !== 'general') {
    const strong = matchesAny(pack.detection?.strong, text)
    const deliverables = matchesAny(pack.detection?.deliverables, text)
    const terminology = matchesAny(pack.detection?.terminology, text)
    if (strong.length) rationale.push(`Strong signals in the request: ${Array.from(new Set(strong)).slice(0, 3).join(', ')}.`)
    if (deliverables.length) rationale.push(`Deliverable terms found: ${Array.from(new Set(deliverables)).slice(0, 3).join(', ')}.`)
    if (terminology.length) rationale.push(`Terminology found: ${Array.from(new Set(terminology)).slice(0, 3).join(', ')}.`)
  }
  if (rationale.length === 0) {
    rationale.push('No specialist industry signals were found. General project checks apply.')
  }
  const industryItems = analysis.items.filter((i) => i.industry_id === primaryId)
  if (industryItems.length > 0) {
    const satisfied = industryItems.filter((i) => i.status === 'Confirmed').length
    rationale.push(`${satisfied} of ${industryItems.length} ${pack?.name ?? 'industry'} checks are confirmed by client evidence.`)
  }

  const essentialLabels = pack?.essential_information ?? []
  const essential = essentialLabels.map((label) => {
    const related = analysis.items.filter((item) => {
      const hay = `${item.text} ${item.category} ${item.reason ?? ''}`.toLowerCase()
      const words = label.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3)
      return words.some((word) => hay.includes(word))
    })
    const confirmed = related.find((item) => item.status === 'Confirmed' && item.source_quote)
    if (confirmed) return { label, satisfied: true, detail: confirmed.text }
    const open = related.find((item) => item.status !== 'Suggested')
    return {
      label,
      satisfied: false,
      detail: open ? open.text : 'Not confirmed in the current analysis.',
    }
  })
  const coveredCount = essential.filter((e) => e.satisfied).length

  const missingDecisions = analysis.items
    .filter((i) => (i.status === 'Missing' || i.status === 'Unclear') && (i.industry_id === primaryId || pack?.id === 'general'))
    .slice(0, 12)
    .map((i) => ({ id: i.id, text: i.text, status: i.status, reason: i.reason }))

  const questions = analysis.questions
    .filter((q) => q.qkey?.startsWith('industry:') || /industry/i.test(q.question))
    .slice(0, 10)
    .map((q) => ({ id: q.id, question: q.question, priority: q.priority_label, linkedItemId: q.linked_item_id }))

  const deliverables = Array.from(new Set([...(pack?.deliverables ?? []), ...(pack?.deliverable_label ? [pack.deliverable_label] : [])]))

  const bestPractices = (pack?.best_practices ?? []).map((bp) => ({
    id: bp.id,
    text: bp.text,
    reason: bp.reason ?? 'Planning suggestion. Not a confirmed client requirement.',
  }))
  const risks = (pack?.risks ?? []).map((risk) => ({
    id: risk.id,
    text: risk.text,
    reason: risk.reason ?? 'Potential risk. Confirm with the client.',
  }))

  return {
    detectedId: primaryId,
    detectedName: analysis.primary_industry_name ?? pack?.name ?? industryOptions.find((o) => o.id === primaryId)?.name ?? 'General project',
    detectionMethod: analysis.detection_method === 'manual' ? 'manual' : 'automatic',
    rationale,
    secondary,
    related: relatedIds.map((p) => ({ id: p.id, name: p.name })),
    pack,
    coverage: {
      essential,
      coveredCount,
      total: essentialLabels.length,
      pct: essentialLabels.length > 0 ? Math.round((coveredCount / essentialLabels.length) * 100) : 0,
    },
    missingDecisions,
    questions,
    deliverables,
    bestPractices,
    risks,
    dependencies: pack?.dependencies ?? [],
  }
}
