'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GitCompareArrows,
  History,
  Loader2,
  Save,
} from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import {
  compareScope,
  formatScopeChangeReport,
  type FreelancerDecision,
  type ScopeChangeClassification,
  type ScopeComparisonMode,
  type ScopeComparisonResult,
} from '@/lib/scope-comparison'
import {
  loadScopeComparisons,
  saveScopeComparison,
  updateScopeComparisonDecisions,
  type SavedScopeComparison,
} from '@/lib/supabase/scope-repository'
import { cn } from '@/lib/utils'

const ALL_CLASSIFICATIONS: ScopeChangeClassification[] = [
  'Added',
  'Modified',
  'Explicitly Removed',
  'Unchanged',
  'Not Mentioned in Update',
  'Requires Clarification',
]

const DECISIONS: FreelancerDecision[] = [
  'Pending review',
  'Accept',
  'Reject',
  'Negotiate',
  'Request clarification',
]

const BADGE_CLASS: Record<ScopeChangeClassification, string> = {
  Added: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  Modified: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  'Explicitly Removed': 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  Unchanged: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  'Not Mentioned in Update': 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20',
  'Requires Clarification': 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
}

export interface ScopeChangesProps {
  baseline: AnalyzeResponse
  projectId?: string | null
  projectName?: string
  baselineVersion?: string
  lastSavedAt?: string
  ownerId?: string | null
  isDemo?: boolean
}

