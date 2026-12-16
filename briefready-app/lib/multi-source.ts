import type { AnalyzeResponse, Brief, BriefField, BriefSection, ClarificationQuestion, Contradiction, RequirementItem } from './api'
import { shortSourceTitle, type SourceRef, type SourceType } from './source-types'

export interface AnalysisSource {
  id: string
  name: string
  type: SourceType
  text: string
}

export interface SourcePart {
  sourceId: string
  sourceName: string
  sourceType: SourceType
  sourceText: string
  result: AnalyzeResponse
}

interface SourceSpan {
  id: string
  name: string
  type: SourceType
  start: number
  end: number
  text: string
}

const CHUNK_LIMIT = 3800

export function chunkSourceText(text: string, limit = CHUNK_LIMIT): string[] {
  const clean = text.replace(/\r\n?/g, '\n').trim()
  if (!clean) return []
  if (clean.length <= limit) return [clean]
  const chunks: string[] = []
  let current = ''
  for (const rawLine of clean.split('\n')) {
    let line = rawLine
    while (line.length > limit) {
      if (current) {
        chunks.push(current.trim())
        current = ''
      }
      chunks.push(line.slice(0, limit).trim())
      line = line.slice(limit)
    }
    if ((current + '\n' + line).trim().length > limit) {
      if (current.trim()) chunks.push(current.trim())
      current = line
    } else {
      current = current ? `${current}\n${line}` : line
    }
  }
  if (current.trim()) chunks.push(current.trim())
  return chunks.filter(Boolean)
}

export function buildCombinedText(sources: AnalysisSource[]): { text: string; spans: SourceSpan[] } {
  const spans: SourceSpan[] = []
  let text = ''
  for (const source of sources) {
    const header = `[Source: ${source.name}]\n`
    const start = text.length + header.length
    const body = source.text.replace(/\r\n?/g, '\n').trim()
    text += `${header}${body}\n\n`
    spans.push({ id: source.id, name: source.name, type: source.type, start, end: start + body.length, text: body })
  }
  return { text: text.trim(), spans }
}

function locateQuote(sourceText: string, quote: string | null): { start: number; end: number; text: string } | null {
  if (!quote) return null
  const idx = sourceText.indexOf(quote)
  if (idx >= 0) return { start: idx, end: idx + quote.length, text: quote }
  const trimmed = quote.trim()
  if (!trimmed) return null
  const flexible = trimmed
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+')
    .replace(/["“”]/g, '["“”]')
    .replace(/['‘’]/g, "['‘’]")
  const match = new RegExp(flexible, 'i').exec(sourceText)
  if (!match) return null
  return { start: match.index, end: match.index + match[0].length, text: match[0] }
}

function combinedOffsets(spans: SourceSpan[], sourceId: string, quote: string | null): { start: number | null; end: number | null } {
  const span = spans.find((s) => s.id === sourceId)
  if (!span || !quote) return { start: null, end: null }
  const located = locateQuote(span.text, quote)
  if (!located) return { start: null, end: null }
  return { start: span.start + located.start, end: span.start + located.end }
}

export function locatorForQuote(sourceText: string, quote: string | null): string | null {
  const located = locateQuote(sourceText, quote)
  if (!located) return null
  const before = sourceText.slice(0, located.start)
  const pageMatches = [...before.matchAll(/\[Page\s+(\d+)\]/gi)]
  if (pageMatches.length > 0) return `Page ${pageMatches[pageMatches.length - 1][1]}`
  const paraMatches = [...before.matchAll(/\[Paragraph\s+(\d+)\]/gi)]
  if (paraMatches.length > 0) return `Paragraph ${paraMatches[paraMatches.length - 1][1]}`
  return null
}

function normText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9₹$€£\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

function tokenSet(value: string): Set<string> {
  return new Set(normText(value).split(' ').filter((w) => w.length > 2))
}

function similarity(a: string, b: string): number {
  const ta = tokenSet(a)
  const tb = tokenSet(b)
  if (ta.size === 0 || tb.size === 0) return 0
  let hits = 0
  for (const t of ta) if (tb.has(t)) hits += 1
  return hits / Math.max(ta.size, tb.size)
}

const TOPIC_RULES: Array<{ key: string; pattern: RegExp }> = [
  { key: 'budget', pattern: /\b(budget|price|pricing|cost|fee|₹|\$|€|£|inr|usd)\b/i },
  { key: 'deadline', pattern: /\b(deadline|timeline|delivery date|launch date|due date|go[- ]live)\b/i },
  { key: 'payment', pattern: /\b(payment|payments|checkout|gateway|stripe|razorpay|paypal|cash on delivery|cod|online[- ]only)\b/i },
  { key: 'pages', pattern: /\b(page|pages|page count|sitemap)\b/i },
  { key: 'content', pattern: /\b(content|copy|text|images|photos|logo|assets)\b/i },
  { key: 'hosting', pattern: /\b(hosting|domain|server|deployment)\b/i },
  { key: 'platform', pattern: /\b(wordpress|shopify|webflow|wix|squarespace|react|next\.js|flutter|react native)\b/i },
  { key: 'shipping', pattern: /\b(shipping|delivery|fulfilment|fulfillment|pickup)\b/i },
  { key: 'inventory', pattern: /\b(inventory|stock|products?)\b/i },
  { key: 'audience', pattern: /\b(audience|users?|customers?|visitors?)\b/i },
  { key: 'design', pattern: /\b(design|brand|colours?|colors?|fonts?|style|logo)\b/i },
  { key: 'revisions', pattern: /\b(revisions?|revision rounds?|rounds?)\b/i },
  { key: 'features', pattern: /\b(features?|functionality|login|authentication|booking|dashboard|admin)\b/i },
]

function topicKey(category: string, text: string): string | null {
  const hay = `${category} ${text}`
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(hay)) return rule.key
  }
  return null
}

