-- Transactional test for passwordless token-based portal submissions
-- Run in psql / Supabase SQL Editor; rolls back all fixture data.

begin;

do $$
declare
  v_owner_id uuid;
  v_project_id uuid := gen_random_uuid();
  v_brief_id uuid := gen_random_uuid();
  v_inv_id uuid := gen_random_uuid();
  v_token_hash text := encode(sha256(convert_to('test-portal-token-1234567890', 'UTF8')), 'hex');
  v_portal jsonb;
  v_count integer;
  v_failed boolean;
begin
  select id into v_owner_id from auth.users limit 1;
  if v_owner_id is null then
    raise exception 'No auth.users row; sign up once in the app first.';
  end if;

  -- Set owner JWT claims only for fixture setup
  perform set_config('request.jwt.claim.sub', v_owner_id::text, true);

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

  -- Clear JWT claims so RPC calls run as anonymous
  perform set_config('request.jwt.claim.sub', '', true);
  assert auth.uid() is null, 'Expected auth.uid() to be null for anonymous token calls';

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
  v_failed := false;
  begin
    perform public.submit_client_portal_action(v_token_hash, 'approval', '{"approvalStatus":"invalid"}'::jsonb);
  exception when others then
    v_failed := true;
  end;
  assert v_failed, 'Expected invalid approvalStatus to fail';

  -- Reject over-length answerText
  v_failed := false;
  begin
    perform public.submit_client_portal_action(v_token_hash, 'answer', jsonb_build_object('questionId', 'q-1', 'answerText', repeat('a', 2001)));
  exception when others then
    v_failed := true;
  end;
  assert v_failed, 'Expected over-length answerText to fail';

  -- Reject duplicate approval
  v_failed := false;
  begin
    perform public.submit_client_portal_action(v_token_hash, 'approval', '{"approvalStatus":"approved"}'::jsonb);
  exception when others then
    v_failed := true;
  end;
  assert v_failed, 'Expected duplicate approval to fail';

  -- Non-token path must still block strangers (flag off, a user who is not a client)
  perform set_config('briefready.portal_token_submit', '', true);
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  v_failed := false;
  begin
    insert into public.client_clarification_responses
      (project_id, published_brief_id, question_id, question_text, answer_text, client_user_id)
    values (v_project_id, v_brief_id, 'q-1', 'x', 'y', auth.uid());
  exception when others then v_failed := true; end;
  assert v_failed, 'Non-token insert by a non-client must be rejected';

  raise notice 'portal_token_flow: all assertions passed';
end;
$$;

rollback;
