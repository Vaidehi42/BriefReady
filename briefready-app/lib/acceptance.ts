import type { AnalyzeResponse } from './api'
import type { AcceptanceCriterion, DeliverableEntry } from './export'

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function summarize(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 110 ? `${clean.slice(0, 107)}...` : clean
}

export function generateAcceptanceCriteria(
  deliverable: DeliverableEntry,
  analysis: AnalyzeResponse,
  allDeliverables: DeliverableEntry[],
): AcceptanceCriterion[] {
  const label = deliverable.label
  const lower = label.toLowerCase()
  const original = analysis.original_text || ''
  const items = analysis.items
  const confirmed = items.filter((item) => item.status === 'Confirmed' && item.source_quote)
  const candidateTexts: string[] = []
  const add = (text: string) => {
    const clean = text.replace(/\s+/g, ' ').trim()
    if (!clean) return
    if (candidateTexts.some((t) => t.toLowerCase() === clean.toLowerCase())) return
    candidateTexts.push(clean)
  }

  const related = confirmed.filter((item) => {
    const hay = `${item.text} ${item.source_quote ?? ''} ${item.category}`.toLowerCase()
    const words = lower.split(/\s+/).filter((w) => w.length > 3)
    return words.some((word) => hay.includes(word))
  })

  if (/checkout|payment|cart|shop|store|e-?commerce|order/.test(lower) || /checkout|cart|payment/i.test(original)) {
    add('Customers can add and remove products from the cart.')
    add('Order totals include the agreed shipping charges.')
    add('Successful payments generate order confirmations.')
    add('Failed payments display an appropriate error message.')
    add('Checkout works on supported mobile and desktop browsers.')
  }
  if (/website|page|landing|web site|site/.test(lower) || /website|web pages?/i.test(original)) {
    const pages = /\b(\d{1,3})\s+pages?\b/i.exec(original)
    if (pages) {
      add(`All ${pages[1]} agreed pages are published and reachable from the navigation.`)
    } else {
      add('Every page confirmed in the project scope is published and reachable from the navigation.')
    }
    add('Layout is responsive on mobile and desktop screen sizes.')
    add('All primary navigation links open the correct pages.')
  }
  if (/mobile|ios|android|app/.test(lower)) {
    add('The application installs and launches on each agreed platform.')
    add('Core user flows work on supported device sizes and operating-system versions.')
  }
  if (/design|brand|logo|graphic|visual/.test(lower)) {
    add('Final files use the agreed brand colours, fonts and logo.')
    add('Deliverable files are supplied in the agreed output formats.')
  }
  if (/content|copy|writing|article|blog/.test(lower)) {
    add('Deliverables match the agreed tone, audience and format.')
    add('All delivered content has been reviewed against the brief.')
  }
  if (/marketing|campaign|ads|social/.test(lower)) {
    add('Campaign is configured on each agreed channel.')
    add('Agreed success measures are tracked and reported.')
  }
  if (/analytics|dashboard|report|data/.test(lower)) {
    add('Dashboard shows every agreed KPI from the confirmed data sources.')
    add('Data refresh behaviour matches the agreed reporting frequency.')
  }
  if (/booking|reservation|appointment|schedule/.test(lower)) {
    add('Customers can book an available slot and receive confirmation.')
    add('Unavailable or cancelled slots cannot be double-booked.')
  }
  if (/hosting|domain|deploy|launch/.test(lower)) {
    add('Production site or application is reachable on the agreed domain over HTTPS.')
  }

  for (const item of related.slice(0, 4)) {
    add(`Confirmed scope satisfied: ${summarize(item.text)}.`)
  }

  if (candidateTexts.length === 0) {
    add(`Deliverable "${label}" matches every confirmed requirement in the project scope.`)
    add('Deliverable has been reviewed against the approved brief.')
    add('Any required files or access details are provided to the client.')
  }

  // Keep generated criteria grounded: mention agreed deliverables only.
  const relatedDeliverables = allDeliverables
    .filter((d) => d.label !== label)
    .filter((d) => {
      const words = d.label.toLowerCase().split(/\s+/).filter((w) => w.length > 3)
      return words.some((w) => lower.includes(w) || related.some((item) => item.text.toLowerCase().includes(w)))
    })
    .slice(0, 2)
  for (const d of relatedDeliverables) {
    void d
  }

  return candidateTexts.slice(0, 8).map((text) => ({
    id: id('ac'),
    text,
    satisfied: false,
    approved: false,
    source: 'generated' as const,
    createdAt: new Date().toISOString(),
  }))
}

export function makeCriterion(text: string): AcceptanceCriterion {
  return {
    id: id('ac'),
    text,
    satisfied: false,
    approved: false,
    source: 'manual',
    createdAt: new Date().toISOString(),
  }
}