const STATUS_RANK: Record<string, number> = { Confirmed: 3, Unclear: 2, Suggested: 1, Missing: 0 }

function strongerStatus(a: RequirementItem['status'], b: RequirementItem['status']): RequirementItem['status'] {
  return (STATUS_RANK[b] ?? 0) > (STATUS_RANK[a] ?? 0) ? b : a
}

type ItemMeta = RequirementItem & { key?: string | null; field?: string | null; value?: string | null; qkey?: string | null }
const metaOf = (item: RequirementItem): ItemMeta => item as ItemMeta

/** Only an equivalent confirmed decision resolves a missing one; shared keywords are not enough. */
function resolvesMissing(missing: RequirementItem, confirmed: RequirementItem): boolean {
  const m = metaOf(missing)
  const c = metaOf(confirmed)
  const key = m.key || ''
  const family = missingFamily(missing)
  if (c.status !== 'Confirmed') return false
  if (family === 'payments') return /\b(?:stripe|paypal|razorpay)\b/i.test(`${c.text} ${c.value ?? ''}`)
  if (family === 'cms') return c.key === 'feature:Admin panel / CMS' || c.key === 'feature:Product management (admin)'
  if (family === 'content') return c.field === 'content' || c.key === 'content' || /provided by the (?:client|builder)/i.test(c.text)
  if (family === 'hosting') return c.field === 'hosting' || c.key === 'hosting'
  if (family === 'technology') return c.field === 'technology' || c.key === 'technology'
  if (family === 'deadline') return c.field === 'deadline' || c.category === 'Deadline'
  if (family === 'budget') return c.field === 'budget' || c.key === 'budget'
  if (family === 'pages') return c.field === 'pages' || c.key === 'pages'
  if (family === 'audience') return c.field === 'audience' || c.key === 'audience'
  if (family === 'success') return c.field === 'success' || c.key === 'success'
  if (family === 'design') return c.field === 'design' || c.key === 'design'
  if (family === 'deliverable') return c.field === 'deliverables' || c.key === 'deliverable'
  if (key.startsWith('industry:')) return c.key === key && Boolean(c.source_quote)
  return false
}

function missingFamily(item: RequirementItem): string {
  const m = metaOf(item)
  const hay = `${m.key ?? ''} ${item.text}`.toLowerCase()
  if (/payment.*(?:provider|currenc)|provider.*payment/.test(hay)) return 'payments'
  if (/content.*(?:owner|who provides|provides text)|who provides text/.test(hay)) return 'content'
  if (/hosting|domain/.test(hay)) return 'hosting'
  if (/platform|tech(?:nology| stack)/.test(hay)) return 'technology'
  if (/audience|target users/.test(hay)) return 'audience'
  if (/definition of done|success criteria/.test(hay)) return 'success'
  if (/design direction|examples, colours/.test(hay)) return 'design'
  if (/catalogue|number of products|product data/.test(hay)) return 'products'
  if (/user accounts|roles|sign up/.test(hay)) return 'roles'
  if (/what should be built|deliverable/.test(hay)) return 'deliverable'
  if (/shipping|fulfil/.test(hay)) return 'shipping'
  if (/revisions|change rounds/.test(hay)) return 'revisions'
  if (/support|maintenance/.test(hay)) return 'support'
  if (item.category === 'Deadline' || /deadline/.test(hay)) return 'deadline'
  if (/budget|amount|price/.test(hay) || item.category === 'Budget') return 'budget'
  return m.key || hay
}

function questionFamily(q: Pick<ClarificationQuestion, 'qkey' | 'question'>): string {
  const qk = (q.qkey || '').toLowerCase()
  if (qk.startsWith('conflict:')) return qk
  if (/payment provider|payment.*currenc/i.test(q.question)) return 'payments'
  if (/who will (?:provide|write).*(?:copy|text|images|content|logo)|website content/i.test(q.question)) return 'content'
  if (/design|example sites|look as/i.test(q.question) && /(?:design)/i.test(`${qk} ${q.question}`)) return 'design'
  if (/hosting|domain name/i.test(q.question)) return 'hosting'
  if (/platform|tech stack/i.test(q.question)) return 'technology'
  if (/how many products|catalogue/i.test(q.question)) return 'products'
  if (/target users|who will use this/i.test(q.question)) return 'audience'
  if (/definition of done|finished|know the work/i.test(q.question)) return 'success'
  if (/sign up|account types|roles/i.test(q.question)) return 'roles'
  if (qk.startsWith('vague:')) return qk
  return qk || normText(q.question)
}

