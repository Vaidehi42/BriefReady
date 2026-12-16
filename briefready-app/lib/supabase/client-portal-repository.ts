'use client'

import { getSupabaseClient, isSupabaseConfigured } from './client'

export interface PublishedBrief {
  id: string
  projectId: string
  ownerId: string
  versionNumber: number
  title: string
  objective: string
  scopeSummary: string
  requirements: Array<{ id: string; category: string; text: string; status: string }>
  deliverables: Array<{ id: string; title: string }>
  budgetText: string | null
  timelineText: string | null
  revisionPolicy: string | null
  assumptions: string[]
  sharedQuestions: Array<{ id: string; question: string; client_friendly?: string; priority?: string }>
  isActive: boolean
  createdAt: string
}

export interface ClientInvitation {
  id: string
  projectId: string
  clientEmail: string
  publishedBriefId: string | null
  expiresAt: string
  revokedAt: string | null
  acceptedAt: string | null
  createdAt: string
}

export interface ClientClarificationResponse {
  id: string
  projectId: string
  publishedBriefId: string
  questionId: string
  questionText: string
  answerText: string
  clientUserId: string
  status: 'awaiting_review' | 'accepted' | 'needs_clarification'
  createdAt: string
}

export interface ClientRequirementFeedback {
  id: string
  projectId: string
  publishedBriefId: string
  requirementId: string
  requirementText: string
  feedbackType: 'confirmed' | 'correction_suggested' | 'clarification_needed'
  comment: string
  clientUserId: string
  freelancerStatus: 'pending' | 'reviewed' | 'applied'
  createdAt: string
}

export interface ClientChangeRequest {
  id: string
  projectId: string
  publishedBriefId: string
  clientUserId: string
  title: string
  description: string
  relatedRequirement: string | null
  reason: string
  status: 'Submitted' | 'Under review' | 'Clarification requested' | 'Proposal shared' | 'Accepted' | 'Rejected' | 'Withdrawn'
  proposalPayload: {
    proposedRequirement?: string
    additionalDeliverables?: string
    timelineImplication?: string
    budgetImplication?: string
    questions?: string
    proposedTerms?: string
  } | null
  proposalVersion: number
  clientProposalResponse: string | null
  createdAt: string
  updatedAt: string
}

export interface BriefApproval {
  id: string
  projectId: string
  publishedBriefId: string
  clientUserId: string
  approvalStatus: 'approved' | 'corrections_requested'
  comment: string
  approvedAt: string
}

export interface CollaborationActivity {
  id: string
  projectId: string
  actorRole: 'owner' | 'client'
  eventType: string
  summary: string
  visibleToClient: boolean
  createdAt: string
}

export async function hashInvitationToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function generateInvitationToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function publishClientBrief(input: {
  projectId: string
  ownerId: string
  versionNumber: number
  title: string
  objective: string
  scopeSummary: string
  requirements: Array<{ id: string; category: string; text: string; status: string }>
  deliverables: Array<{ id: string; title: string }>
  budgetText?: string | null
  timelineText?: string | null
  revisionPolicy?: string | null
  assumptions?: string[]
  sharedQuestions: Array<{ id: string; question: string; client_friendly?: string; priority?: string }>
}): Promise<PublishedBrief> {
  const supabase = getSupabaseClient()
  // The database publication trigger deactivates the previous snapshot atomically.
  const { data, error } = await (supabase as any)
    .from('published_client_briefs')
    .insert({
      project_id: input.projectId,
      owner_id: input.ownerId,
      version_number: input.versionNumber,
      title: input.title,
      objective: input.objective,
      scope_summary: input.scopeSummary,
      requirements: input.requirements,
      deliverables: input.deliverables,
      budget_text: input.budgetText ?? null,
      timeline_text: input.timelineText ?? null,
      revision_policy: input.revisionPolicy ?? null,
      assumptions: input.assumptions ?? [],
      shared_questions: input.sharedQuestions,
      is_active: true,
    })
    .select('*')
    .single()

  if (error) throw new Error(error.message)

  await (supabase as any).from('collaboration_activity').insert({
    project_id: input.projectId,
    actor_user_id: input.ownerId,
    actor_role: 'owner',
    event_type: 'brief_published',
    summary: `Published client brief v${input.versionNumber}.`,
    visible_to_client: true,
  })

  return mapPublishedBrief(data)
}

