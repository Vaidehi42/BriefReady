-- Allow token-based portal submissions through validation & logging triggers
-- while preserving all content validation and authenticated-client rules.

create or replace function public.portal_validate_submission() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_items jsonb;
  v_item jsonb;
  v_token_mode boolean := coalesce(current_setting('briefready.portal_token_submit', true), '') = 'on';
begin
  if not v_token_mode then
    if not public.is_active_project_client(new.project_id)
      or new.client_user_id is distinct from auth.uid()
      or not public.portal_active_brief(new.project_id, new.published_brief_id) then
      raise exception 'An active client and current published brief are required';
    end if;
  else
    if not exists (
      select 1 from public.published_client_briefs
      where id = new.published_brief_id
        and project_id = new.project_id
        and is_active = true
    ) then
      raise exception 'This brief has been superseded; ask for a new invitation';
    end if;
  end if;

  if tg_table_name = 'client_clarification_responses' then
    select shared_questions into v_items from public.published_client_briefs where id = new.published_brief_id;
    select e into v_item from jsonb_array_elements(v_items) e where e->>'id' = new.question_id limit 1;
    if v_item is null then raise exception 'Question is not shared in this brief'; end if;
    if nullif(btrim(new.answer_text), '') is null then raise exception 'Answer is required'; end if;
    if new.question_text is distinct from v_item->>'question' and new.question_text is distinct from v_item->>'client_friendly' then
      new.question_text := coalesce(v_item->>'question', v_item->>'client_friendly');
    end if;
    new.status := 'awaiting_review';
    new.created_at := now();
  elsif tg_table_name = 'client_requirement_feedback' then
    select requirements into v_items from public.published_client_briefs where id = new.published_brief_id;
    select e into v_item from jsonb_array_elements(v_items) e where e->>'id' = new.requirement_id limit 1;
    if v_item is null then raise exception 'Requirement is not shared in this brief'; end if;
    new.requirement_text := v_item->>'text';
    new.freelancer_status := 'pending';
    new.created_at := now();
  elsif tg_table_name = 'client_change_requests' then
    if nullif(btrim(new.title), '') is null or nullif(btrim(new.description), '') is null then
      raise exception 'Title and description required';
    end if;
    new.status := 'Submitted';
    new.proposal_payload := null;
    new.proposal_version := 0;
    new.client_proposal_response := null;
    new.created_at := now();
    new.updated_at := now();
  elsif tg_table_name = 'brief_approvals' then
    new.approved_at := now();
  end if;

  return new;
end;
$$;