function unresolvedFamily(item: RequirementItem): string {
  if (item.category === 'Deadline') return 'deadline'
  if (item.category === 'Budget') return 'budget'
  return missingFamily(item)
}

const POSITIONAL_KEY = /^(?:date|rel|vague|explicit|cons|ref):/

function stableKey(item: RequirementItem): string | null {
  const key = metaOf(item).key || ''
  if (!key || POSITIONAL_KEY.test(key) || key.startsWith('industry:')) return null
  return key
}

function mergeCompatible(a: RequirementItem, b: RequirementItem): boolean {
  const qa = normText(a.source_quote || '')
  const qb = normText(b.source_quote || '')
  if (qa && qb && qa === qb) return true
  const missingA = a.status === 'Missing'
  const missingB = b.status === 'Missing'
  if (missingA !== missingB) {
    const missing = missingA ? a : b
    const other = missingA ? b : a
    return resolvesMissing(missing, other)
  }
  const ka = stableKey(a)
  const kb = stableKey(b)
  if (ka && kb && ka === kb) {
    const va = metaOf(a).value
    const vb = metaOf(b).value
    if (va && vb && normText(String(va)) !== normText(String(vb))) return false
    return true
  }
  if (a.category !== b.category) return false
  if (normText(a.text) === normText(b.text)) return true
  const va = String(metaOf(a).value ?? '').replace(/[^\d]/g, '')
  const vb = String(metaOf(b).value ?? '').replace(/[^\d]/g, '')
  if (va && vb && va !== vb) return false
  return similarity(a.text, b.text) >= 0.88
}

function decisionKeyOf(item: RequirementItem): string | null {
  const m = metaOf(item)
  if (m.field === 'deliverables' || m.key === 'deliverable') return 'deliverable'
  if (m.field === 'pages' || m.key === 'pages') return 'pages'
  if (m.field === 'deadline' || /^date:/.test(m.key || '')) return 'deadline'
  if (m.field === 'budget' || m.key === 'budget') return 'budget'
  if (m.field === 'content' || m.key === 'content') return 'content'
  if (m.field === 'hosting' || m.key === 'hosting') return 'hosting'
  if (m.field === 'technology' || m.key === 'technology') return 'technology'
  if (m.field === 'audience' || m.key === 'audience') return 'audience'
  if (m.field === 'success' || m.key === 'success') return 'success'
  if (m.field === 'design' || m.key === 'design') return 'design'
  if (m.key === 'feature:Admin panel / CMS' || m.key === 'feature:Product management (admin)') return 'cms'
  return m.key && !POSITIONAL_KEY.test(m.key) ? m.key : null
}

