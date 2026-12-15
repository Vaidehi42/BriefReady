'use client'

import { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import { sourceTypeLabel } from '@/lib/sources'
import type { SourceRecord, SourceType } from '@/lib/source-types'
import { cn } from '@/lib/utils'

export function SourceLibrary({
  sources,
  analysis,
  reanalysisNeeded,
  reanalyzing,
  onAddFiles,
  onAddText,
  onRename,
  onRemove,
  onReanalyze,
  onSelectRequirement,
}: {
  sources: SourceRecord[]
  analysis: AnalyzeResponse | null
  reanalysisNeeded: boolean
  reanalyzing: boolean
  onAddFiles: (files: File[]) => void
  onAddText: (name: string, content: string, type: 'text' | 'email') => void
  onRename: (id: string, name: string) => void
  onRemove: (id: string) => void
  onReanalyze: () => void
  onSelectRequirement: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | SourceType>('all')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [addMode, setAddMode] = useState<'none' | 'text' | 'email'>('none')
  const [newName, setNewName] = useState('')
  const [newContent, setNewContent] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const linkedBySource = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const item of analysis?.items ?? []) {
      const refs = item.source_refs ?? []
      for (const ref of refs) {
        if (!map[ref.source_id]) map[ref.source_id] = []
        if (!map[ref.source_id].includes(item.id)) map[ref.source_id].push(item.id)
      }
    }
    return map
  }, [analysis])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return sources.filter((source) => {
      if (typeFilter !== 'all' && source.type !== typeFilter) return false
      if (q && !`${source.name} ${source.content}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [sources, query, typeFilter])

  const preview = sources.find((s) => s.id === previewId) ?? null
  const readyCount = sources.filter((s) => s.status === 'ready').length
  const errorCount = sources.filter((s) => s.status === 'error').length

  const submitText = (event: React.FormEvent) => {
    event.preventDefault()
    const content = newContent.trim()
    if (!content) {
      setAddError('Add some content first.')
      return
    }
    const label = newName.trim() || (addMode === 'email' ? 'Client email' : 'Text source')
    onAddText(label, content, addMode === 'email' ? 'email' : 'text')
    setNewName('')
    setNewContent('')
    setAddError(null)
    setAddMode('none')
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <section className="relative overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-[11px] font-medium text-blue-100/85">
              <span>Projects</span><span aria-hidden="true">›</span><span className="text-white">Source Library</span>
            </nav>
            <h1 className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Source Library</h1>
            <p className="mt-1 text-[13px] leading-snug text-blue-50/90">
              Manage PDF, DOCX, email and text sources. Every requirement keeps its original source reference.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-300/20 bg-[#0649F5] px-3 text-xs font-semibold text-white hover:bg-[#1558FF]"
            >
              <FileUp className="size-4" aria-hidden="true" /> Add files
            </button>
            <button
              type="button"
              onClick={() => setAddMode('text')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/15"
            >
              <Plus className="size-3.5" aria-hidden="true" /> Text
            </button>
            <button
              type="button"
              onClick={() => setAddMode('email')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/15"
            >
              <Mail className="size-3.5" aria-hidden="true" /> Email
            </button>
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 dark:border-white/10 dark:bg-card">
          <FileText className="size-5 text-[#315C91]" aria-hidden="true" />
          <div><p className="font-mono text-xl font-bold text-foreground">{sources.length}</p><p className="text-[11px] text-muted-foreground">Total sources</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 dark:border-white/10 dark:bg-card">
          <CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" />
          <div><p className="font-mono text-xl font-bold text-foreground">{readyCount}</p><p className="text-[11px] text-muted-foreground">Ready for analysis</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-[12px] border border-[#DCE5F2] bg-white px-3.5 py-3 dark:border-white/10 dark:bg-card">
          <AlertTriangle className="size-5 text-amber-600" aria-hidden="true" />
          <div><p className="font-mono text-xl font-bold text-foreground">{errorCount}</p><p className="text-[11px] text-muted-foreground">Failed extraction</p></div>
        </div>
      </div>

      {reanalysisNeeded && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          <span>Sources changed. Reanalyse the project so requirements and evidence match the current sources.</span>
          <button
            type="button"
            onClick={onReanalyze}
            disabled={reanalyzing || readyCount === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
          >
            {reanalyzing ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
            {reanalyzing ? 'Reanalysing...' : 'Analyse all sources'}
          </button>
        </div>
      )}

      {addMode !== 'none' && (
        <form onSubmit={submitText} className="flex flex-col gap-2 rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Add {addMode === 'email' ? 'email source' : 'text source'}</h2>
            <button type="button" onClick={() => setAddMode('none')} aria-label="Close" className="text-muted-foreground hover:text-foreground"><X className="size-4" aria-hidden="true" /></button>
          </div>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={addMode === 'email' ? 'e.g. Client follow-up email' : 'e.g. Supplier notes'}
            className="h-9 rounded-md border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
          <textarea
            rows={5}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder={addMode === 'email' ? 'Paste the email subject, sender and body...' : 'Paste the source text...'}
            className="w-full rounded-md border border-border bg-input p-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
          {addError && <p className="text-xs text-destructive" role="alert">{addError}</p>}
          <div className="flex justify-end">
            <button type="submit" className="inline-flex h-9 items-center rounded-md bg-[#1D4ED8] px-4 text-xs font-medium text-white hover:bg-[#1E40AF]">Add source</button>
          </div>
        </form>
      )}

      <div className="rounded-[14px] border border-[#DCE5F2] bg-white shadow-[0_3px_12px_rgba(13,31,54,0.05)] dark:border-white/10 dark:bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <label className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sources, content or names..."
              aria-label="Search sources"
              className="h-9 w-full rounded-lg border border-border bg-input pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground"
            />
          </label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | SourceType)}
            aria-label="Filter by source type"
            className="h-9 rounded-lg border border-border bg-input px-3 text-xs text-foreground"
          >
            <option value="all">All types</option>
            <option value="pdf">PDF</option>
            <option value="docx">DOCX</option>
            <option value="email">Email</option>
            <option value="text">Text</option>
          </select>
        </div>

        {sources.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-foreground">No sources added yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Add a PDF, DOCX, email or text source. Existing single-input projects remain available as one text source.</p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-muted-foreground">No sources match the current search.</p>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((source) => {
              const linked = linkedBySource[source.id] ?? source.linkedRequirementIds ?? []
              return (
                <li key={source.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {source.type === 'email' ? <Mail className="size-3.5 text-[#315C91]" aria-hidden="true" /> : <FileText className="size-3.5 text-[#315C91]" aria-hidden="true" />}
                      {editingId === source.id ? (
                        <form
                          className="flex items-center gap-1.5"
                          onSubmit={(e) => {
                            e.preventDefault()
                            if (editName.trim()) onRename(source.id, editName.trim())
                            setEditingId(null)
                          }}
                        >
                          <input
                            autoFocus
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="Source name"
                            className="h-7 rounded border border-border bg-input px-2 text-xs text-foreground"
                          />
                          <button type="submit" className="rounded bg-[#1D4ED8] px-2 py-1 text-[11px] font-medium text-white">Save</button>
                          <button type="button" onClick={() => setEditingId(null)} className="text-[11px] text-muted-foreground">Cancel</button>
                        </form>
                      ) : (
                        <p className="truncate text-sm font-semibold text-foreground">{source.name}</p>
                      )}
                      <span className="rounded bg-[#EEF4FC] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#315C91] dark:bg-white/10 dark:text-blue-200">{sourceTypeLabel(source.type)}</span>
                      {source.status === 'ready' && <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">Ready for analysis</span>}
                      {source.status === 'processing' && <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-700"><Loader2 className="size-3 animate-spin" aria-hidden="true" /> Processing</span>}
                      {source.status === 'error' && <span className="text-[10px] font-medium text-destructive">Extraction failed</span>}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {source.id} · Added {new Date(source.createdAt).toLocaleString()} · {source.content.length.toLocaleString()} characters
                      {linked.length > 0 ? ` · ${linked.length} linked requirement${linked.length === 1 ? '' : 's'}` : ' · No linked requirements yet'}
                    </p>
                    {source.status === 'error' && source.error && (
                      <p className="mt-1 text-[11px] text-destructive">{source.error}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1">
                    <button type="button" onClick={() => setPreviewId(previewId === source.id ? null : source.id)} className="inline-flex h-7 items-center gap-1 rounded border border-border bg-card px-2 text-[11px] text-foreground hover:bg-accent">
                      <Eye className="size-3" aria-hidden="true" /> Preview
                    </button>
                    <button type="button" onClick={() => { setEditingId(source.id); setEditName(source.name) }} className="inline-flex h-7 items-center gap-1 rounded border border-border bg-card px-2 text-[11px] text-foreground hover:bg-accent">
                      <Pencil className="size-3" aria-hidden="true" /> Rename
                    </button>
                    <button type="button" onClick={() => onRemove(source.id)} className="inline-flex h-7 items-center gap-1 rounded border border-destructive/30 bg-card px-2 text-[11px] text-destructive hover:bg-destructive/10">
                      <Trash2 className="size-3" aria-hidden="true" /> Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {preview && (
        <section className="rounded-[14px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Preview: {preview.name}</h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Extracted content. Quotations and locators come from this source.</p>
            </div>
            <button type="button" onClick={() => setPreviewId(null)} aria-label="Close preview" className="text-muted-foreground hover:text-foreground"><X className="size-4" aria-hidden="true" /></button>
          </div>
          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-input p-3 text-xs leading-relaxed text-foreground">{preview.content || preview.error || 'No text extracted.'}</pre>
          {(linkedBySource[preview.id] ?? []).length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Linked requirements</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(linkedBySource[preview.id] ?? []).map((reqId) => (
                  <button key={reqId} type="button" onClick={() => onSelectRequirement(reqId)} className="rounded border border-border bg-card px-2 py-1 text-[11px] text-primary hover:bg-accent">{reqId}</button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <p className={cn('text-[11px]', 'text-muted-foreground')}>
        Removing a source marks requirements that depended only on it as Unclear. Reanalyse to refresh the project from the remaining sources.
      </p>
    </div>
  )
}
