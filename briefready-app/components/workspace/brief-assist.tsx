'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Loader2, Maximize2, MessageSquare, Minimize2, Send, Trash2, X } from 'lucide-react'
import { ApiError, askBriefAssistAI } from '@/lib/api'
import { buildProjectAssistPayload, parseAssistAiResponse } from '@/lib/assist-context'
import {
  answerOffline,
  getSuggestedQuestions,
  type AssistantContext,
  type AssistantMessage,
} from '@/lib/assistant'
import { cn } from '@/lib/utils'

function formatAnswer(text: string) {
  return text.split(/\n{2,}/).map((block, index) => (
    <p key={index} className="whitespace-pre-wrap">
      {block}
    </p>
  ))
}

export function BriefAssist({
  context,
  open,
  onOpenChange,
  pendingPrompt,
  onConsumePendingPrompt,
  onNavigate,
  onSelectEvidence,
}: {
  context: AssistantContext
  open: boolean
  onOpenChange: (open: boolean) => void
  pendingPrompt: string | null
  onConsumePendingPrompt: () => void
  onNavigate: (tab: string) => void
  onSelectEvidence: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [loadingAI, setLoadingAI] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMessages([])
  }, [context.projectTitle])

  const pushAssistant = (msg: AssistantMessage) => {
    setMessages((prev) => [...prev, msg])
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
    })
  }

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || loadingAI) return
    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      mode: 'offline',
    }
    setMessages((prev) => [...prev, userMsg])
    setInput('')

    if (context.mode === 'deterministic') {
      const offline = answerOffline(trimmed, { ...context, pendingQuestion: trimmed })
      pushAssistant({
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: offline.text,
        evidenceRef: offline.evidenceRef,
        evidenceRefs: offline.evidenceRef ? [offline.evidenceRef] : undefined,
        action: offline.action,
        mode: 'offline',
      })
      return
    }

    setLoadingAI(true)
    try {
      const payload = buildProjectAssistPayload({ ...context, pendingQuestion: trimmed }, context.analysis)
      const res = await askBriefAssistAI(trimmed, payload as unknown as Record<string, unknown>)
      const parsed = parseAssistAiResponse(res.answer, context.analysis?.items ?? [])
      pushAssistant({
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: parsed.answer,
        evidenceRef: parsed.citations[0],
        evidenceRefs: parsed.citations,
        action: parsed.action ?? undefined,
        mode: 'ai',
      })
    } catch (e) {
      const offline = answerOffline(trimmed, { ...context, pendingQuestion: trimmed })
      const detail = e instanceof ApiError ? e.detail : 'AI assistant is currently unavailable.'
      pushAssistant({
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: `${detail}\n\nOffline fallback: ${offline.text}`,
        evidenceRef: offline.evidenceRef,
        evidenceRefs: offline.evidenceRef ? [offline.evidenceRef] : undefined,
        action: offline.action,
        mode: 'offline',
      })
    } finally {
      setLoadingAI(false)
    }
  }

  useEffect(() => {
    if (pendingPrompt && open) {
      void sendQuestion(pendingPrompt)
      onConsumePendingPrompt()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt, open])

  const suggestions = getSuggestedQuestions(context.tab, !!context.selectedItem)

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label="Open BriefAssist"
        className="fixed bottom-5 right-5 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-[#0B1F3A] px-4 text-xs font-medium text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border dark:border-[#1F2D44] dark:bg-[#111C2E] dark:hover:bg-[#162338]"
      >
        <MessageSquare className="size-4" aria-hidden="true" />
        <span>BriefAssist</span>
      </button>
    )
  }

  return (
    <section
      aria-label="BriefAssist project copilot"
      className={cn(
        'fixed bottom-5 right-5 z-50 flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-paper transition-all',
        expanded ? 'h-[min(78svh,640px)] w-[min(92vw,520px)]' : 'h-[min(70svh,520px)] w-[min(92vw,400px)]',
      )}
    >
      <header className="flex items-center justify-between gap-2 bg-[#0B1F3A] px-4 py-3 text-white dark:border-b dark:border-[#1F2D44] dark:bg-[#111C2E]">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold leading-tight">BriefAssist</h2>
          <p className="truncate text-[11px] text-white/70">
            Grounded in {context.projectTitle}
            {context.mode === 'ai' ? ' · Gemini' : ' · Offline'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="inline-flex size-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? 'Compact view' : 'Expand view'}
            aria-label={expanded ? 'Compact view' : 'Expand view'}
            className="inline-flex size-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          >
            {expanded ? <Minimize2 className="size-3.5" aria-hidden="true" /> : <Maximize2 className="size-3.5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            title="Close BriefAssist"
            aria-label="Close BriefAssist"
            className="inline-flex size-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-ice/40 p-3.5 text-xs dark:bg-input/30">
        {messages.length === 0 && (
          <div className="rounded-lg border border-border bg-card p-3 leading-relaxed text-muted-foreground">
            Ask about this project’s requirements, evidence, contradictions, budget, deadline, or missing decisions.
            Answers stay grounded in the active brief.
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={cn('flex flex-col gap-1.5', m.role === 'user' ? 'items-end' : 'items-start')}>
            <div
              className={cn(
                'max-w-[92%] rounded-lg px-3 py-2 leading-relaxed',
                m.role === 'user'
                  ? 'bg-primary text-white'
                  : 'border border-border bg-card text-foreground shadow-hairline',
              )}
            >
              {m.role === 'assistant' && (
                <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  {m.mode === 'ai' ? 'Gemini' : 'Offline'}
                </p>
              )}
              <div className="space-y-2">{formatAnswer(m.text)}</div>

              {(m.evidenceRefs ?? (m.evidenceRef ? [m.evidenceRef] : [])).map((ref) => (
                <button
                  key={`${m.id}-${ref.id}`}
                  type="button"
                  onClick={() => onSelectEvidence(ref.id)}
                  className="mt-2 block text-left"
                >
                  <span
                    className={cn(
                      'inline text-[11px]',
                      ref.status === 'Confirmed' ? 'marker-confirmed' : 'marker-unclear',
                    )}
                  >
                    {ref.id}: “{ref.quote}”
                  </span>
                </button>
              ))}

              {m.action && (
                <button
                  type="button"
                  onClick={() => onNavigate(m.action!.tab)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  {m.action.label}
                  <ArrowRight className="size-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ))}

        {loadingAI && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Reading the active project…
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 border-t border-border bg-card px-3 py-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void sendQuestion(s)}
            className="rounded-md border border-border bg-input px-2 py-1 text-[11px] text-foreground hover:border-primary hover:bg-accent"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void sendQuestion(input)
        }}
        className="flex items-center gap-2 border-t border-border bg-card p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this project…"
          aria-label="Ask BriefAssist"
          className="h-9 flex-1 rounded-md border border-border bg-input px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loadingAI}
          aria-label="Send message"
          className="inline-flex size-9 items-center justify-center rounded-md bg-primary text-white hover:bg-[#1E40AF] disabled:opacity-50"
        >
          {loadingAI ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Send className="size-3.5" aria-hidden="true" />}
        </button>
      </form>
    </section>
  )
}
