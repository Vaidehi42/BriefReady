import { createHash } from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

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
  const { token } = await context.params
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Invalid invitation link.' }, { status: 400 })
  }

  const supabase = getServerAnonClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 })
  }

  let body: Record<string, any>
  try {
    body = (await req.json()) as Record<string, any>
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const action = body.action || 'answer'
  const tokenHash = hashToken(token)

  const { data, error } = await supabase.rpc('submit_client_portal_action', {
    p_token_hash: tokenHash,
    p_action: action,
    p_payload: body,
  })

  if (error) {
    return NextResponse.json({ error: error.message || 'Unable to submit.' }, { status: 400 })
  }

  return NextResponse.json(data, { status: 201 })
}
