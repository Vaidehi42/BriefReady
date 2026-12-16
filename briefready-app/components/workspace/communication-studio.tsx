'use client'

import { useState } from 'react'
import { Check, Copy, Download, ExternalLink, Mail, MessageSquare, Pencil, RotateCcw, Tag } from 'lucide-react'
import type { AnalyzeResponse, ClarificationQuestion } from '@/lib/api'
import type { DemoSession } from '@/lib/auth-service'
import type { ProjectMetadata } from '@/lib/project-meta'
import { buildGmailComposeUrl } from '@/lib/integrations'
import { cn } from '@/lib/utils'
import { ToolbarButton } from './panel'

type TemplateId =
  | 'clarification'
  | 'understanding'
  | 'contradiction'
  | 'scope-change'
  | 'follow-up'
  | 'approval'
  | 'whatsapp'

type Tone = 'professional' | 'friendly' | 'concise'

const TEMPLATES: { id: TemplateId; label: string }[] = [
  { id: 'clarification', label: 'Initial clarification email' },
  { id: 'understanding', label: 'Project understanding summary' },
  { id: 'contradiction', label: 'Contradiction resolution email' },
  { id: 'scope-change', label: 'Scope change confirmation' },
  { id: 'follow-up', label: 'Follow-up email' },
  { id: 'approval', label: 'Final scope approval request' },
  { id: 'whatsapp', label: 'Short WhatsApp-style message' },
]

function buildDraft(params: {
  template: TemplateId
  tone: Tone
  projectMeta: ProjectMetadata
  analysis: AnalyzeResponse
  questions: ClarificationQuestion[]
  freelancerName: string
}): { subject: string; body: string } {
  const { template, tone, projectMeta, analysis, questions, freelancerName } = params
  const greeting = tone === 'friendly' ? 'Hi there,' : tone === 'concise' ? 'Hi,' : 'Hello,'
  const closing =
    tone === 'friendly'
      ? `Best,\n${freelancerName}`
      : tone === 'concise'
        ? `Thanks,\n${freelancerName}`
        : `Best regards,\n${freelancerName}`

  const confirmed = analysis.items.filter((i) => i.status === 'Confirmed').map((i) => `- ${i.text}`)
  const qLines = questions.map((q, i) => `${i + 1}. ${q.question}`)
  const contraLines = analysis.contradictions.map(
    (c) => `- ${c.topic}: "${c.quote_a}" vs. "${c.quote_b}"`,
  )

  if (template === 'whatsapp') {
    return {
      subject: `${projectMeta.name} — quick questions`,
      body: [
        `Hi! Thanks for sending over the details for ${projectMeta.name}.`,
        qLines.length ? `Before I finalise the scope, could you clarify:\n${qLines.slice(0, 4).join('\n')}` : 'Everything looks clear so far!',
        `— ${freelancerName}`,
      ].join('\n\n'),
    }
  }

  if (template === 'contradiction') {
    return {
      subject: `${projectMeta.name} — clarifying conflicting details`,
      body: [
        greeting,
        `Thank you for sharing the requirements for ${projectMeta.name}. While reviewing the details, I noticed a couple of conflicting points that I want to confirm before we proceed:`,
        contraLines.length ? contraLines.join('\n') : '- No contradictions detected.',
        'Could you let me know which option you prefer so I can update the project brief?',
        closing,
      ].join('\n\n'),
    }
  }

  if (template === 'understanding') {
    return {
      subject: `${projectMeta.name} — summary of confirmed scope`,
      body: [
        greeting,
        `Here is a summary of what is currently confirmed for ${projectMeta.name}:`,
        confirmed.length ? confirmed.join('\n') : '- No confirmed requirements yet.',
        'Please let me know if anything is missing or needs adjustment.',
        closing,
      ].join('\n\n'),
    }
  }

  if (template === 'approval') {
    return {
      subject: `${projectMeta.name} — ready for final scope approval`,
      body: [
        greeting,
        `We have reviewed all requirements for ${projectMeta.name}. Please confirm if you approve the agreed scope and deliverables so we can begin.`,
        confirmed.length ? `Confirmed items:\n${confirmed.join('\n')}` : '',
        closing,
      ]
        .filter(Boolean)
        .join('\n\n'),
    }
  }

  if (template === 'follow-up') {
    return {
      subject: `Following up: ${projectMeta.name} clarifications`,
      body: [
        greeting,
        `Just following up on the open questions for ${projectMeta.name} so we can lock in the timeline and deliverables:`,
        qLines.length ? qLines.join('\n') : '- No open questions remaining.',
        closing,
      ].join('\n\n'),
    }
  }

  if (template === 'scope-change') {
    return {
      subject: `${projectMeta.name} — scope update confirmation`,
      body: [
        greeting,
        `Thanks for the updated request for ${projectMeta.name}. Before adopting these changes into the project brief, please confirm the updated scope and any open questions:`,
        qLines.length ? qLines.join('\n') : '- Please confirm you would like to proceed with the updated scope.',
        closing,
      ].join('\n\n'),
    }
  }

  // Default: Initial clarification email
  return {
    subject: `${projectMeta.name} — a few quick questions before we start`,
    body: [
      greeting,
      `Thank you for sending over the details for ${projectMeta.name}.`,
      confirmed.length ? `Here is what I have confirmed so far:\n${confirmed.slice(0, 5).join('\n')}` : '',
      qLines.length
        ? `To make sure we are aligned on scope, timeline, and deliverables, could you clarify:\n${qLines.join('\n')}`
        : 'Everything looks clear so far.',
      'Once you reply, I will update the project brief and share the final version for your approval.',
      closing,
    ]
      .filter(Boolean)
      .join('\n\n'),
  }
}

