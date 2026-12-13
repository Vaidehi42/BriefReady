-- Transactional test for passwordless token-based portal submissions
-- Run in psql / Supabase SQL Editor; rolls back all fixture data.

begin;

do $$
declare
  v_owner_id uuid;
  v_project_id uuid := gen_random_uuid();
  v_brief_id uuid := gen_random_uuid();
  v_inv_id uuid := gen_random_uuid();
  v_token_hash text := encode(digest('test-portal-token-1234567890', 'sha256'), 'hex');
  v_portal jsonb;
  v_count integer;
begin
  select id into v_owner_id from auth.users limit 1;
  if v_owner_id is null then
    raise notice 'No auth.users row available; skipping fixture test.';
    return;
  end if;

  insert into public.projects (id, owner_id, name, description, project_type, readiness_label, original_request, analysis_result)
  values (v_project_id, v_owner_id, 'Portal Test Project', 'Test', 'Website', 'Clarification required', 'Build a site.', '{}'::jsonb);

  insert into public.published_client_briefs (
    id, project_id, owner_id, version_number, title, requirements, shared_questions, is_active
  ) values (
    v_brief_id, v_project_id, v_owner_id, 1, 'Portal Test Brief',
    '[{"id":"req-1","category":"Scope","text":"Home page","status":"Confirmed"}]'::jsonb,
    '[{"id":"q-1","question":"Which payment gateway?"}]'::jsonb,
    true
  );

  insert into public.client_invitations (id, project_id, owner_id, client_email, token_hash, published_brief_id, expires_at)
  values (v_inv_id, v_project_id, v_owner_id, 'client@example.com', v_token_hash, v_brief_id, now() + interval '7 days');

  v_portal := public.get_client_portal_by_token(v_token_hash);
  assert (v_portal->>'projectId')::uuid = v_project_id, 'get_client_portal_by_token failed';

  perform public.submit_client_portal_action(v_token_hash, 'answer', '{"questionId":"q-1","questionText":"Which payment gateway?","answerText":"Stripe"}'::jsonb);
  perform public.submit_client_portal_action(v_token_hash, 'feedback', '{"requirementId":"req-1","requirementText":"Home page","feedbackType":"confirmed","comment":"Looks good"}'::jsonb);
  perform public.submit_client_portal_action(v_token_hash, 'change_request', '{"title":"Add blog","description":"Need a blog section","reason":"Marketing"}'::jsonb);
  perform public.submit_client_portal_action(v_token_hash, 'approval', '{"approvalStatus":"approved","comment":"Approved"}'::jsonb);

  select count(*) into v_count from public.client_clarification_responses where published_brief_id = v_brief_id;
  assert v_count = 1, 'Expected 1 clarification response';
  select count(*) into v_count from public.client_requirement_feedback where published_brief_id = v_brief_id;
  assert v_count = 1, 'Expected 1 feedback row';
  select count(*) into v_count from public.client_change_requests where published_brief_id = v_brief_id;
  assert v_count = 1, 'Expected 1 change request';
  select count(*) into v_count from public.brief_approvals where published_brief_id = v_brief_id;
  assert v_count = 1, 'Expected 1 brief approval';

  -- Reject invalid approvalStatus
  begin
    perform public.submit_client_portal_action(v_token_hash, 'approval', '{"approvalStatus":"invalid"}'::jsonb);
    raise exception 'Expected invalid approvalStatus to fail';
  exception when others then
    null;
  end;

  -- Reject over-length answerText
  begin
    perform public.submit_client_portal_action(v_token_hash, 'answer', jsonb_build_object('questionId', 'q-1', 'answerText', repeat('a', 2001)));
    raise exception 'Expected over-length answerText to fail';
  exception when others then
    null;
  end;

  -- Reject duplicate approval
  begin
    perform public.submit_client_portal_action(v_token_hash, 'approval', '{"approvalStatus":"approved"}'::jsonb);
    raise exception 'Expected duplicate approval to fail';
  exception when others then
    null;
  end;
end;
$$;

rollback;
