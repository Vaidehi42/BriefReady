'use client'

import { useState } from 'react'
import { Check, Copy, GitCompareArrows } from 'lucide-react'
import type { AnalyzeResponse } from '@/lib/api'
import { analyzeDeterministic } from '@/lib/deterministic-engine'
import { cn } from '@/lib/utils'

type ChangeType =
  | 'Added'
  | 'Modified'
  | 'Explicitly removed'
  | 'Unchanged'
  | 'Not mentioned in update'

interface ScopeDiffRow {
  requirement: string
  originalValue: string
  updatedValue: string
  changeType: ChangeType
  evidence: string
  impact: string
}

export function ScopeChanges({ baseline }: { baseline: AnalyzeResponse }) {
  const [updateText, setUpdateText] = useState('')
  const [updateMode, setUpdateMode] = useState<'incremental' | 'replacement'>('incremental')
  const [rows, setRows] = useState<ScopeDiffRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const runComparison = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = updateText.trim()
    if (!trimmed) {
      setError('Paste an updated client request first.')
      return
    }
    setError(null)
    try {
      const updated = analyzeDeterministic(trimmed)
      const baseConfirmed = baseline.items.filter((i) => i.status === 'Confirmed')
      const updConfirmed = updated.items.filter((i) => i.status === 'Confirmed')

      const diff: ScopeDiffRow[] = []
      const matchedUpdated = new Set<string>()

      for (const b of baseConfirmed) {
        const match = updConfirmed.find(
          (u) => u.category === b.category && (u.text === b.text || u.text.split(':')[0] === b.text.split(':')[0]),
        )
        if (match) {
          matchedUpdated.add(match.id)
          if (match.text === b.text) {
            diff.push({
              requirement: b.category,
              originalValue: b.text,
              updatedValue: match.text,
              changeType: 'Unchanged',
              evidence: match.source_quote || '—',
              impact: 'No change',
            })
          } else {
            diff.push({
              requirement: b.category,
              originalValue: b.text,
              updatedValue: match.text,
              changeType: 'Modified',
              evidence: match.source_quote || '—',
              impact: 'Potential scope change — confirm with client',
            })
          }
        } else {
          diff.push({
            requirement: b.category,
            originalValue: b.text,
            updatedValue: '—',
            changeType: updateMode === 'replacement' ? 'Explicitly removed' : 'Not mentioned in update',
            evidence: b.source_quote || '—',
            impact:
              updateMode === 'replacement'
                ? 'Removed in full replacement'
                : 'Omitted in incremental message (not assumed removed)',
          })
        }
      }

      for (const u of updConfirmed) {
        if (!matchedUpdated.has(u.id)) {
          diff.push({
            requirement: u.category,
            originalValue: 'Not in baseline',
            updatedValue: u.text,
            changeType: 'Added',
            evidence: u.source_quote || '—',
            impact: 'New scope — confirm impact before proceeding',
          })
        }
      }

      setRows(diff)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed.')
    }
  }

  const copyReport = async () => {
    if (!rows) return
    const md = [
      `# Scope Change Report — ${baseline.brief?.title || 'Project'}`,
      `Mode: ${updateMode === 'incremental' ? 'Incremental update' : 'Complete replacement'}`,
      '',
      ...rows.map(
        (r) => `- **[${r.changeType}]** ${r.requirement}: ${r.originalValue} → ${r.updatedValue} (${r.impact})`,
      ),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(md)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={runComparison} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-hairline">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-foreground">
            Baseline: {baseline.brief?.title || 'Current reviewed project'} ({baseline.items.filter((i) => i.status === 'Confirmed').length} confirmed items)
          </p>
          <div className="inline-flex rounded-md border border-border bg-input p-0.5 text-xs">
            {(
              [
                ['incremental', 'Incremental update'],
                ['replacement', 'Complete replacement'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setUpdateMode(id)}
                className={cn(
                  'rounded px-2.5 py-1 font-medium transition-colors',
                  updateMode === id ? 'bg-[#0B1F3A] text-white' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={4}
          value={updateText}
          onChange={(e) => setUpdateText(e.target.value)}
          placeholder="Paste the client's updated message or change request here..."
          className="w-full rounded-md border border-border bg-input p-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#3B5BDB] focus:bg-card focus:outline-none"
        />

        {error && <p className="text-xs text-[#B4233A]">{error}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!updateText.trim()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#3B5BDB] px-3.5 text-xs font-medium text-white hover:bg-[#2F49B0] disabled:opacity-50"
          >
            <GitCompareArrows className="size-3.5" aria-hidden="true" />
            Analyze scope changes
          </button>
        </div>
      </form>

      {rows && (
        <section className="rounded-lg border border-border bg-card p-5 shadow-hairline">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">Comparison results ({rows.length})</h3>
            <button
              type="button"
              onClick={copyReport}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
            >
              {copied ? <Check className="size-3.5 text-[#1F8A4C]" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy comparison'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Original</th>
                  <th className="py-2 pr-3 font-medium">Updated</th>
                  <th className="py-2 pr-3 font-medium">Change type</th>
                  <th className="py-2 font-medium">Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E6EE]">
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="py-2.5 pr-3 font-medium text-foreground">{r.requirement}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{r.originalValue}</td>
                    <td className="py-2.5 pr-3 text-foreground">{r.updatedValue}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 font-mono text-[10px] font-medium',
                          r.changeType === 'Added' && 'bg-[#3B5BDB]/10 text-[#3B5BDB]',
                          r.changeType === 'Modified' && 'bg-[#A15C00]/10 text-[#A15C00]',
                          r.changeType === 'Explicitly removed' && 'bg-[#B4233A]/10 text-[#B4233A]',
                          r.changeType === 'Unchanged' && 'bg-[#1F8A4C]/10 text-[#1F8A4C]',
                          r.changeType === 'Not mentioned in update' && 'bg-input text-muted-foreground',
                        )}
                      >
                        {r.changeType}
                      </span>
                    </td>
                    <td className="py-2.5 text-muted-foreground">{r.impact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