function uniqueRefs(refs: SourceRef[]): SourceRef[] {
  const seen = new Set<string>()
  const out: SourceRef[] = []
  for (const ref of refs) {
    const key = `${ref.source_id}|${ref.quote ?? ''}|${ref.locator ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(ref)
  }
  return out
}

const MONTHS: Record<string, number> = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 }

function factDate(sentence: string): string | null {
  const pad = (n: number) => String(n).padStart(2, '0')
  const dmy = /\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/i.exec(sentence)
  if (dmy) return `${dmy[3]}-${pad(MONTHS[dmy[2].toLowerCase()])}-${pad(Number(dmy[1]))}`
  const mdy = /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(sentence)
  if (mdy) return `${mdy[3]}-${pad(MONTHS[mdy[1].toLowerCase()])}-${pad(Number(mdy[2]))}`
  return null
}

function extractFacts(sources: AnalysisSource[]): Array<{ sourceId: string; sourceName: string; topic: string; value: string; quote: string }> {
  const facts: Array<{ sourceId: string; sourceName: string; topic: string; value: string; quote: string }> = []
  for (const source of sources) {
    const sourceName = shortSourceTitle(source.name, source.type, source.text)
    const lines = source.text.replace(/\r\n?/g, '\n').split('\n')
    const seenTopicValue = new Set<string>()
    for (const line of lines) {
      if (/^\s*(?:from|to|cc|bcc|date|sent|subject|reply-to):/i.test(line)) continue
      if (/^\s*source\s+\d+\s*[·:|-]/i.test(line)) continue
      const sentences = line.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean)
      for (const sentence of sentences) {
        const push = (topic: string, value: string, quote = sentence) => {
          if (seenTopicValue.has(`${topic}|${value}`)) return
          const located = locateQuote(source.text, quote)
          const verifiedQuote = located ? located.text : quote
          seenTopicValue.add(`${topic}|${value}`)
          facts.push({ sourceId: source.id, sourceName, topic, value, quote: verifiedQuote })
        }
        const money = /(?:₹|rs\.?|inr|\$|€|£)\s*([\d,]+(?:\.\d+)?)/i.exec(sentence)
        if (money && /\b(?:budget|price|cost|total|amount|fee)\b/i.test(sentence)) {
          const value = parseFloat(money[1].replace(/,/g, ''))
          if (!Number.isNaN(value)) push('Project budget', `amount:${value}`)
        }
        const pages = /\b(\d{1,3})\s+pages?\b/i.exec(sentence)
        if (pages) push('Page count', `pages:${Number(pages[1])}`)
        const codMention = /\bcash\s+on\s+delivery\b|\bcod\b/i.test(sentence)
        const codNegated = /\b(?:not\s+(?:allowed|accepted|supported|available)|no\s+(?:cod|cash\s+on\s+delivery)|(?:don'?t|do\s+not|won'?t|will\s+not)\s+(?:accept|allow|support|offer))\b/i.test(sentence)
        const onlineOnly = /\b(?:online\s+(?:prepaid\s+)?payments?\s+(?:are|is)\s+the\s+only\s+accepted\s+(?:payment\s+)?method|online\s+prepaid\s+payments?\s+only|online[- ]only\b|online\s+payments?\s+only|only\s+online\s+payments?\s+only|only\s+online\s+payments?|prepaid[- ]only|no\s+cod|no\s+cash\s+on\s+delivery|cash\s+on\s+delivery(?:\s*\(cod\))?\s+is\s+not\s+allowed)\b/i.test(sentence)
        if (codMention && !codNegated) push('Payment method', 'cod')
        if (onlineOnly) push('Payment method', 'online-only')
        const duration = /\b(?:deadline|timeline|delivery|within|in)\b[^.]*?\b(\d+)\s+(days?|weeks?|months?)\b/i.exec(sentence)
        if (duration) {
          const units = duration[2].toLowerCase().replace(/s$/, '')
          push('Delivery deadline', `duration:${duration[1]}:${units}`)
        }
        const date = factDate(sentence)
        if (date) {
          const isMeta = /\b(?:document|brief|dated|source\s*\d+|version|meeting|call|workshop|email\s+(?:was\s+)?(?:sent|dated)|sent\s+on|fictional\s+test\s+data)\b/i.test(sentence)
          const isDeadline = /\b(?:deadline|deliver(?:y|ed)?|launch|go[\s-]?live|due|by|complete(?:d)?|finish(?:ed)?|handover|milestone)\b/i.test(sentence)
          if (!isMeta && isDeadline) push('Delivery deadline', `date:${date}`)
        }
        const platform = /\b(wordpress|shopify|webflow|wix|squarespace)\b/i.exec(sentence)
        if (platform) push('Platform', `platform:${platform[1].toLowerCase()}`)
      }
    }
  }
  return facts
}

function detectCrossSourceContradictions(
  sources: AnalysisSource[],
  spans: SourceSpan[],
  startIndex: number,
): Contradiction[] {
  const facts = extractFacts(sources)
  const out: Contradiction[] = []
  const topics = Array.from(new Set(facts.map((f) => f.topic)))
  for (const topic of topics) {
    const topicFacts = facts.filter((f) => f.topic === topic)
    for (let i = 0; i < topicFacts.length; i += 1) {
      for (let j = i + 1; j < topicFacts.length; j += 1) {
        const a = topicFacts[i]
        const b = topicFacts[j]
        if (a.sourceId === b.sourceId) continue
        if (a.value === b.value) continue
        if (out.some((c) => c.topic === topic && c.quote_a === a.quote && c.quote_b === b.quote)) continue
        const offsetsA = combinedOffsets(spans, a.sourceId, a.quote)
        const offsetsB = combinedOffsets(spans, b.sourceId, b.quote)
        const sourceA = sources.find((s) => s.id === a.sourceId)
        const sourceB = sources.find((s) => s.id === b.sourceId)
        const refA: SourceRef = {
          source_id: a.sourceId,
          source_name: shortSourceTitle(sourceA?.name ?? a.sourceName, sourceA?.type ?? 'text', sourceA?.text ?? ''),
          source_type: sourceA?.type ?? 'text',
          quote: a.quote,
          locator: locatorForQuote(sourceA?.text ?? '', a.quote),
          char_start: offsetsA.start,
          char_end: offsetsA.end,
        }
        const refB: SourceRef = {
          source_id: b.sourceId,
          source_name: shortSourceTitle(sourceB?.name ?? b.sourceName, sourceB?.type ?? 'text', sourceB?.text ?? ''),
          source_type: sourceB?.type ?? 'text',
          quote: b.quote,
          locator: locatorForQuote(sourceB?.text ?? '', b.quote),
          char_start: offsetsB.start,
          char_end: offsetsB.end,
        }
        out.push({
          id: `c${startIndex + out.length}`,
          topic,
          quote_a: a.quote,
          quote_b: b.quote,
          char_start_a: offsetsA.start,
          char_end_a: offsetsA.end,
          char_start_b: offsetsB.start,
          char_end_b: offsetsB.end,
          resolution: null,
          source_refs: [refA, refB],
          source_ref_a: refA,
          source_ref_b: refB,
        })
      }
    }
  }
  return out
}

function mergeBriefs(parts: SourcePart[], mergedItems: RequirementItem[], sources: AnalysisSource[]): Brief | null {
  const withBrief = parts.filter((p) => p.result.brief)
  if (withBrief.length === 0) return null
  const base = [...withBrief].sort((a, b) => {
    const ca = a.result.items.filter((i) => i.status === 'Confirmed').length
    const cb = b.result.items.filter((i) => i.status === 'Confirmed').length
    return cb - ca
  })[0]

  const quoteToMergedId = new Map<string, string>()
  for (const item of mergedItems) {
    if (item.source_quote) quoteToMergedId.set(item.source_quote, item.id)
    for (const ref of item.source_refs ?? []) {
      if (ref.quote) quoteToMergedId.set(ref.quote, item.id)
    }
  }
  const mergedById = new Map(mergedItems.map((item) => [item.id, item]))

  const sectionOrder: string[] = []
  const sections = new Map<string, { heading: string; fields: Map<string, BriefField> }>()

  for (const part of withBrief) {
    const brief = part.result.brief as Brief
    const oldItems = new Map(part.result.items.map((item) => [item.id, item]))
    for (const section of brief.sections) {
      if (!sections.has(section.id)) {
        sectionOrder.push(section.id)
        sections.set(section.id, { heading: section.heading, fields: new Map() })
      }
      const target = sections.get(section.id)!
      for (const field of section.fields) {
        const mappedIds = field.source_item_ids
          .map((id) => oldItems.get(id))
          .map((item) => (item?.source_quote ? quoteToMergedId.get(item.source_quote) : undefined))
          .filter((id): id is string => Boolean(id))
        const mappedItems = mappedIds.map((id) => mergedById.get(id)).filter((item): item is RequirementItem => Boolean(item))
        const hasConflict = mappedItems.some((item) => item.status === 'Unclear' && /Conflicting evidence/i.test(item.reason || ''))
        const incoming: BriefField = hasConflict
          ? { ...field, status: 'Unclear', value: 'Conflicting sources: to be confirmed' }
          : field
        const existing = target.fields.get(field.id)
        if (!existing) {
          target.fields.set(field.id, {
            ...incoming,
            source_item_ids: Array.from(new Set(mappedIds)),
          })
          continue
        }
        const existingRank = STATUS_RANK[existing.status] ?? 0
        const nextRank = STATUS_RANK[incoming.status] ?? 0
        const sourceItemIds = Array.from(new Set([...existing.source_item_ids, ...mappedIds]))
        if (nextRank > existingRank) {
          target.fields.set(field.id, { ...incoming, source_item_ids: sourceItemIds })
        } else if (existing.value === incoming.value || existing.status === 'Confirmed') {
          target.fields.set(field.id, { ...existing, source_item_ids: sourceItemIds })
        }
      }
    }
  }

  const mergedSections: BriefSection[] = sectionOrder.map((id) => {
    const section = sections.get(id)!
    return { id, heading: section.heading, fields: Array.from(section.fields.values()) }
  })

  const combinedText = buildCombinedText(sources).text
  const confirmedIndustry = base.result.primary_industry_name ?? 'General project'
  const summary =
    base.result.brief?.summary ||
    `Combined brief built from ${sources.length} sources (${confirmedIndustry}).`
  const brief: Brief = {
    title: base.result.brief?.title || 'Project brief',
    summary,
    sections: mergedSections,
    to_be_confirmed: mergedItems
      .filter((i) => i.status === 'Missing')
      .map((i) => i.text)
      .filter((value, index, array) => array.indexOf(value) === index),
    markdown: '',
  }
  brief.markdown = [
    `# ${brief.title}`,
    '',
    brief.summary,
    '',
    ...brief.sections.flatMap((section) => [
      `## ${section.heading}`,
      ...section.fields.map((field) => `- **${field.label}:** ${field.value} _(${field.status})_`),
      '',
    ]),
    brief.to_be_confirmed.length ? '## To be confirmed' : '',
    ...brief.to_be_confirmed.map((item) => `- ${item}`),
    '',
    `Sources: ${sources.map((s) => s.name).join(', ')}`,
    `Input characters: ${combinedText.length}`,
  ]
    .filter((line, index, array) => !(line === '' && array[index - 1] === ''))
    .join('\n')
    .trim()
  return brief
}

