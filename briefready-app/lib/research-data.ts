export interface ResearchStat {
  value: string
  description: string
  sampleNote: string
}

export interface SurveyFinding {
  label: string
  count: number
  total: number
}

export interface InterviewInsight {
  role: string
  finding: string
  keyInsight: string
}

export const RESEARCH_SECTION_META = {
  eyebrow: 'BUILT ON REAL-WORLD INSIGHTS',
  heading: 'Real freelancers. Real problems.',
  supportingText:
    'We spoke to 2 freelancers and surveyed 6 professionals across development, design and content to understand the real impact of unclear project requirements.',
  surveyTitle: 'The Cost of Unclear Requirements',
  surveyFootnote: 'Multiple responses were permitted. Survey sample size: 6 respondents.',
  takeawayHeading: 'Clarity before commitment.',
  takeawayBody:
    "These insights helped shape BriefReady's evidence-backed approach to requirement gathering, helping freelancers identify uncertainties before project execution begins.",
  methodologyNote:
    'Preliminary primary research conducted by Team SV through 2 freelancer interviews and 6 survey responses.',
} as const

export const RESEARCH_STATS: ResearchStat[] = [
  {
    value: '66.7%',
    description: 'Frequently receive vague or incomplete project requirements',
    sampleNote: '4 out of 6 respondents',
  },
  {
    value: '83.3%',
    description: 'Experience repeated revisions or rework due to unclear requirements',
    sampleNote: '5 out of 6 respondents',
  },
  {
    value: '4.67/5',
    description: 'Average usefulness rating for the proposed tool',
    sampleNote: 'All 6 respondents rated it 4 or 5',
  },
]

export const SURVEY_FINDINGS: SurveyFinding[] = [
  { label: 'Repeated revisions or rework', count: 5, total: 6 },
  { label: 'Project delays', count: 3, total: 6 },
  { label: 'Unpaid additional work', count: 3, total: 6 },
  { label: 'Unexpected expansion of project scope', count: 3, total: 6 },
  { label: 'Miscommunication with clients', count: 2, total: 6 },
]

export const INTERVIEW_INSIGHTS: InterviewInsight[] = [
  {
    role: 'Application Developer',
    finding:
      'Unclear cancellation, rescheduling and availability requirements led to significant backend changes and delayed delivery.',
    keyInsight: 'Early detection of missing functional requirements.',
  },
  {
    role: 'Content & Editing Professional',
    finding:
      'Clear task expectations and sufficient context during revisions are essential for effective collaboration.',
    keyInsight: 'Clear, structured and context-aware briefs.',
  },
]
