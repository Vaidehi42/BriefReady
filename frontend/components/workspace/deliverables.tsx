'use client'

import { useState } from 'react'
import { Check, Copy, ListChecks, Plus, Trash2 } from 'lucide-react'
import type { DeliverableEntry } from '@/lib/export'
import { cn } from '@/lib/utils'
import { ToolbarButton } from './panel'

export function Deliverables({
  deliverables,
  onChange,
}: {
  deliverables: DeliverableEntry[]
  onChange: (next: DeliverableEntry[]) => void
}) {
  const [newLabel, setNewLabel] = useState('')
  const [copied, setCopied] = useState(false)

  const completed = deliverables.filter((d) => d.checked).length

  const toggle = (idx: number) => {
    onChange(deliverables.map((d, i) => (i === idx ? { ...d, checked: !d.checked } : d)))
  }

  const updateLabel = (idx: number, label: string) => {
    onChange(deliverables.map((d, i) => (i === idx ? { ...d, label } : d)))
  }

  const remove = (idx: number) => {
    onChange(deliverables.filter((_, i) => i !== idx))
  }

  const addCustom = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newLabel.trim()
    if (!trimmed) return
    onChange([...deliverables, { label: trimmed, checked: false, source: 'custom' }])
    setNewLabel('')
  }

  const copyChecklist = async () => {
    try {
      const text = deliverables
        .map((d) => `- [${d.checked ? 'x' : ' '}] ${d.label}${d.source === 'custom' ? ' (added)' : ''}`)
        .join('\n')
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-navy">Deliverables checklist</h2>
          <p className="text-sm text-muted-foreground">
            Generated from confirmed requirements only. Add, edit, or check off items as needed.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs tabular-nums text-navy" aria-live="polite">
            {completed}/{deliverables.length} complete
          </span>
          {deliverables.length > 0 && (
            <ToolbarButton onClick={copyChecklist}>
              {copied ? <Check className="size-3.5 text-confirmed" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy checklist'}
            </ToolbarButton>
          )}
        </div>
      </div>

      {deliverables.length > 0 && (
        <div className="flex gap-0.5" aria-hidden="true">
          {deliverables.map((d, i) => (
            <span
              key={i}
              className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', d.checked ? 'bg-primary' : 'bg-border')}
            />
          ))}
        </div>
      )}

      {deliverables.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-hairline">
          <ListChecks className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-navy">No confirmed deliverables</p>
          <p className="max-w-md text-xs text-muted-foreground">
            Only deliverables backed by confirmed evidence appear automatically. You can add custom deliverables below.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-hairline">
          <ul className="divide-y divide-border">
            {deliverables.map((item, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ice/30">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.checked}
                  aria-label={`Mark "${item.label}" as ${item.checked ? 'incomplete' : 'complete'}`}
                  onClick={() => toggle(i)}
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                    item.checked ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 bg-card',
                  )}
                >
                  {item.checked && <Check className="size-3" strokeWidth={3} />}
                </button>
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) => updateLabel(i, e.target.value)}
                  aria-label="Deliverable item"
                  className={cn(
                    'flex-1 bg-transparent text-sm text-navy focus:outline-none',
                    item.checked && 'text-muted-foreground line-through decoration-muted-foreground/60',
                  )}
                />
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px]',
                    item.source === 'confirmed' ? 'bg-confirmed/10 text-confirmed' : 'bg-ice text-muted-foreground',
                  )}
                >
                  {item.source === 'confirmed' ? 'Confirmed' : 'Added'}
                </span>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  aria-label={`Delete "${item.label}"`}
                  className="inline-flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-missing/10 hover:text-missing"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={addCustom} className="flex gap-2">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Add a custom deliverable..."
          aria-label="New deliverable"
          className="h-9 flex-1 rounded-md border border-border bg-card px-3 text-sm text-navy placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newLabel.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-navy px-3.5 text-xs font-medium text-primary-foreground hover:bg-navy/90 disabled:opacity-50"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add item
        </button>
      </form>
    </div>
  )
}
