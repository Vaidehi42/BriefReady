import type { AnalyzeResponse } from './api'

export interface SavedReview {
  id: string
  title: string
  savedAt: string
  analysis: AnalyzeResponse
  customDeliverables?: Array<{ label: string; checked: boolean; source: 'confirmed' | 'custom' }>
}

const STORAGE_KEY = 'briefready_v1_reviews'
const MAX_REVIEWS = 15

export function loadHistory(): SavedReview[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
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
