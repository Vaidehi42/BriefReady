import type { AnalysisMode, AnalyzeResponse } from './api'

export interface ProjectMetadata {
  id: string
  name: string
  description: string
  summary: string
  projectType: string
  createdAt: string
  updatedAt: string
  version: number
  method: AnalysisMode
  readinessLabel: string
}

export function createStableProjectId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16)
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16)
  })
}

export function deriveProjectMetadata(
  analysis: AnalyzeResponse,
  opts?: {
    id?: string
    overrideName?: string
    overrideDescription?: string
    readinessLabel?: string
    version?: number
  },
): ProjectMetadata {
  const now = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  const deliverables = analysis.items
    .filter((i) => i.status === 'Confirmed' && i.category === 'Deliverable')
    .map((i) => i.text)
  const features = analysis.items
    .filter((i) => i.status === 'Confirmed' && i.category === 'Feature')
    .slice(0, 2)
    .map((i) => i.text)

  const projectType = deliverables[0] || 'Client project'

  // Derive name: explicit override -> brief title (if not generic) -> projectType
  let name = opts?.overrideName?.trim() || ''
  if (!name) {
    const bizMatch = /\b(?:we(?:'re| are)|for our|company is|brand is)\s+([A-Z][A-Za-z0-9&'\- ]{2,32})/i.exec(
      analysis.original_text,
    )
    if (bizMatch?.[1]) {
      name = bizMatch[1].trim().replace(/[.,;!?]+$/, '')
    } else if (analysis.brief?.title && !/^draft/i.test(analysis.brief.title)) {
      name = analysis.brief.title
    } else {
      name = deliverables.length > 0 ? `${deliverables[0]} project` : 'Client requirement review'
    }
  }

  const description =
    opts?.overrideDescription?.trim() ||
    [...deliverables, ...features].slice(0, 3).join(' + ') ||
    analysis.brief?.summary ||
    'Evidence-checked client requirement review'

  return {
    id: opts?.id || createStableProjectId(),
    name,
    description,
    summary: analysis.brief?.summary || '',
    projectType,
    createdAt: analysis.generated_at
      ? new Date(analysis.generated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
      : now,
    updatedAt: now,
    version: opts?.version ?? 1,
    method: analysis.analysis_mode ?? 'deterministic',
    readinessLabel: opts?.readinessLabel || 'Clarification required',
  }
}
