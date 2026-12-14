'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Maximize2, MessageSquare, Minimize2, Send, Trash2, X } from 'lucide-react'
import { askBriefAssistAI } from '@/lib/api'
import {
  answerOffline,
  getSuggestedQuestions,
  type AssistantContext,
  type AssistantMessage,
} from '@/lib/assistant'
import { cn } from '@/lib/utils'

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

  // Reset conversation when switching projects
  useEffect(() => {
    setMessages([])
  }, [context.projectTitle])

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
      const offline = answerOffline(trimmed, context)
      const botMsg: AssistantMessage = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: offline.text,
        evidenceRef: offline.evidenceRef,
        action: offline.action,
        mode: 'offline',
      }
      setMessages((prev) => [...prev, botMsg])
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
      })
      return
    }

    // Hybrid AI fallback for complex natural-language questions when AI mode is active
    setLoadingAI(true)
    try {
      const res = await askBriefAssistAI(trimmed, {
        tab: context.tab,
        projectTitle: context.projectTitle,
        statusCounts: context.statusCounts,
        evidenceCoveragePct: context.evidenceCoveragePct,
        readiness: context.readinessLabel,
        selectedItem: context.selectedItem
          ? {
              id: context.selectedItem.id,
              text: context.selectedItem.text,
              status: context.selectedItem.status,
              source_quote: context.selectedItem.source_quote,
            }
          : null,
      })
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now() + 1}`, role: 'assistant', text: res.answer, mode: 'ai' },
      ])
    } catch (e) {
      console.error('BriefAssist AI call failed:', e)
      const offline = answerOffline(trimmed, context)
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now() + 1}`,
          role: 'assistant',
          text: `AI assistant is currently unavailable. Offline fallback: ${offline.text}`,
          mode: 'offline',
        },
      ])
    } finally {
      setLoadingAI(false)
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
      })
    }
  }

  useEffect(() => {
    if (pendingPrompt && open) {
      sendQuestion(pendingPrompt)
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
        className="fixed bottom-5 right-5 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-[#0B1F3A] px-4 text-xs font-medium text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
      >
        <MessageSquare className="size-4" aria-hidden="true" />
        <span>BriefAssist</span>
      </button>
    )
  }

  return (
    <section
      aria-label="BriefAssist product assistant"
      className={cn(
        'fixed bottom-5 right-5 z-50 flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl transition-all',
        expanded ? 'h-[min(78svh,640px)] w-[min(92vw,520px)]' : 'h-[min(70svh,500px)] w-[min(92vw,380px)]',
      )}
    >
      {/* Compact Navy Header */}
      <header className="flex items-center justify-between gap-2 bg-[#0B1F3A] px-4 py-3 text-white">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold leading-tight">BriefAssist</h2>
          <p className="truncate text-[11px] text-white/70">
            Your project clarity assistant · {context.projectTitle}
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

      {/* Scrollable Conversation Area */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-input p-3.5 text-xs">
        {messages.length === 0 && (
          <div className="rounded-lg border border-border bg-card p-3 text-muted-foreground">
            Ask about your project readiness, evidence coverage, why a requirement was flagged, or how to use BriefReady.
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={cn('flex flex-col gap-1.5', m.role === 'user' ? 'items-end' : 'items-start')}>
            <div
              className={cn(
                'max-w-[90%] rounded-lg px-3 py-2 leading-relaxed',
                m.role === 'user'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'border border-border bg-card text-foreground',
              )}
            >
              <p>{m.text}</p>

              {m.evidenceRef && (
                <button
                  type="button"
                  onClick={() => onSelectEvidence(m.evidenceRef!.id)}
                  className="mt-2 block text-left"
                >
                  <span
                    className={cn(
                      'inline text-[11px]',
                      m.evidenceRef.status === 'Confirmed' ? 'marker-confirmed' : 'marker-unclear',
                    )}
                  >
                    &ldquo;{m.evidenceRef.quote}&rdquo;
                  </span>
                </button>
              )}

              {m.action && (
                <button
                  type="button"
                  onClick={() => onNavigate(m.action!.tab)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                >
                  {m.action.label}
                  <ArrowRight className="size-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Suggested Question Chips */}
      <div className="flex flex-wrap gap-1.5 border-t border-border bg-card px-3 py-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => sendQuestion(s)}
            className="rounded-md border border-border bg-input px-2 py-1 text-[11px] text-foreground hover:border-[#1D4ED8] hover:bg-accent"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          sendQuestion(input)
        }}
        className="flex items-center gap-2 border-t border-border bg-card p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask BriefAssist..."
          aria-label="Ask BriefAssist"
          className="h-8 flex-1 rounded-md border border-border bg-input px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#1D4ED8] focus:bg-card focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          aria-label="Send message"
          className="inline-flex size-8 items-center justify-center rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50"
        >
          <Send className="size-3.5" aria-hidden="true" />
        </button>
      </form>
    </section>
  )
}
