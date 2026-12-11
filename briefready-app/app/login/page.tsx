'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { HeroFallback } from '@/components/landing/hero-fallback'
import { SceneBoundary } from '@/components/landing/scene-boundary'
import { useAuth } from '@/components/auth/auth-provider'
import { signInWithPassword } from '@/lib/auth-service'
import { isSupabaseConfigured } from '@/lib/supabase/client'

const HeroScene = dynamic(() => import('@/components/landing/hero-scene'), { ssr: false })

export default function LoginPage() {
  const router = useRouter()
  const auth = useAuth()
  const reducedMotion = useReducedMotion() ?? false
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setNotice(null)
    if (!isSupabaseConfigured()) {
      setNotice('Supabase is not configured. Add the public project URL and publishable key to briefready-app/.env.local.')
      return
    }
    setSubmitting(true)
    try {
      await signInWithPassword(email.trim(), password)
      const nextParam = new URLSearchParams(window.location.search).get('next')
      router.push(nextParam && nextParam.startsWith('/') ? nextParam : '/projects')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Sign-in failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const enterDemo = () => {
    router.push('/workspace?demo=1')
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="hidden min-h-svh flex-col bg-[#0B1F3A] p-8 text-white lg:flex xl:p-10">
        <header className="shrink-0">
          <Logo href="/" />
        </header>

        <main className="flex min-h-0 flex-1 flex-col items-center">
          <div className="relative min-h-0 w-full flex-[0_0_72%]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 48%, rgba(29, 78, 216, 0.14) 0%, rgba(29, 78, 216, 0.05) 40%, transparent 72%)',
              }}
            />
            {reducedMotion ? (
              <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
                <div className="w-full max-w-[460px]">
                  <HeroFallback />
                </div>
              </div>
            ) : (
              <div className="absolute inset-0">
                <SceneBoundary
                  fallback={
                    <div className="flex h-full items-center justify-center overflow-hidden">
                      <div className="w-full max-w-[460px]">
                        <HeroFallback />
                      </div>
                    </div>
                  }
                >
                  <HeroScene variant="login" />
                </SceneBoundary>
              </div>
            )}
          </div>

          <div className="flex min-h-0 w-full flex-[0_0_23%] flex-col items-center justify-center px-1 text-center xl:-translate-y-1 2xl:-translate-y-2">
            <h1 className="max-w-[30rem] text-balance text-2xl font-semibold leading-tight tracking-tight xl:text-3xl">
              From scattered requests to structured clarity.
            </h1>
            <p className="mt-4 max-w-[28rem] text-sm leading-relaxed text-white/75 xl:text-base">
              Transform unclear client requirements into verified, actionable project briefs.
            </p>
          </div>
        </main>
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
              Sign in to access your saved projects and briefs.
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
                required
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
                  required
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

            {(notice || auth.error) && (
              <p role="alert" className="rounded-md border border-[#A15C00]/30 bg-[#A15C00]/10 p-2.5 text-xs text-[#A15C00]">
                {notice || auth.error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#0F172A] hover:bg-[#E2E8F0]/50"
            >
              {submitting ? 'Signing in…' : 'Sign in'}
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
