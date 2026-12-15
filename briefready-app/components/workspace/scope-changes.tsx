'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GitCompareArrows,
  History,
  Info,
  Layers,
  Loader2,
  Save,
} from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import {
  compareScope,
  formatScopeChangeReport,
  type FreelancerDecision,
  type ScopeChangeClassification,
  type ScopeComparisonItem,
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
  onAcceptScopeChange?: (item: ScopeComparisonItem, baselineVersion: string) => void
  onDecisionChange?: (items: ScopeComparisonItem[], baselineVersion: string) => void
}

export function ScopeChanges({
  baseline,
  projectId = null,
  projectName = 'Active Project',
  baselineVersion = 'v1',
  lastSavedAt = 'Unsaved session',
  ownerId = null,
  isDemo = true,
  onAcceptScopeChange,
  onDecisionChange,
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
    if (decision === 'Accept') {
      const accepted = nextItems.find((item) => item.id === itemId)
      if (accepted) onAcceptScopeChange?.(accepted, baselineVersion)
    }
    onDecisionChange?.(nextItems, baselineVersion)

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

  const affectedAreasCount = result
    ? result.items.filter((i) => i.classification !== 'Unchanged' && i.classification !== 'Not Mentioned in Update').length
    : null
  const pendingDecisionsCount = result
    ? result.items.filter((i) => i.decision === 'Pending review').length
    : null
  const activeStep = !result ? 1 : pendingDecisionsCount && pendingDecisionsCount > 0 ? 3 : 4

  const scrollToResults = () => {
    const el = document.getElementById('scope-results')
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="flex flex-col gap-4 pb-20 sm:pb-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[14px] border border-[#E8DDF0] bg-gradient-to-r from-[#FDEEE4] via-[#FBF0F4] to-[#EFF1FE] px-6 py-5 dark:border-[#34304A] dark:from-[#2B1F1A] dark:via-[#231E29] dark:to-[#192138]">
        <div className="flex items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-[#0D1F36] dark:text-white">
              Scope Changes
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              Analyze, compare, and decide on changes to the agreed scope.
            </p>
          </div>

          <div className="hidden shrink-0 sm:block" aria-hidden="true">
            <svg width="132" height="76" viewBox="0 0 132 76" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 32L11 27M16 40H8M19 48L13 52" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
              <rect x="30" y="10" width="40" height="54" rx="6" transform="rotate(-6 30 10)" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="1.5" />
              <rect x="37" y="21" width="24" height="3" rx="1.5" transform="rotate(-6 37 21)" fill="#BFDBFE" />
              <rect x="38" y="29" width="20" height="3" rx="1.5" transform="rotate(-6 38 29)" fill="#DBEAFE" />
              <rect x="39" y="37" width="22" height="3" rx="1.5" transform="rotate(-6 39 37)" fill="#DBEAFE" />
              <rect x="74" y="12" width="40" height="54" rx="6" transform="rotate(6 74 12)" fill="#FFFFFF" stroke="#C4B5FD" strokeWidth="1.5" />
              <rect x="81" y="23" width="24" height="3" rx="1.5" transform="rotate(6 81 23)" fill="#DDD6FE" />
              <rect x="80" y="31" width="20" height="3" rx="1.5" transform="rotate(6 80 31)" fill="#EDE9FE" />
              <rect x="79" y="39" width="22" height="3" rx="1.5" transform="rotate(6 79 39)" fill="#EDE9FE" />
              <circle cx="72" cy="39" r="13" fill="#1D4ED8" />
              <path d="M67 36H77M77 36L74 33M77 42H67M67 42L70 45" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* Project Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] px-4 py-3 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 divide-x divide-[var(--readiness-border)]">
          <span>
            <strong className="font-semibold text-foreground">Project:</strong>{' '}
            <span className="text-muted-foreground">{projectName}</span>
          </span>
          <span className="pl-4">
            <strong className="font-semibold text-foreground">Baseline:</strong>{' '}
            <span className="font-mono text-muted-foreground">{baselineVersion}</span>
          </span>
          <span className="pl-4">
            <strong className="font-semibold text-foreground">Last saved:</strong>{' '}
            <span className="text-muted-foreground">{lastSavedAt}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => canPersist && setHistoryOpen((o) => !o)}
          disabled={!canPersist}
          title={canPersist ? undefined : 'Temporary session, save project to persist comparisons'}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--readiness-border)] bg-[var(--readiness-surface)] px-3 text-xs font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-55"
        >
          <History className="size-3.5" aria-hidden="true" />
          Previous comparisons ({savedHistory.length})
        </button>
      </div>

      {historyOpen && savedHistory.length > 0 && (
        <div className="rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-4 shadow-xs">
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
                  className="shrink-0 rounded-md bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1E40AF]"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scope Change Request Info Banner */}
      <section className="flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/75 px-4 py-3.5 dark:border-blue-900/50 dark:bg-blue-950/30">
        <Info className="mt-0.5 size-4.5 shrink-0 text-[#1D4ED8] dark:text-blue-400" aria-hidden="true" />
        <div className="space-y-0.5">
          <h3 className="text-xs font-bold text-[#1D4ED8] dark:text-blue-300">Scope change request</h3>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {updateMode === 'incremental'
              ? 'Incremental update: Client is requesting specific changes to the existing scope. Review the changes, assess the impact, and decide whether to accept.'
              : 'Replacement brief: Client supplied a revised description. Omission alone is never treated as removal.'}
          </p>
        </div>
      </section>

      {/* Three Summary Cards */}
      <section className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        <div className="flex items-center gap-3.5 rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-4 shadow-xs">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
            <ArrowLeftRight className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {updateMode === 'incremental' ? 'Incremental update' : 'Replacement brief'}
            </p>
            <p className="text-xs text-muted-foreground">Type of change</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-4 shadow-xs">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/50 dark:text-blue-400">
              <Layers className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xl font-bold leading-tight text-foreground tabular-nums">
                {affectedAreasCount ?? '—'}
              </p>
              <p className="text-xs text-muted-foreground">Affected areas</p>
            </div>
          </div>
          <button
            type="button"
            onClick={scrollToResults}
            disabled={!result}
            className="h-8 shrink-0 rounded-lg border border-[var(--readiness-border)] bg-[var(--readiness-surface)] px-3 text-xs font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            View details
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-4 shadow-xs">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <AlertTriangle className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {pendingDecisionsCount === 0 ? 'All decisions recorded' : 'Decision needed'}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {pendingDecisionsCount === 0 ? 'Review completed' : 'Review changes and record the outcome'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={scrollToResults}
            disabled={!result}
            aria-label="Go to decision controls"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--readiness-border)] bg-[var(--readiness-surface)] text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Two-Column Lower Section */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={runComparison} className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-5 shadow-xs">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-foreground">Scope change details</h3>
            <div className="inline-flex rounded-lg border border-[var(--readiness-border)] bg-background p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setUpdateMode('incremental')}
                className={cn(
                  'rounded-md px-3 py-1.5 font-medium transition',
                  updateMode === 'incremental'
                    ? 'bg-[#1D4ED8] text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Incremental Update
              </button>
              <button
                type="button"
                onClick={() => setUpdateMode('replacement')}
                className={cn(
                  'rounded-md px-3 py-1.5 font-medium transition',
                  updateMode === 'replacement'
                    ? 'bg-[#1D4ED8] text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Replacement Brief
              </button>
            </div>
            <textarea
              value={updateText}
              onChange={(e) => setUpdateText(e.target.value)}
              rows={5}
              placeholder="Paste the client's follow-up message or revised brief..."
              className="min-h-[140px] w-full resize-y rounded-lg border border-[var(--readiness-border)] bg-muted/40 p-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#1D4ED8] focus:bg-background focus:outline-none"
            />
          </div>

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

        {/* Right Card: Review & decision */}
        <section className="rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-5 shadow-xs">
          <h3 className="mb-4 text-sm font-bold text-foreground">Review &amp; decision</h3>
          <ol className="relative space-y-4 before:absolute before:bottom-4 before:left-3 before:top-4 before:w-px before:bg-[var(--readiness-border)]">
            {[
              {
                num: 1,
                title: 'Analyze the proposed changes',
                desc: 'Compare with the baseline and identify what has changed.',
              },
              {
                num: 2,
                title: 'Assess the impact',
                desc: 'Understand the effect on deliverables, timeline, and effort.',
              },
              {
                num: 3,
                title: 'Record the decision',
                desc: 'Accept, request revisions, or reject the changes with a note.',
              },
              {
                num: 4,
                title: 'Update the project scope',
                desc: 'If accepted, reflect the changes in the project brief and related sections.',
              },
            ].map((step) => {
              const isActive = activeStep === step.num
              const isDone = activeStep > step.num
              return (
                <li key={step.num} className="relative flex items-start gap-3.5 pl-0.5">
                  <span
                    className={cn(
                      'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                      isActive || isDone
                        ? 'bg-[#1D4ED8] text-white'
                        : 'border border-[var(--readiness-border)] bg-[var(--readiness-surface)] text-muted-foreground',
                    )}
                  >
                    {step.num}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-xs font-semibold text-foreground">{step.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{step.desc}</p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      </div>

      {/* C. Scope Impact Summary */}
      {result && (
        <div id="scope-results" className="space-y-4">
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

          {(() => {
            const changed = result.items.filter((i) => i.classification !== 'Unchanged' && i.classification !== 'Not Mentioned in Update')
            const added = result.items.filter((i) => i.classification === 'Added')
            const removed = result.items.filter((i) => i.classification === 'Explicitly Removed')
            const modified = result.items.filter((i) => i.classification === 'Modified')
            const changedNames = changed.map((i) => `${i.requirementName} ${i.originalValue} ${i.updatedValue}`.toLowerCase())
            const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3)
            const overlap = (text: string) => {
              const ws = words(text)
              return ws.some((w) => changedNames.some((name) => name.includes(w)))
            }
            const affectedDeliverables = baseline.deliverables_checklist.filter((label) => overlap(label))
            const affectedQuestions = baseline.questions.filter((q) => overlap(q.question) || baseline.items.some((item) => item.id === q.linked_item_id && overlap(item.text)))
            const timelineItems = changed.filter((i) => i.impactAreas.some((a) => /timeline|schedule/i.test(a)) || i.requirementName === 'Delivery deadline')
            const budgetItems = changed.filter((i) => i.impactAreas.some((a) => /commercial|budget|margin/i.test(a)) || i.requirementName === 'Project budget')
            const newClarifications = [
              ...result.summary.unresolvedQuestions,
              ...changed.map((i) => i.suggestedQuestion).filter((q): q is string => Boolean(q) && !result.summary.unresolvedQuestions.includes(q as string)),
            ]
            const cards = [
              {
                title: 'Requirement impact',
                lines: [
                  `${added.length} added, ${modified.length} modified, ${removed.length} explicitly removed.`,
                  ...changed.slice(0, 4).map((i) => `${i.requirementName}: ${i.classification}`),
                ],
              },
              {
                title: 'Deliverable impact',
                lines: affectedDeliverables.length > 0 ? affectedDeliverables.map((d) => `Review deliverable: ${d}`) : ['No matching deliverable was linked automatically. Review the deliverables checklist.'],
              },
              {
                title: 'Dependency impact',
                lines: affectedQuestions.length > 0
                  ? affectedQuestions.slice(0, 5).map((q) => `Related clarification: ${q.question}`)
                  : ['No linked clarification questions were found. Check the Dependency Map for related requirements.'],
              },
              {
                title: 'Schedule implications',
                lines: timelineItems.length > 0
                  ? timelineItems.map((i) => `${i.requirementName}: ${i.impactExplanation}`)
                  : ['No confirmed timeline change was found in the update. Precise schedule impact requires further estimation.'],
              },
              {
                title: 'Budget implications',
                lines: budgetItems.length > 0
                  ? budgetItems.map((i) => `${i.requirementName}: ${i.impactExplanation}`)
                  : ['No confirmed budget change was found in the update. Additional cost requires further estimation.'],
              },
              {
                title: 'New clarifications',
                lines: newClarifications.length > 0 ? newClarifications.slice(0, 6) : ['No new clarification questions are required before approval.'],
              },
            ]
            return (
              <section aria-label="Scope impact analysis" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cards.map((card) => (
                  <div key={card.title} className="rounded-xl border border-border bg-card p-3.5">
                    <p className="text-xs font-semibold text-foreground">{card.title}</p>
                    <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-muted-foreground">
                      {card.lines.map((line, idx) => <li key={idx}>• {line}</li>)}
                    </ul>
                  </div>
                ))}
              </section>
            )
          })()}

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
        </div>
      )}
    </div>
  )
}
