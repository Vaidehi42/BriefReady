import { NextResponse } from 'next/server'
import { runAnalysis, type AnalysisModeRequest } from '@/server/analysis'
import { getEngine } from '@/server/engine'
import { GeminiError } from '@/server/gemini'
import { checkRateLimit } from '@/server/rate-limit'
import type { IndustryId } from '@/lib/api'
import { chunkSourceText, mergeSourceAnalyses, type AnalysisSource, type SourcePart } from '@/lib/multi-source'

// POST /api/analyze
// Request:  { text: string, mode?: "ai" | "deterministic", industry_override?: IndustryId } (default mode "ai")
// Response: AnalyzeResponse (see lib/api.ts), already verified by the Evidence Gate.

const MAX_INPUT_CHARS = 4000

export async function POST(request: Request) {
  const rl = checkRateLimit(request, 'analyze', 10, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { detail: `Too many requests. Please try again in ${rl.retryAfterSec}s.` },
      { status: 429 },
    )
  }

  let body: { text?: unknown; mode?: unknown; industry_override?: unknown; sources?: unknown }
  try {
    const raw = await request.json()
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ detail: 'Invalid request body.' }, { status: 400 })
    }
    body = raw as { text?: unknown; mode?: unknown; industry_override?: unknown; sources?: unknown }
  } catch {
    return NextResponse.json({ detail: 'Invalid request body.' }, { status: 400 })
  }

  const mode: AnalysisModeRequest = body.mode === 'deterministic' ? 'deterministic' : 'ai'
  const rawSources = Array.isArray(body.sources) ? body.sources : null
  let sources: AnalysisSource[] = []
  if (rawSources) {
    for (const entry of rawSources.slice(0, 10)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const source = entry as Record<string, unknown>
      const id = typeof source.id === 'string' ? source.id : ''
      const name = typeof source.name === 'string' ? source.name : 'Source'
      const text = typeof source.text === 'string' ? source.text.replace(/\r\n?/g, '\n').slice(0, 20000) : ''
      const type = source.type === 'pdf' || source.type === 'docx' || source.type === 'email' ? source.type : 'text'
      if (!id || !text.trim()) continue
      sources.push({ id, name, type, text })
    }
  }
  const text = typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n') : ''
  if (sources.length === 0 && !text.trim()) {
    return NextResponse.json({ detail: 'Paste a project request first.' }, { status: 400 })
  }
  if (sources.length === 0 && text.length > MAX_INPUT_CHARS) {
    return NextResponse.json(
      { detail: `The request is ${text.length} characters; the limit is ${MAX_INPUT_CHARS}.` },
      { status: 413 },
    )
  }

  let industryOverride: IndustryId | undefined
  if (body.industry_override !== undefined && body.industry_override !== null) {
    const engine = getEngine()
    if (typeof body.industry_override !== 'string' || !engine.industry.isIndustryId(body.industry_override)) {
      return NextResponse.json({ detail: 'The selected industry is not supported.' }, { status: 400 })
    }
    industryOverride = body.industry_override
  }

  try {
    if (sources.length === 0) {
      return NextResponse.json(await runAnalysis(text, mode, industryOverride))
    }
    const parts: SourcePart[] = []
    let chunkBudget = 10
    for (const source of sources) {
      const chunks = chunkSourceText(source.text)
      for (const chunk of chunks) {
        if (chunkBudget <= 0) break
        chunkBudget -= 1
        const result = await runAnalysis(chunk, mode, industryOverride)
        parts.push({
          sourceId: source.id,
          sourceName: source.name,
          sourceType: source.type,
          sourceText: source.text,
          result,
        })
      }
    }
    if (parts.length === 0) {
      return NextResponse.json({ detail: 'Add at least one readable source before analysis.' }, { status: 400 })
    }
    return NextResponse.json(mergeSourceAnalyses(sources, parts))
  } catch (err) {
    if (err instanceof GeminiError && err.status === 503) {
      const missingKey = /no gemini api key/i.test(err.message)
      return NextResponse.json(
        {
          detail: missingKey
            ? 'Smart Analysis is unavailable: no Gemini API key is configured on the server. Use Offline Analysis.'
            : 'Smart Analysis is temporarily unavailable after retries. Use Offline Analysis.',
          fallback: true,
        },
        { status: 503 },
      )
    }
    if (err instanceof GeminiError && err.status === 429) {
      return NextResponse.json(
        { detail: 'Gemini rate limit reached after retries. Wait a moment or use Offline Analysis.', fallback: true },
        { status: 429 },
      )
    }
    const message = err instanceof Error ? err.message : 'Analysis failed.'
    return NextResponse.json(
      { detail: `Smart Analysis failed (${message}). Use Offline Analysis instead.`, fallback: true },
      { status: 503 },
    )
  }
}