export function CommunicationStudio({
  analysis,
  projectMeta,
  session,
  selectedQuestions,
  onOpenQuestions,
}: {
  analysis: AnalyzeResponse
  projectMeta: ProjectMetadata
  session: DemoSession
  selectedQuestions: ClarificationQuestion[]
  onOpenQuestions: () => void
}) {
  const [template, setTemplate] = useState<TemplateId>('clarification')
  const [tone, setTone] = useState<Tone>('professional')
  const [recipient, setRecipient] = useState('')
  const initial = buildDraft({
    template: 'clarification',
    tone: 'professional',
    projectMeta,
    analysis,
    questions: selectedQuestions,
    freelancerName: session.user.name,
  })
  const [subject, setSubject] = useState(initial.subject)
  const [body, setBody] = useState(initial.body)
  const [copied, setCopied] = useState(false)
  const [gmailNotice, setGmailNotice] = useState<string | null>(null)

  const regenerate = (nextTemplate: TemplateId = template, nextTone: Tone = tone) => {
    const draft = buildDraft({
      template: nextTemplate,
      tone: nextTone,
      projectMeta,
      analysis,
      questions: selectedQuestions,
      freelancerName: session.user.name,
    })
    setSubject(draft.subject)
    setBody(draft.body)
  }

  const draftText = () =>
    [
      recipient.trim() ? `To: ${recipient.trim()}` : '',
      `Subject: ${subject}`,
      '',
      body,
    ]
      .filter((line, index, lines) => line !== '' || index === 2 || (index > 0 && lines[index - 1] !== ''))
      .join('\n')

  const writeClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch {
      // Fall through to the textarea copy fallback.
    }
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(area)
      return ok
    } catch {
      return false
    }
  }

  const handleCopy = async () => {
    const ok = await writeClipboard(draftText())
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
      setGmailNotice('Draft copied with recipient, subject, and body.')
    } else {
      setGmailNotice('Clipboard access is unavailable. Select the recipient, subject, and body manually or download the .txt draft.')
    }
  }

  const handleOpenGmail = async () => {
    const url = buildGmailComposeUrl({ to: recipient.trim(), subject, body })
    if (url.length > 1800) {
      // Long drafts do not fit reliably in a Gmail compose URL. Open a short
      // compose window with recipient and subject, then put the full draft on
      // the clipboard so the user can paste the body manually.
      const shortUrl = buildGmailComposeUrl({ to: recipient.trim(), subject, body: '' })
      window.open(shortUrl, '_blank', 'noopener,noreferrer')
      const copiedDraft = await writeClipboard(draftText())
      setGmailNotice(
        copiedDraft
          ? 'This message is too long for a Gmail compose link. Gmail opened with the recipient and subject, and the full draft (recipient, subject, and body) was copied. Paste the body into Gmail and review it before sending. BriefReady never sends email automatically.'
          : 'This message is too long for a Gmail compose link. Gmail opened with the recipient and subject, but clipboard access failed. Use Copy draft or Download .txt, then paste the body into Gmail.',
      )
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
      setGmailNotice('Opened Gmail compose with the recipient, subject, and body. Review and send manually—BriefReady never sends emails automatically.')
    }
  }

  const handleDownloadTxt = () => {
    const url = URL.createObjectURL(new Blob([`Subject: ${subject}\n\n${body}`], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${projectMeta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-email.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-4 pb-20 sm:pb-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[14px] border border-[#E4DCF7] bg-gradient-to-r from-[#F3EEFE] via-[#F7F4FE] to-[#FFFFFF] px-6 py-4 dark:border-[#342E4F] dark:from-[#211C33] dark:via-[#1C1A2B] dark:to-[#131C2E]">
        <div className="flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#EAE2FD] text-[#7C3AED] dark:bg-purple-950/60 dark:text-purple-300">
              <Mail className="size-4.5" aria-hidden="true" />
            </span>
            <span className="h-7 w-px shrink-0 bg-[#DFD5F6] dark:bg-purple-900/60" aria-hidden="true" />
            <h2
              title="Draft, edit, and send clarification emails or WhatsApp messages from your project analysis."
              aria-label="Client Communication Studio: Draft, edit, and send clarification emails or WhatsApp messages from your project analysis."
              className="text-xl font-bold tracking-tight text-[#0D1F36] dark:text-white sm:text-2xl"
            >
              Client Communication Studio
            </h2>
          </div>

          <div className="hidden shrink-0 sm:block" aria-hidden="true">
            <svg width="136" height="68" viewBox="0 0 136 68" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 68C36 42 84 36 136 44V68H18Z" fill="#EDE9FE" fillOpacity="0.85" />
              <path d="M40 22L32 18M39 30H30M42 38L35 42" stroke="#7C3AED" strokeWidth="1.6" strokeLinecap="round" />
              <rect x="62" y="10" width="44" height="36" rx="4" transform="rotate(8 62 10)" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="1.4" />
              <rect x="69" y="18" width="26" height="3" rx="1.5" transform="rotate(8 69 18)" fill="#C4B5FD" />
              <rect x="68" y="25" width="20" height="3" rx="1.5" transform="rotate(8 68 25)" fill="#DDD6FE" />
              <path d="M52 28L82 46L112 28V60C112 62.2 110.2 64 108 64H56C53.8 64 52 62.2 52 60V28Z" fill="#C4B5FD" />
              <path d="M52 28L82 46L112 28" stroke="#A78BFA" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </section>

      {gmailNotice && (
        <p role="status" className="rounded-lg border border-[#1D4ED8]/30 bg-[#DBEAFE]/50 px-4 py-2.5 text-xs text-foreground">
          {gmailNotice}
        </p>
      )}

      {/* Compose Message Card */}
      <section className="rounded-xl border border-[var(--readiness-border)] bg-[var(--readiness-surface)] shadow-xs">
        <header className="flex items-center gap-2.5 border-b border-[var(--readiness-border)] px-5 py-3.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-[#F3EEFE] text-[#7C3AED] dark:bg-purple-950/50 dark:text-purple-300">
            <Pencil className="size-3.5" aria-hidden="true" />
          </span>
          <h3 className="text-sm font-bold text-foreground">Compose message</h3>
        </header>

        {/* Toolbar Row */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-[var(--readiness-border)] px-5 py-3">
          <div className="flex w-full min-w-0 flex-col gap-3 sm:w-auto sm:flex-row sm:flex-nowrap sm:items-center">
            <div className="flex items-center gap-2">
              <label htmlFor="comm-template" className="shrink-0 whitespace-nowrap text-sm font-medium text-muted-foreground">Template</label>
              <select
                id="comm-template"
                value={template}
                onChange={(e) => {
                  const t = e.target.value as TemplateId
                  setTemplate(t)
                  regenerate(t, tone)
                }}
                className="h-10 w-full truncate whitespace-nowrap rounded-lg border border-[var(--readiness-border)] bg-background px-3 text-sm text-foreground focus:border-[#1D4ED8] focus:outline-none sm:w-[260px] sm:flex-[0_0_260px]"
              >
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>

            <span className="hidden h-6 w-px shrink-0 bg-[var(--readiness-border)] sm:inline-block" aria-hidden="true" />

            <div className="flex items-center gap-2">
              <label htmlFor="comm-tone" className="shrink-0 whitespace-nowrap text-sm font-medium text-muted-foreground">Tone</label>
              <select
                id="comm-tone"
                value={tone}
                onChange={(e) => {
                  const tn = e.target.value as Tone
                  setTone(tn)
                  regenerate(template, tn)
                }}
                className="h-10 w-full truncate whitespace-nowrap rounded-lg border border-[var(--readiness-border)] bg-background px-3 text-sm text-foreground focus:border-[#1D4ED8] focus:outline-none sm:w-[150px] sm:flex-[0_0_150px]"
              >
                <option value="professional">Professional</option>
                <option value="friendly">Friendly</option>
                <option value="concise">Concise</option>
              </select>
            </div>
          </div>

          <div className="grid w-full shrink-0 grid-cols-2 gap-2 whitespace-nowrap sm:flex sm:w-auto sm:flex-nowrap sm:items-center">
            <ToolbarButton className="h-10 rounded-lg px-3 text-sm" onClick={() => regenerate()}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset draft
            </ToolbarButton>
            <ToolbarButton className="h-10 rounded-lg px-3 text-sm" onClick={handleCopy}>
              {copied ? <Check className="size-4 text-[#1F8A4C]" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy Email'}
            </ToolbarButton>
            <ToolbarButton className="h-10 rounded-lg px-3 text-sm" onClick={handleDownloadTxt}>
              <Download className="size-4" aria-hidden="true" />
              .txt
            </ToolbarButton>
            <button
              type="button"
              onClick={handleOpenGmail}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0D1F36] px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#162D4D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] dark:bg-[#1D4ED8] dark:hover:bg-[#1E40AF]"
            >
              <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M20 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V6C22 4.9 21.1 4 20 4Z" fill="#FFFFFF" fillOpacity="0.15" />
                <path d="M4 7L12 13L20 7" stroke="#EA4335" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Open in Gmail
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Email Composer Fields */}
        <div className="space-y-4 p-5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="comm-to" className="text-xs font-semibold text-foreground">Recipient email (optional)</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                  id="comm-to"
                  type="email"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="client@company.com"
                  className="h-9 w-full rounded-lg border border-[var(--readiness-border)] bg-muted/40 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#1D4ED8] focus:bg-background focus:outline-none"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="comm-subject" className="text-xs font-semibold text-foreground">Subject</label>
              <div className="relative">
                <Tag className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                  id="comm-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--readiness-border)] bg-muted/40 pl-9 pr-3 text-xs text-foreground focus:border-[#1D4ED8] focus:bg-background focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="comm-body" className="text-xs font-semibold text-foreground">Message body</label>
            <div className="relative">
              <MessageSquare className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted-foreground" aria-hidden="true" />
              <textarea
                id="comm-body"
                rows={13}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full rounded-lg border border-[var(--readiness-border)] bg-muted/40 py-3 pl-10 pr-4 text-sm leading-relaxed text-foreground focus:border-[#1D4ED8] focus:bg-background focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--readiness-border)] pt-3 text-xs text-muted-foreground">
            <span>Tip: Download your PDF brief from Reports &amp; Exports to attach it manually in Gmail.</span>
            <button type="button" onClick={onOpenQuestions} className="font-semibold text-[#1D4ED8] hover:underline dark:text-blue-400">
              Log client reply in Clarification Questions →
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
