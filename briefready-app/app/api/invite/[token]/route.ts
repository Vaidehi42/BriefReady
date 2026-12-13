import { createHash } from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { checkRateLimit } from '@/server/rate-limit'

function getServerAnonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false } })
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Invalid invitation link.' }, { status: 400 })
  }

  const supabase = getServerAnonClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 })
  }

  const tokenHash = hashToken(token)
  const { data, error } = await supabase.rpc('get_client_portal_by_token', {
    p_token_hash: tokenHash,
  })

  if (error) {
    return NextResponse.json({ error: 'Unable to validate invitation.' }, { status: 500 })
  }
  if (data?.error) {
    return NextResponse.json({ error: data.error }, { status: 404 })
  }

  return NextResponse.json(data)
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const rl = checkRateLimit(req, 'invite', 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please try again in ${rl.retryAfterSec}s.` },
      { status: 429 },
    )
  }

  const { token } = await context.params
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Invalid invitation link.' }, { status: 400 })
  }

  const supabase = getServerAnonClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 })
  }

  let body: Record<string, unknown>
  try {
    const raw = await req.json()
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }
    body = raw as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  for (const field of ['answerText', 'comment', 'description'] as const) {
    if (typeof body[field] === 'string' && (body[field] as string).length > 2000) {
      return NextResponse.json({ error: `${field} exceeds maximum length of 2000 characters.` }, { status: 400 })
    }
  }
  if (typeof body.title === 'string' && body.title.length > 200) {
    return NextResponse.json({ error: 'title exceeds maximum length of 200 characters.' }, { status: 400 })
  }

  const action = typeof body.action === 'string' ? body.action : 'answer'
  const tokenHash = hashToken(token)

  const { data, error } = await supabase.rpc('submit_client_portal_action', {
    p_token_hash: tokenHash,
    p_action: action,
    p_payload: body,
  })

  if (error) {
    console.error('[api/invite] submit_client_portal_action error:', error.message)
    const msg = error.message || ''
    if (/already reviewed/i.test(msg)) {
      return NextResponse.json({ error: 'You have already submitted a review using this invitation.' }, { status: 409 })
    }
    if (/submission limit/i.test(msg)) {
      return NextResponse.json({ error: 'The submission limit for this invitation has been reached.' }, { status: 429 })
    }
    if (/superseded/i.test(msg)) {
      return NextResponse.json({ error: 'This brief has been updated. Please request a new invitation.' }, { status: 410 })
    }
    if (/expired/i.test(msg)) {
      return NextResponse.json({ error: 'This invitation has expired.' }, { status: 410 })
    }
    if (/revoked/i.test(msg)) {
      return NextResponse.json({ error: 'This invitation is no longer active.' }, { status: 410 })
    }
    if (/required|invalid|exceeds|unsupported/i.test(msg)) {
      return NextResponse.json({ error: 'Please check your submission and try again.' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Unable to submit right now. Please try again.' }, { status: 500 })
  }

  return NextResponse.json(data, { status: 201 })
}
