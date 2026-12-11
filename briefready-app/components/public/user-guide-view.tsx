'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, Menu, Search, X } from 'lucide-react'
import { SiteNav } from '@/components/landing/site-nav'
import { SiteFooter } from '@/components/landing/workspace-cta'
import {
  GUIDE_GROUPS,
  GUIDE_TOPICS,
  type GuideGroupId,
  type GuideTopic,
} from '@/lib/user-guide-data'
import { cn } from '@/lib/utils'

export function UserGuideView() {
  const [activeSlug, setActiveSlug] = useState<string>(GUIDE_TOPICS[0].slug)
  const [query, setQuery] = useState('')
  const [collapsedGroups, setCollapsedGroups] = useState<Record<GuideGroupId, boolean>>({
    'getting-started': false,
    'core-workspace': false,
    'clarifications-collaboration': false,
    'project-tools': false,
    resources: false,
  })
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('topic')
    if (param && GUIDE_TOPICS.some((t) => t.slug === param)) {
      setActiveSlug(param)
    }
    const onPopState = () => {
      const nextParam = new URLSearchParams(window.location.search).get('topic')
      if (nextParam && GUIDE_TOPICS.some((t) => t.slug === nextParam)) {
        setActiveSlug(nextParam)
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const selectTopic = (slug: string) => {
    setActiveSlug(slug)
    setMobileOpen(false)
    const url = new URL(window.location.href)
    url.searchParams.set('topic', slug)
    window.history.pushState({}, '', url.toString())
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return GUIDE_TOPICS
    return GUIDE_TOPICS.filter((t) => {
      const hay = [
        t.title,
        t.whyItExists ?? '',
        ...t.paragraphs,
        ...(t.steps ?? []),
        ...(t.bullets?.map((b) => `${b.label} ${b.text}`) ?? []),
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [query])

  const activeIndex = GUIDE_TOPICS.findIndex((t) => t.slug === activeSlug)
  const activeTopic: GuideTopic = GUIDE_TOPICS[activeIndex] ?? GUIDE_TOPICS[0]
  const prevTopic = activeIndex > 0 ? GUIDE_TOPICS[activeIndex - 1] : null
  const nextTopic = activeIndex < GUIDE_TOPICS.length - 1 ? GUIDE_TOPICS[activeIndex + 1] : null

  const tocItems = useMemo(() => {
    const items: Array<{ id: string; label: string }> = []
    if (activeTopic.whyItExists) items.push({ id: 'why-it-exists', label: 'Why it exists' })
    items.push({ id: 'overview', label: 'Details' })
    if (activeTopic.steps?.length) items.push({ id: 'how-to-use', label: 'How to use it' })
    if (activeTopic.table) items.push({ id: 'reference-table', label: 'Reference' })
    if (activeTopic.note) items.push({ id: 'limitations', label: 'Important limitations' })
    return items
  }, [activeTopic])

  const renderSidebar = () => (
    <div className="space-y-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-[#64748B]" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search user guide..."
          aria-label="Search user guide"
          className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D4ED8] focus:outline-none"
        />
      </div>

      <nav aria-label="User Guide sections" className="space-y-4">
        {GUIDE_GROUPS.map((group) => {
          const topics = filteredTopics.filter((t) => t.group === group.id)
          if (topics.length === 0) return null
          const isCollapsed = collapsedGroups[group.id] && !query.trim()
          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() =>
                  setCollapsedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                }
                className="flex w-full items-center justify-between py-1 text-left text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B] hover:text-[#0F172A]"
              >
                <span>{group.label}</span>
                <ChevronDown
                  className={cn('size-3.5 transition-transform', isCollapsed && '-rotate-90')}
                  aria-hidden="true"
                />
              </button>
              {!isCollapsed && (
                <ul className="mt-1 space-y-0.5 border-l border-[#E2E8F0] pl-2.5">
                  {topics.map((topic) => (
                    <li key={topic.slug}>
                      <button
                        type="button"
                        onClick={() => selectTopic(topic.slug)}
                        className={cn(
                          'w-full rounded-md px-2.5 py-1.5 text-left text-xs transition',
                          topic.slug === activeTopic.slug
                            ? 'bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                            : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]',
                        )}
                      >
                        {topic.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </nav>
    </div>
  )

  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <SiteNav />

      <div className="mx-auto max-w-7xl px-5 pb-16 pt-24 md:px-8">
        {/* Mobile Docs Drawer Trigger */}
        <div className="mb-6 flex items-center justify-between border-b border-[#E2E8F0] pb-3 lg:hidden">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
            <BookOpen className="size-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>User Guide</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#334155]"
          >
            {mobileOpen ? <X className="size-3.5" /> : <Menu className="size-3.5" />}
            Topics
          </button>
        </div>

        {mobileOpen && (
          <div className="mb-8 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:hidden">
            {renderSidebar()}
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-12">
          {/* Left Sidebar */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2">{renderSidebar()}</div>
          </aside>

          {/* Main Reading Area */}
          <main className="min-w-0 max-w-[760px] lg:col-span-9 xl:col-span-7">
            <p className="text-xs text-[#64748B]">
              User Guide <span className="mx-1.5">/</span>{' '}
              <span className="font-medium text-[#1D4ED8]">
                {GUIDE_GROUPS.find((g) => g.id === activeTopic.group)?.label}
              </span>{' '}
              <span className="mx-1.5">/</span> {activeTopic.title}
            </p>
            <h1 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#0B1F3A]">
              {activeTopic.title}
            </h1>

            {activeTopic.whyItExists && (
              <div id="why-it-exists" className="mt-6 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">Why it exists</p>
                <p className="mt-1 text-sm leading-relaxed text-[#1E3A8A]">{activeTopic.whyItExists}</p>
              </div>
            )}

            <div id="overview" className="mt-6 space-y-4 text-[15px] leading-7 text-[#334155]">
              {activeTopic.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>

            {activeTopic.bullets && (
              <ul className="mt-6 space-y-3">
                {activeTopic.bullets.map((b) => (
                  <li key={b.label} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm">
                    <span className="font-semibold text-[#0F172A]">{b.label}: </span>
                    <span className="text-[#475569]">{b.text}</span>
                  </li>
                ))}
              </ul>
            )}

            {activeTopic.steps && (
              <div id="how-to-use" className="mt-8">
                <h2 className="text-base font-semibold text-[#0B1F3A]">How to use it</h2>
                <ol className="mt-3 space-y-2.5 text-sm text-[#334155]">
                  {activeTopic.steps.map((step, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0B1F3A] font-mono text-xs font-semibold text-white">
                        {i + 1}
                      </span>
                      <span className="pt-0.5 leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {activeTopic.table && (
              <div id="reference-table" className="mt-8 overflow-x-auto rounded-xl border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                      {activeTopic.table.headers.map((h) => (
                        <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {activeTopic.table.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className={cn('px-4 py-3', cIdx === 0 ? 'font-semibold text-[#0F172A]' : 'text-[#475569]')}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTopic.note && (
              <div id="limitations" className="mt-8 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs leading-relaxed text-[#475569]">
                <strong className="text-[#0F172A]">Important: </strong>
                {activeTopic.note}
              </div>
            )}

            {/* Previous / Next Navigation */}
            <div className="mt-12 flex items-center justify-between border-t border-[#E2E8F0] pt-6">
              {prevTopic ? (
                <button
                  type="button"
                  onClick={() => selectTopic(prevTopic.slug)}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#475569] hover:text-[#1D4ED8]"
                >
                  <ArrowLeft className="size-3.5" />
                  <span>{prevTopic.title}</span>
                </button>
              ) : (
                <span />
              )}
              {nextTopic ? (
                <button
                  type="button"
                  onClick={() => selectTopic(nextTopic.slug)}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#475569] hover:text-[#1D4ED8]"
                >
                  <span>{nextTopic.title}</span>
                  <ArrowRight className="size-3.5" />
                </button>
              ) : (
                <span />
              )}
            </div>
          </main>

          {/* Right Table of Contents */}
          <aside className="hidden xl:col-span-2 xl:block">
            <div className="sticky top-24 border-l border-[#E2E8F0] pl-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                On this page
              </p>
              <ul className="mt-3 space-y-2 text-xs">
                {tocItems.map((item) => (
                  <li key={item.id}>
                    <a href={`#${item.id}`} className="text-[#475569] hover:text-[#1D4ED8]">
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>

      <div className="dark bg-[#0B1F3A] text-white">
        <SiteFooter />
      </div>
    </div>
  )
}
