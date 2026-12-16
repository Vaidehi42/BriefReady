'use client'

import { useEffect, useState } from 'react'
import { Check, ClipboardCopy, ExternalLink, FileText, Mail, StickyNote } from 'lucide-react'
import type { AnalyzeResponse, ClarificationQuestion } from '@/lib/api'
import type { DeliverableEntry } from '@/lib/export'
import {
  buildClientEmailDraft,
  buildGmailComposeUrl,
  buildProjectDocumentationMarkdown,
  buildTrelloChecklist,
} from '@/lib/integrations'
import type { DecisionRecord } from '@/lib/workspace-data'
import { cn } from '@/lib/utils'

export function IntegrationsPage({
  analysis,
  projectName,
  freelancerName,
  deliverables,
  selectedQuestions,
  decisions,
  projectId,
}: {
  analysis: AnalyzeResponse
  projectName: string
  freelancerName: string
  deliverables: DeliverableEntry[]
  selectedQuestions: ClarificationQuestion[]
  decisions: DecisionRecord[]
  projectId?: string | null
}) {
  const [to, setTo] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const boardStorageKey = `briefready:trello-board:${projectId ?? 'active'}`
  const [trelloBoardUrl, setTrelloBoardUrl] = useState('')
  const [trelloBoardDraft, setTrelloBoardDraft] = useState('')
  const [trelloNotice, setTrelloNotice] = useState<string | null>(null)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(boardStorageKey) ?? ''
      setTrelloBoardUrl(saved)
      setTrelloBoardDraft(saved)
    } catch {
      setTrelloBoardUrl('')
      setTrelloBoardDraft('')
    }
  }, [boardStorageKey])

  const validTrelloUrl = (value: string): string | null => {
    const trimmed = value.trim()
    if (!trimmed) return null
    try {
      const url = new URL(trimmed)
      if (url.protocol !== 'https:' || !/(^|\.)trello\.com$/i.test(url.hostname)) return null
      return url.toString()
    } catch {
      return null
    }
  }

  const saveTrelloBoard = () => {
    const raw = trelloBoardDraft.trim()
    if (!raw) {
      setTrelloBoardUrl('')
      try {
        window.localStorage.removeItem(boardStorageKey)
      } catch {
        // ignore storage errors
      }
      setTrelloNotice('Trello board URL cleared for this project.')
      return
    }
    const valid = validTrelloUrl(raw)
    if (!valid) {
      setError('Enter a valid https://trello.com/... board URL.')
      return
    }
    setError(null)
    setTrelloBoardDraft(valid)
    setTrelloBoardUrl(valid)
    try {
      window.localStorage.setItem(boardStorageKey, valid)
    } catch {
      setError('The board URL could not be saved in this browser.')
      return
    }
    setTrelloNotice('Trello board URL saved for this project. It is stored in this browser only.')
  }

  const copyDeliverablesAndOpenBoard = async () => {
    if (!trelloBoardUrl) {
      setError('Save a Trello board URL first.')
      return
    }
    // Open the board while the click event is still active, then copy the checklist.
    window.open(trelloBoardUrl, '_blank', 'noopener,noreferrer')
    const ok = await copyText('trello', checklist)
    setTrelloNotice(
      ok
        ? 'Opened the saved Trello board and copied the deliverables checklist. Paste it into a Trello card description manually. BriefReady does not sync with Trello.'
        : 'Opened the saved Trello board, but clipboard access failed. Select and copy the checklist preview manually.',
    )
  }

  const markdown = buildProjectDocumentationMarkdown({
    analysis,
    deliverables,
    selectedQuestions,
    decisions,
    projectName,
  })
  const checklist = buildTrelloChecklist(deliverables)
  const email = buildClientEmailDraft({ analysis, projectName, freelancerName })

  const copyText = async (key: string, text: string): Promise<boolean> => {
    if (!text.trim()) {
      setError('There is no project content to copy yet.')
      return false
    }
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setError(null)
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 2000)
      return true
    } catch {
      setError('Clipboard access is unavailable in this browser. Select and copy the preview text instead.')
      return false
    }
  }

  const gmailUrl = buildGmailComposeUrl({ to: to.trim(), subject: email.subject, body: email.body })
  const cards = [
    {
      key: 'gmail',
      title: 'Gmail',
      icon: Mail,
      description: 'Open a prefilled client communication draft in Gmail. You can review and edit it before sending.',
      copyLabel: 'Copy email',
      copy: () => copyText('gmail', `Subject: ${email.subject}\n\n${email.body}`),
      extra: (
        <>
          <label className="mt-2 flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
            Client email (optional)
            <input
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="client@example.com"
              className="h-8 rounded-md border border-border bg-input px-2.5 text-xs font-normal text-foreground"
            />
          </label>
          <a
            href={gmailUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" /> Open Gmail draft
          </a>
        </>
      ),
    },
    {
      key: 'gdocs',
      title: 'Google Docs',
      icon: FileText,
      description: 'Copy the project documentation as formatted text, then open a new editable Google Doc and paste it in.',
      copyLabel: 'Copy documentation',
      copy: () => copyText('gdocs', markdown),
      extra: (
        <button
          type="button"
          onClick={async () => {
            const ok = await copyText('gdocs', markdown)
            if (ok) window.open('https://docs.new', '_blank', 'noopener,noreferrer')
          }}
          className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" /> Copy and open new doc
        </button>
      ),
    },
    {
      key: 'notion',
      title: 'Notion',
      icon: StickyNote,
      description: 'Copy structured project documentation as Markdown. In Notion, paste on a new page to create blocks.',
      copyLabel: 'Copy for Notion',
      copy: () => copyText('notion', markdown),
      extra: (
        <a
          href="https://www.notion.so/new"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" /> Open new Notion page
        </a>
      ),
    },
    {
      key: 'trello',
      title: 'Trello',
      icon: ClipboardCopy,
      description: 'Copy deliverables as a Markdown checklist and paste them into a Trello card description or checklist. BriefReady never creates cards or syncs data through the Trello API.',
      copyLabel: 'Copy deliverables',
      copy: () => copyText('trello', checklist),
      extra: (
        <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
          <label className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
            Trello board URL for this project (optional)
            <input
              type="url"
              value={trelloBoardDraft}
              onChange={(e) => {
                setTrelloBoardDraft(e.target.value)
                setTrelloNotice(null)
              }}
              placeholder="https://trello.com/b/.../board-name"
              className="h-8 rounded-md border border-border bg-input px-2.5 text-xs font-normal text-foreground"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={saveTrelloBoard}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
            >
              Save board URL
            </button>
            <button
              type="button"
              onClick={() => void copyDeliverablesAndOpenBoard()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" /> Copy deliverables &amp; open board
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {trelloBoardUrl ? `Saved board: ${trelloBoardUrl}` : 'No saved board URL yet. Save one to open it directly.'} Manual paste is required: BriefReady copies text only and does not sync with Trello.
          </p>
          {trelloNotice && <p role="status" className="text-[11px] text-emerald-700 dark:text-emerald-300">{trelloNotice}</p>}
        </div>
      ),
    },
  ] as const

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <section className="relative overflow-hidden rounded-[14px] border border-[#174B88] bg-[linear-gradient(112deg,#041B42_0%,#083B78_42%,#124782_72%,#0649F5_130%)] px-4 py-4 text-white shadow-[0_8px_22px_rgba(5,26,59,0.18)] sm:px-6 sm:py-[18px]">
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-[11px] font-medium text-blue-100/85">
          <span>Projects</span><span aria-hidden="true">›</span><span className="text-white">Integrations</span>
        </nav>
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.035em] sm:text-[30px]">Integrations</h1>
        <p className="mt-1 text-[13px] leading-snug text-blue-50/90">Copy project documentation into other tools using simple links and the clipboard. Nothing syncs automatically.</p>
      </section>

      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-[11px] text-amber-800 dark:text-amber-200">
        These actions copy text to your clipboard or open a prefilled draft. They do not automatically synchronise data. Paste into the destination application yourself.
      </div>

      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.icon
          const isCopied = copied === card.key
          return (
            <section key={card.key} className="flex flex-col rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-lg bg-[#EEF4FC] text-[#315C91] dark:bg-blue-400/10 dark:text-blue-200">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">{card.title}</h2>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{card.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void card.copy()}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium',
                    isCopied ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' : 'border-border bg-card text-foreground hover:bg-accent',
                  )}
                >
                  {isCopied ? <Check className="size-3.5" aria-hidden="true" /> : <ClipboardCopy className="size-3.5" aria-hidden="true" />}
                  {isCopied ? 'Copied' : card.copyLabel}
                </button>
              </div>
              {card.extra}
            </section>
          )
        })}
      </div>

      <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-4 dark:border-white/10 dark:bg-card">
        <h2 className="text-sm font-semibold text-foreground">What will be copied</h2>
        <p className="mt-1 text-[11px] text-muted-foreground">Client-facing brief, confirmed requirements, deliverables with approved acceptance criteria, clarification questions, and client-confirmed or approved decisions. Internal notes are excluded.</p>
        <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-input p-3 text-[11px] text-foreground">{markdown || 'No documentation content yet.'}</pre>
      </section>
    </div>
  )
}