export async function createClientInvitation(input: {
  projectId: string
  ownerId: string
  clientEmail: string
  publishedBriefId: string | null
  expiresInDays?: number
}): Promise<{ invitation: ClientInvitation; token: string }> {
  const supabase = getSupabaseClient()
  const token = generateInvitationToken()
  const tokenHash = await hashInvitationToken(token)
  const expiresAt = new Date(Date.now() + (input.expiresInDays ?? 7) * 86400_000).toISOString()

  const { data, error } = await (supabase as any)
    .from('client_invitations')
    .insert({
      project_id: input.projectId,
      owner_id: input.ownerId,
      client_email: input.clientEmail.trim().toLowerCase(),
      token_hash: tokenHash,
      published_brief_id: input.publishedBriefId,
      expires_at: expiresAt,
    })
    .select('*')
    .single()

  if (error) throw new Error(error.message)

  return {
    token,
    invitation: {
      id: data.id,
      projectId: data.project_id,
      clientEmail: data.client_email,
      publishedBriefId: data.published_brief_id,
      expiresAt: data.expires_at,
      revokedAt: data.revoked_at,
      acceptedAt: data.accepted_at,
      createdAt: data.created_at,
    },
  }
}

export async function acceptClientInvitationByToken(token: string): Promise<string> {
  const supabase = getSupabaseClient()
  const tokenHash = await hashInvitationToken(token)
  const { data, error } = await (supabase as any).rpc('accept_client_invitation', {
    p_token_hash: tokenHash,
  })
  if (error) throw new Error(error.message)
  return data as string
}

export async function revokeClientInvitation(invitationId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await (supabase as any)
    .from('client_invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', invitationId)
  if (error) throw new Error(error.message)
}

export async function loadClientSharedProjects(): Promise<PublishedBrief[]> {
  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Supabase is not configured.')
    }
    return []
  }
  const supabase = getSupabaseClient()
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) throw new Error(authError?.message ?? 'Authentication required')
  const { data, error } = await (supabase as any)
    .from('published_client_briefs')
    .select('*')
    .neq('owner_id', authData.user.id)
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []).map(mapPublishedBrief)
}

