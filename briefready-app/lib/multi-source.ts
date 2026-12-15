import type { AnalyzeResponse, Brief, BriefField, BriefSection, ClarificationQuestion, Contradiction, RequirementItem } from './api'
import type { SourceRef, SourceType } from './source-types'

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

function combinedOffsets(spans: SourceSpan[], sourceId: string, quote: string | null): { start: number | null; end: number | null } {
  const span = spans.find((s) => s.id === sourceId)
  if (!span || !quote) return { start: null, end: null }
  let idx = span.text.indexOf(quote)
  if (idx < 0) {
    const sq = quote.replace(/["“”]/g, '"').trim()
    idx = span.text.indexOf(sq)
    if (idx < 0) return { start: null, end: null }
    return { start: span.start + idx, end: span.start + idx + sq.length }
  }
  return { start: span.start + idx, end: span.start + idx + quote.length }
}

export function locatorForQuote(sourceText: string, quote: string | null): string | null {
  if (!quote) return null
  const idx = sourceText.indexOf(quote)
  if (idx < 0) return null
  const before = sourceText.slice(0, idx)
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

function isTopicSatisfied(merged: RequirementItem[], topic: string): boolean {
  return merged.some(
    (item) =>
      item.status === 'Confirmed' &&
      Boolean(item.source_quote) &&
      topicKey(item.category, item.text) === topic,
  )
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

function extractFacts(sources: AnalysisSource[]): Array<{ sourceId: string; sourceName: string; topic: string; value: string; quote: string }> {
  const facts: Array<{ sourceId: string; sourceName: string; topic: string; value: string; quote: string }> = []
  for (const source of sources) {
    const sentences = source.text
      .replace(/\r\n?/g, '\n')
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
    for (const sentence of sentences) {
      const money = /(?:₹|rs\.?|inr|\$|€|£)\s*([\d,]+(?:\.\d+)?)/i.exec(sentence)
      if (money) {
        const raw = money[0].toLowerCase()
        const value = parseFloat(money[1].replace(/,/g, ''))
        if (!Number.isNaN(value)) {
          facts.push({ sourceId: source.id, sourceName: source.name, topic: 'Project budget', value: `amount:${value}`, quote: sentence })
          void raw
        }
      }
      const pages = /\b(\d{1,3})\s+pages?\b/i.exec(sentence)
      if (pages) {
        facts.push({ sourceId: source.id, sourceName: source.name, topic: 'Page count', value: `pages:${Number(pages[1])}`, quote: sentence })
      }
      if (/\bcash on delivery\b|\bcod\b/i.test(sentence)) {
        facts.push({ sourceId: source.id, sourceName: source.name, topic: 'Payment method', value: 'cod', quote: sentence })
      } else if (/\bonline[- ]only\b|\bonline payments? only\b|\bonly online payments?\b|\bonly online\b/i.test(sentence)) {
        facts.push({ sourceId: source.id, sourceName: source.name, topic: 'Payment method', value: 'online-only', quote: sentence })
      }
      const duration = /\b(?:deadline|timeline|delivery|within|in)\b[^.]*?\b(\d+)\s+(days?|weeks?|months?)\b/i.exec(sentence)
      if (duration) {
        const units = duration[2].toLowerCase().replace(/s$/, '')
        facts.push({ sourceId: source.id, sourceName: source.name, topic: 'Delivery deadline', value: `duration:${duration[1]}:${units}`, quote: sentence })
      }
      const platform = /\b(wordpress|shopify|webflow|wix|squarespace)\b/i.exec(sentence)
      if (platform) {
        facts.push({ sourceId: source.id, sourceName: source.name, topic: 'Platform', value: `platform:${platform[1].toLowerCase()}`, quote: sentence })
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
        const refA: SourceRef = {
          source_id: a.sourceId,
          source_name: a.sourceName,
          source_type: sources.find((s) => s.id === a.sourceId)?.type ?? 'text',
          quote: a.quote,
          locator: locatorForQuote(sources.find((s) => s.id === a.sourceId)?.text ?? '', a.quote),
          char_start: offsetsA.start,
          char_end: offsetsA.end,
        }
        const refB: SourceRef = {
          source_id: b.sourceId,
          source_name: b.sourceName,
          source_type: sources.find((s) => s.id === b.sourceId)?.type ?? 'text',
          quote: b.quote,
          locator: locatorForQuote(sources.find((s) => s.id === b.sourceId)?.text ?? '', b.quote),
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
  }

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
        const existing = target.fields.get(field.id)
        if (!existing) {
          target.fields.set(field.id, {
            ...field,
            source_item_ids: Array.from(new Set(mappedIds)),
          })
          continue
        }
        const existingRank = STATUS_RANK[existing.status] ?? 0
        const nextRank = STATUS_RANK[field.status] ?? 0
        const sourceItemIds = Array.from(new Set([...existing.source_item_ids, ...mappedIds]))
        if (nextRank > existingRank) {
          target.fields.set(field.id, { ...field, source_item_ids: sourceItemIds })
        } else if (existing.value === field.value || existing.status === 'Confirmed') {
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

  for (const part of parts) {
    const source = sources.find((s) => s.id === part.sourceId)
    const sourceType = source?.type ?? part.sourceType
    for (const raw of part.result.items) {
      const quote = raw.source_quote
      const ref: SourceRef | null = quote
        ? (() => {
            const offsets = combinedOffsets(spans, part.sourceId, quote)
            return {
              source_id: part.sourceId,
              source_name: part.sourceName,
              source_type: sourceType,
              quote,
              locator: locatorForQuote(part.sourceText, quote),
              char_start: offsets.start,
              char_end: offsets.end,
            }
          })()
        : null

      const topic = topicKey(raw.category, raw.text)
      const match = working.find((entry) => {
        const a = entry.item
        if (quote && entry.refs.some((r) => r.quote === quote)) return true
        const sameCategory = a.category === raw.category
        const sim = similarity(a.text, raw.text)
        if (sim >= 0.78) return true
        if (sameCategory && sim >= 0.5) return true
        if (topic && entry.topics.includes(topic) && sim >= 0.35) return true
        return false
      })

      if (match) {
        const prev = match.item
        const nextStatus = strongerStatus(prev.status, raw.status)
        // A missing decision from one source is resolved if another source confirms the same topic.
        const resolvedByOther =
          prev.status === 'Missing' && raw.status === 'Confirmed' && Boolean(quote)
        const keepRaw = resolvedByOther || (STATUS_RANK[raw.status] ?? 0) > (STATUS_RANK[prev.status] ?? 0)
        const mergedItem: RequirementItem = keepRaw
          ? {
              ...raw,
              id: prev.id,
              status: resolvedByOther ? 'Confirmed' : nextStatus,
              source_quote: quote ?? prev.source_quote,
              source_refs: uniqueRefs([...(prev.source_refs ?? []), ...(ref ? [ref] : [])]),
            }
          : {
              ...prev,
              status: nextStatus,
              source_refs: uniqueRefs([...(prev.source_refs ?? []), ...(ref ? [ref] : [])]),
            }
        match.item = mergedItem
        if (ref) match.refs = uniqueRefs([...match.refs, ref])
        if (topic && !match.topics.includes(topic)) match.topics.push(topic)
      } else {
        working.push({
          item: {
            ...raw,
            source_refs: ref ? [ref] : [],
          },
          refs: ref ? [ref] : [],
          topics: topic ? [topic] : [],
        })
      }
    }
  }

  // Drop missing items whose topic is confirmed by another source, and merge duplicate missing items.
  const confirmedTopics = new Set<string>()
  for (const entry of working) {
    if (entry.item.status === 'Confirmed' && entry.item.source_quote) {
      for (const t of entry.topics) confirmedTopics.add(t)
    }
  }
  const filteredWorking: WorkingItem[] = []
  for (const entry of working) {
    if (entry.item.status === 'Missing' && entry.topics.some((t) => confirmedTopics.has(t))) continue
    const duplicate = filteredWorking.find(
      (existing) =>
        existing.item.status === entry.item.status &&
        (similarity(existing.item.text, entry.item.text) >= 0.75 ||
          (entry.topics.length > 0 && existing.topics.some((t) => entry.topics.includes(t)) && entry.item.status !== 'Confirmed')) &&
        existing.item.category === entry.item.category,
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
  void isTopicSatisfied

  // Contradictions: per-source + cross-source, retaining provenance.
  const contradictions: Contradiction[] = []
  for (const part of parts) {
    for (const raw of part.result.contradictions) {
      const findRef = (quote: string): SourceRef | null => {
        if (!quote) return null
        const offsets = combinedOffsets(spans, part.sourceId, quote)
        if (offsets.start === null) return null
        return {
          source_id: part.sourceId,
          source_name: part.sourceName,
          source_type: part.sourceType,
          quote,
          locator: locatorForQuote(part.sourceText, quote),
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
  for (const c of cross) {
    if (contradictions.some((existing) => existing.topic === c.topic && existing.quote_a === c.quote_a && existing.quote_b === c.quote_b)) continue
    contradictions.push({ ...c, id: `c${contradictions.length + 1}` })
  }

  // Questions: dedupe and relink to merged items via quote/text.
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
      const existing = questions.find(
        (q) =>
          normText(q.question) === normText(raw.question) ||
          similarity(q.question, raw.question) >= 0.8,
      )
      if (existing) {
        if (!existing.linked_item_id && linked) existing.linked_item_id = linked
        continue
      }
      const mapped = { ...raw, linked_item_id: linked }
      questions.push(mapped)
    }
  }
  questions.forEach((q, index) => {
    q.id = `q${index + 1}`
  })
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
