export type GuideGroupId =
  | 'getting-started'
  | 'core-workspace'
  | 'clarifications-collaboration'
  | 'project-tools'
  | 'resources'

export interface GuideTable {
  headers: string[]
  rows: string[][]
}

export interface GuideTopic {
  slug: string
  group: GuideGroupId
  title: string
  whyItExists?: string
  paragraphs: string[]
  steps?: string[]
  bullets?: Array<{ label: string; text: string }>
  table?: GuideTable
  note?: string
}

export interface GuideGroup {
  id: GuideGroupId
  label: string
}

export const GUIDE_GROUPS: GuideGroup[] = [
  { id: 'getting-started', label: 'GETTING STARTED' },
  { id: 'core-workspace', label: 'CORE WORKSPACE' },
  { id: 'clarifications-collaboration', label: 'CLARIFICATIONS & COLLABORATION' },
  { id: 'project-tools', label: 'PROJECT TOOLS' },
  { id: 'resources', label: 'RESOURCES' },
]

export const GUIDE_TOPICS: GuideTopic[] = [
  // GETTING STARTED
  {
    slug: 'introduction',
    group: 'getting-started',
    title: 'Introduction',
    paragraphs: [
      'Understand the request. Resolve the uncertainty. Build with clarity.',
      'BriefReady helps freelancers, developers, designers and small teams turn informal client requests into structured, evidence-backed project briefs. It makes missing information and conflicting expectations visible before work begins, so you can discuss them with your client instead of guessing.',
      'This guide explains why each part of BriefReady exists, when to use it and how it connects to the rest of your workflow. You do not need technical or AI expertise to get started.',
    ],
  },
  {
    slug: 'account-and-project-setup',
    group: 'getting-started',
    title: 'Account and project setup',
    whyItExists:
      'Different clients and projects need separate briefs, decisions and histories. A project gives related work a single home.',
    paragraphs: [
      'You can paste a request from an email, a chat message or your meeting notes. Include the relevant context and remove unnecessary personal information, passwords, API keys and other secrets. Do not add guesses to the original request as though they came from the client.',
    ],
    steps: [
      'Create an account or log in using your existing account. Complete email verification if requested.',
      'On the project selection screen (/projects), create a new project or open an existing one.',
      'Enter a descriptive project name and add the client’s original request in the analysis input.',
      'Choose an analysis mode if the option is displayed, then start the analysis.',
      'Open the Overview to inspect the result. Review the original wording, extracted requirements and unanswered questions before sharing anything.',
    ],
  },
  {
    slug: 'smart-vs-offline-mode',
    group: 'getting-started',
    title: 'Smart vs Offline mode',
    whyItExists:
      'Some users need richer AI-assisted interpretation; others need a fallback that can work without an AI model request.',
    paragraphs: [
      'Use the mode available in your workspace. Both modes are intended to support review, not to replace your judgment.',
    ],
    bullets: [
      {
        label: 'Smart mode (AI-assisted)',
        text: 'Uses the configured AI service to interpret natural language and identify requirements, ambiguity and relevant questions. Review the results: AI can misinterpret wording or overlook details.',
      },
      {
        label: 'Offline mode (Deterministic)',
        text: 'Uses local, rule-based analysis for a more predictable fallback. It may miss nuances that require deeper language understanding. Offline analysis does not necessarily mean account access, project saving or collaboration will work without an internet connection.',
      },
    ],
  },

  // CORE WORKSPACE
  {
    slug: 'overview',
    group: 'core-workspace',
    title: 'Overview',
    whyItExists:
      'A long request can be difficult to assess at a glance. The Overview provides a summary of what the analysis found and what still needs attention.',
    paragraphs: [
      'Use the requirement counts, status breakdown and available summary information to identify the next action. A project with many confirmed items may still have one critical unanswered question that prevents work from starting. A status chart is a summary, not proof that the brief is complete.',
    ],
  },
  {
    slug: 'requirement-labels',
    group: 'core-workspace',
    title: 'Requirement labels',
    paragraphs: [
      'BriefReady distinguishes information the client actually supplied from uncertainty and AI-generated ideas.',
      'Contradictions: When statements conflict, such as a 30% deposit and a requirement for full payment upfront, inspect both statements and ask the client which applies. A contradiction is a warning that needs resolution, not a fifth way to confirm a requirement.',
    ],
    table: {
      headers: ['Label', 'Meaning', 'Example', 'What to do'],
      rows: [
        ['Confirmed', 'Explicitly supported by the supplied client wording', '“We need online ordering.”', 'Check the evidence and retain the requirement.'],
        ['Unclear', 'Mentioned but vague, conditional or ambiguous', '“We need it quickly.”', 'Ask for a specific deadline.'],
        ['Missing', 'Relevant information has not been provided', 'No payment gateway specified.', 'Ask whether and how it should be included.'],
        ['Suggested', 'A possible addition proposed by the system, not approved by the client', 'Consider an order confirmation email.', 'Discuss before including it in agreed scope.'],
      ],
    },
    note: 'A confirmed label means the requirement is supported by the supplied source; it does not establish feasibility, factual truth, legal compliance or final client approval.',
  },
  {
    slug: 'evidence-verification-gate',
    group: 'core-workspace',
    title: 'Evidence Verification Gate',
    whyItExists:
      'An AI-generated brief can sound convincing while containing details that the client never requested. The Evidence Verification Gate is designed to keep unsupported assumptions separate from client-backed requirements.',
    paragraphs: [
      'Review a requirement alongside the supporting phrase in the original request. Use the source inspector or highlighted evidence where available to see the relevant wording in context. Check whether the evidence supports the entire claim, not merely a similar keyword. If the source does not establish a detail, keep it unresolved or suggested until it is clarified.',
      'For example, “online payments” supports payment functionality but does not establish that Stripe, Razorpay or any other specific provider is required. Do not treat an AI suggestion as client approval. Verification reduces unsupported claims but cannot guarantee that every interpretation is correct.',
    ],
    table: {
      headers: ['Example', 'Quote', 'Outcome', 'Why'],
      rows: [
        [
          'Valid supporting evidence',
          'Budget is $3,500.',
          'Confirmed',
          'Exact substring verified in the original request with no hedging or negation.',
        ],
        [
          'Unsupported claim',
          '(No matching quote in source)',
          'Downgraded → Unclear',
          'Any Confirmed candidate without a verified source quote is automatically downgraded.',
        ],
        [
          'Negated requirement',
          'No blog needed.',
          'Confirmed (Out of scope)',
          'Negation detector routes "blog" to Out of scope instead of Features.',
        ],
        [
          'Conditional requirement',
          'maybe online orders if possible',
          'Downgraded → Unclear',
          'Hedge words ("maybe", "if possible") prevent confirmation.',
        ],
        [
          'Contradictory requirements',
          'WordPress or Shopify / client & builder both write text',
          'Flagged as Contradiction',
          'Both conflicting quotes are preserved and neither is treated as confirmed.',
        ],
      ],
    },
  },
  {
    slug: 'project-brief',
    group: 'core-workspace',
    title: 'Project Brief',
    whyItExists:
      'A client message is not always a usable specification. The Project Brief organizes the request into a document that can be reviewed, edited and communicated.',
    paragraphs: [
      'Open the brief and review the available sections, such as the project objective, functional requirements, non-functional requirements, deliverables, constraints and client responsibilities. Correct inaccurate wording and make the scope specific. Keep unresolved information visibly unresolved, and preserve the original request as the evidence reference.',
      'Functional requirements describe what the solution should do, such as accepting online orders. Non-functional requirements describe how it should behave, such as accessibility, performance or security. Constraints may include budget, platform or delivery dates. Client responsibilities describe information, content or approvals the client must provide.',
    ],
    note: 'The brief is a working document. It is not automatically a contract or a final agreement. Review changes with the client before committing to work.',
  },
  {
    slug: 'deliverables',
    group: 'core-workspace',
    title: 'Deliverables',
    whyItExists:
      'Requirements describe what is needed; deliverables describe what you will hand over. Keeping them separate makes expectations easier to discuss.',
    paragraphs: [
      'Review the deliverables checklist, edit items where the interface allows, and check that each deliverable corresponds to the agreed scope. A website project might include a responsive website, an ordering flow and a handover document, but only include these as agreed deliverables if the client has confirmed them. Clarify ownership of assets, content, deployment and handover.',
    ],
    note: 'Do not confuse a checked item in a planning checklist with proof that the work has been completed or accepted by the client.',
  },

  // CLARIFICATIONS & COLLABORATION
  {
    slug: 'clarification-questions',
    group: 'clarifications-collaboration',
    title: 'Clarification Questions',
    whyItExists:
      'Finding a gap is only the first step. The gap needs an answer, a review decision and, where appropriate, an updated requirement. This area connects those activities without forcing every client to use the platform.',
    paragraphs: [
      'Review the questions generated from ambiguous, missing or conflicting requirements. Prioritize questions that could affect scope, dependencies, effort or rework. Start with decisions that block other work. For example, the payment rules of an ordering system matter more than a minor color preference.',
      'Use the available question wording options and edit questions as needed so that the client can answer them clearly. Select the questions that you want to share. Avoid asking a question again if its answer is already established in the source.',
      'When a client response exists, use the submitted answer rather than typing a duplicate. Add supplementary information separately if needed. Review the answer for completeness, relevance and conflicts. An answer such as “yes” to an either-or question is not a sufficient resolution. Request or collect further clarification if necessary.',
    ],
    bullets: [
      {
        label: 'Client Portal',
        text: 'Share selected questions with an invited client and review their submitted answers in Client Collaboration or directly beneath the question.',
      },
      {
        label: 'Manual entry',
        text: 'If the client answers through a call, email or messaging app, record the answer yourself. This does not make the entry an authenticated client submission.',
      },
    ],
    note: 'Lifecycle statuses: Not shared, Awaiting client response, Answered — pending review, Needs further clarification, and Resolved. An answer is not the same as a verified resolution.',
  },
  {
    slug: 'client-collaboration',
    group: 'clarifications-collaboration',
    title: 'Client Collaboration',
    whyItExists:
      'Client submissions need a dedicated review inbox so they are not lost in chat threads or confused with AI suggestions.',
    paragraphs: [
      'The Manage Access area inside Share with Client is intended for reviewing invitations and revoking access when appropriate. A client sees only the information published to them, not the freelancer’s private workspace or other projects.',
    ],
    steps: [
      'Open the project you want to share and choose Share with Client in the top-right header.',
      'Enter the client’s email address, select the relevant questions and publish the client-facing brief.',
      'Generate the invitation link and send it privately to the intended client. Use a deployed application link for a remote client; a localhost link only works in the local development environment.',
      'Open Client Collaboration to review submissions for that project. Refresh the view if new responses have not appeared yet.',
      'Read the original question and the client’s answer, and inspect the associated brief version and review status.',
      'Accept a satisfactory answer or request further clarification. Review the affected requirement before incorporating the new information into the brief.',
      'Review any requirement feedback, scope requests or brief approvals in your workspace.',
    ],
    note: 'Accepting an answer records a review decision; it does not silently overwrite the original request, change agreed scope or confirm an unsupported requirement.',
  },
  {
    slug: 'client-portal',
    group: 'clarifications-collaboration',
    title: 'Client Portal',
    whyItExists:
      'Clients need a focused place to understand a brief and provide answers without navigating the freelancer’s internal analysis tools.',
    paragraphs: [
      'If a link is invalid, expired, revoked or associated with another email address, ask the freelancer for assistance. Never share your password or forward a private invitation to an unintended recipient.',
    ],
    steps: [
      'Open the invitation link received from your freelancer.',
      'Log in or create an account using the email address the invitation was sent to.',
      'Accept the invitation and open the shared project.',
      'Review the published brief and answer the selected clarification questions. Submit specific, complete answers.',
      'Use requirement feedback to point out inaccurate or incomplete details, and use scope change requests for new or changed work.',
      'Review the entire published version before approving it. Approval refers to that exact version, not future revisions.',
    ],
  },

  // PROJECT TOOLS
  {
    slug: 'industry-intelligence',
    group: 'project-tools',
    title: 'Industry Intelligence',
    whyItExists:
      'Industry Intelligence shows common requirements, risks and questions for the detected industry so you can check for gaps without treating generic advice as client scope.',
    paragraphs: [
      'Open Industry Intelligence from Project Intelligence in the workspace sidebar. It uses the detected industry, or the industry you select, to show industry-specific checks and suggested best practices.',
      'Industry suggestions are not confirmed requirements. Keep them separate from client evidence, use them to prepare clarification questions, and only add them to agreed scope after the client confirms them.',
    ],
    steps: [
      'Open Industry Intelligence in the sidebar.',
      'Check the detected industry and switch it manually if it is wrong.',
      'Review industry-specific gaps and questions, then open the related workspace tab to resolve them.',
    ],
    note: 'Industry Intelligence is guidance, not proof that the client requested a feature or that a project is compliant.',
  },
  {
    slug: 'project-readiness',
    group: 'project-tools',
    title: 'Project Readiness',
    whyItExists:
      'A brief may be well formatted but still contain unresolved decisions. Project Readiness helps identify whether there are outstanding issues to address before execution.',
    paragraphs: [
      'Review the available readiness indicators, unresolved questions and requirement gaps. Focus on critical dependencies, contradictory instructions and missing information that could affect delivery. Return to Clarification Questions or the Project Brief to address them, then reassess.',
    ],
    note: 'Treat readiness indicators as decision support, not a guarantee that a project will succeed. The freelancer and client remain responsible for deciding when the scope is sufficiently clear to begin.',
  },
  {
    slug: 'scope-changes',
    group: 'project-tools',
    title: 'Scope Changes — Scope Creep Impact Analysis',
    whyItExists:
      'Requirements evolve. Comparing a new request against a previous brief helps distinguish genuinely new work from clarification of existing work and reduces accidental scope expansion.',
    paragraphs: [
      'Example: If an agreed 10-page website becomes a 15-page website, the page count is Modified. If the 10-page baseline was never established, clarify the original scope before classifying the change. A new message about page count does not automatically remove existing payment or contact-form requirements.',
    ],
    steps: [
      'Open Scope Changes for the relevant project.',
      'Enter the new client request or proposed change.',
      'Choose Incremental Update (adds context/changes to previous scope) or Replacement Brief (revised description). In both modes, omission alone is never treated as removal.',
      'Click Analyze Scope Changes and inspect the results and supporting evidence.',
      'Review potential impacts on deliverables, dependencies, timeline and budget.',
      'Record review decisions and internal notes, and copy the formatted scope change report.',
    ],
    table: {
      headers: ['Outcome', 'Meaning'],
      rows: [
        ['Added', 'New requirement not established in the baseline.'],
        ['Modified', 'An existing requirement has changed.'],
        ['Explicitly Removed', 'A previous requirement is explicitly removed.'],
        ['Unchanged', 'The new request explicitly retains or matches the previous requirement.'],
        ['Not Mentioned in Update', 'A baseline item is absent from the new wording; absence alone is not removal.'],
        ['Requires Clarification', 'The change cannot be reliably classified with the available evidence.'],
      ],
    },
    note: 'Scope analysis is a review aid, not an automatic scope approval, invoice or binding estimate.',
  },
  {
    slug: 'communication-studio',
    group: 'project-tools',
    title: 'Communication Studio',
    whyItExists:
      'Turning technical gaps into clear client messages takes time. Communication Studio helps prepare professional communication using the project context.',
    paragraphs: [
      'Choose an available message type, prepare a draft, and review it. Adapt the wording, tone and level of technical detail for your client. Remove inaccurate claims, unnecessary personal details and unsupported promises. Copy the draft or use the available email compose option to send it yourself.',
    ],
    note: 'BriefReady prepares drafts; it does not independently negotiate scope, guarantee delivery or automatically send messages on your behalf.',
  },
  {
    slug: 'report-studio',
    group: 'project-tools',
    title: 'Report Studio',
    whyItExists:
      'Clients and collaborators may need a portable document instead of access to the workspace. Report Studio helps present project information in a shareable format.',
    paragraphs: [
      'Select the available report or export option, review the content and confirm the relevant project version. Generate or download the PDF where supported. Inspect the exported file before sharing, especially unresolved questions, evidence references and any confidential information. A report is a snapshot; later edits in the workspace do not automatically update a previously downloaded file.',
    ],
  },
  {
    slug: 'briefassist',
    group: 'project-tools',
    title: 'BriefAssist',
    whyItExists:
      'You may need help understanding a requirement, phrasing a question or identifying a potential gap while working on a project.',
    paragraphs: [
      'Ask a focused question about the project, such as “What should I clarify before implementing online payments?” or “How can I ask about content ownership politely?” Review the response and check it against the original client wording. Treat suggestions as guidance rather than confirmed requirements.',
    ],
    note: 'BriefAssist is not a replacement for the Evidence Verification Gate or a conversation with your client. Do not paste passwords, credentials or unnecessary sensitive information into the assistant.',
  },
  {
    slug: 'my-projects-and-version-history',
    group: 'project-tools',
    title: 'My Projects and version history',
    whyItExists:
      'A freelancer may manage several projects at once, and requirements can change over time. These tools help keep projects and their revisions organized.',
    paragraphs: [
      'The /projects selection screen is the entry point for choosing or creating a project after signing in. My Projects inside the workspace is the management area for your saved work, with search, filters, archive and version controls. These two views serve different purposes.',
      'Review saved versions when comparing old and new scope. Keep track of which version was shared with or approved by the client. A later working draft is not automatically approved simply because an earlier version was approved.',
    ],
  },

  // RESOURCES
  {
    slug: 'worked-example',
    group: 'resources',
    title: 'Complete worked example',
    paragraphs: [
      'Imagine a bakery sends the following request: “We need a modern website with online cake orders. Customers should pay a 30% deposit. All orders must be paid in full upfront. We need it soon.”',
      'Start a new project and analyze the message. Website development and online ordering are explicitly supported. “Modern” and “soon” need more detail. The two payment statements conflict. The payment gateway is not specified; a particular provider is not confirmed.',
      'Open the Evidence & Verify tab to inspect the source wording. Review the Project Brief and Deliverables. Use Clarification Questions to ask which payment rule applies, which provider is required, and what delivery date is expected. Invite the client to answer in the Client Portal or record their externally received answers manually.',
      'Review the answers in Client Collaboration, verify the new information and update the brief without erasing the original evidence. Check Project Readiness. If the client later requests ten pages instead of an agreed five, compare the new request against the relevant baseline in Scope Changes. Prepare a clarification message in Communication Studio and export a reviewed brief in Report Studio.',
    ],
  },
  {
    slug: 'faq',
    group: 'resources',
    title: 'Frequently asked questions',
    paragraphs: [
      'Common questions about using BriefReady in real freelance workflows.',
    ],
    bullets: [
      { label: 'Do I need to invite my client?', text: 'No. You can analyze requests and record externally received answers yourself. Invitations are useful when you want clients to review and respond directly.' },
      { label: 'Is a confirmed requirement automatically approved by the client?', text: 'No. Confirmed describes evidence support. Client approval is a separate decision tied to a published brief version.' },
      { label: 'Can AI suggestions become requirements?', text: 'Yes, after appropriate client confirmation and review. Until then, keep them separate from agreed scope.' },
      { label: 'Does a missing requirement mean it must be implemented?', text: 'No. It indicates information that may need clarification. The client may decide it is not relevant.' },
      { label: 'Why is my client’s answer still awaiting review?', text: 'A submitted answer may still be incomplete or contradictory. Review it before treating the issue as resolved.' },
      { label: 'Why does an invitation link not work?', text: 'Check that the link is for the correct environment, the invited email matches the account, and the invitation is still valid.' },
      { label: 'Does Offline mode work with no internet?', text: 'Local analysis may work without an AI service, but sign-in, cloud persistence and client collaboration still require connectivity.' },
      { label: 'What information should I avoid uploading?', text: 'Passwords, access tokens, payment credentials, confidential personal information and material you are not authorized to share.' },
    ],
  },
  {
    slug: 'responsible-use-and-limitations',
    group: 'resources',
    title: 'Responsible use and limitations',
    paragraphs: [
      'BriefReady is an AI-assisted requirements and collaboration tool, not a full project management system, legal contract generator, invoicing service or substitute for professional judgment. AI and rule-based analysis can miss context, misclassify statements or produce suggestions that are not appropriate for a project. Evidence traceability supports review but does not guarantee factual accuracy or completeness.',
      'Some collaboration and review actions depend on account permissions, database migrations and available project data. If an action is unavailable, use the supported manual workflow rather than assuming the system has completed it. Review any report, message, scope change or approval before relying on it.',
      'The goal is simple: know what you are building before you build it.',
    ],
  },
]