create or replace function public.portal_log_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_event text; v_summary text;
begin
  if current_setting('briefready.portal_token_submit', true) = 'on' then
    return new;
  end if;

  case tg_table_name
    when 'client_clarification_responses' then v_event := 'clarification_answered'; v_summary := 'Client submitted a clarification answer.';
    when 'client_requirement_feedback' then v_event := 'requirement_feedback'; v_summary := 'Client submitted requirement feedback.';
    when 'client_change_requests' then v_event := 'change_requested'; v_summary := 'Client submitted a scope change request.';
    when 'brief_approvals' then v_event := 'brief_reviewed'; v_summary := 'Client submitted a brief review.';
    else raise exception 'Unexpected activity source';
  end case;

  insert into public.collaboration_activity(project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values(new.project_id, new.client_user_id, 'client', v_event, v_summary, true);
  return new;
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
set search_path = ''
as $$
declare
  v_inv public.client_invitations%rowtype;
  v_brief_id uuid;
  v_id uuid;
  v_sub_count integer;
  v_answer text;
  v_comment text;
  v_title text;
  v_desc text;
  v_reason text;
  v_feedback_type text;
  v_approval_status text;
begin
  if p_action not in ('answer', 'feedback', 'change_request', 'approval') then
    raise exception 'Unsupported action';
  end if;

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

  select count(*) into v_sub_count
  from public.collaboration_activity
  where project_id = v_inv.project_id
    and actor_role = 'client'
    and summary like '%' || v_inv.client_email || '%';
  if v_sub_count >= 100 then
    raise exception 'Submission limit reached for this invitation';
  end if;

  perform set_config('briefready.portal_token_submit', 'on', true);

  if p_action = 'answer' then
    v_answer := btrim(coalesce(p_payload->>'answerText', ''));
    if v_answer = '' then raise exception 'Answer is required'; end if;
    if length(v_answer) > 2000 then raise exception 'Answer exceeds 2000 characters'; end if;

    insert into public.client_clarification_responses (
      project_id, published_brief_id, question_id, question_text, answer_text, client_user_id, status
    ) values (
      v_inv.project_id, v_brief_id, p_payload->>'questionId', coalesce(p_payload->>'questionText', ''),
      v_answer, null, 'awaiting_review'
    ) returning id into v_id;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', 'clarification_answered',
      'Client (' || v_inv.client_email || ') answered: "' || left(coalesce(p_payload->>'questionText', ''), 60) || '"', true);

  elsif p_action = 'feedback' then
    v_feedback_type := coalesce(p_payload->>'feedbackType', '');
    if v_feedback_type not in ('confirmed', 'correction_suggested', 'clarification_needed') then
      raise exception 'Invalid feedbackType';
    end if;
    v_comment := btrim(coalesce(p_payload->>'comment', ''));
    if length(v_comment) > 2000 then raise exception 'Comment exceeds 2000 characters'; end if;

    insert into public.client_requirement_feedback (
      project_id, published_brief_id, requirement_id, requirement_text, feedback_type, comment, client_user_id
    ) values (
      v_inv.project_id, v_brief_id, p_payload->>'requirementId', coalesce(p_payload->>'requirementText', ''),
      v_feedback_type, v_comment, null
    ) returning id into v_id;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', 'requirement_feedback',
      'Client (' || v_inv.client_email || ') submitted feedback on "' || left(coalesce(p_payload->>'requirementText', ''), 50) || '"', true);

  elsif p_action = 'change_request' then
    v_title := btrim(coalesce(p_payload->>'title', ''));
    v_desc := btrim(coalesce(p_payload->>'description', ''));
    v_reason := btrim(coalesce(p_payload->>'reason', ''));
    if v_title = '' or v_desc = '' then raise exception 'Title and description required'; end if;
    if length(v_title) > 200 then raise exception 'Title exceeds 200 characters'; end if;
    if length(v_desc) > 2000 then raise exception 'Description exceeds 2000 characters'; end if;
    if length(v_reason) > 1000 then raise exception 'Reason exceeds 1000 characters'; end if;

    insert into public.client_change_requests (
      project_id, published_brief_id, client_user_id, title, description, reason, status
    ) values (
      v_inv.project_id, v_brief_id, null, v_title, v_desc, v_reason, 'Submitted'
    ) returning id into v_id;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', 'scope_change_requested',
      'Client (' || v_inv.client_email || ') requested scope change: ' || left(v_title, 60), true);

  elsif p_action = 'approval' then
    v_approval_status := coalesce(p_payload->>'approvalStatus', '');
    if v_approval_status not in ('approved', 'corrections_requested') then
      raise exception 'Invalid approvalStatus';
    end if;
    v_comment := btrim(coalesce(p_payload->>'comment', ''));
    if length(v_comment) > 2000 then raise exception 'Comment exceeds 2000 characters'; end if;

    begin
      insert into public.brief_approvals (
        project_id, published_brief_id, client_user_id, invitation_id, approval_status, comment
      ) values (
        v_inv.project_id, v_brief_id, null, v_inv.id, v_approval_status, v_comment
      ) returning id into v_id;
    exception when unique_violation then
      raise exception 'This brief was already reviewed with this link';
    end;

    insert into public.collaboration_activity (project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values (v_inv.project_id, v_inv.owner_id, 'client', v_approval_status,
      'Client (' || v_inv.client_email || ') ' || replace(v_approval_status, '_', ' ') || ' brief.', true);
  end if;

  return jsonb_build_object('id', v_id, 'ok', true);
end;
$$;
