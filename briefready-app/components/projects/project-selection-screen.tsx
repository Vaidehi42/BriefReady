'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FolderKanban, Loader2, LogOut, Plus, Settings, AlertCircle } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { useAuth } from '@/components/auth/auth-provider'
import { getDemoSession, signOut, signOutDemo } from '@/lib/auth-service'
import { getDeterministicSample } from '@/lib/deterministic-engine'
import { listProjects, upsertSampleProject } from '@/lib/project-service'
import type { Project } from '@/lib/models'
import { loadCloudProjects } from '@/lib/supabase/project-repository'
import { describePersistenceError } from '@/lib/persistence-error'

type CloudProject = Awaited<ReturnType<typeof loadCloudProjects>>[number] | Project

const TILE_PASTELS = [
  'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]',
  'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]',
  'bg-[#FEFCE8] border-[#FEF08A] text-[#713F12]',
  'bg-[#F5F3FF] border-[#DDD6FE] text-[#4C1D95]',
  'bg-[#FFF1F2] border-[#FECDD3] text-[#881337]',
]

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'PR'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export function ProjectSelectionScreen() {
  const router = useRouter()
  const auth = useAuth()
  const [isDemo, setIsDemo] = useState<boolean | null>(null)
  const [projects, setProjects] = useState<CloudProject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setIsDemo(new URLSearchParams(window.location.search).get('demo') === '1')
  }, [])

  useEffect(() => {
    if (isDemo === null) return
    if (isDemo) {
      const demoSession = getDemoSession()
      const sample = getDeterministicSample()
      upsertSampleProject({
        ownerId: demoSession.user.id,
        analysis: sample,
        readinessLabel: 'Clarification required',
        deliverables: sample.deliverables_checklist.map((label) => ({
          label,
          checked: false,
          source: 'confirmed' as const,
        })),
      })
      setProjects(listProjects(demoSession.user.id, false))
      setError(null)
      setLoading(false)
      return
    }

    if (auth.loading) return
    if (!auth.session) {
      router.replace('/login')
      return
    }

    let active = true
    setLoading(true)
    setError(null)
    void loadCloudProjects(auth.session.user.id)
      .then((list) => {
        if (!active) return
        setProjects(list.filter((p) => !p.archivedAt))
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(describePersistenceError(err, 'Unable to load your projects.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [isDemo, auth.loading, auth.session, router])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const activeSession = isDemo ? getDemoSession() : auth.session
  const firstName = activeSession?.user.name?.trim().split(/\s+/)[0] || 'there'
  const userInitials = getInitials(activeSession?.user.name || 'User')

  const handleSignOut = async () => {
    setMenuOpen(false)
    if (isDemo) {
      signOutDemo()
      router.replace('/login')
      return
    }
    await signOut()
    router.replace('/login')
  }

  if (isDemo === null || (!isDemo && (auth.loading || (!auth.session && !error)))) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white text-[#0F172A]">
        <Loader2 className="size-7 animate-spin text-[#1D4ED8]" aria-hidden="true" />
        <p className="mt-3 text-sm text-[#64748B]">Loading your projects...</p>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0F172A]">
      {/* Top Bar */}
      <header className="flex h-16 items-center justify-between px-6 md:px-12">
        <Logo href="/" />

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Account menu"
            aria-expanded={menuOpen}
            className="flex size-9 items-center justify-center rounded-full bg-[#0B1F3A] text-xs font-semibold text-white transition hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:ring-offset-2"
          >
            {userInitials}
          </button>

          {menuOpen && (
            <div className="absolute right-0 z-30 mt-2 w-60 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
              <div className="border-b border-[#F1F5F9] px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-[#0F172A]">{activeSession?.user.name}</p>
                <p className="truncate text-xs text-[#64748B]">{activeSession?.user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  router.push(isDemo ? '/workspace?demo=1&tab=profile' : '/workspace?tab=profile')
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#334155] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <Settings className="size-3.5 text-[#64748B]" aria-hidden="true" />
                Profile settings
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#DC2626] transition hover:bg-[#FEF2F2]"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Centered Selection Area */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 py-12">
        <div className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-[#0B1F3A] md:text-4xl">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-2.5 text-base text-[#64748B]">
            Which project are we working on today?
          </p>
        </div>

        {loading ? (
          <div className="mt-12 flex flex-col items-center gap-3 py-10">
            <Loader2 className="size-6 animate-spin text-[#1D4ED8]" aria-hidden="true" />
            <p className="text-sm text-[#64748B]">Fetching your saved projects...</p>
          </div>
        ) : error ? (
          <div className="mt-10 flex max-w-md flex-col items-center rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-6 text-center">
            <AlertCircle className="size-6 text-[#E11D48]" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-[#881337]">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8]"
            >
              Retry
            </button>
          </div>
        ) : projects.length === 0 ? (
          <div className="mt-12 flex flex-col items-center text-center">
            <p className="mb-6 max-w-md text-sm text-[#64748B]">
              You don&apos;t have any saved projects yet. Start your first analysis to turn a client request into a verified project brief.
            </p>
            <button
              type="button"
              onClick={() => router.push(isDemo ? '/workspace?demo=1&tab=new-analysis' : '/workspace?tab=new-analysis')}
              className="group flex size-48 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#93C5FD] bg-[#EFF6FF]/60 p-5 text-center transition duration-200 hover:-translate-y-1 hover:border-[#1D4ED8] hover:bg-[#EFF6FF] hover:shadow-md"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-[#0B1F3A] text-white transition group-hover:bg-[#1D4ED8]">
                <Plus className="size-6" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-[#0B1F3A]">Create First Project</span>
            </button>
          </div>
        ) : (
          <div className="mt-12 flex flex-wrap items-center justify-center gap-6">
            {projects.map((project, idx) => {
              const pastel = TILE_PASTELS[idx % TILE_PASTELS.length]
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => router.push(isDemo ? `/workspace?demo=1&project=${encodeURIComponent(project.id)}` : `/workspace?project=${encodeURIComponent(project.id)}`)}
                  className="group flex w-44 flex-col items-center text-center focus:outline-none sm:w-48"
                >
                  <div
                    className={`flex size-44 flex-col items-center justify-center rounded-2xl border p-4 transition duration-200 group-hover:-translate-y-1 group-hover:border-[#1D4ED8] group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-[#1D4ED8] sm:size-48 ${pastel}`}
                  >
                    <span className="text-3xl font-bold tracking-tight">
                      {getInitials(project.name)}
                    </span>
                    <span className="mt-2 rounded-full bg-white/80 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#334155]">
                      {project.analysisResult.items.length} reqs
                    </span>
                  </div>
                  <span className="mt-3 line-clamp-1 text-sm font-semibold text-[#0F172A] group-hover:text-[#1D4ED8]">
                    {project.name}
                  </span>
                  <span className="mt-0.5 text-xs text-[#64748B]">
                    Edited {project.updatedAt}
                  </span>
                </button>
              )
            })}

            {/* New Project Tile */}
            <button
              type="button"
              onClick={() => router.push(isDemo ? '/workspace?demo=1&tab=new-analysis' : '/workspace?tab=new-analysis')}
              className="group flex w-44 flex-col items-center text-center focus:outline-none sm:w-48"
            >
              <div className="flex size-44 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 transition duration-200 group-hover:-translate-y-1 group-hover:border-[#1D4ED8] group-hover:bg-[#EFF6FF] group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-[#1D4ED8] sm:size-48">
                <span className="flex size-12 items-center justify-center rounded-full bg-[#E2E8F0] text-[#0B1F3A] transition group-hover:bg-[#1D4ED8] group-hover:text-white">
                  <Plus className="size-6" aria-hidden="true" />
                </span>
              </div>
              <span className="mt-3 text-sm font-semibold text-[#334155] group-hover:text-[#1D4ED8]">
                New Project
              </span>
              <span className="mt-0.5 text-xs text-[#64748B]">
                Start a new analysis
              </span>
            </button>
          </div>
        )}

        {projects.length > 0 && (
          <div className="mt-12">
            <button
              type="button"
              onClick={() => router.push(isDemo ? '/workspace?demo=1&tab=projects' : '/workspace?tab=projects')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#475569] transition hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <FolderKanban className="size-3.5" aria-hidden="true" />
              Manage Projects
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
