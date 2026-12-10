'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Logo } from '@/components/brand/logo'
import { updatePassword } from '@/lib/auth-service'

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setNotice(null)
    setError(null)
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await updatePassword(password)
      setNotice('Your password has been updated. You can now sign in.')
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update your password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-sm space-y-5 rounded-lg border border-[#E2E8F0] bg-white p-6">
        <Logo href="/" />
        <div>
          <h1 className="text-xl font-semibold text-[#0B1F3A]">Choose a new password</h1>
          <p className="mt-1 text-xs text-[#64748B]">Use at least eight characters.</p>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="New password"
            aria-label="New password"
            autoComplete="new-password"
            minLength={8}
            required
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
          />
          <input
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="Confirm new password"
            aria-label="Confirm new password"
            autoComplete="new-password"
            minLength={8}
            required
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
          />
          {notice && <p role="status" className="rounded border border-[#1F8A4C]/30 bg-[#1F8A4C]/10 p-2 text-xs text-[#1F8A4C]">{notice}</p>}
          {error && <p role="alert" className="rounded border border-[#A15C00]/30 bg-[#A15C00]/10 p-2 text-xs text-[#A15C00]">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="h-9 w-full rounded-md bg-[#0B1F3A] text-xs font-medium text-white hover:bg-[#0B1F3A]/90 disabled:opacity-60"
          >
            {submitting ? 'Updating…' : 'Update password'}
          </button>
        </form>
        <Link href="/login" className="text-xs text-[#1D4ED8] hover:underline">Back to sign in</Link>
      </div>
    </div>
  )
}
