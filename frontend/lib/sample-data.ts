/**
 * TEMPORARY SAMPLE DATA
 * Stand-in for responses from the BriefReady FastAPI backend.
 * Replace with real API calls during the integration phase.
 */
import type { Status } from './status'

export const SAMPLE_PROJECT = {
  client: 'Harbor & Pine Bakery',
  project: 'Website redesign + online cake ordering',
  sourceName: 'client-email.txt',
  receivedAt: 'Received Dec 2, 2026',
  runId: 'Analysis run #4',
}

export const SAMPLE_SOURCE = `Hi team,

We're Harbor & Pine, a two-location bakery in Portland. We need a new website before our spring launch, ideally by March 15. It should feel modern but warm, like our shops.

Customers keep asking to order cakes online, so we want online ordering for custom cakes with a 30% deposit. We also want to show our menu, which changes weekly. Maybe a blog? Not sure.

It has to work great on phones since most people find us on Instagram. Budget is around $8k, and we'd like it done fast.

Our current site is on Squarespace and we'd rather keep things easy for Maria to update. Also, all cake orders need to be paid in full upfront.

Thanks!
Dana`

export type Requirement = {
  id: string
  title: string
  status: Status
  quotes: string[]
  rationale: string
  confidence: number
  category: 'Scope' | 'Commerce' | 'Content' | 'Constraint' | 'Design'
}

export const SAMPLE_REQUIREMENTS: Requirement[] = [
  {
    id: 'R-01',
    title: 'Mobile-first responsive build',
    status: 'confirmed',
    quotes: ['It has to work great on phones'],
    rationale: 'Explicit, unhedged instruction. Supported by the note that most traffic arrives from Instagram.',
    confidence: 0.97,
    category: 'Scope',
  },
  {
    id: 'R-02',
    title: 'Online ordering for custom cakes',
    status: 'confirmed',
    quotes: ['we want online ordering for custom cakes'],
    rationale: 'Direct statement of need, motivated by repeated customer requests.',
    confidence: 0.95,
    category: 'Commerce',
  },
  {
    id: 'R-03',
    title: 'Weekly-updatable menu',
    status: 'confirmed',
    quotes: ['show our menu, which changes weekly'],
    rationale: 'Menu display is requested and the weekly update cadence is stated.',
    confidence: 0.93,
    category: 'Content',
  },
  {
    id: 'R-04',
    title: 'Budget ceiling of roughly $8,000',
    status: 'confirmed',
    quotes: ['Budget is around $8k'],
    rationale: 'Budget is stated. "Around" implies a soft ceiling, recorded as a constraint.',
    confidence: 0.88,
    category: 'Constraint',
  },
  {
    id: 'R-05',
    title: 'Launch deadline',
    status: 'unclear',
    quotes: ['ideally by March 15'],
    rationale: '"Ideally" signals a target, not a commitment. Hard vs. soft deadline must be confirmed.',
    confidence: 0.71,
    category: 'Constraint',
  },
  {
    id: 'R-06',
    title: 'Visual direction',
    status: 'unclear',
    quotes: ['modern but warm, like our shops'],
    rationale: 'Subjective descriptors with an external reference (the shops) that we have not seen.',
    confidence: 0.64,
    category: 'Design',
  },
  {
    id: 'R-07',
    title: 'Blog',
    status: 'unclear',
    quotes: ['Maybe a blog? Not sure.'],
    rationale: 'Client explicitly expresses uncertainty. Excluded from scope until confirmed.',
    confidence: 0.52,
    category: 'Content',
  },
  {
    id: 'R-08',
    title: 'Payment terms for cake orders',
    status: 'unclear',
    quotes: ['with a 30% deposit', 'all cake orders need to be paid in full upfront'],
    rationale: 'Two statements conflict: a 30% deposit and full upfront payment.',
    confidence: 0.48,
    category: 'Commerce',
  },
  {
    id: 'R-09',
    title: 'Pickup or delivery per location',
    status: 'missing',
    quotes: ['a two-location bakery in Portland'],
    rationale: 'Two locations are mentioned, but how and where orders are fulfilled is never specified.',
    confidence: 0.82,
    category: 'Commerce',
  },
  {
    id: 'R-10',
    title: 'Payment provider and POS',
    status: 'missing',
    quotes: [],
    rationale: 'Online ordering requires a payment processor. None is named, and no POS is mentioned.',
    confidence: 0.86,
    category: 'Commerce',
  },
  {
    id: 'R-11',
    title: 'Cake options and pricing rules',
    status: 'missing',
    quotes: [],
    rationale: 'Custom ordering needs sizes, flavours, lead times and pricing logic. None are provided.',
    confidence: 0.9,
    category: 'Commerce',
  },
  {
    id: 'R-12',
    title: 'Instagram feed integration',
    status: 'suggested',
    quotes: ['most people find us on Instagram'],
    rationale: 'Inferred from the traffic source. Recommended, not requested.',
    confidence: 0.67,
    category: 'Content',
  },
  {
    id: 'R-13',
    title: 'CMS handover and editor training',
    status: 'suggested',
    quotes: ['keep things easy for Maria to update'],
    rationale: 'A named, non-technical editor implies a handover session and simple editing tools.',
    confidence: 0.74,
    category: 'Scope',
  },
  {
    id: 'R-14',
    title: 'Evaluate staying on Squarespace Commerce',
    status: 'suggested',
    quotes: ['Our current site is on Squarespace'],
    rationale: 'Staying on the current platform may satisfy budget, speed and editability together.',
    confidence: 0.61,
    category: 'Constraint',
  },
]