export function ScopeChanges({
  baseline,
  projectId = null,
  projectName = 'Active Project',
  baselineVersion = 'v1',
  lastSavedAt = 'Unsaved session',
  ownerId = null,
  isDemo = true,
}: ScopeChangesProps) {
  const [updateText, setUpdateText] = useState('')
  const [updateMode, setUpdateMode] = useState<ScopeComparisonMode>('incremental')
  const [result, setResult] = useState<ScopeComparisonResult | null>(null)
  const [activeFilter, setActiveFilter] = useState<ScopeChangeClassification | 'All'>('All')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [includeNotesInReport, setIncludeNotesInReport] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [savedHistory, setSavedHistory] = useState<SavedScopeComparison[]>([])
  const [activeComparisonId, setActiveComparisonId] = useState<string | null>(null)

  const canPersist = Boolean(!isDemo && projectId && ownerId)
  const storageKey = `briefready:scope-changes:${projectId ?? 'demo'}`
  const hydratedKeyRef = useRef<string | null>(null)

  // Restore/reset state when switching projects or refreshing
  useEffect(() => {
    hydratedKeyRef.current = null
    setActiveComparisonId(null)
    setActiveFilter('All')
    setExpandedIds({})
    setError(null)
    setSaveMessage(null)

    try {
      const raw = window.localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          updateText?: string
          updateMode?: ScopeComparisonMode
          result?: ScopeComparisonResult | null
        }
        setUpdateText(parsed.updateText ?? '')
        setUpdateMode(parsed.updateMode ?? 'incremental')
        setResult(parsed.result ?? null)
      } else {
        setUpdateText('')
        setUpdateMode('incremental')
        setResult(null)
      }
    } catch {
      setUpdateText('')
      setUpdateMode('incremental')
      setResult(null)
    } finally {
      hydratedKeyRef.current = storageKey
    }

    if (!canPersist || !projectId) {
      setSavedHistory([])
      return
    }
    void loadScopeComparisons(projectId)
      .then((list) => {
        setSavedHistory(list)
        if (list.length > 0) setHistoryOpen(true)
      })
      .catch((err: unknown) => {
        setSavedHistory([])
        setError(
          err instanceof Error
            ? `Unable to load saved scope comparisons: ${err.message}`
            : 'Unable to load saved scope comparisons.',
        )
      })
  }, [projectId, canPersist, storageKey])

  // Persist current comparison state across page refreshes
  useEffect(() => {
    if (hydratedKeyRef.current !== storageKey) return
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ updateText, updateMode, result }),
      )
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, updateText, updateMode, result])

  const runComparison = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = updateText.trim()
    if (!trimmed) {
      setError('Paste an updated client request first.')
      return
    }
    setError(null)
    setSaveMessage(null)
    setAnalyzing(true)
    try {
      const next = compareScope({
        baseline,
        baselineText: baseline.items.map((i) => i.source_quote || i.text).join('. '),
        baselineVersion,
        updateText: trimmed,
        mode: updateMode,
      })
      setResult(next)
      setActiveComparisonId(null)
      setActiveFilter('All')
      setExpandedIds({})

      if (canPersist && projectId && ownerId) {
        try {
          const saved = await saveScopeComparison({
            projectId,
            ownerId,
            baselineVersionLabel: baselineVersion,
            result: next,
          })
          setActiveComparisonId(saved.id)
          setSavedHistory((prev) => [saved, ...prev])
          setHistoryOpen(true)
          setSaveMessage('Scope comparison saved to history.')
        } catch (saveErr) {
          setError(
            saveErr instanceof Error
              ? `Comparison completed, but failed to save to Supabase: ${saveErr.message}`
              : 'Comparison completed, but failed to save to Supabase.',
          )
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze scope changes.')
    } finally {
      setAnalyzing(false)
    }
  }

  const filteredItems = useMemo(() => {
    if (!result) return []
    if (activeFilter === 'All') return result.items
    return result.items.filter((i) => i.classification === activeFilter)
  }, [result, activeFilter])

  const updateItemDecision = (itemId: string, decision: FreelancerDecision) => {
    if (!result) return
    const nextItems = result.items.map((item) =>
      item.id === itemId ? { ...item, decision } : item,
    )
    const nextResult = { ...result, items: nextItems }
    setResult(nextResult)

    if (activeComparisonId && canPersist) {
      const decisions: Record<string, { decision: FreelancerDecision; reviewNote: string }> = {}
      for (const it of nextItems) decisions[it.id] = { decision: it.decision, reviewNote: it.reviewNote }
      void updateScopeComparisonDecisions(activeComparisonId, decisions).catch(() => {})
    }
  }

  const updateItemNote = (itemId: string, reviewNote: string) => {
    if (!result) return
    const nextItems = result.items.map((item) =>
      item.id === itemId ? { ...item, reviewNote } : item,
    )
    setResult({ ...result, items: nextItems })
  }

  const handleSaveComparison = async () => {
    if (!result || !canPersist || !projectId || !ownerId) return
    setSaving(true)
    setSaveMessage(null)
    try {
      const saved = await saveScopeComparison({
        projectId,
        ownerId,
        baselineVersionLabel: baselineVersion,
        result,
      })
      setActiveComparisonId(saved.id)
      setSavedHistory((prev) => [saved, ...prev])
      setSaveMessage('Scope comparison saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scope comparison.')
    } finally {
      setSaving(false)
    }
  }

  const handleCopyReport = async () => {
    if (!result) return
    const report = formatScopeChangeReport(result, projectName, includeNotesInReport)
    await navigator.clipboard.writeText(report)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const reopenComparison = (saved: SavedScopeComparison) => {
    const mergedItems = saved.comparisonResult.items.map((item) => {
      const dec = saved.reviewDecisions[item.id]
      return dec ? { ...item, decision: dec.decision, reviewNote: dec.reviewNote } : item
    })
    setResult({ ...saved.comparisonResult, items: mergedItems })
    setActiveComparisonId(saved.id)
    setHistoryOpen(false)
    setActiveFilter('All')
  }

  return (
    <div className="space-y-5">
      {/* A. Baseline Information */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span><strong className="text-foreground">Project:</strong> <span className="text-muted-foreground">{projectName}</span></span>
          <span><strong className="text-foreground">Baseline:</strong> <span className="font-mono text-muted-foreground">{baselineVersion}</span></span>
          <span><strong className="text-foreground">Last saved:</strong> <span className="text-muted-foreground">{lastSavedAt}</span></span>
        </div>
        {canPersist ? (
          <button
            type="button"
            onClick={() => setHistoryOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
          >
            <History className="size-3.5" aria-hidden="true" />
            Previous comparisons ({savedHistory.length})
          </button>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            Temporary session — save project to persist comparisons
          </span>
        )}
      </div>

      {historyOpen && savedHistory.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="mb-2 text-xs font-semibold text-foreground">Saved Scope Comparisons</p>
          <div className="space-y-2">
            {savedHistory.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{item.analyzedRequest}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {item.baselineVersionLabel} · {item.comparisonMode === 'incremental' ? 'Incremental' : 'Replacement'} · {new Date(item.createdAt).toLocaleString()}
                    {item.baselineVersionLabel !== baselineVersion && ' · Historical baseline'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => reopenComparison(item)}
                  className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* B. New Client Request Input */}
      <form onSubmit={runComparison} className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Compare updated client request</h2>
            <p className="text-xs text-muted-foreground">
              {updateMode === 'incremental'
                ? 'Incremental Update: Client is requesting specific changes to the existing scope.'
                : 'Replacement Brief: Client supplied a revised description. Omission alone is never treated as removal.'}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setUpdateMode('incremental')}
              className={cn(
                'rounded-md px-3 py-1 font-medium transition',
                updateMode === 'incremental' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Incremental Update
            </button>
            <button
              type="button"
              onClick={() => setUpdateMode('replacement')}
              className={cn(
                'rounded-md px-3 py-1 font-medium transition',
                updateMode === 'replacement' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Replacement Brief
            </button>
          </div>
        </div>

        <textarea
          value={updateText}
          onChange={(e) => setUpdateText(e.target.value)}
          rows={4}
          placeholder="Paste the client's follow-up message or revised brief..."
          className="w-full rounded-lg border border-border bg-background p-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />

        {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
        {saveMessage && <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{saveMessage}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="size-3.5 animate-spin" /> : <GitCompareArrows className="size-3.5" />}
            Analyze Scope Changes
          </button>

          {result && (
            <div className="flex flex-wrap items-center gap-2">
              {canPersist && (
                <button
                  type="button"
                  onClick={() => void handleSaveComparison()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Save className="size-3.5" />
                  {saving ? 'Saving...' : 'Save comparison'}
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={includeNotesInReport}
                  onChange={(e) => setIncludeNotesInReport(e.target.checked)}
                  className="rounded border-border"
                />
                Include internal notes
              </label>
              <button
                type="button"
                onClick={() => void handleCopyReport()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
              >
                {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                {copied ? 'Copied report' : 'Copy scope change report'}
              </button>
            </div>
          )}
        </div>
      </form>

      {/* C. Scope Impact Summary */}
      {result && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-[11px] text-muted-foreground">Total compared</p>
              <p className="mt-1 font-mono text-lg font-semibold text-foreground">{result.summary.totalCompared}</p>
            </div>
            {ALL_CLASSIFICATIONS.map((cls) => (
              <div key={cls} className="rounded-lg border border-border bg-card p-3">
                <p className="truncate text-[11px] text-muted-foreground">{cls}</p>
                <p className="mt-1 font-mono text-lg font-semibold text-foreground">{result.summary.counts[cls]}</p>
              </div>
            ))}
          </div>

          {result.summary.commercialOrScheduleConflict && result.summary.conflictExplanation && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Potential Commercial / Schedule Conflict</p>
                <p className="mt-0.5">{result.summary.conflictExplanation}</p>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveFilter('All')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition',
                activeFilter === 'All' ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              All ({result.items.length})
            </button>
            {ALL_CLASSIFICATIONS.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setActiveFilter(cls)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition',
                  activeFilter === cls ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {cls} ({result.summary.counts[cls]})
              </button>
            ))}
          </div>

          {/* D. Detailed Comparison Table */}
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                  <th className="px-3 py-2.5 font-medium">Requirement</th>
                  <th className="px-3 py-2.5 font-medium">Original scope</th>
                  <th className="px-3 py-2.5 font-medium">Updated request</th>
                  <th className="px-3 py-2.5 font-medium">Classification</th>
                  <th className="px-3 py-2.5 font-medium">Impact</th>
                  <th className="px-3 py-2.5 font-medium">Freelancer decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredItems.map((item) => {
                  const isExpanded = Boolean(expandedIds[item.id])
                  return (
                    <Fragment key={item.id}>
                      <tr className="hover:bg-muted/20">
                        <td className="px-3 py-2.5 font-medium text-foreground">
                          <button
                            type="button"
                            onClick={() => setExpandedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                            className="inline-flex items-center gap-1.5 text-left hover:text-primary"
                          >
                            {isExpanded ? <ChevronDown className="size-3.5 shrink-0" /> : <ChevronRight className="size-3.5 shrink-0" />}
                            <span>{item.requirementName}</span>
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">{item.originalValue}</td>
                        <td className="px-3 py-2.5 text-foreground">{item.updatedValue}</td>
                        <td className="px-3 py-2.5">
                          <span className={cn('inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium', BADGE_CLASS[item.classification])}>
                            {item.classification}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">{item.impactLevel}</td>
                        <td className="px-3 py-2.5">
                          <select
                            value={item.decision}
                            onChange={(e) => updateItemDecision(item.id, e.target.value as FreelancerDecision)}
                            aria-label={`Decision for ${item.requirementName}`}
                            className="h-7 rounded border border-border bg-background px-2 text-xs text-foreground"
                          >
                            {DECISIONS.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${item.id}-details`} className="bg-muted/20">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="grid gap-3 md:grid-cols-2">
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Source Evidence</p>
                                <p className="text-xs text-foreground"><strong>Original:</strong> {item.originalQuote ? `"${item.originalQuote}"` : 'No verified baseline quote'}</p>
                                <p className="text-xs text-foreground"><strong>Updated:</strong> {item.updatedQuote ? `"${item.updatedQuote}"` : 'No corresponding updated quotation'}</p>
                                <p className="text-xs text-muted-foreground"><strong>Reasoning:</strong> {item.explanation}</p>
                                {item.evidenceLimitations && (
                                  <p className="text-xs text-amber-700 dark:text-amber-300"><strong>Limitation:</strong> {item.evidenceLimitations}</p>
                                )}
                              </div>
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Impact & Review Notes</p>
                                <p className="text-xs text-foreground">{item.impactExplanation}</p>
                                {item.suggestedQuestion && (
                                  <p className="text-xs text-primary"><strong>Suggested question:</strong> {item.suggestedQuestion}</p>
                                )}
                                <input
                                  type="text"
                                  value={item.reviewNote}
                                  onChange={(e) => updateItemNote(item.id, e.target.value)}
                                  placeholder="Internal freelancer review note (excluded from client report by default)..."
                                  className="mt-1 h-8 w-full rounded border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground"
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
