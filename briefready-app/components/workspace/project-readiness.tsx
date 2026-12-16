'use client'

import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronRight,
  FileText,
  HelpCircle,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import type { ClarificationQuestion, Contradiction } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { WorkflowTab } from './workspace-shell'

export interface ProjectReadinessProps {
  readiness: {
    label: string
    tone: string
    detail: string
  }
  unresolvedContradictions: Contradiction[]
  unansweredHighQuestions: ClarificationQuestion[]
  clearedCount: number
  documentation?: { ready: boolean; label: string; detail: string }
  development?: { ready: boolean; label: string; detail: string }
  clientApproval?: { ready: boolean; label: string; detail: string }
  missingDecisionCount?: number
  onNavigate: (tab: WorkflowTab) => void
}

type FilterKey = 'all' | 'questions' | 'contradictions' | 'blockers'

interface ResolveItem {
  id: string
  text: string
  primaryType: 'question' | 'contradiction' | 'blocker'
  isQuestion: boolean
  isContradiction: boolean
  isBlocker: boolean
  targetTab: WorkflowTab
}

export function ProjectReadiness({
  readiness,
  unresolvedContradictions,
  unansweredHighQuestions,
  clearedCount,
  documentation,
  development,
  clientApproval,
  onNavigate,
}: ProjectReadinessProps) {
  const [filter, setFilter] = useState<FilterKey>('all')
  const [expanded, setExpanded] = useState(false)

  const isReady = unresolvedContradictions.length === 0 && unansweredHighQuestions.length === 0 && Boolean(documentation?.ready ?? true)

  const industryBlockers = useMemo(
    () => unansweredHighQuestions.filter((q) => q.qkey?.startsWith('industry:')),
    [unansweredHighQuestions],
  )

  // Build unique items list: items that are both a high-priority question and an
  // industry blocker appear ONCE in "All" (tagged "Industry blocker") and match
  // both "Questions" and "Blockers" filters.
  const allItems = useMemo<ResolveItem[]>(() => {
    const questionItems: ResolveItem[] = unansweredHighQuestions.map((q) => {
      const isBlocker = Boolean(q.qkey?.startsWith('industry:'))
      return {
        id: `q-${q.id}`,
        text: q.question,
        primaryType: isBlocker ? 'blocker' : 'question',
        isQuestion: true,
        isContradiction: false,
        isBlocker,
        targetTab: 'questions',
      }
    })

    const contradictionItems: ResolveItem[] = unresolvedContradictions.map((c) => ({
      id: `c-${c.id}`,
      text: c.topic,
      primaryType: 'contradiction',
      isQuestion: false,
      isContradiction: true,
      isBlocker: false,
      targetTab: 'requirements',
    }))

    return [...questionItems, ...contradictionItems]
  }, [unansweredHighQuestions, unresolvedContradictions])

  const filteredItems = useMemo(() => {
    switch (filter) {
      case 'questions':
        return allItems.filter((item) => item.isQuestion)
      case 'contradictions':
        return allItems.filter((item) => item.isContradiction)
      case 'blockers':
        return allItems.filter((item) => item.isBlocker)
      default:
        return allItems
    }
  }, [allItems, filter])

  const visibleItems = expanded ? filteredItems : filteredItems.slice(0, 3)

  const statCards: Array<{
    id: string
    count: number
    label: string
    tileClass: string
    icon: typeof HelpCircle
    targetTab: WorkflowTab
  }> = [
    {
      id: 'questions',
      count: unansweredHighQuestions.length,
      label: 'Unanswered questions',
      tileClass: 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400',
      icon: HelpCircle,
      targetTab: 'questions',
    },
    {
      id: 'contradictions',
      count: unresolvedContradictions.length,
      label: 'Contradictions',
      tileClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400',
      icon: ArrowLeftRight,
      targetTab: 'requirements',
    },
    {
      id: 'blockers',
      count: industryBlockers.length,
      label: 'Industry-specific blockers',
      tileClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
      icon: Lock,
      targetTab: 'questions',
    },
    {
      id: 'ready',
      count: clearedCount,
      label: 'Ready to proceed',
      tileClass: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
      icon: Check,
      targetTab: isReady ? 'exports' : 'questions',
    },
  ]

  const filterPills: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: 'all', label: 'All', count: allItems.length },
    { key: 'questions', label: 'Questions', count: unansweredHighQuestions.length },
    { key: 'contradictions', label: 'Contradictions', count: unresolvedContradictions.length },
    { key: 'blockers', label: 'Blockers', count: industryBlockers.length },
  ]

  return (
    <div className="flex flex-col gap-4 pb-20 sm:pb-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[14px] border border-[#F5D6C3] bg-gradient-to-r from-[#FDEEE4] to-[#FFF6F0] px-6 py-5 dark:border-[#4A342B] dark:from-[#2B1F1A] dark:to-[#1E191A]">
        <div className="flex items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-[#0D1F36] dark:text-white">
              Project readiness
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              Transparent assessment of blockers, contradictions, and missing decisions.
            </p>
          </div>

          <div className="hidden shrink-0 sm:block" aria-hidden="true">
            <svg width="112" height="72" viewBox="0 0 112 72" fill="none" xmlns="http://www.w3.org/2000/svg">
              <ellipse cx="64" cy="50" rx="44" ry="18" fill="#F9DFCE" fillOpacity="0.7" />
              <rect x="28" y="10" width="46" height="54" rx="6" transform="rotate(6 28 10)" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
              <rect x="42" y="6" width="20" height="8" rx="3" transform="rotate(6 42 6)" fill="#3B82F6" />
              <circle cx="38" cy="27" r="4" fill="#D1FAE5" />
              <path d="M36.2 27.1L37.5 28.4L40 25.8" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="46" y="25.5" width="20" height="3" rx="1.5" transform="rotate(6 46 25.5)" fill="#CBD5E1" />
              <circle cx="36.5" cy="40" r="4" fill="#D1FAE5" />
              <path d="M34.7 40.1L36 41.4L38.5 38.8" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="44.5" y="38.5" width="16" height="3" rx="1.5" transform="rotate(6 44.5 38.5)" fill="#CBD5E1" />
              <path d="M77 35L89 56H65L77 35Z" fill="#F59E0B" />
              <path d="M77 43V49" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
              <circle cx="77" cy="52.5" r="1.2" fill="#FFFFFF" />
            </svg>
          </div>
        </div>
      </section>

      {documentation && development && clientApproval && (
        <section aria-label="Readiness dimensions" className="grid gap-3 sm:grid-cols-3">
          {[documentation, development, clientApproval].map((dimension) => (
            <div
              key={dimension.label}
              className={cn(
                'rounded-xl border p-4 shadow-xs',
                dimension.ready
                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/25'
                  : 'border-[#F4C7CA] bg-white dark:border-red-900/40 dark:bg-card',
              )}
            >
              <div className="flex items-center gap-2">
                {dimension.ready ? (
                  <ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Lock className="size-4 text-[#B42318]" aria-hidden="true" />
                )}
                <h3 className="text-xs font-bold text-foreground">{dimension.label}</h3>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{dimension.detail}</p>
            </div>
          ))}
        </section>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onNavigate('exports')}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
        >
          <FileText className="size-3.5" aria-hidden="true" />
          Open final report
        </button>
      </div>

      {/* Status Alert Card */}
      <section
        aria-label="Readiness status"
        className={cn(
          'flex items-start gap-3.5 rounded-xl border px-5 py-4',
          isReady
            ? 'border-emerald-200 bg-emerald-50/90 dark:border-emerald-900/50 dark:bg-emerald-950/35'
            : 'border-[#F4C7CA] bg-[#FCEBEC] dark:border-red-900/50 dark:bg-red-950/35',
        )}
      >
        <div className="mt-0.5 shrink-0">
          {isReady ? (
            <ShieldCheck className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <ShieldAlert className="size-5 text-[#B42318] dark:text-red-400" aria-hidden="true" />
          )}
        </div>
        <div className="space-y-1">
          <h3
            className={cn(
              'text-sm font-bold',
              isReady ? 'text-emerald-800 dark:text-emerald-300' : 'text-[#B42318] dark:text-red-300',
            )}
          >
            {readiness.label}
          </h3>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            {readiness.detail}
          </p>
        </div>
      </section>

      {/* Four Compact Stat Cards */}
      <section aria-label="Readiness summary metrics" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigate(card.targetTab)}
              className="flex items-center gap-3.5 rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-[#1D4ED8]/45 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', card.tileClass)}>
                <Icon className="size-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-bold leading-tight text-foreground tabular-nums">{card.count}</p>
                <p className="truncate text-xs text-muted-foreground">{card.label}</p>
              </div>
            </button>
          )
        })}
      </section>

      {/* Items to Resolve Card */}
      <section
        aria-label="Items to resolve"
        className="rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] shadow-xs"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--readiness-border)] px-5 py-3.5">
          <h3 className="text-sm font-bold text-foreground">Items to resolve</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {filterPills.map((pill) => {
              const active = filter === pill.key
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    setFilter(pill.key)
                    setExpanded(false)
                  }}
                  className={cn(
                    'inline-flex h-7 items-center rounded-full px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]',
                    active
                      ? 'bg-[#0D1F36] text-white dark:bg-[#1D4ED8]'
                      : 'border border-[var(--readiness-border)] bg-[var(--readiness-surface)] text-foreground hover:bg-accent',
                  )}
                >
                  {pill.label} ({pill.count})
                </button>
              )
            })}
          </div>
        </header>

        {visibleItems.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-muted-foreground">
            No unresolved items in this category.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--readiness-border)]">
            {visibleItems.map((item) => {
              const Icon =
                item.primaryType === 'contradiction'
                  ? ArrowLeftRight
                  : item.primaryType === 'blocker'
                    ? Lock
                    : HelpCircle
              const tileClass =
                item.primaryType === 'contradiction'
                  ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
                  : item.primaryType === 'blocker'
                    ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                    : 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400'
              const tagClass =
                item.primaryType === 'contradiction'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : item.primaryType === 'blocker'
                    ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
              const tagLabel =
                item.primaryType === 'contradiction'
                  ? 'Contradiction'
                  : item.primaryType === 'blocker'
                    ? 'Industry blocker'
                    : 'Question'

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.targetTab)}
                    className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1D4ED8]"
                  >
                    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', tileClass)}>
                      <Icon className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                      {item.text}
                    </span>
                    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium', tagClass)}>
                      {tagLabel}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {filteredItems.length > 3 && (
          <footer className="border-t border-[var(--readiness-border)] px-5 py-3">
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:text-blue-400"
            >
              {expanded ? 'Show fewer items' : `View all ${filteredItems.length} items`}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </footer>
        )}
      </section>
    </div>
  )
}
