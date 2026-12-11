export type Segment = { text: string; refId?: string }

export type HighlightSpan = {
  quote: string
  refId: string
  start?: number | null
  end?: number | null
  priority?: number
}

export function segmentSource(source: string, spans: HighlightSpan[]): Segment[] {
  const resolved = spans
    .map(({ quote, refId, start, end, priority = 0 }) => {
      if (
        typeof start === 'number' &&
        typeof end === 'number' &&
        start >= 0 &&
        end > start &&
        end <= source.length
      ) {
        return { start, end, refId, priority }
      }
      if (!quote) return null
      const idx = source.indexOf(quote)
      return idx === -1 ? null : { start: idx, end: idx + quote.length, refId, priority }
    })
    .filter((r): r is { start: number; end: number; refId: string; priority: number } => r !== null)
    .sort((a, b) => b.priority - a.priority || a.start - b.start)

  const accepted: Array<{ start: number; end: number; refId: string }> = []
  for (const r of resolved) {
    const overlaps = accepted.some((a) => r.start < a.end && r.end > a.start)
    if (!overlaps) accepted.push({ start: r.start, end: r.end, refId: r.refId })
  }
  accepted.sort((a, b) => a.start - b.start)

  const segments: Segment[] = []
  let cursor = 0
  for (const range of accepted) {
    if (range.start < cursor) continue
    if (range.start > cursor) segments.push({ text: source.slice(cursor, range.start) })
    segments.push({ text: source.slice(range.start, range.end), refId: range.refId })
    cursor = range.end
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor) })
  return segments
}
