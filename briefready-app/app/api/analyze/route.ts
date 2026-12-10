import { NextResponse } from 'next/server'
import { runAnalysis, type AnalysisModeRequest } from '@/server/analysis'
import { GeminiError } from '@/server/gemini'

// POST /api/analyze
// Request:  { text: string, mode?: "ai" | "deterministic" }   (default "ai")
// Response: AnalyzeResponse (see lib/api.ts), already verified by the Evidence Gate.

const MAX_INPUT_CHARS = 4000

export async function POST(request: Request) {
  let body: { text?: unknown; mode?: unknown }
  try {
    body = await request.json()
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

  try {
    return NextResponse.json(await runAnalysis(text, mode))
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
