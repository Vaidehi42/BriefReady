'use client'

import { useState } from 'react'
import { Check, Copy, Download, ExternalLink, Mail, RotateCcw } from 'lucide-react'
import type { AnalyzeResponse, ClarificationQuestion } from '@/lib/api'
import type { DemoSession } from '@/lib/auth-service'
import type { ProjectMetadata } from '@/lib/project-meta'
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
  const industryLine = `Industry focus: ${analysis.primary_industry_name || 'General project'}${analysis.secondary_industry_names?.length ? ` · Also relevant: ${analysis.secondary_industry_names.join(', ')}` : ''}`

  if (template === 'whatsapp') {
    return {
      subject: `${projectMeta.name} — quick questions`,
      body: [
        `Hi! Thanks for sending over the details for ${projectMeta.name}.`,
        industryLine,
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
        industryLine,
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
        industryLine,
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
        industryLine,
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
        industryLine,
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
        industryLine,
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
      industryLine,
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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore
    }
  }

  const handleOpenGmail = async () => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    if (url.length > 1800) {
      await handleCopy()
      setGmailNotice('Draft was copied to your clipboard because it exceeds Gmail URL length limits. Paste it into the opened Gmail window.')
      window.open('https://mail.google.com/mail/?view=cm&fs=1', '_blank', 'noopener,noreferrer')
    } else {
      setGmailNotice('Opened Gmail compose with your draft. Review and send manually—BriefReady never sends emails automatically.')
      window.open(url, '_blank', 'noopener,noreferrer')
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
    <div className="flex flex-col gap-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="comm-template" className="text-xs font-medium text-muted-foreground">Template</label>
            <select
              id="comm-template"
              value={template}
              onChange={(e) => {
                const t = e.target.value as TemplateId
                setTemplate(t)
                regenerate(t, tone)
              }}
              className="h-8 rounded-md border border-border bg-input px-2.5 text-xs text-foreground"
            >
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="comm-tone" className="text-xs font-medium text-muted-foreground">Tone</label>
            <select
              id="comm-tone"
              value={tone}
              onChange={(e) => {
                const tn = e.target.value as Tone
                setTone(tn)
                regenerate(template, tn)
              }}
              className="h-8 rounded-md border border-border bg-input px-2.5 text-xs text-foreground"
            >
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="concise">Concise</option>
            </select>
          </div>

          <ToolbarButton onClick={() => regenerate()}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset draft
          </ToolbarButton>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToolbarButton onClick={handleCopy}>
            {copied ? <Check className="size-3.5 text-[#1F8A4C]" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy Email'}
          </ToolbarButton>
          <ToolbarButton onClick={handleDownloadTxt}>
            <Download className="size-3.5" aria-hidden="true" />
            .txt
          </ToolbarButton>
          <ToolbarButton variant="primary" onClick={handleOpenGmail}>
            <Mail className="size-3.5" aria-hidden="true" />
            Open in Gmail
            <ExternalLink className="size-3" aria-hidden="true" />
          </ToolbarButton>
        </div>
      </div>

      {gmailNotice && (
        <p role="status" className="rounded-md border border-[#1D4ED8]/30 bg-[#DBEAFE]/50 px-3.5 py-2 text-xs text-foreground">
          {gmailNotice}
        </p>
      )}

      {/* Email Composer */}
      <div className="space-y-3 rounded-lg border border-border bg-card p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="comm-to" className="text-xs font-medium text-muted-foreground">Recipient email (optional)</label>
            <input
              id="comm-to"
              type="email"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="client@company.com"
              className="h-9 w-full rounded-md border border-border bg-input px-3 text-sm text-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="comm-subject" className="text-xs font-medium text-muted-foreground">Subject</label>
            <input
              id="comm-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-9 w-full rounded-md border border-border bg-input px-3 text-sm text-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="comm-body" className="text-xs font-medium text-muted-foreground">Message body</label>
          <textarea
            id="comm-body"
            rows={14}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-md border border-border bg-input p-3.5 text-sm leading-relaxed text-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <span>Tip: Download your PDF brief from Reports &amp; Exports to attach it manually in Gmail.</span>
          <button type="button" onClick={onOpenQuestions} className="font-medium text-[#1D4ED8] hover:underline">
            Log client reply in Clarification Questions →
          </button>
        </div>
      </div>
    </div>
  )
}
