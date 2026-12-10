'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { Logo } from '@/components/brand/logo'

export function WorkspaceCta() {
  return (
    <section className="border-t border-border py-24 md:py-36">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto flex max-w-4xl flex-col items-center gap-8 px-5 text-center md:px-8"
      >
        <h2 className="text-balance text-4xl font-semibold leading-tight tracking-tight md:text-6xl">
          Know what you&apos;re building <span className="text-highlight">before you build it.</span>
        </h2>
        <p className="max-w-xl text-pretty leading-relaxed text-muted-foreground md:text-lg">
          Paste a client request and get confirmed requirements, open questions and a structured brief — each traced back to
          the client&apos;s own words.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/workspace"
            className="group inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Analyse Your Brief
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <Link
            href="/workspace?demo=1"
            className="inline-flex items-center gap-2 rounded-md border border-border px-5 py-3 text-sm font-medium transition-colors hover:bg-secondary"
          >
            Try Interactive Demo
          </Link>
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
