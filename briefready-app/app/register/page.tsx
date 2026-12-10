'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { signUpWithPassword } from '@/lib/auth-service'
import { isSupabaseConfigured } from '@/lib/supabase/client'

export default function RegisterPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setNotice(null)
    if (password !== confirm) {
      setNotice('Passwords do not match.')
      return
    }
    if (!isSupabaseConfigured()) {
      setNotice('Supabase is not configured. Add the public project URL and publishable key to briefready-app/.env.local.')
      return
    }
    setSubmitting(true)
    try {
      const signedIn = await signUpWithPassword(name.trim(), email.trim(), password)
      if (signedIn) {
        router.push('/workspace')
      } else {
        setNotice('Check your email to confirm your account, then sign in.')
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Account creation failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-[#0B1F3A] p-10 text-white lg:flex">
        <Logo href="/" />
        <div className="max-w-md space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight">Start reviewing client briefs with evidence.</h1>
          <p className="text-sm leading-relaxed text-white/75">
            Organise multiple client projects, track unresolved decisions, and export build-ready briefs.
          </p>
        </div>
        <p className="text-xs text-white/50">BriefReady V1 · Freelancer Requirement Intelligence</p>
      </div>

      <div className="flex flex-col justify-center bg-white px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm space-y-6">
          <div className="lg:hidden">
            <Logo href="/" />
          </div>

          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">Create your account</h2>
            <p className="mt-1 text-xs text-[#64748B]">Create an account to save your projects securely.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label htmlFor="reg-name" className="text-xs font-medium text-[#0F172A]">Full name</label>
              <input
                id="reg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="reg-email" className="text-xs font-medium text-[#0F172A]">Email address</label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="reg-pass" className="text-xs font-medium text-[#0F172A]">Password</label>
              <input
                id="reg-pass"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="reg-confirm" className="text-xs font-medium text-[#0F172A]">Confirm password</label>
              <input
                id="reg-confirm"
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="••••••••"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>

            {notice && (
              <p role="alert" className="rounded-md border border-[#A15C00]/30 bg-[#A15C00]/10 p-2.5 text-xs text-[#A15C00]">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#0F172A] hover:bg-[#E2E8F0]/50"
            >
              {submitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              router.push('/workspace?demo=1')
            }}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#1D4ED8] text-xs font-medium text-white hover:bg-[#1E40AF]"
          >
            Explore Demo Workspace
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>

          <p className="text-center text-xs text-[#64748B]">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-[#1D4ED8] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