export type Contradiction = {
  id: string
  title: string
  severity: 'High' | 'Medium' | 'Low'
  a: string
  b: string
  impact: string
  resolution: string
}

export const SAMPLE_CONTRADICTIONS: Contradiction[] = [
  {
    id: 'C-01',
    title: 'Deposit vs. full upfront payment',
    severity: 'High',
    a: 'with a 30% deposit',
    b: 'all cake orders need to be paid in full upfront',
    impact: 'Determines checkout flow, payment provider configuration and refund policy.',
    resolution: 'Ask which applies, and whether the rule differs by order size.',
  },
  {
    id: 'C-02',
    title: 'Custom ordering scope vs. speed',
    severity: 'Medium',
    a: 'online ordering for custom cakes',
    b: "we'd like it done fast",
    impact: 'A custom configurator is the largest scope item and the main schedule risk.',
    resolution: 'Propose a phased launch: menu and enquiry form first, full configurator second.',
  },
  {
    id: 'C-03',
    title: 'New website vs. existing platform',
    severity: 'Low',
    a: 'We need a new website',
    b: 'Our current site is on Squarespace',
    impact: 'Unclear whether "new" means a new design, a new platform, or both.',
    resolution: 'Confirm whether migrating away from Squarespace is expected.',
  },
]

export type Question = {
  id: string
  priority: 'P1' | 'P2' | 'P3'
  question: string
  why: string
  linked: string[]
}

export const SAMPLE_QUESTIONS: Question[] = [
  {
    id: 'Q-01',
    priority: 'P1',
    question: 'Should custom cake orders take a 30% deposit, or be paid in full at checkout?',
    why: 'Your email mentions both. The answer shapes the entire checkout flow.',
    linked: ['R-08', 'C-01'],
  },
  {
    id: 'Q-02',
    priority: 'P1',
    question: 'Is March 15 a fixed launch date, or a preferred target?',
    why: 'If fixed, we will recommend a phased launch to protect the date.',
    linked: ['R-05'],
  },
  {
    id: 'Q-03',
    priority: 'P1',
    question: 'Which cake sizes, flavours and lead times should customers be able to choose from?',
    why: 'We need these to design the ordering form and pricing rules.',
    linked: ['R-11'],
  },
  {
    id: 'Q-04',
    priority: 'P2',
    question: 'Will orders be picked up, delivered, or both — and from which of your two locations?',
    why: 'Fulfilment affects scheduling, order confirmation emails and checkout fields.',
    linked: ['R-09'],
  },
  {
    id: 'Q-05',
    priority: 'P2',
    question: 'Do you already use a payment provider or point-of-sale system in your shops?',
    why: 'Connecting to an existing system avoids double-entry for your staff.',
    linked: ['R-10'],
  },
  {
    id: 'Q-06',
    priority: 'P3',
    question: 'Would you like a blog at launch, later, or not at all?',
    why: 'We have left it out of scope for now to protect budget and timeline.',
    linked: ['R-07'],
  },
  {
    id: 'Q-07',
    priority: 'P3',
    question: 'Could you share three photos of your shops, or websites whose feel you like?',
    why: '"Modern but warm" means different things to different people.',
    linked: ['R-06'],
  },
]

export type DeliverableGroup = {
  phase: string
  items: { id: string; label: string; linked: string; blocked?: boolean }[]
}

export const SAMPLE_DELIVERABLES: DeliverableGroup[] = [
  {
    phase: 'Discovery',
    items: [
      { id: 'D-01', label: 'Resolve payment terms with client', linked: 'Q-01' },
      { id: 'D-02', label: 'Confirm launch date type', linked: 'Q-02' },
      { id: 'D-03', label: 'Collect cake catalogue and pricing', linked: 'Q-03' },
      { id: 'D-04', label: 'Platform decision: Squarespace vs. migration', linked: 'R-14' },
    ],
  },
  {
    phase: 'Design',
    items: [
      { id: 'D-05', label: 'Moodboard from shop photography', linked: 'R-06' },
      { id: 'D-06', label: 'Mobile-first page templates', linked: 'R-01' },
      { id: 'D-07', label: 'Cake ordering flow prototype', linked: 'R-02', blocked: true },
    ],
  },
  {
    phase: 'Build',
    items: [
      { id: 'D-08', label: 'Editable weekly menu', linked: 'R-03' },
      { id: 'D-09', label: 'Custom cake ordering and checkout', linked: 'R-02', blocked: true },
      { id: 'D-10', label: 'Location pages with fulfilment details', linked: 'R-09', blocked: true },
    ],
  },
  {
    phase: 'Launch',
    items: [
      { id: 'D-11', label: 'Editor training session for Maria', linked: 'R-13' },
      { id: 'D-12', label: 'Device QA across iOS and Android', linked: 'R-01' },
    ],
  },
]
