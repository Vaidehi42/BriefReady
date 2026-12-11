'use client'

import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'

const PERSONAS = [
  {
    title: 'Freelance Developers',
    description: 'Build sites and apps from unclear WhatsApp messages and email threads.',
    icon: (
      <svg viewBox="0 0 64 64" className="size-16 shrink-0" aria-hidden="true">
        <rect x="10" y="12" width="44" height="30" rx="3" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1.5" />
        <rect x="14" y="16" width="36" height="22" rx="1.5" fill="#1E3A8A" />
        <text
          x="32"
          y="31"
          textAnchor="middle"
          fill="#93C5FD"
          fontSize="13"
          fontWeight="700"
          fontFamily="monospace"
        >
          {'</>'}
        </text>
        <path d="M6 42h52l-4 7H10l-4-7z" fill="#E2E8F0" />
        <rect x="26" y="44" width="12" height="2" rx="1" fill="#94A3B8" />
      </svg>
    ),
  },
  {
    title: 'Freelance Designers',
    description: "Receive 'make it modern' with no brand, content or reference provided.",
    icon: (
      <svg viewBox="0 0 64 64" className="size-16 shrink-0" aria-hidden="true">
        <path
          d="M32 10c-13.2 0-23 9.2-23 20.5 0 8.5 6.8 14.5 13.5 14.5 3.3 0 5.5-2.1 5.5-4.7 0-1.6-.7-3-.7-4.4 0-2.6 2-4.4 4.8-4.4h5.4c8.6 0 15.5-6 15.5-13.5C53 16.5 43.8 10 32 10z"
          fill="#E09F5A"
        />
        <circle cx="21" cy="24" r="3.2" fill="#EF4444" />
        <circle cx="31" cy="18" r="3.2" fill="#3B82F6" />
        <circle cx="42" cy="22" r="3.2" fill="#FACC15" />
        <circle cx="19" cy="34" r="3.2" fill="#22C55E" />
        <path d="M40 36l13-17 3 3-13 17-4 1 1-4z" fill="#78350F" />
        <path d="M38 39c-2 2-3.5 5-2 6.5s4.5 0 6.5-2l-4.5-4.5z" fill="#1E293B" />
      </svg>
    ),
  },
  {
    title: 'Small Digital Agencies',
    description: 'Onboard clients with scattered requirements across calls and chats.',
    icon: (
      <svg viewBox="0 0 64 64" className="size-16 shrink-0" aria-hidden="true">
        <rect x="18" y="10" width="28" height="44" rx="2" fill="#E2E8F0" />
        <rect x="26" y="42" width="12" height="12" rx="1" fill="#1E3A8A" />
        <rect x="23" y="16" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="30" y="16" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="37" y="16" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="23" y="25" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="30" y="25" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="37" y="25" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="23" y="34" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="30" y="34" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <rect x="37" y="34" width="5" height="5" rx="0.8" fill="#3B82F6" />
        <circle cx="12" cy="44" r="6" fill="#22C55E" />
        <rect x="11" y="49" width="2" height="5" fill="#78350F" />
        <circle cx="52" cy="44" r="6" fill="#22C55E" />
        <rect x="51" y="49" width="2" height="5" fill="#78350F" />
      </svg>
    ),
  },
  {
    title: 'Project Coordinators',
    description: 'Must translate vague briefs into team deliverables without full context.',
    icon: (
      <svg viewBox="0 0 64 64" className="size-16 shrink-0" aria-hidden="true">
        <rect x="14" y="12" width="36" height="44" rx="4" fill="#D97706" />
        <rect x="18" y="17" width="28" height="35" rx="2" fill="#F8FAFC" />
        <rect x="24" y="8" width="16" height="7" rx="2.5" fill="#94A3B8" />
        <rect x="22" y="23" width="5" height="5" rx="1" fill="#3B82F6" />
        <rect x="30" y="24.5" width="12" height="2.5" rx="1" fill="#94A3B8" />
        <rect x="22" y="32" width="5" height="5" rx="1" fill="#3B82F6" />
        <rect x="30" y="33.5" width="12" height="2.5" rx="1" fill="#94A3B8" />
        <rect x="22" y="41" width="5" height="5" rx="1" fill="#3B82F6" />
        <rect x="30" y="42.5" width="12" height="2.5" rx="1" fill="#94A3B8" />
      </svg>
    ),
  },
]

export function WhoExperiences() {
  return (
    <section id="who-experiences" className="border-t border-[#29476B] bg-[#06152B] py-20 text-white md:py-28">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-12 px-5 md:px-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <h2 className="text-balance text-3xl font-semibold tracking-tight text-white md:text-[42px]">
            Who Experiences This Problem?
          </h2>
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-px w-12 bg-[#2563EB]" />
            <span className="size-2 rounded-full bg-[#60A5FA] shadow-[0_0_8px_#60A5FA]" />
            <span className="h-px w-12 bg-[#2563EB]" />
          </div>
        </div>

        <div className="flex w-full flex-col items-center justify-center gap-5 lg:flex-row lg:gap-1.5">
          {PERSONAS.map((persona, idx) => (
            <div key={persona.title} className="flex flex-col items-center gap-5 lg:flex-row lg:gap-1.5">
              <motion.article
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ delay: idx * 0.08, duration: 0.45 }}
                className="flex size-[272px] xl:size-[284px] shrink-0 flex-col items-center justify-center gap-3 rounded-full border-2 border-[#2563EB]/85 bg-[radial-gradient(circle_at_50%_35%,rgba(29,78,216,0.2),rgba(6,21,43,0.96)_72%)] px-7 text-center shadow-[0_0_28px_rgba(37,99,235,0.35),inset_0_0_20px_rgba(37,99,235,0.16)] transition hover:border-[#60A5FA] hover:shadow-[0_0_36px_rgba(59,130,246,0.55),inset_0_0_24px_rgba(59,130,246,0.22)]"
              >
                {persona.icon}
                <h3 className="text-[20px] font-semibold leading-tight text-white">{persona.title}</h3>
                <p className="text-[13.5px] leading-snug text-[#CBD5E1]">{persona.description}</p>
              </motion.article>

              {idx < PERSONAS.length - 1 && (
                <ChevronRight
                  className="size-8 shrink-0 rotate-90 text-[#3B82F6] drop-shadow-[0_0_8px_rgba(59,130,246,0.65)] lg:rotate-0"
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