export function mergeSourceAnalyses(sources: AnalysisSource[], parts: SourcePart[]): AnalyzeResponse {
  const { text: combinedText, spans } = buildCombinedText(sources)

  interface WorkingItem {
    item: RequirementItem
    refs: SourceRef[]
    topics: string[]
  }

  const working: WorkingItem[] = []
  const validSourceIds = new Set(sources.map((s) => s.id))

  for (const part of parts) {
    const source = sources.find((s) => s.id === part.sourceId)
    const sourceType = source?.type ?? part.sourceType
    const sourceTitle = shortSourceTitle(part.sourceName, sourceType, part.sourceText)
    for (const raw of part.result.items) {
      let quote = raw.source_quote
      let rawItem: RequirementItem = raw
      let ref: SourceRef | null = null
      const located = quote ? locateQuote(part.sourceText, quote) : null
      if (quote) {
        if (!located || !validSourceIds.has(part.sourceId)) {
          if (raw.status === 'Confirmed') {
            rawItem = {
              ...raw,
              status: 'Unclear',
              source_quote: null,
              reason: 'The supporting quote could not be verified in the extracted source text, so this is not treated as confirmed.',
            }
          }
          quote = null
        } else {
          quote = located.text
          const offsets = combinedOffsets(spans, part.sourceId, quote)
          ref = {
            source_id: part.sourceId,
            source_name: sourceTitle,
            source_type: sourceType,
            quote,
            locator: locatorForQuote(part.sourceText, quote),
            char_start: offsets.start,
            char_end: offsets.end,
          }
        }
      }

      const topic = topicKey(rawItem.category, rawItem.text)
      const match = working.find((entry) => {
        if (quote && entry.refs.some((r) => r.quote === quote && r.source_id === part.sourceId)) return true
        return mergeCompatible(entry.item, rawItem)
      })

      if (match) {
        const prev = match.item
        const nextStatus = strongerStatus(prev.status, rawItem.status)
        const keepRaw = (STATUS_RANK[rawItem.status] ?? 0) > (STATUS_RANK[prev.status] ?? 0)
        let mergedItem: RequirementItem
        if (prev.status === 'Missing' && rawItem.status === 'Confirmed' && resolvesMissing(prev, rawItem)) {
          mergedItem = {
            ...rawItem,
            id: prev.id,
            status: 'Confirmed',
            source_quote: quote ?? rawItem.source_quote,
            source_refs: uniqueRefs([...(prev.source_refs ?? []), ...(ref ? [ref] : [])]),
          }
        } else if (keepRaw) {
          mergedItem = {
            ...rawItem,
            id: prev.id,
            status: nextStatus,
            source_quote: quote ?? rawItem.source_quote,
            source_refs: uniqueRefs([...(prev.source_refs ?? []), ...(ref ? [ref] : [])]),
          }
        } else {
          mergedItem = {
            ...prev,
            status: nextStatus,
            source_refs: uniqueRefs([...(prev.source_refs ?? []), ...(ref ? [ref] : [])]),
          }
        }
        match.item = mergedItem
        if (ref) match.refs = uniqueRefs([...match.refs, ref])
        if (topic && !match.topics.includes(topic)) match.topics.push(topic)
      } else {
        working.push({
          item: {
            ...rawItem,
            source_refs: ref ? [ref] : [],
          },
          refs: ref ? [ref] : [],
          topics: topic ? [topic] : [],
        })
      }
    }
  }

  // Drop a missing decision only when another source confirms the same decision, then merge true duplicates.
  const confirmedEntries = working.filter(
    (entry) => entry.item.status === 'Confirmed' && Boolean(entry.item.source_quote || entry.refs.length > 0),
  )
  const filteredWorking: WorkingItem[] = []
  for (const entry of working) {
    if (entry.item.status === 'Missing') {
      const resolved = confirmedEntries.some(
        (confirmed) => confirmed !== entry && resolvesMissing(entry.item, confirmed.item),
      )
      if (resolved) continue
      const family = missingFamily(entry.item)
      const alreadyDescribed = working.some(
        (other) => other !== entry && other.item.status === 'Unclear' && missingFamily(other.item) === family &&
          ['hosting', 'content', 'technology', 'audience', 'success'].includes(family),
      )
      if (alreadyDescribed) continue
    }
    const duplicate = filteredWorking.find(
      (existing) =>
        existing.item.status === entry.item.status &&
        (existing.item.category === entry.item.category || (existing.item.status === 'Missing' && entry.item.status === 'Missing' && missingFamily(existing.item) === missingFamily(entry.item))) &&
        (mergeCompatible(existing.item, entry.item) || (existing.item.status === 'Missing' && entry.item.status === 'Missing' && missingFamily(existing.item) === missingFamily(entry.item))),
    )
    if (duplicate) {
      duplicate.refs = uniqueRefs([...duplicate.refs, ...entry.refs])
      duplicate.item.source_refs = duplicate.refs
      if (!duplicate.item.reason && entry.item.reason) duplicate.item.reason = entry.item.reason
      continue
    }
    filteredWorking.push(entry)
  }

  const order: Record<string, number> = { Confirmed: 0, Unclear: 1, Missing: 2, Suggested: 3 }
  filteredWorking.sort((a, b) => (order[a.item.status] ?? 9) - (order[b.item.status] ?? 9))
  const items: RequirementItem[] = filteredWorking.map((entry, index) => {
    const id = `i${index + 1}`
    const refs = entry.refs.length > 0 ? entry.refs : (entry.item.source_refs ?? [])
    const first = refs[0]
    return {
      ...entry.item,
      id,
      source_quote: first?.quote ?? entry.item.source_quote ?? null,
      source_refs: refs,
      char_start: first?.char_start ?? null,
      char_end: first?.char_end ?? null,
    }
  })

  // Contradictions: per-source + cross-source, retaining provenance.
  const contradictions: Contradiction[] = []
  for (const part of parts) {
    for (const raw of part.result.contradictions) {
      const findRef = (quote: string): SourceRef | null => {
        if (!quote || !validSourceIds.has(part.sourceId)) return null
        const located = locateQuote(part.sourceText, quote)
        if (!located) return null
        const offsets = combinedOffsets(spans, part.sourceId, located.text)
        if (offsets.start === null) return null
        return {
          source_id: part.sourceId,
          source_name: shortSourceTitle(part.sourceName, part.sourceType, part.sourceText),
          source_type: part.sourceType,
          quote: located.text,
          locator: locatorForQuote(part.sourceText, located.text),
          char_start: offsets.start,
          char_end: offsets.end,
        }
      }
      const refA = findRef(raw.quote_a)
      const refB = findRef(raw.quote_b)
      const refs = [refA, refB].filter((r): r is SourceRef => Boolean(r))
      if (
        contradictions.some(
          (c) => c.quote_a === raw.quote_a && c.quote_b === raw.quote_b,
        )
      ) {
        continue
      }
      contradictions.push({
        ...raw,
        id: `c${contradictions.length + 1}`,
        source_refs: refs,
        source_ref_a: refA ?? undefined,
        source_ref_b: refB ?? undefined,
        char_start_a: refA?.char_start ?? raw.char_start_a,
        char_end_a: refA?.char_end ?? raw.char_end_a,
        char_start_b: refB?.char_start ?? raw.char_start_b,
        char_end_b: refB?.char_end ?? raw.char_end_b,
      })
    }
  }
  const cross = detectCrossSourceContradictions(sources, spans, contradictions.length + 1)
  const crossAdded: Contradiction[] = []
  for (const c of cross) {
    if (contradictions.some((existing) => existing.topic === c.topic && existing.quote_a === c.quote_a && existing.quote_b === c.quote_b)) continue
    const added = { ...c, id: `c${contradictions.length + 1}` }
    contradictions.push(added)
    crossAdded.push(added)
  }

  // Cross-source conflicts must not stay Confirmed: mark the conflicting requirements Unclear.
  const quoteContains = (a: string | null | undefined, b: string | null | undefined): boolean => {
    const na = normText(a || '')
    const nb = normText(b || '')
    return Boolean(na && nb && (na.includes(nb) || nb.includes(na)))
  }
  for (const c of crossAdded) {
    const conflictRefs = c.source_refs ?? []
    if (new Set(conflictRefs.map((r) => r.source_id)).size < 2) continue
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index]
      if (item.status !== 'Confirmed') continue
      const meta = metaOf(item)
      const hay = `${item.category} ${item.text} ${meta.key ?? ''}`.toLowerCase()
      const applies =
        /budget/i.test(c.topic) ? meta.field === 'budget' || /budget|price|cost|\binr\b|₹|\$/.test(hay)
          : /page/i.test(c.topic) ? meta.field === 'pages' || /\bpages?\b/.test(hay)
            : /payment/i.test(c.topic) ? /payment|checkout|cash on delivery|\bcod\b|online/.test(hay)
              : /deadline/i.test(c.topic) ? meta.field === 'deadline' || item.category === 'Deadline'
                : /platform/i.test(c.topic) ? meta.field === 'technology'
                  : false
      if (!applies) continue
      const linked = (item.source_refs ?? []).some((itemRef) =>
        conflictRefs.some((ref) => ref.source_id === itemRef.source_id && quoteContains(itemRef.quote, ref.quote)),
      )
      if (!linked) continue
      const downgraded = item as ItemMeta
      downgraded.status = 'Unclear'
      downgraded.field = null
      downgraded.reason = `Conflicting evidence across sources about ${c.topic.toLowerCase()}. Resolve this contradiction before treating it as confirmed.`
      downgraded.qkey = `conflict:${c.topic.toLowerCase()}`
    }
  }

  // Questions: dedupe, drop resolved decisions, and relink to merged items via quote/text.
  const questions: ClarificationQuestion[] = []
  const quoteToItem = new Map<string, RequirementItem>()
  for (const item of items) {
    if (item.source_quote) quoteToItem.set(item.source_quote, item)
  }
  const itemByText = items
  for (const part of parts) {
    const oldToNew = new Map<string, string>()
    for (const oldItem of part.result.items) {
      const match = items.find(
        (item) =>
          (oldItem.source_quote && item.source_quote === oldItem.source_quote) ||
          similarity(item.text, oldItem.text) >= 0.8,
      )
      if (match) oldToNew.set(oldItem.id, match.id)
    }
    for (const raw of part.result.questions) {
      const linked = raw.linked_item_id ? oldToNew.get(raw.linked_item_id) ?? null : null
      const rawFamily = questionFamily(raw)
      const existing = questions.find((q) => {
        if (q.qkey && raw.qkey && q.qkey === raw.qkey) return true
        if (rawFamily.startsWith('conflict:')) return false
        if (questionFamily(q) === rawFamily) return true
        return normText(q.question) === normText(raw.question) || (!q.qkey && !raw.qkey && similarity(q.question, raw.question) >= 0.9)
      })
      if (existing) {
        if (!existing.linked_item_id && linked) existing.linked_item_id = linked
        continue
      }
      const mapped = { ...raw, linked_item_id: linked }
      questions.push(mapped)
    }
  }
  for (const c of crossAdded) {
    const qkey = `conflict:${c.topic.toLowerCase()}`
    if (questions.some((q) => q.qkey === qkey)) continue
    questions.push({
      id: '',
      qkey,
      question: `Sources disagree about ${c.topic.toLowerCase()}: "${c.quote_a}" and "${c.quote_b}". Which is correct?`,
      scope_impact: 3,
      dependency_impact: 3,
      rework_risk: 3,
      priority_score: 9,
      priority_label: 'High',
      linked_item_id: null,
    })
  }
  const unresolvedFamilies = new Set<string>()
  for (const item of items) {
    if (item.status === 'Confirmed') continue
    unresolvedFamilies.add(unresolvedFamily(item))
    if (item.status === 'Missing') {
      const linked = metaOf(item).qkey || ''
      if (linked) unresolvedFamilies.add(questionFamily({ qkey: linked, question: item.text }))
    }
  }
  const filteredQuestions = questions.filter((q) => {
    const qk = (q.qkey || '').toLowerCase()
    if (qk.startsWith('conflict:') || qk.startsWith('ai:')) return true
    if (qk.startsWith('vague:')) return true
    return unresolvedFamilies.has(questionFamily(q))
  })
  filteredQuestions.forEach((q, index) => {
    q.id = `q${index + 1}`
  })
  questions.splice(0, questions.length, ...filteredQuestions)
  void itemByText

  const counts: Record<string, number> = { Confirmed: 0, Unclear: 0, Missing: 0, Suggested: 0 }
  for (const item of items) counts[item.status] = (counts[item.status] ?? 0) + 1
  const confirmed = items.filter((i) => i.status === 'Confirmed')
  const verified = confirmed.filter((i) => Boolean(i.source_quote)).length
  const evidenceCoverage = confirmed.length > 0 ? Math.round((verified / confirmed.length) * 1000) / 10 : 100

  const basePart = [...parts].sort(
    (a, b) =>
      b.result.items.filter((i) => i.status === 'Confirmed').length -
      a.result.items.filter((i) => i.status === 'Confirmed').length,
  )[0]
  const handbook = parts.find((p) => p.result.primary_industry && p.result.primary_industry !== 'general') ?? basePart

  const deliverables = Array.from(
    new Set(
      parts.flatMap((p) => p.result.deliverables_checklist ?? []).filter((v) => typeof v === 'string' && v.trim()),
    ),
  )

  return {
    original_text: combinedText,
    primary_industry: handbook?.result.primary_industry ?? 'general',
    primary_industry_name: handbook?.result.primary_industry_name ?? 'General project',
    secondary_industries: Array.from(
      new Set(parts.flatMap((p) => p.result.secondary_industries ?? [])),
    ),
    secondary_industry_names: Array.from(
      new Set(parts.flatMap((p) => p.result.secondary_industry_names ?? [])),
    ),
    detection_method: parts.some((p) => p.result.detection_method === 'manual') ? 'manual' : 'automatic',
    knowledge_pack_version: handbook?.result.knowledge_pack_version,
    generated_at: new Date().toISOString(),
    analysis_mode: basePart?.result.analysis_mode ?? 'deterministic',
    items,
    contradictions,
    questions,
    deliverables_checklist: deliverables,
    brief: mergeBriefs(parts, items, sources),
    status_counts: counts,
    evidence_coverage_pct: evidenceCoverage,
    needs_manual_review: counts.Confirmed + counts.Unclear === 0,
    engine: `Multi-source analysis (${sources.length} source${sources.length === 1 ? '' : 's'})`,
  }
}

