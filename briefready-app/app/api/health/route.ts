import { NextResponse } from 'next/server'
import { getEngine } from '@/server/engine'
import { geminiConfigured, geminiModel } from '@/server/gemini'

// GET /api/health: quick check that the backend is up and which modes work.
export async function GET() {
  let engineOk = true
  try {
    getEngine()
  } catch {
    engineOk = false
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  const supabaseConfigured = Boolean(supabaseUrl && supabaseKey)
  let supabaseReachable: boolean | null = null

  if (supabaseConfigured && supabaseUrl && supabaseKey) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 2000)
      const res = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/health`, {
        headers: { apikey: supabaseKey },
        signal: controller.signal,
        cache: 'no-store',
      })
      clearTimeout(timer)
      supabaseReachable = res.ok
    } catch {
      supabaseReachable = false
    }
  }

  return NextResponse.json({
    status: engineOk ? 'ok' : 'degraded',
    engine: engineOk ? 'loaded' : 'failed',
    modes: { deterministic: engineOk, ai: engineOk && geminiConfigured() },
    model: geminiModel(),
    supabase: { configured: supabaseConfigured, reachable: supabaseReachable },
  })
}
