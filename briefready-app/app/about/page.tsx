import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SiteNav } from '@/components/landing/site-nav'
import { SiteFooter } from '@/components/landing/workspace-cta'

export const metadata: Metadata = {
  title: 'About Us — BriefReady',
  description:
    'Meet Team SV and learn the story, philosophy, and journey behind BriefReady.',
}

const PHILOSOPHY = [
  {
    title: 'Evidence over assumptions',
    body: 'Every confirmed requirement should trace directly back to the client’s own words—never an unverified guess.',
  },
  {
    title: 'Clarity before commitment',
    body: 'Ambiguities, missing decisions, and contradictions belong on the table before work begins, not halfway through delivery.',
  },
  {
    title: 'Human judgment over blind AI trust',
    body: 'AI assists with extraction and drafting, while freelancers and clients remain in full control of scope and approvals.',
  },
]

const TIMELINE = [
  {
    step: '01',
    title: 'Understanding the problem',
    detail:
      'We saw how informal client messages—full of vague goals and unspoken assumptions—repeatedly led to scope creep and rework.',
  },
  {
    step: '02',
    title: 'Designing the Evidence Gate',
    detail:
      'We structured BriefReady around strict source traceability so AI suggestions never masquerade as client-confirmed scope.',
  },
  {
    step: '03',
    title: 'Building & refining BriefReady',
    detail:
      'Developed by Team SV for the CodeElitePune hackathon organized by We Code Coders, uniting analysis, clarifications, and client collaboration.',
  },
]

export default function AboutUsPage() {
  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <SiteNav />

      <main className="pt-16">
        {/* 1. Our Purpose — Deep Navy Editorial Hero */}
        <section className="bg-[#0B1F3A] py-20 text-white md:py-28">
          <div className="mx-auto max-w-5xl px-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#93C5FD]">
              THE STORY BEHIND BRIEFREADY
            </p>
            <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-white md:text-6xl">
              Good work begins with clarity.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#C3D2E5] md:text-lg">
              We&apos;re building a better way for freelancers and clients to understand each other — before the first line of code is written.
            </p>
          </div>
        </section>

        {/* 2. Behind BriefReady — Two-Column Editorial */}
        <section className="border-b border-[#E2E8F0] py-16 md:py-24">
          <div className="mx-auto grid max-w-5xl gap-10 px-6 md:grid-cols-12">
            <div className="md:col-span-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1D4ED8]">
                BEHIND BRIEFREADY
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#0B1F3A] md:text-3xl">
                Born from the gap between a client&apos;s message and a buildable spec.
              </h2>
            </div>
            <div className="space-y-4 text-[15px] leading-7 text-[#334155] md:col-span-7">
              <p>
                Client requests rarely arrive as clean specifications. They arrive as informal emails, chat threads, or call notes filled with ambiguous phrases, unspoken assumptions, and conflicting expectations.
              </p>
              <p>
                Instead of building another generic AI summary generator, we built BriefReady to make uncertainty visible—so freelancers can ask the right questions early, protect their scope, and build with confidence.
              </p>
            </div>
          </div>
        </section>

        {/* 3. Our Philosophy */}
        <section className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-16 md:py-20">
          <div className="mx-auto max-w-5xl px-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1D4ED8]">
              OUR PHILOSOPHY
            </p>
            <div className="mt-8 grid gap-8 md:grid-cols-3">
              {PHILOSOPHY.map((item) => (
                <div key={item.title} className="border-t-2 border-[#0B1F3A] pt-4">
                  <h3 className="text-base font-semibold text-[#0B1F3A]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Meet the Team */}
        <section className="border-b border-[#E2E8F0] py-16 md:py-24">
          <div className="mx-auto max-w-5xl px-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1D4ED8]">
              MEET TEAM SV
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#0B1F3A]">
              Two builders. One shared vision.
            </h2>

            <div className="mt-10 grid gap-10 md:grid-cols-2">
              <div className="flex items-start gap-5">
                <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-lg font-semibold text-white">
                  VN
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-[#0B1F3A]">Vaidehi Narvekar</h3>
                  <p className="text-xs font-medium text-[#1D4ED8]">Backend &amp; Team Leadership</p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                    Led system architecture, requirement analysis pipelines, Evidence Verification Gate logic, Supabase integration, and team coordination.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-5">
                <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-lg font-semibold text-white">
                  SD
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-[#0B1F3A]">Shreya Desai</h3>
                  <p className="text-xs font-medium text-[#1D4ED8]">Frontend &amp; UI/UX</p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                    Designed and built the BriefReady workspace, landing experience, interactive evidence highlighting, Client Portal, and responsive UI system.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Behind the Build — Minimal Editorial Timeline */}
        <section className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-16 md:py-20">
          <div className="mx-auto max-w-5xl px-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1D4ED8]">
              BEHIND THE BUILD
            </p>
            <div className="mt-8 space-y-6 border-l border-[#CBD5E1] pl-6">
              {TIMELINE.map((item) => (
                <div key={item.step} className="relative">
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{item.step}</span>
                  <h3 className="mt-1 text-base font-semibold text-[#0B1F3A]">{item.title}</h3>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#475569]">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Our Vision */}
        <section className="py-16 md:py-24">
          <div className="mx-auto max-w-5xl px-6">
            <h2 className="text-2xl font-semibold tracking-tight text-[#0B1F3A] md:text-3xl">
              Clarity before commitment.
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#475569]">
              Our vision is to make requirement clarity effortless for every independent builder—so projects start with shared understanding, fewer surprises, and stronger client trust.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <Link
                href="/guide"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#1D4ED8]"
              >
                Read the User Guide <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/register"
                className="text-sm font-medium text-[#1D4ED8] hover:underline"
              >
                Create an account →
              </Link>
            </div>
          </div>
        </section>
      </main>

      <div className="dark bg-[#0B1F3A] text-white">
        <SiteFooter />
      </div>
    </div>
  )
}
