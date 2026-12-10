export type Segment = { text: string; refId?: string }

export type HighlightSpan = {
  quote: string
  refId: string
  start?: number | null
  end?: number | null
}

export function segmentSource(source: string, spans: HighlightSpan[]): Segment[] {
  const ranges = spans
    .map(({ quote, refId, start, end }) => {
      if (
        typeof start === 'number' &&
        typeof end === 'number' &&
        start >= 0 &&
        end > start &&
        end <= source.length
      ) {
        return { start, end, refId }
      }
      if (!quote) return null
      const idx = source.indexOf(quote)
      return idx === -1 ? null : { start: idx, end: idx + quote.length, refId }
    })
    .filter((r): r is { start: number; end: number; refId: string } => r !== null)
    .sort((a, b) => a.start - b.start)

  const segments: Segment[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start < cursor) continue
    if (range.start > cursor) segments.push({ text: source.slice(cursor, range.start) })
    segments.push({ text: source.slice(range.start, range.end), refId: range.refId })
    cursor = range.end
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor) })
  return segments
}
