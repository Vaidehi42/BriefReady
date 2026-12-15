import { normalizeAnalysis, type AnalyzeResponse } from './api'
import type { DeliverableEntry } from './export'

export interface SavedReview {
  id: string
  title: string
  savedAt: string
  analysis: AnalyzeResponse
  /** Deliverables with acceptance criteria and client acceptance state. */
  customDeliverables?: DeliverableEntry[]
}

const STORAGE_KEY = 'briefready_v1_reviews'
const MAX_REVIEWS = 15

export function loadHistory(): SavedReview[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    // Deduplicate legacy sample-load entries that shared identical original_text
    const seen = new Set<string>()
    const deduped: SavedReview[] = []
    for (const item of parsed as SavedReview[]) {
      if (!item || typeof item !== 'object') continue
      const analysis = normalizeAnalysis(item.analysis)
      const sig = `${item.title}|${analysis.original_text}`
      if (seen.has(sig)) continue
      seen.add(sig)
      deduped.push({ ...item, analysis })
    }
    if (deduped.length !== parsed.length) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(deduped))
    }
    return deduped
  } catch {
    return []
  }
}

export function readLocalReviewsForMigration(): SavedReview[] {
  if (typeof window === 'undefined') return []
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('Saved local review history is not valid JSON. The original browser data was left untouched.')
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Saved local review history has an unexpected format. The original browser data was left untouched.')
  }

  return parsed
    .filter((item): item is SavedReview => {
      return (
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.analysis === 'object' &&
        item.analysis !== null &&
        typeof item.analysis.original_text === 'string' &&
        Array.isArray(item.analysis.items) &&
        Array.isArray(item.analysis.questions)
      )
    })
    .map((review) => ({ ...review, analysis: normalizeAnalysis(review.analysis) }))
}

export function saveReview(review: SavedReview): SavedReview[] {
  if (typeof window === 'undefined') return []
  const existing = loadHistory().filter((r) => r.id !== review.id)
  const next = [review, ...existing].slice(0, MAX_REVIEWS)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage quota errors
  }
  return next
}

export function deleteReview(id: string): SavedReview[] {
  if (typeof window === 'undefined') return []
  const next = loadHistory().filter((r) => r.id !== id)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

export function clearHistory(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

export type ActivityEventType =
  | 'analysis'
  | 'clarification'
  | 'brief_edit'
  | 'deliverables'
  | 'metadata'
  | 'scope_change'

export interface ProjectActivityEvent {
  id: string
  projectId: string
  type: ActivityEventType
  title: string
  description: string
  timestamp: string
  version?: number
}

const ACTIVITY_KEY = 'briefready_v1_activity'

export function listProjectActivity(projectId: string): ProjectActivityEvent[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(ACTIVITY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return (parsed as ProjectActivityEvent[]).filter((e) => e.projectId === projectId)
  } catch {
    return []
  }
}

export function recordActivity(event: ProjectActivityEvent): void {
  if (typeof window === 'undefined' || event.projectId === 'sample-demo') return
  try {
    const raw = window.localStorage.getItem(ACTIVITY_KEY)
    const existing: ProjectActivityEvent[] = raw ? JSON.parse(raw) : []
    const next = [event, ...(Array.isArray(existing) ? existing : [])].slice(0, 100)
    window.localStorage.setItem(ACTIVITY_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
}
