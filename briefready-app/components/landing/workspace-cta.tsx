'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { UntanglingThreads } from './untangling-threads'

export function WorkspaceCta() {
  return (
    <section className="border-t border-border py-20 md:py-28">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto grid max-w-6xl items-center gap-10 px-6 lg:grid-cols-12"
      >
        <div className="flex flex-col items-start text-left lg:col-span-5">
          <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
            Know what you&apos;re building <span className="text-[#93C5FD]">before you build it.</span>
          </h2>
          <p className="mt-5 max-w-md text-pretty text-base leading-relaxed text-[#C3D2E5]">
            Paste a client request and get confirmed requirements, open questions and a structured brief — each traced back to
            the client&apos;s own words.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/register"
              className="group inline-flex items-center gap-2 rounded-md bg-white px-5 py-2.5 text-sm font-medium text-[#0B1F3A] transition hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1F3A]"
            >
              Create an account
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center rounded-md border border-white/25 bg-transparent px-5 py-2.5 text-sm font-medium text-white transition hover:border-white/50 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              Log in
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7">
          <UntanglingThreads />
        </div>
      </motion.div>
    </section>
  )
}

const FOOTER_NAV = [
  { href: '#how', label: 'How It Works' },
  { href: '#features', label: 'Features' },
  { href: '#gate', label: 'Evidence Verification' },
  { href: '/workspace', label: 'Workspace' },
]

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 text-sm md:grid-cols-3 md:px-8">
        <div className="flex flex-col gap-3">
          <Logo className="text-foreground" />
          <p className="max-w-xs leading-relaxed text-muted-foreground">
            AI-powered requirement clarification and evidence verification for freelancers, developers, agencies and clients.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-col gap-2">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Navigate</p>
          {FOOTER_NAV.map((l) => (
            <a key={l.href} href={l.href} className="w-fit text-muted-foreground hover:text-foreground">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Team SV</p>
          <p>
            Shreya Desai <span className="text-muted-foreground">— Frontend Development</span>
          </p>
          <p>
            Vaidehi Narvekar <span className="text-muted-foreground">— Backend Development</span>
          </p>
        </div>
      </div>
    </footer>
  )
}
