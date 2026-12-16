'use client'

import { useRef, useState } from 'react'
import { Cpu, FileText, Loader2, Mail, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react'
import type { AnalysisMode, IndustryId } from '@/lib/api'
import type { SourceRecord } from '@/lib/source-types'
import { sourceTypeLabel } from '@/lib/sources'
import { cn } from '@/lib/utils'

export function NewAnalysisView({
  projectName,
  onProjectNameChange,
  draftText,
  onDraftTextChange,
  mode,
  onModeChange,
  industryOverride,
  onIndustryOverrideChange,
  industryOptions,
  examples,
  analyzing,
  error,
  onLoadSample,
  onSubmit,
  sources,
  onAddFiles,
  onAddTextSource,
  onRemoveSource,
  onRetrySource,
  onFallbackToOffline,
}: {
  projectName: string
  onProjectNameChange: (name: string) => void
  draftText: string
  onDraftTextChange: (text: string) => void
  mode: AnalysisMode
  onModeChange: (mode: AnalysisMode) => void
  industryOverride: IndustryId | 'auto'
  onIndustryOverrideChange: (industry: IndustryId | 'auto') => void
  industryOptions: Array<{ id: IndustryId; name: string }>
  examples: Array<{ label: string; text: string }>
  analyzing: boolean
  error: string | null
  onLoadSample: () => void
  onSubmit: (e: React.FormEvent) => void
  sources: SourceRecord[]
  onAddFiles: (files: File[]) => void
  onAddTextSource: (name: string, content: string, type: 'text' | 'email') => void
  onRemoveSource: (id: string) => void
  onRetrySource: (id: string) => void
  onFallbackToOffline: () => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [sourcePanel, setSourcePanel] = useState<'text' | 'email' | null>(null)
  const [sourceName, setSourceName] = useState('')
  const [sourceContent, setSourceContent] = useState('')
  const [sourceError, setSourceError] = useState<string | null>(null)
  const openSourcePanel = (kind: 'text' | 'email') => {
    setSourcePanel((current) => (current === kind ? null : kind))
    setSourceName(kind === 'email' ? 'Client follow-up email' : 'Text source')
    setSourceContent('')
    setSourceError(null)
  }
  const submitTextSource = () => {
    if (!sourcePanel) return
    const content = sourceContent.trim()
    if (!content) {
      setSourceError('Paste source content first.')
      return
    }
    onAddTextSource(sourceName.trim() || (sourcePanel === 'email' ? 'Client email' : 'Text source'), content, sourcePanel)
    setSourcePanel(null)
    setSourceName('')
    setSourceContent('')
    setSourceError(null)
  }
  const readyCount = sources.filter((s) => s.status === 'ready').length
  const sourceCount = readyCount + (draftText.trim() ? 1 : 0)
  const isMulti = sources.length > 0

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Workspace / New Analysis</p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Start a new analysis</h2>
        <p className="text-sm text-muted-foreground">
          Paste a client email, chat message, or project request, or add PDF, DOCX and email sources to analyse them together.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-project-name" className="text-xs font-medium text-foreground">
            Project name <span className="text-muted-foreground">(optional)</span>
          </label>
          <input
            id="new-project-name"
            type="text"
            value={projectName}
            onChange={(e) => onProjectNameChange(e.target.value)}
            placeholder="e.g. Harbor & Pine Bakery Website"
            className="h-9 rounded-md border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-industry" className="text-xs font-medium text-foreground">
            Industry <span className="text-muted-foreground">(optional)</span>
          </label>
          <select
            id="new-industry"
            value={industryOverride}
            onChange={(e) => onIndustryOverrideChange(e.target.value === 'auto' ? 'auto' : e.target.value as IndustryId)}
            className="h-9 rounded-md border border-border bg-input px-3 text-sm text-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
          >
            <option value="auto">Detect automatically</option>
            {industryOptions.map((option) => (
              <option key={option.id} value={option.id}>{option.name}</option>
            ))}
          </select>
          <p className="text-[11px] text-muted-foreground">
            Automatic detection is recommended. A manual selection guides this analysis without changing the source request.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-foreground">Analysis mode</span>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Analysis mode">
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'ai'}
              onClick={() => onModeChange('ai')}
              className={cn(
                'flex flex-col gap-1 rounded-lg border p-3.5 text-left transition-colors',
                mode === 'ai'
                  ? 'border-[#1D4ED8] bg-[#DBEAFE]/35 ring-1 ring-[#1D4ED8]'
                  : 'border-border bg-input hover:border-[#94A3B8]',
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Sparkles className="size-3.5 text-[#1D4ED8]" aria-hidden="true" />
                Smart Analysis
              </span>
              <span className="text-[11px] leading-snug text-muted-foreground">
                Gemini proposes requirements, then the same evidence check verifies every quote. Sends request text to Gemini.
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={mode === 'deterministic'}
              onClick={() => onModeChange('deterministic')}
              className={cn(
                'flex flex-col gap-1 rounded-lg border p-3.5 text-left transition-colors',
                mode === 'deterministic'
                  ? 'border-[#1D4ED8] bg-[#DBEAFE]/35 ring-1 ring-[#1D4ED8]'
                  : 'border-border bg-input hover:border-[#94A3B8]',
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Cpu className="size-3.5 text-foreground" aria-hidden="true" />
                Offline Analysis
              </span>
              <span className="text-[11px] leading-snug text-muted-foreground">
                Fast, private, rule-based analysis. Runs locally in your browser with no API key.
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="new-request-text" className="text-xs font-medium text-foreground">
              Client request
            </label>
            <span className="font-mono text-[11px] text-muted-foreground">{draftText.length} / 4000</span>
          </div>
          <textarea
            id="new-request-text"
            rows={9}
            value={draftText}
            onChange={(e) => onDraftTextChange(e.target.value)}
            placeholder="Paste the client's email, chat message, or brief here..."
            className="w-full rounded-md border border-border bg-input p-3.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-input/40 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-foreground">Project documents and email sources</p>
              <p className="text-[11px] text-muted-foreground">Supported formats: PDF, DOCX and .eml. You can also paste an email below.</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.eml"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? [])
                  if (files.length > 0) onAddFiles(files)
                  e.target.value = ''
                }}
              />
              <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground hover:bg-accent">
                <Plus className="size-3.5" aria-hidden="true" /> Browse files
              </button>
              <button
                type="button"
                onClick={() => openSourcePanel('text')}
                aria-expanded={sourcePanel === 'text'}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground hover:bg-accent"
              >
                <FileText className="size-3.5" aria-hidden="true" /> Add text source
              </button>
              <button
                type="button"
                onClick={() => openSourcePanel('email')}
                aria-expanded={sourcePanel === 'email'}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground hover:bg-accent"
              >
                <Mail className="size-3.5" aria-hidden="true" /> Add email source
              </button>
            </div>
          </div>

          {sourcePanel && (
            <div className="flex flex-col gap-2 rounded-md border border-border bg-card p-3">
              <label htmlFor="new-source-name" className="text-[11px] font-medium text-foreground">
                {sourcePanel === 'email' ? 'Email source name' : 'Source name'}
              </label>
              <input
                id="new-source-name"
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder={sourcePanel === 'email' ? 'Client follow-up email' : 'Text source'}
                className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-[#1D4ED8] focus:outline-none"
              />
              <label htmlFor="new-source-content" className="text-[11px] font-medium text-foreground">
                {sourcePanel === 'email' ? 'Email content (Subject, From, To, Date, body)' : 'Source text'}
              </label>
              <textarea
                id="new-source-content"
                rows={sourcePanel === 'email' ? 7 : 4}
                value={sourceContent}
                onChange={(e) => setSourceContent(e.target.value)}
                placeholder={sourcePanel === 'email' ? 'Subject: ...\nFrom: ...\nTo: ...\n\nEmail body...' : 'Paste source text...'}
                className="w-full rounded-md border border-border bg-background p-2.5 text-xs leading-relaxed text-foreground focus:border-[#1D4ED8] focus:outline-none"
              />
              {sourceError && <p role="alert" className="text-[11px] text-[#B4233A]">{sourceError}</p>}
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setSourcePanel(null)} className="h-8 rounded-md border border-border bg-card px-3 text-[11px] font-medium text-foreground hover:bg-accent">Cancel</button>
                <button type="button" onClick={submitTextSource} className="h-8 rounded-md bg-[#1D4ED8] px-3 text-[11px] font-medium text-white hover:bg-[#1E40AF]">
                  {sourcePanel === 'email' ? 'Add email source' : 'Add text source'}
                </button>
              </div>
            </div>
          )}

          {sources.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">No extra sources yet. The text above is analysed as a single source.</p>
          ) : (
            <ul className="space-y-1.5">
              <li className="text-[11px] font-medium text-muted-foreground">Added sources ({sources.length}{draftText.trim() ? ' + pasted request' : ''})</li>
              {sources.map((source) => (
                <li key={source.id} className="flex items-start justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-foreground">
                      <span className="truncate">{source.name}</span>
                      <span className="rounded bg-[#EEF4FC] px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#315C91] dark:bg-white/10 dark:text-blue-200">{sourceTypeLabel(source.type)}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {source.status === 'ready' && 'Ready for analysis'}
                      {source.status === 'processing' && 'Extracting text...'}
                      {source.status === 'error' && (source.error || 'Extraction failed')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {source.status === 'error' && (
                      <button type="button" onClick={() => onRetrySource(source.id)} className="rounded border border-border bg-card px-2 py-1 text-[10px] font-medium text-foreground hover:bg-accent">Retry</button>
                    )}
                    <button type="button" onClick={() => onRemoveSource(source.id)} aria-label={`Remove ${source.name}`} className="rounded p-1 text-muted-foreground hover:text-destructive"><X className="size-3.5" aria-hidden="true" /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {examples.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">Examples:</span>
            {examples.map((ex, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onDraftTextChange(ex.text)}
                className="rounded border border-border bg-input px-2.5 py-1 text-[11px] text-foreground hover:border-[#1D4ED8] hover:bg-accent"
              >
                {ex.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#B4233A]/30 bg-[#B4233A]/10 px-3 py-2 text-xs text-[#B4233A]">
            <span>{error}</span>
            {mode === 'ai' && (
              <button
                type="button"
                disabled={analyzing}
                onClick={onFallbackToOffline}
                className="rounded border border-[#B4233A]/40 bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-input disabled:opacity-50"
              >
                {analyzing ? 'Running Offline Analysis…' : 'Use Offline Analysis instead'}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLoadSample}
              disabled={analyzing}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-input disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Load sample
            </button>
            <button
              type="button"
              onClick={() => onDraftTextChange('')}
              disabled={analyzing}
              className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              Clear
            </button>
          </div>

          <button
            type="submit"
            disabled={analyzing || sourceCount === 0 || (isMulti ? false : draftText.length > 4000)}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[#1D4ED8] px-5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
          >
            {analyzing && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {analyzing
              ? 'Analysing...'
              : isMulti
                ? `Analyze All Sources (${sourceCount})`
                : 'Analyse Request'}
          </button>
        </div>
      </form>
    </div>
  )
}
