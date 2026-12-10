import { NextResponse } from 'next/server'
import { getEngine } from '@/server/engine'
import { geminiConfigured, geminiModel } from '@/server/gemini'

// GET /api/health: quick check that the backend is up and which modes work.
export function GET() {
  let engineOk = true
  try {
    getEngine()
  } catch {
    engineOk = false
  }
  return NextResponse.json({
    status: engineOk ? 'ok' : 'degraded',
    engine: engineOk ? 'loaded' : 'failed',
    modes: { deterministic: engineOk, ai: engineOk && geminiConfigured() },
    model: geminiModel(),
  })
}
