'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, FolderKanban, Loader2, LogOut } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { useAuth } from '@/components/auth/auth-provider'
import { signOut } from '@/lib/auth-service'
import { loadClientSharedProjects, type PublishedBrief } from '@/lib/supabase/client-portal-repository'

export default function ClientProjectsPage() {
  const router = useRouter()
  const auth = useAuth()
  const [briefs, setBriefs] = useState<PublishedBrief[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (auth.loading) return
    if (!auth.session) {
      router.replace('/login?next=%2Fclient%2Fprojects')
      return
    }
    let active = true
    setLoading(true)
    void loadClientSharedProjects()
      .then((list) => {
        if (active) setBriefs(list)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load shared projects.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [auth.loading, auth.session, router])

  if (auth.loading || loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white text-[#0F172A]">
        <Loader2 className="size-6 animate-spin text-[#1D4ED8]" aria-hidden="true" />
        <p className="mt-3 text-sm text-[#64748B]">Loading shared projects...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-6 md:px-10">
        <div className="flex items-center gap-3">
          <Logo href="/" />
          <span className="rounded-full bg-[#DBEAFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
            Client Portal
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push('/projects')}
            className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
          >
            Freelancer View
          </button>
          <button
            type="button"
            onClick={async () => {
              await signOut()
              router.replace('/login')
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-[#0B1F3A]">Shared with you</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Select a project to review its published brief, answer clarification questions, or request scope changes.
        </p>

        {error && (
          <div className="mt-6 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-sm text-[#881337]">
            {error}
          </div>
        )}

        {briefs.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
            <FolderKanban className="mx-auto size-8 text-[#94A3B8]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#0F172A]">No shared projects yet</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Ask your freelancer for a BriefReady invitation link to collaborate on a project.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {briefs.map((brief) => (
              <button
                key={brief.id}
                type="button"
                onClick={() => router.push(`/client/projects/${brief.projectId}`)}
                className="group flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#1D4ED8] hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D4ED8]">
                      v{brief.versionNumber}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {new Date(brief.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h2 className="mt-3 text-base font-semibold text-[#0F172A] group-hover:text-[#1D4ED8]">
                    {brief.title}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{brief.objective || brief.scopeSummary}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3 text-xs font-medium text-[#1D4ED8]">
                  <span>{brief.requirements.length} requirements</span>
                  <span className="inline-flex items-center gap-1">
                    Open <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
