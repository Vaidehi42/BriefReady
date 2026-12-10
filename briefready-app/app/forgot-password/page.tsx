'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/brand/logo'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-sm space-y-5 rounded-lg border border-[#E2E8F0] bg-white p-6">
        <Logo href="/" />
        <div>
          <h1 className="text-xl font-semibold text-[#0B1F3A]">Reset password</h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Password recovery is unavailable in demo mode (no authentication backend connected).
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setSent(true)
          }}
          className="space-y-3"
        >
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@studio.com"
            aria-label="Email address"
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
          {sent && (
            <p className="rounded border border-[#A15C00]/30 bg-[#A15C00]/10 p-2 text-xs text-[#A15C00]">
              Demo mode: no email was sent. Return to Sign In to explore the Demo Workspace.
            </p>
          )}
          <button
            type="submit"
            className="h-9 w-full rounded-md bg-[#0B1F3A] text-xs font-medium text-white hover:bg-[#0B1F3A]/90"
          >
            Request reset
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