export async function loadProjectCollaborationBundle(projectId: string) {
  const supabase = getSupabaseClient()
  const [briefsRes, invRes, respRes, fbRes, crRes, appRes, actRes] = await Promise.all([
    (supabase as any).from('published_client_briefs').select('*').eq('project_id', projectId).order('version_number', { ascending: false }),
    (supabase as any).from('client_invitations').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    (supabase as any).from('client_clarification_responses').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    (supabase as any).from('client_requirement_feedback').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    (supabase as any).from('client_change_requests').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    (supabase as any).from('brief_approvals').select('*').eq('project_id', projectId).order('approved_at', { ascending: false }),
    (supabase as any).from('collaboration_activity').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(30),
  ])

  for (const result of [briefsRes, invRes, respRes, fbRes, crRes, appRes, actRes]) {
    if (result.error) throw new Error(result.error.message)
  }

  return {
    briefs: ((briefsRes.data ?? []) as any[]).map(mapPublishedBrief) as PublishedBrief[],
    invitations: ((invRes.data ?? []) as any[]).map((d) => ({
      id: d.id,
      projectId: d.project_id,
      clientEmail: d.client_email,
      publishedBriefId: d.published_brief_id,
      expiresAt: d.expires_at,
      revokedAt: d.revoked_at,
      acceptedAt: d.accepted_at,
      createdAt: d.created_at,
    })) as ClientInvitation[],
    responses: ((respRes.data ?? []) as any[]).map((d) => ({
      id: d.id,
      projectId: d.project_id,
      publishedBriefId: d.published_brief_id,
      questionId: d.question_id,
      questionText: d.question_text,
      answerText: d.answer_text,
      clientUserId: d.client_user_id,
      status: d.status,
      createdAt: d.created_at,
    })) as ClientClarificationResponse[],
    feedback: ((fbRes.data ?? []) as any[]).map((d) => ({
      id: d.id,
      projectId: d.project_id,
      publishedBriefId: d.published_brief_id,
      requirementId: d.requirement_id,
      requirementText: d.requirement_text,
      feedbackType: d.feedback_type,
      comment: d.comment,
      clientUserId: d.client_user_id,
      freelancerStatus: d.freelancer_status,
      createdAt: d.created_at,
    })) as ClientRequirementFeedback[],
    changeRequests: ((crRes.data ?? []) as any[]).map((d) => ({
      id: d.id,
      projectId: d.project_id,
      publishedBriefId: d.published_brief_id,
      clientUserId: d.client_user_id,
      title: d.title,
      description: d.description,
      relatedRequirement: d.related_requirement,
      reason: d.reason,
      status: d.status,
      proposalPayload: d.proposal_payload,
      proposalVersion: d.proposal_version,
      clientProposalResponse: d.client_proposal_response,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    })) as ClientChangeRequest[],
    approvals: ((appRes.data ?? []) as any[]).map((d) => ({
      id: d.id,
      projectId: d.project_id,
      publishedBriefId: d.published_brief_id,
      clientUserId: d.client_user_id,
      approvalStatus: d.approval_status,
      comment: d.comment,
      approvedAt: d.approved_at,
    })) as BriefApproval[],
    activity: ((actRes.data ?? []) as any[]).map((d) => ({
      id: d.id,
      projectId: d.project_id,
      actorRole: d.actor_role,
      eventType: d.event_type,
      summary: d.summary,
      visibleToClient: d.visible_to_client,
      createdAt: d.created_at,
    })) as CollaborationActivity[],
  }
}

function mapPublishedBrief(d: any): PublishedBrief {
  return {
    id: d.id,
    projectId: d.project_id,
    ownerId: d.owner_id,
    versionNumber: d.version_number,
    title: d.title,
    objective: d.objective ?? '',
    scopeSummary: d.scope_summary ?? '',
    requirements: d.requirements ?? [],
    deliverables: d.deliverables ?? [],
    budgetText: d.budget_text ?? null,
    timelineText: d.timeline_text ?? null,
    revisionPolicy: d.revision_policy ?? null,
    assumptions: d.assumptions ?? [],
    sharedQuestions: d.shared_questions ?? [],
    isActive: Boolean(d.is_active),
    createdAt: d.created_at,
  }
}

export async function updateClarificationResponseStatus(
  responseId: string,
  status: 'awaiting_review' | 'accepted' | 'needs_clarification',
): Promise<void> {
  const supabase = getSupabaseClient()
  // Accepted responses are final. The filter prevents repeated acceptance from
  // overwriting an already accepted decision or its audit trail.
  const { data, error } = await (supabase as any)
    .from('client_clarification_responses')
    .update({ status })
    .eq('id', responseId)
    .neq('status', 'accepted')
    .select('id, status')
  if (error) throw new Error(error.message)
  if (!Array.isArray(data) || data.length === 0) {
    const { data: existing } = await (supabase as any)
      .from('client_clarification_responses')
      .select('status')
      .eq('id', responseId)
      .maybeSingle()
    if (existing?.status === 'accepted') {
      throw new Error('This response has already been accepted.')
    }
    throw new Error('The response was not found or could not be updated.')
  }
}

export async function updateRequirementFeedbackStatus(
  feedbackId: string,
  freelancerStatus: 'pending' | 'reviewed' | 'applied',
): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await (supabase as any)
    .from('client_requirement_feedback')
    .update({ freelancer_status: freelancerStatus })
    .eq('id', feedbackId)
  if (error) throw new Error(error.message)
}
