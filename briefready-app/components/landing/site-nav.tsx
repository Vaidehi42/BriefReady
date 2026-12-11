'use client'

import Link from 'next/link'
import { useState } from 'react'
import { motion, useMotionValueEvent, useScroll } from 'framer-motion'
import { ArrowRight, Menu, X } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { cn } from '@/lib/utils'

const LINKS = [
  { href: '/#comparison', label: 'Before / After' },
  { href: '/#labels', label: 'Labels' },
  { href: '/#gate', label: 'Evidence Gate' },
  { href: '/#features', label: 'Features' },
  { href: '/guide', label: 'User Guide' },
  { href: '/about', label: 'About Us' },
]

export function SiteNav() {
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useMotionValueEvent(scrollY, 'change', (v) => setScrolled(v > 24))

  return (
    <motion.header
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className={cn(
        'fixed inset-x-0 top-0 z-50 border-b border-[#365474] bg-[#0B1F3A] text-white transition-colors duration-300',
      )}
    >
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8">
        <Logo className="text-white" />
        <ul className="hidden items-center gap-3 lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="rounded-md px-2 py-1.5 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="hidden rounded-md px-2.5 py-2 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="group hidden items-center gap-2 rounded-md bg-white px-3.5 py-2 text-sm font-semibold text-[#0B1F3A] transition hover:bg-[#EFF6FF] lg:inline-flex"
          >
            Create an account
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            className="inline-flex size-10 items-center justify-center rounded-md border border-border lg:hidden"
          >
            {open ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}
            <span className="sr-only">Toggle menu</span>
          </button>
        </div>
      </nav>
      {open && (
        <div id="mobile-menu" className="border-t border-border px-5 pb-6 pt-2 lg:hidden">
          <ul className="flex flex-col">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => setOpen(false)} className="block border-b border-border py-3 text-sm text-muted-foreground">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/login" className="inline-flex items-center justify-center rounded-md border border-border px-4 py-2.5 text-sm font-medium">
              Log in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background"
            >
              Create an account
            </Link>
          </div>
        </div>
      )}
    </motion.header>
  )
}
