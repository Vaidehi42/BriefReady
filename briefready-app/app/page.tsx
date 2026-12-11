import { SiteNav } from '@/components/landing/site-nav'
import { Hero } from '@/components/landing/hero'
import { ProductIntroduction } from '@/components/landing/product-introduction'
import { VerificationGate } from '@/components/landing/verification-gate'
import { Classifications } from '@/components/landing/classifications'
import { BeforeAfter } from '@/components/landing/before-after'
import { ResearchValidation } from '@/components/landing/research-validation'
import { WhoExperiences } from '@/components/landing/who-experiences'
import { HowItWorks } from '@/components/landing/how-it-works'
import { Features } from '@/components/landing/features'
import { DocsIntro, SiteFooter, WorkspaceCta } from '@/components/landing/workspace-cta'
import './landing.css'

export default function HomePage() {
  return (
    <div className="dark briefready-landing min-h-svh bg-background text-foreground">
      <SiteNav />
      <main>
        <Hero />
        <ProductIntroduction />
        <BeforeAfter />
        <ResearchValidation />
        <WhoExperiences />
        <div id="labels"><Classifications /></div>
        <VerificationGate />
        <HowItWorks />
        <Features />
        <DocsIntro />
        <WorkspaceCta />
      </main>
      <SiteFooter />
    </div>
  )
}
