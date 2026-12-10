import { SiteNav } from '@/components/landing/site-nav'
import { Hero } from '@/components/landing/hero'
import { VerificationGate } from '@/components/landing/verification-gate'
import { Classifications } from '@/components/landing/classifications'
import { BeforeAfter } from '@/components/landing/before-after'
import { HowItWorks } from '@/components/landing/how-it-works'
import { Features } from '@/components/landing/features'
import { SiteFooter, WorkspaceCta } from '@/components/landing/workspace-cta'

export default function HomePage() {
  return (
    <div className="dark min-h-svh bg-background text-foreground">
      <SiteNav />
      <main>
        <Hero />
        <BeforeAfter />
        <HowItWorks />
        <VerificationGate />
        <Classifications />
        <Features />
        <WorkspaceCta />
      </main>
      <SiteFooter />
    </div>
  )
}
