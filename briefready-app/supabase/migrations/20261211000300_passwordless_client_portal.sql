-- Additive migration: Complete Passwordless Token-Based Client Portal
-- Do not apply automatically to hosted database; review before running.

alter table public.client_clarification_responses
  alter column client_user_id drop not null;

alter table public.client_requirement_feedback
  alter column client_user_id drop not null;

alter table public.client_change_requests
  alter column client_user_id drop not null;

alter table public.brief_approvals
  alter column client_user_id drop not null;

create or replace function public.get_client_portal_by_token(p_token_hash text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_inv public.client_invitations%rowtype;
  v_brief public.published_client_briefs%rowtype;
  v_responses jsonb;
  v_feedback jsonb;
  v_changes jsonb;
  v_approvals jsonb;
  v_activity jsonb;
begin
  select * into v_inv
  from public.client_invitations
  where token_hash = p_token_hash;

  if not found then
    return jsonb_build_object('error', 'Invalid invitation link.');
  end if;
  if v_inv.revoked_at is not null then
    return jsonb_build_object('error', 'This invitation has been revoked by the freelancer.');
  end if;
  if v_inv.expires_at < now() then
    return jsonb_build_object('error', 'This invitation link has expired.');
  end if;

  if v_inv.published_brief_id is not null then
    select * into v_brief
    from public.published_client_briefs
    where id = v_inv.published_brief_id;
  else
    select * into v_brief
    from public.published_client_briefs
    where project_id = v_inv.project_id and is_active = true
    order by version_number desc
    limit 1;
  end if;

  if not found then
    return jsonb_build_object('error', 'No published brief is available for this invitation.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'questionId', r.question_id, 'questionText', r.question_text,
    'answerText', r.answer_text, 'status', r.status, 'createdAt', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
  into v_responses
  from public.client_clarification_responses r
  where r.published_brief_id = v_brief.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'requirementId', f.requirement_id, 'requirementText', f.requirement_text,
    'feedbackType', f.feedback_type, 'comment', f.comment, 'freelancerStatus', f.freelancer_status, 'createdAt', f.created_at
  ) order by f.created_at desc), '[]'::jsonb)
  into v_feedback
  from public.client_requirement_feedback f
  where f.published_brief_id = v_brief.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'description', c.description, 'reason', c.reason,
    'status', c.status, 'createdAt', c.created_at
  ) order by c.created_at desc), '[]'::jsonb)
  into v_changes
  from public.client_change_requests c
  where c.project_id = v_inv.project_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'publishedBriefId', a.published_brief_id, 'approvalStatus', a.approval_status,
    'comment', a.comment, 'approvedAt', a.approved_at
  ) order by a.approved_at desc), '[]'::jsonb)
  into v_approvals
  from public.brief_approvals a
  where a.published_brief_id = v_brief.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', act.id, 'summary', act.summary, 'createdAt', act.created_at
  ) order by act.created_at desc), '[]'::jsonb)
  into v_activity
  from public.collaboration_activity act
  where act.project_id = v_inv.project_id and act.visible_to_client = true;

  return jsonb_build_object(
    'projectId', v_inv.project_id,
    'clientEmail', v_inv.client_email,
    'brief', jsonb_build_object(
      'id', v_brief.id,
      'versionNumber', v_brief.version_number,
      'title', v_brief.title,
      'objective', v_brief.objective,
      'scopeSummary', v_brief.scope_summary,
      'requirements', v_brief.requirements,
      'deliverables', v_brief.deliverables,
      'budgetText', v_brief.budget_text,
      'timelineText', v_brief.timeline_text,
      'revisionPolicy', v_brief.revision_policy,
      'assumptions', v_brief.assumptions,
      'sharedQuestions', v_brief.shared_questions
    ),
    'responses', v_responses,
    'feedback', v_feedback,
    'changeRequests', v_changes,
    'approvals', v_approvals,
    'activity', v_activity
  );
end;
$$;

create or replace function public.submit_client_portal_action(
  p_token_hash text,
  p_action text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_inv public.client_invitations%rowtype;
  v_brief_id uuid;
  v_id uuid;
begin
  select * into v_inv
  from public.client_invitations
  where token_hash = p_token_hash;

  if not found then raise exception 'Invalid invitation link'; end if;
  if v_inv.revoked_at is not null then raise exception 'This invitation has been revoked'; end if;
  if v_inv.expires_at < now() then raise exception 'This invitation has expired'; end if;

  v_brief_id := v_inv.published_brief_id;
  if v_brief_id is null then
    select id into v_brief_id
    from public.published_client_briefs
    where project_id = v_inv.project_id and is_active = true
    order by version_number desc limit 1;
  end if;
  if v_brief_id is null then raise exception 'No published brief found'; end if;

  if p_action = 'answer' then
    insert into public.client_clarification_responses (
      project_id, published_brief_id, question_id, question_text, answer_text, client_user_id, status
    ) values (
      v_inv.project_id, v_brief_id, p_payload->>'questionId', p_payload->>'questionText',
      trim(p_payload->>'answerText'), null, 'awaiting_review'
    ) returning id into v_id;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', 'clarification_answered',
      'Client (' || v_inv.client_email || ') answered: "' || left(p_payload->>'questionText', 60) || '"', true);

  elsif p_action = 'feedback' then
    insert into public.client_requirement_feedback (
      project_id, published_brief_id, requirement_id, requirement_text, feedback_type, comment, client_user_id
    ) values (
      v_inv.project_id, v_brief_id, p_payload->>'requirementId', p_payload->>'requirementText',
      p_payload->>'feedbackType', coalesce(p_payload->>'comment', ''), null
    ) returning id into v_id;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', 'requirement_feedback',
      'Client (' || v_inv.client_email || ') submitted feedback on "' || left(p_payload->>'requirementText', 50) || '"', true);

  elsif p_action = 'change_request' then
    insert into public.client_change_requests (
      project_id, published_brief_id, client_user_id, title, description, reason, status
    ) values (
      v_inv.project_id, v_brief_id, null, trim(p_payload->>'title'), trim(p_payload->>'description'),
      coalesce(trim(p_payload->>'reason'), ''), 'Submitted'
    ) returning id into v_id;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', 'scope_change_requested',
      'Client (' || v_inv.client_email || ') requested scope change: ' || left(p_payload->>'title', 60), true);

  elsif p_action = 'approval' then
    insert into public.brief_approvals (
      project_id, published_brief_id, client_user_id, approval_status, comment
    ) values (
      v_inv.project_id, v_brief_id, null, p_payload->>'approvalStatus', coalesce(p_payload->>'comment', '')
    ) returning id into v_id;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', p_payload->>'approvalStatus',
      'Client (' || v_inv.client_email || ') ' || replace(p_payload->>'approvalStatus', '_', ' ') || ' brief.', true);
  else
    raise exception 'Unsupported action';
  end if;

  return jsonb_build_object('id', v_id, 'ok', true);
end;
$$;

grant execute on function public.get_client_portal_by_token(text) to anon, authenticated;
grant execute on function public.submit_client_portal_action(text, text, jsonb) to anon, authenticated;
