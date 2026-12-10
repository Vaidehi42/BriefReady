'use client'

import { Loader2, RotateCcw } from 'lucide-react'
import type { AnalysisMode } from '@/lib/api'

export function NewAnalysisView({
  projectName,
  onProjectNameChange,
  draftText,
  onDraftTextChange,
  mode,
  onModeChange,
  examples,
  analyzing,
  error,
  onLoadSample,
  onSubmit,
}: {
  projectName: string
  onProjectNameChange: (name: string) => void
  draftText: string
  onDraftTextChange: (text: string) => void
  mode: AnalysisMode
  onModeChange: (mode: AnalysisMode) => void
  examples: Array<{ label: string; text: string }>
  analyzing: boolean
  error: string | null
  onLoadSample: () => void
  onSubmit: (e: React.FormEvent) => void
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#64748B]">Workspace / New Analysis</p>
        <h2 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">Start a new analysis</h2>
        <p className="text-sm text-[#64748B]">
          Paste a client email, chat message, or project request to extract verified requirements, contradictions, and clarification questions.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-project-name" className="text-xs font-medium text-[#0F172A]">
              Project name <span className="text-[#94A3B8]">(optional)</span>
            </label>
            <input
              id="new-project-name"
              type="text"
              value={projectName}
              onChange={(e) => onProjectNameChange(e.target.value)}
              placeholder="e.g. Harbor & Pine Bakery Website"
              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-analysis-mode" className="text-xs font-medium text-[#0F172A]">
              Analysis engine
            </label>
            <select
              id="new-analysis-mode"
              value={mode}
              onChange={(e) => onModeChange(e.target.value as AnalysisMode)}
              className="h-9 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            >
              <option value="deterministic">Deterministic rule engine (Offline, no credentials)</option>
              <option value="ai">AI-Assisted (FastAPI + Gemini)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="new-request-text" className="text-xs font-medium text-[#0F172A]">
              Client request
            </label>
            <span className="font-mono text-[11px] text-[#64748B]">{draftText.length} / 4000</span>
          </div>
          <textarea
            id="new-request-text"
            rows={9}
            value={draftText}
            onChange={(e) => onDraftTextChange(e.target.value)}
            placeholder="Paste the client's email, chat message, or brief here..."
            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>

        {examples.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[#64748B]">Examples:</span>
            {examples.map((ex, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onDraftTextChange(ex.text)}
                className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] text-[#0F172A] hover:border-[#1D4ED8] hover:bg-[#DBEAFE]/40"
              >
                {ex.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-[#B4233A]/30 bg-[#B4233A]/10 px-3 py-2 text-xs text-[#B4233A]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLoadSample}
              disabled={analyzing}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Load sample
            </button>
            <button
              type="button"
              onClick={() => onDraftTextChange('')}
              disabled={analyzing}
              className="inline-flex h-9 items-center rounded-md border border-[#E2E8F0] bg-white px-3 text-xs text-[#64748B] hover:text-[#0F172A] disabled:opacity-50"
            >
              Clear
            </button>
          </div>

          <button
            type="submit"
            disabled={analyzing || !draftText.trim() || draftText.length > 4000}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[#1D4ED8] px-5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
          >
            {analyzing && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {analyzing ? 'Analysing request...' : 'Analyse Request'}
          </button>
        </div>
      </form>
    </div>
  )
}
