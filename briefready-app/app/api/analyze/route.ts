import { NextResponse } from 'next/server'
import { runAnalysis, type AnalysisModeRequest } from '@/server/analysis'
import { getEngine } from '@/server/engine'
import { GeminiError } from '@/server/gemini'
import { checkRateLimit } from '@/server/rate-limit'
import type { IndustryId } from '@/lib/api'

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

  let body: { text?: unknown; mode?: unknown; industry_override?: unknown }
  try {
    const raw = await request.json()
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ detail: 'Invalid request body.' }, { status: 400 })
    }
    body = raw as { text?: unknown; mode?: unknown; industry_override?: unknown }
  } catch {
    return NextResponse.json({ detail: 'Invalid request body.' }, { status: 400 })
  }

  const text = typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n') : ''
  const mode: AnalysisModeRequest = body.mode === 'deterministic' ? 'deterministic' : 'ai'
  if (!text.trim()) return NextResponse.json({ detail: 'Paste a project request first.' }, { status: 400 })
  if (text.length > MAX_INPUT_CHARS) {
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
    return NextResponse.json(await runAnalysis(text, mode, industryOverride))
  } catch (err) {
    if (err instanceof GeminiError && err.status === 503) {
      return NextResponse.json(
        { detail: 'Smart Analysis is unavailable: no Gemini API key is configured on the server. Use Offline Analysis.' },
        { status: 503 },
      )
    }
    if (err instanceof GeminiError && err.status === 429) {
      return NextResponse.json({ detail: 'Gemini rate limit reached. Wait a moment or use Offline Analysis.' }, { status: 429 })
    }
    const message = err instanceof Error ? err.message : 'Analysis failed.'
    return NextResponse.json({ detail: `Smart Analysis failed (${message}). Use Offline Analysis instead.` }, { status: 502 })
  }
}
