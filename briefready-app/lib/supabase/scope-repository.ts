'use client'

import { getSupabaseClient, isSupabaseConfigured } from './client'
import type {
  FreelancerDecision,
  ScopeComparisonMode,
  ScopeComparisonResult,
} from '@/lib/scope-comparison'

export interface SavedScopeComparison {
  id: string
  projectId: string
  ownerId: string
  baselineVersionId: string | null
  baselineVersionLabel: string
  analyzedRequest: string
  comparisonMode: ScopeComparisonMode
  comparisonResult: ScopeComparisonResult
  reviewDecisions: Record<string, { decision: FreelancerDecision; reviewNote: string }>
  createdAt: string
  updatedAt: string
}

export async function loadScopeComparisons(projectId: string): Promise<SavedScopeComparison[]> {
  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Supabase is not configured.')
    }
    return []
  }
  const supabase = getSupabaseClient()
  const { data, error } = await (supabase as any)
    .from('scope_comparisons')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []).map((row: any) => ({
    id: row.id,
    projectId: row.project_id,
    ownerId: row.owner_id,
    baselineVersionId: row.baseline_version_id ?? null,
    baselineVersionLabel: row.baseline_version_label ?? 'v1',
    analyzedRequest: row.analyzed_request,
    comparisonMode: row.comparison_mode,
    comparisonResult: row.comparison_result,
    reviewDecisions: row.review_decisions ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

export async function saveScopeComparison({
  projectId,
  ownerId,
  baselineVersionId,
  baselineVersionLabel,
  result,
}: {
  projectId: string
  ownerId: string
  baselineVersionId?: string | null
  baselineVersionLabel: string
  result: ScopeComparisonResult
}): Promise<SavedScopeComparison> {
  const supabase = getSupabaseClient()
  const reviewDecisions: Record<string, { decision: FreelancerDecision; reviewNote: string }> = {}
  for (const item of result.items) {
    reviewDecisions[item.id] = { decision: item.decision, reviewNote: item.reviewNote }
  }

  const { data, error } = await (supabase as any)
    .from('scope_comparisons')
    .insert({
      project_id: projectId,
      owner_id: ownerId,
      baseline_version_id: baselineVersionId ?? null,
      baseline_version_label: baselineVersionLabel,
      analyzed_request: result.analyzedRequest,
      comparison_mode: result.mode,
      comparison_result: result,
      review_decisions: reviewDecisions,
    })
    .select('*')
    .single()

  if (error) throw new Error(error.message)
  return {
    id: data.id,
    projectId: data.project_id,
    ownerId: data.owner_id,
    baselineVersionId: data.baseline_version_id ?? null,
    baselineVersionLabel: data.baseline_version_label ?? baselineVersionLabel,
    analyzedRequest: data.analyzed_request,
    comparisonMode: data.comparison_mode,
    comparisonResult: data.comparison_result,
    reviewDecisions: data.review_decisions ?? reviewDecisions,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  }
}

export async function updateScopeComparisonDecisions(
  comparisonId: string,
  reviewDecisions: Record<string, { decision: FreelancerDecision; reviewNote: string }>,
): Promise<void> {
  if (!isSupabaseConfigured()) return
  const supabase = getSupabaseClient()
  const { error } = await (supabase as any)
    .from('scope_comparisons')
    .update({ review_decisions: reviewDecisions })
    .eq('id', comparisonId)

  if (error) throw new Error(error.message)
}
