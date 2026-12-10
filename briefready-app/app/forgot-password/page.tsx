'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { requestPasswordReset } from '@/lib/auth-service'
import { isSupabaseConfigured } from '@/lib/supabase/client'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-sm space-y-5 rounded-lg border border-[#E2E8F0] bg-white p-6">
        <Logo href="/" />
        <div>
          <h1 className="text-xl font-semibold text-[#0B1F3A]">Reset password</h1>
          <p className="mt-1 text-xs text-[#64748B]">
            We&apos;ll email you a secure password reset link.
          </p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setNotice(null)
            setError(null)
            if (!isSupabaseConfigured()) {
              setError('Supabase is not configured. Add the public project URL and publishable key to briefready-app/.env.local.')
              return
            }
            setSubmitting(true)
            try {
              await requestPasswordReset(email.trim())
              setNotice('If an account exists for this address, a password reset email has been sent.')
            } catch (resetError) {
              setError(resetError instanceof Error ? resetError.message : 'Unable to send a reset email.')
            } finally {
              setSubmitting(false)
            }
          }}
          className="space-y-3"
        >
          <input
            type="email"
            value={email}
            required
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@studio.com"
            aria-label="Email address"
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
          {notice && <p role="status" className="rounded border border-[#1F8A4C]/30 bg-[#1F8A4C]/10 p-2 text-xs text-[#1F8A4C]">{notice}</p>}
          {error && <p role="alert" className="rounded border border-[#A15C00]/30 bg-[#A15C00]/10 p-2 text-xs text-[#A15C00]">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="h-9 w-full rounded-md bg-[#0B1F3A] text-xs font-medium text-white hover:bg-[#0B1F3A]/90"
          >
            {submitting ? 'Sending…' : 'Request reset'}
          </button>
        </form>
        <Link href="/login" className="inline-flex items-center gap-1.5 text-xs text-[#1D4ED8] hover:underline">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Sign in
        </Link>
      </div>
    </div>
  )
}