export function invalidateSourceEvidence(analysis: AnalyzeResponse, removedSourceId: string): AnalyzeResponse {
  const touched = { downgraded: 0 }
  const items: RequirementItem[] = analysis.items.map((item) => {
    const refs = item.source_refs ?? []
    const kept = refs.filter((ref) => ref.source_id !== removedSourceId)
    if (kept.length === refs.length) return item
    if (kept.length === 0) {
      touched.downgraded += 1
      return {
        ...item,
        status: item.status === 'Confirmed' ? 'Unclear' : item.status,
        source_quote: null,
        source_refs: [],
        char_start: null,
        char_end: null,
        reason: 'Supporting source was removed. Reanalyse or request new evidence before treating this as confirmed.',
      }
    }
    const first = kept[0]
    return {
      ...item,
      source_quote: first.quote ?? item.source_quote,
      source_refs: kept,
      char_start: first.char_start,
      char_end: first.char_end,
    }
  })
  const contradictions = analysis.contradictions.filter((c) => {
    if (!c.source_refs || c.source_refs.length === 0) return true
    return !c.source_refs.some((ref) => ref.source_id === removedSourceId)
  })
  const counts: Record<string, number> = { Confirmed: 0, Unclear: 0, Missing: 0, Suggested: 0 }
  for (const item of items) counts[item.status] = (counts[item.status] ?? 0) + 1
  const confirmed = items.filter((i) => i.status === 'Confirmed')
  const verified = confirmed.filter((i) => Boolean(i.source_quote)).length
  void touched
  return {
    ...analysis,
    items,
    contradictions,
    status_counts: counts,
    evidence_coverage_pct: confirmed.length > 0 ? Math.round((verified / confirmed.length) * 1000) / 10 : 100,
  }
}
