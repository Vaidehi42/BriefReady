'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { useAuth } from '@/components/auth/auth-provider'
import { acceptClientInvitationByToken } from '@/lib/supabase/client-portal-repository'

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>()
  const router = useRouter()
  const auth = useAuth()
  const [status, setStatus] = useState<'checking' | 'accepting' | 'accepted' | 'error'>('checking')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (auth.loading) return
    if (!auth.session) {
      const nextUrl = encodeURIComponent(`/invite/${params.token}`)
      router.replace(`/login?next=${nextUrl}`)
      return
    }

    let active = true
    setStatus('accepting')
    void acceptClientInvitationByToken(params.token)
      .then((projectId) => {
        if (!active) return
        setStatus('accepted')
        router.replace(`/client/projects/${projectId}`)
      })
      .catch((err: unknown) => {
        if (!active) return
        setStatus('error')
        setError(err instanceof Error ? err.message : 'Unable to accept invitation.')
      })

    return () => {
      active = false
    }
  }, [auth.loading, auth.session, params.token, router])

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0F172A]">
      <header className="flex h-16 items-center px-6 md:px-12">
        <Logo href="/" />
      </header>
      <main className="flex flex-1 items-center justify-center px-6">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-sm">
          {status === 'checking' || status === 'accepting' ? (
            <>
              <Loader2 className="mx-auto size-8 animate-spin text-[#1D4ED8]" aria-hidden="true" />
              <h1 className="mt-4 text-lg font-semibold text-[#0B1F3A]">Validating your invitation...</h1>
              <p className="mt-1.5 text-sm text-[#64748B]">Verifying your account and project access.</p>
            </>
          ) : status === 'accepted' ? (
            <>
              <CheckCircle2 className="mx-auto size-8 text-[#059669]" aria-hidden="true" />
              <h1 className="mt-4 text-lg font-semibold text-[#0B1F3A]">Invitation accepted</h1>
              <p className="mt-1.5 text-sm text-[#64748B]">Opening your Client Dashboard...</p>
            </>
          ) : (
            <>
              <AlertCircle className="mx-auto size-8 text-[#E11D48]" aria-hidden="true" />
              <h1 className="mt-4 text-lg font-semibold text-[#0B1F3A]">Invitation could not be accepted</h1>
              <p className="mt-2 text-sm text-[#64748B]">{error}</p>
              <div className="mt-6 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => router.push('/client/projects')}
                  className="rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  Go to Client Projects
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/login')}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                >
                  Switch Account
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
