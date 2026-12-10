'use client'

import { useState } from 'react'
import type { DemoSession } from '@/lib/auth-service'
import type { Project, UserPreferences, UserProfile } from '@/lib/models'

export function ProfileView({
  session,
  projects,
  onSaveProfile,
}: {
  session: DemoSession
  projects: Project[]
  onSaveProfile: (patch: Partial<UserProfile> & { name?: string }) => void
}) {
  const [name, setName] = useState(session.user.name)
  const [profession, setProfession] = useState(session.profile.profession)
  const [businessName, setBusinessName] = useState(session.profile.businessName)
  const [bio, setBio] = useState(session.profile.bio)
  const [saved, setSaved] = useState(false)

  const totalReqs = projects.reduce((n, p) => n + p.analysisResult.items.length, 0)
  const resolvedQuestions = projects.reduce((n, p) => n + p.clarificationLog.length, 0)
  const readyProjects = projects.filter((p) => p.readinessLabel !== 'Clarification required').length

  const initials = session.user.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="flex size-14 items-center justify-center rounded-full bg-[#0B1F3A] text-base font-semibold text-white">
          {initials}
        </div>
        <div>
          <h2 className="text-lg font-semibold text-[#0B1F3A]">{session.user.name}</h2>
          <p className="text-xs text-[#64748B]">
            {session.profile.profession} · {session.profile.businessName} · Member since {session.user.createdAt}
          </p>
        </div>
      </div>

      {/* Derived Activity Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
          <p className="text-xs text-[#64748B]">Total projects</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#0B1F3A]">{projects.length}</p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
          <p className="text-xs text-[#64748B]">Requirements reviewed</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#0B1F3A]">{totalReqs}</p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
          <p className="text-xs text-[#64748B]">Clarifications logged</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#0B1F3A]">{resolvedQuestions}</p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
          <p className="text-xs text-[#64748B]">Ready for review</p>
          <p className="mt-1 font-mono text-lg font-semibold text-[#1F8A4C]">{readyProjects}</p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSaveProfile({ name, profession, businessName, bio })
          setSaved(true)
          setTimeout(() => setSaved(false), 1600)
        }}
        className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5"
      >
        <h3 className="text-sm font-semibold text-[#0B1F3A]">Personal &amp; studio details (Demo session)</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="prof-name" className="text-xs font-medium text-[#0F172A]">Full name</label>
            <input
              id="prof-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prof-role" className="text-xs font-medium text-[#0F172A]">Profession</label>
            <input
              id="prof-role"
              type="text"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prof-biz" className="text-xs font-medium text-[#0F172A]">Business / studio name</label>
            <input
              id="prof-biz"
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prof-email" className="text-xs font-medium text-[#0F172A]">Email (read-only in demo)</label>
            <input
              id="prof-email"
              type="email"
              value={session.user.email}
              disabled
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F1F5F9] px-3 text-sm text-[#64748B]"
            />
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="prof-bio" className="text-xs font-medium text-[#0F172A]">Bio</label>
          <textarea
            id="prof-bio"
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-sm text-[#0F172A]"
          />
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className="h-8 rounded-md bg-[#1D4ED8] px-4 text-xs font-medium text-white hover:bg-[#1E40AF]">
            Save profile
          </button>
          {saved && <span className="text-xs text-[#1F8A4C]">Saved to demo session</span>}
        </div>
      </form>
    </div>
  )
}

export function PreferencesView({
  preferences,
  onSavePreferences,
}: {
  preferences: UserPreferences
  onSavePreferences: (patch: Partial<UserPreferences>) => void
}) {
  return (
    <div className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
      <h2 className="text-base font-semibold text-[#0B1F3A]">Workspace preferences</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="pref-engine" className="text-xs font-medium text-[#0F172A]">Default analysis engine</label>
          <select
            id="pref-engine"
            value={preferences.defaultAnalysisEngine}
            onChange={(e) => onSavePreferences({ defaultAnalysisEngine: e.target.value as 'deterministic' | 'ai' })}
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
          >
            <option value="deterministic">Deterministic (Offline)</option>
            <option value="ai">AI-Assisted (FastAPI)</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="pref-wording" className="text-xs font-medium text-[#0F172A]">Default question wording</label>
          <select
            id="pref-wording"
            value={preferences.preferredQuestionWording}
            onChange={(e) => onSavePreferences({ preferredQuestionWording: e.target.value as 'technical' | 'client' })}
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
          >
            <option value="technical">Technical</option>
            <option value="client">Client-friendly</option>
          </select>
        </div>
      </div>
    </div>
  )
}

export function AccountSettingsView({
  session,
  onResetDemoData,
  onSignOut,
}: {
  session: DemoSession
  onResetDemoData: () => void
  onSignOut: () => void
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <h2 className="text-base font-semibold text-[#0B1F3A]">Account &amp; security</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Signed in as <strong>{session.user.email}</strong> (Demo mode — no production database connected).
        </p>
        <p className="mt-2 rounded border border-[#A15C00]/30 bg-[#A15C00]/10 p-2.5 text-xs text-[#A15C00]">
          Email changes, password updates, and multi-device session sync are unavailable in demo mode.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white p-5">
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Reset all demo projects and local history?')) onResetDemoData()
          }}
          className="h-8 rounded-md border border-[#B4233A]/40 px-3 text-xs font-medium text-[#B4233A] hover:bg-[#B4233A]/10"
        >
          Reset Demo Data
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="h-8 rounded-md bg-[#0B1F3A] px-3.5 text-xs font-medium text-white hover:bg-[#0B1F3A]/90"
        >
          Sign Out
        </button>
      </div>
    </div>
  )
}
