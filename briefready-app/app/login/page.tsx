'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { signInDemo } from '@/lib/auth-service'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setNotice('Production authentication is not connected yet. Use "Explore Demo Workspace" below to continue.')
  }

  const enterDemo = () => {
    signInDemo()
    router.push('/workspace')
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Left Navy Panel */}
      <div className="hidden flex-col justify-between bg-[#0B1F3A] p-10 text-white lg:flex">
        <Logo href="/" />
        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight">
            Clear requirements. Better projects.
          </h1>
          <p className="text-sm leading-relaxed text-white/75">
            Turn informal client requests into evidence-backed project briefs, contradiction checks, and prioritised clarification questions before development begins.
          </p>
          <div className="rounded-lg border border-white/15 bg-white/[0.06] p-4 text-xs leading-relaxed text-white/85">
            <p className="mb-2 flex items-center gap-1.5 font-semibold text-white">
              <ShieldCheck className="size-4 text-[#A3F75B]" aria-hidden="true" />
              Evidence Verification Gate
            </p>
            <p>
              &ldquo;We need a <span className="rounded bg-[#A3F75B]/85 px-1 text-[#0F172A]">5-page WordPress website</span> with a{' '}
              <span className="rounded bg-[#FFEB3B]/90 px-1 text-[#0F172A]">modern</span> design.&rdquo;
            </p>
          </div>
        </div>
        <p className="text-xs text-white/50">BriefReady V1 · Freelancer Requirement Intelligence</p>
      </div>

      {/* Right White Form */}
      <div className="flex flex-col justify-center bg-white px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm space-y-6">
          <div className="lg:hidden">
            <Logo href="/" />
          </div>

          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">Sign in to BriefReady</h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Demo prototype — authentication backend is not connected yet.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-xs font-medium text-[#0F172A]">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-xs font-medium text-[#0F172A]">
                  Password
                </label>
                <Link href="/forgot-password" className="text-xs text-[#1D4ED8] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] pl-3 pr-9 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            {notice && (
              <p role="status" className="rounded-md border border-[#A15C00]/30 bg-[#A15C00]/10 p-2.5 text-xs text-[#A15C00]">
                {notice}
              </p>
            )}

            <button
              type="submit"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#0F172A] hover:bg-[#E2E8F0]/50"
            >
              Sign in
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[#E2E8F0]" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase">
              <span className="bg-white px-2 text-[#64748B]">Or</span>
            </div>
          </div>

          <button
            type="button"
            onClick={enterDemo}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#1D4ED8] text-xs font-medium text-white hover:bg-[#1E40AF]"
          >
            Explore Demo Workspace
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>

          <p className="text-center text-xs text-[#64748B]">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="font-medium text-[#1D4ED8] hover:underline">
              Create account
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
