-- BriefReady: corrected client collaboration migration for a fresh portal schema.
-- Apply only to a test database with the original BriefReady core migration.
-- Replaces the unexecuted 20261211000200_client_collaboration.sql.
-- Intentionally fails and rolls back if any portal table already exists.
-- Project-level sharing: active clients see the current published snapshot.
-- Client proposal acceptance is intentionally disabled pending a version-pinned RPC.
begin;

-- 1. Published client-facing brief snapshots (immutable once published)
create table public.published_client_briefs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  version_number integer not null default 1 check (version_number > 0),
  title text not null,
  objective text not null default '',
  scope_summary text not null default '',
  requirements jsonb not null default '[]'::jsonb check (jsonb_typeof(requirements) = 'array'),
  deliverables jsonb not null default '[]'::jsonb check (jsonb_typeof(deliverables) = 'array'),
  budget_text text,
  timeline_text text,
  revision_policy text,
  assumptions jsonb not null default '[]'::jsonb check (jsonb_typeof(assumptions) = 'array'),
  shared_questions jsonb not null default '[]'::jsonb check (jsonb_typeof(shared_questions) = 'array'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_published_client_briefs_project
  on public.published_client_briefs (project_id, version_number desc);

-- 2. Client invitations (stores SHA-256 hash of token, never plaintext token)
create table public.client_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  client_email text not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  published_brief_id uuid not null references public.published_client_briefs(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_client_invitations_project
  on public.client_invitations (project_id, created_at desc);

-- 3. Client clarification responses
create table public.client_clarification_responses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  published_brief_id uuid not null references public.published_client_briefs(id) on delete cascade,
  question_id text not null,
  question_text text not null,
  answer_text text not null,
  client_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'awaiting_review' check (status in ('awaiting_review', 'accepted', 'needs_clarification')),
  created_at timestamptz not null default now()
);

-- 4. Client requirement feedback (Confirm / Suggest correction / Clarification needed)
create table public.client_requirement_feedback (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  published_brief_id uuid not null references public.published_client_briefs(id) on delete cascade,
  requirement_id text not null,
  requirement_text text not null,
  feedback_type text not null check (feedback_type in ('confirmed', 'correction_suggested', 'clarification_needed')),
  comment text not null default '',
  client_user_id uuid not null references auth.users(id) on delete cascade,
  freelancer_status text not null default 'pending' check (freelancer_status in ('pending', 'reviewed', 'applied')),
  created_at timestamptz not null default now()
);

-- 5. Client scope change requests & published proposals
create table public.client_change_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  published_brief_id uuid not null references public.published_client_briefs(id) on delete cascade,
  client_user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  related_requirement text,
  reason text not null default '',
  status text not null default 'Submitted' check (
    status in ('Submitted', 'Under review', 'Clarification requested', 'Proposal shared', 'Accepted', 'Rejected', 'Withdrawn')
  ),
  proposal_payload jsonb,
  proposal_version integer not null default 0 check (proposal_version >= 0),
  client_proposal_response text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Version-specific brief approvals
create table public.brief_approvals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  published_brief_id uuid not null references public.published_client_briefs(id) on delete cascade,
  client_user_id uuid not null references auth.users(id) on delete cascade,
  approval_status text not null check (approval_status in ('approved', 'corrections_requested')),
  comment text not null default '',
  approved_at timestamptz not null default now(),
  unique (published_brief_id, client_user_id, approval_status)
);

-- 7. Collaboration activity log
create table public.collaboration_activity (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  actor_role text not null check (actor_role in ('owner', 'client')),
  event_type text not null,
  summary text not null,
  visible_to_client boolean not null default true,
  created_at timestamptz not null default now()
);


-- Enforce same-project references without widening access to core tables.
alter table public.published_client_briefs add constraint portal_brief_project_unique unique (id, project_id);
create unique index portal_one_active_brief on public.published_client_briefs(project_id) where is_active;
create unique index portal_one_accepted_invitation on public.client_invitations(project_id, accepted_by)
  where accepted_by is not null and revoked_at is null;

alter table public.client_invitations add constraint client_invitations_same_project
  foreign key (published_brief_id, project_id) references public.published_client_briefs(id, project_id) on delete cascade;

alter table public.client_clarification_responses add constraint client_clarification_responses_same_project
  foreign key (published_brief_id, project_id) references public.published_client_briefs(id, project_id) on delete cascade;

alter table public.client_requirement_feedback add constraint client_requirement_feedback_same_project
  foreign key (published_brief_id, project_id) references public.published_client_briefs(id, project_id) on delete cascade;

alter table public.client_change_requests add constraint client_change_requests_same_project
  foreign key (published_brief_id, project_id) references public.published_client_briefs(id, project_id) on delete cascade;

alter table public.brief_approvals add constraint brief_approvals_same_project
  foreign key (published_brief_id, project_id) references public.published_client_briefs(id, project_id) on delete cascade;

-- Membership uses the existing member_id, owner_id, invited_by and accepted_at columns.
-- A non-revoked accepted invitation is also required, so revocation cuts off portal access.
create or replace function public.is_project_owner(p_project_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects p where p.id = p_project_id and p.owner_id = auth.uid());
$$;
create or replace function public.is_active_project_client(p_project_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_memberships m
    join public.projects p on p.id = m.project_id and p.owner_id = m.owner_id
    join public.client_invitations i on i.project_id = p.id and i.owner_id = p.owner_id
      and i.accepted_by = m.member_id
    where m.project_id = p_project_id and m.member_id = auth.uid()
      and m.role = 'client' and m.accepted_at is not null
      and i.accepted_at is not null and i.revoked_at is null
  );
$$;
create or replace function public.portal_active_brief(p_project_id uuid, p_brief_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.is_project_owner(p_project_id) or public.is_active_project_client(p_project_id))
    and exists (select 1 from public.published_client_briefs b
      where b.id = p_brief_id and b.project_id = p_project_id and b.is_active);
$$;

-- Transactional publishing. Serialize publications for the same project.
create function public.portal_prepare_publication() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or new.owner_id is distinct from auth.uid() then
    raise exception 'Only the project owner can publish';
  end if;
  perform 1 from public.projects p where p.id = new.project_id and p.owner_id = auth.uid() for update;
  if not found then raise exception 'Project not owned by current user'; end if;
  if not new.is_active then raise exception 'New publication must be active'; end if;
  update public.published_client_briefs set is_active = false where project_id = new.project_id and is_active;
  new.created_at := now();
  return new;
end;
$$;
create trigger portal_prepare_publication before insert on public.published_client_briefs
for each row execute function public.portal_prepare_publication();

-- Accept only a current, unexpired invitation for the authenticated, verified email.
create or replace function public.accept_client_invitation(p_token_hash text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.client_invitations%rowtype;
  v_user_email text;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select email into v_user_email from auth.users where id = v_uid and email_confirmed_at is not null;
  if v_user_email is null then raise exception 'Verify your email before accepting an invitation'; end if;
  select * into v_inv from public.client_invitations where token_hash = p_token_hash for update;
  if not found then raise exception 'Invalid invitation'; end if;
  if lower(trim(v_inv.client_email)) <> lower(trim(v_user_email)) then raise exception 'Invitation is for a different email'; end if;
  if v_inv.revoked_at is not null then raise exception 'Invitation revoked'; end if;
  if v_inv.accepted_at is not null then
    if v_inv.accepted_by = v_uid and public.is_active_project_client(v_inv.project_id) then return v_inv.project_id; end if;
    raise exception 'Invitation already accepted';
  end if;
  if v_inv.expires_at <= now() then raise exception 'Invitation expired'; end if;
  if v_inv.owner_id = v_uid then raise exception 'Use a separate client account'; end if;
  if not exists (select 1 from public.projects p where p.id = v_inv.project_id and p.owner_id = v_inv.owner_id) then
    raise exception 'Invalid project owner';
  end if;
  if not exists (select 1 from public.published_client_briefs b where b.id = v_inv.published_brief_id
    and b.project_id = v_inv.project_id and b.owner_id = v_inv.owner_id and b.is_active) then
    raise exception 'Brief has been superseded; ask for a new invitation';
  end if;
  insert into public.project_memberships(project_id, owner_id, member_id, invite_email, role, invited_by, accepted_at)
    values(v_inv.project_id, v_inv.owner_id, v_uid, null, 'client', v_inv.owner_id, now())
    on conflict (project_id, member_id) where member_id is not null
    do update set role = 'client', owner_id = excluded.owner_id, invited_by = excluded.invited_by,
      accepted_at = excluded.accepted_at, invite_email = null;
  update public.client_invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
  insert into public.collaboration_activity(project_id, actor_user_id, actor_role, event_type, summary, visible_to_client)
    values(v_inv.project_id, v_uid, 'client', 'invitation_accepted', 'Client accepted project invitation.', true);
  return v_inv.project_id;
end;
$$;

-- Only allow revocation, never restoration or rewriting an invitation.
create function public.portal_revoke_invitation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.revoked_at is not null or new.revoked_at is null then raise exception 'Invitation can only be revoked once'; end if;
  new.revoked_at := now();
  return new;
end;
$$;
create trigger portal_revoke_invitation before update of revoked_at on public.client_invitations
for each row execute function public.portal_revoke_invitation();

-- Validate client-supplied evidence against the published snapshot.
create function public.portal_validate_submission() returns trigger
language plpgsql set search_path = '' as $$
declare v_items jsonb; v_item jsonb;
begin
  if not public.is_active_project_client(new.project_id) or new.client_user_id is distinct from auth.uid()
    or not public.portal_active_brief(new.project_id, new.published_brief_id) then
    raise exception 'An active client and current published brief are required';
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
    if nullif(btrim(new.title), '') is null or nullif(btrim(new.description), '') is null then raise exception 'Title and description required'; end if;
    new.status := 'Submitted'; new.proposal_payload := null; new.proposal_version := 0;
    new.client_proposal_response := null; new.created_at := now(); new.updated_at := now();
  elsif tg_table_name = 'brief_approvals' then
    new.approved_at := now();
  end if;
  return new;
end;
$$;

create trigger portal_validate_submission before insert on public.client_clarification_responses
for each row execute function public.portal_validate_submission();

create trigger portal_validate_submission before insert on public.client_requirement_feedback
for each row execute function public.portal_validate_submission();

create trigger portal_validate_submission before insert on public.client_change_requests
for each row execute function public.portal_validate_submission();

create trigger portal_validate_submission before insert on public.brief_approvals
for each row execute function public.portal_validate_submission();

-- Scope request negotiation is limited until version-pinned client proposal responses are implemented.
create function public.portal_guard_change_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_project_owner(old.project_id) then
    if old.status in ('Accepted', 'Rejected', 'Withdrawn') then raise exception 'Request is closed'; end if;
    if new.status not in ('Submitted', 'Under review', 'Clarification requested', 'Proposal shared', 'Rejected') then
      raise exception 'This transition requires a dedicated approval workflow';
    end if;
    if new.proposal_payload is distinct from old.proposal_payload then
      new.proposal_version := old.proposal_version + 1;
    else new.proposal_version := old.proposal_version; end if;
    if new.status = 'Proposal shared' and new.proposal_payload is null then raise exception 'Proposal required'; end if;
  elsif public.is_active_project_client(old.project_id) and old.client_user_id = auth.uid() then
    if new.status <> 'Withdrawn' or old.status in ('Accepted', 'Rejected', 'Withdrawn')
      or new.proposal_payload is distinct from old.proposal_payload
      or new.proposal_version is distinct from old.proposal_version then
      raise exception 'Client can only withdraw an open request; proposal responses require version validation';
    end if;
  else raise exception 'Not authorized'; end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger portal_guard_change_update before update on public.client_change_requests
for each row execute function public.portal_guard_change_update();

-- Client activity is generated from real submissions, not arbitrary client-authored log entries.
create function public.portal_log_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_event text; v_summary text;
begin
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

create trigger portal_log_submission after insert on public.client_clarification_responses
for each row execute function public.portal_log_submission();

create trigger portal_log_submission after insert on public.client_requirement_feedback
for each row execute function public.portal_log_submission();

create trigger portal_log_submission after insert on public.client_change_requests
for each row execute function public.portal_log_submission();

create trigger portal_log_submission after insert on public.brief_approvals
for each row execute function public.portal_log_submission();

alter table public.published_client_briefs enable row level security;
revoke all on public.published_client_briefs from public, anon, authenticated;
grant select, insert on public.published_client_briefs to authenticated;

alter table public.client_invitations enable row level security;
revoke all on public.client_invitations from public, anon, authenticated;
grant select, insert on public.client_invitations to authenticated;

alter table public.client_clarification_responses enable row level security;
revoke all on public.client_clarification_responses from public, anon, authenticated;
grant select, insert on public.client_clarification_responses to authenticated;

alter table public.client_requirement_feedback enable row level security;
revoke all on public.client_requirement_feedback from public, anon, authenticated;
grant select, insert on public.client_requirement_feedback to authenticated;

alter table public.client_change_requests enable row level security;
revoke all on public.client_change_requests from public, anon, authenticated;
grant select, insert on public.client_change_requests to authenticated;

alter table public.brief_approvals enable row level security;
revoke all on public.brief_approvals from public, anon, authenticated;
grant select, insert on public.brief_approvals to authenticated;

alter table public.collaboration_activity enable row level security;
revoke all on public.collaboration_activity from public, anon, authenticated;
grant select, insert on public.collaboration_activity to authenticated;

-- Column-level update privileges keep published content and submitted evidence immutable.
grant update (is_active) on public.published_client_briefs to authenticated;
grant update (revoked_at) on public.client_invitations to authenticated;
grant update (status) on public.client_clarification_responses to authenticated;
grant update (freelancer_status) on public.client_requirement_feedback to authenticated;
grant update (status, proposal_payload, proposal_version, updated_at) on public.client_change_requests to authenticated;

create policy portal_brief_read on public.published_client_briefs for select to authenticated
using (public.is_project_owner(project_id) or (is_active and public.is_active_project_client(project_id)));
create policy portal_brief_publish on public.published_client_briefs for insert to authenticated
with check (owner_id = auth.uid() and public.is_project_owner(project_id) and is_active);
create policy portal_brief_deactivate on public.published_client_briefs for update to authenticated
using (owner_id = auth.uid() and public.is_project_owner(project_id))
with check (owner_id = auth.uid() and public.is_project_owner(project_id) and not is_active);

create policy portal_invitation_read on public.client_invitations for select to authenticated
using (owner_id = auth.uid() and public.is_project_owner(project_id));
create policy portal_invitation_create on public.client_invitations for insert to authenticated
with check (owner_id = auth.uid() and public.is_project_owner(project_id)
  and public.portal_active_brief(project_id, published_brief_id)
  and accepted_at is null and accepted_by is null and revoked_at is null
  and expires_at > now() and expires_at <= now() + interval '30 days'
  and length(trim(client_email)) between 3 and 320);
create policy portal_invitation_revoke on public.client_invitations for update to authenticated
using (owner_id = auth.uid() and public.is_project_owner(project_id))
with check (owner_id = auth.uid() and public.is_project_owner(project_id));

create policy portal_read on public.client_clarification_responses for select to authenticated
using (public.is_project_owner(project_id) or (public.is_active_project_client(project_id) and client_user_id = auth.uid()));
create policy portal_submit on public.client_clarification_responses for insert to authenticated
with check (public.is_active_project_client(project_id) and client_user_id = auth.uid()
  and public.portal_active_brief(project_id, published_brief_id));

create policy portal_read on public.client_requirement_feedback for select to authenticated
using (public.is_project_owner(project_id) or (public.is_active_project_client(project_id) and client_user_id = auth.uid()));
create policy portal_submit on public.client_requirement_feedback for insert to authenticated
with check (public.is_active_project_client(project_id) and client_user_id = auth.uid()
  and public.portal_active_brief(project_id, published_brief_id));

create policy portal_read on public.client_change_requests for select to authenticated
using (public.is_project_owner(project_id) or (public.is_active_project_client(project_id) and client_user_id = auth.uid()));
create policy portal_submit on public.client_change_requests for insert to authenticated
with check (public.is_active_project_client(project_id) and client_user_id = auth.uid()
  and public.portal_active_brief(project_id, published_brief_id));

create policy portal_read on public.brief_approvals for select to authenticated
using (public.is_project_owner(project_id) or (public.is_active_project_client(project_id) and client_user_id = auth.uid()));
create policy portal_submit on public.brief_approvals for insert to authenticated
with check (public.is_active_project_client(project_id) and client_user_id = auth.uid()
  and public.portal_active_brief(project_id, published_brief_id));

create policy portal_owner_review on public.client_clarification_responses for update to authenticated
using (public.is_project_owner(project_id)) with check (public.is_project_owner(project_id));

create policy portal_owner_review on public.client_requirement_feedback for update to authenticated
using (public.is_project_owner(project_id)) with check (public.is_project_owner(project_id));

create policy portal_change_update on public.client_change_requests for update to authenticated
using (public.is_project_owner(project_id) or (public.is_active_project_client(project_id) and client_user_id = auth.uid()))
with check (public.is_project_owner(project_id) or (public.is_active_project_client(project_id) and client_user_id = auth.uid()));

create policy portal_activity_read on public.collaboration_activity for select to authenticated
using (public.is_project_owner(project_id) or (public.is_active_project_client(project_id) and visible_to_client
  and (actor_role = 'owner' or actor_user_id = auth.uid())));
create policy portal_owner_activity on public.collaboration_activity for insert to authenticated
with check (public.is_project_owner(project_id) and actor_user_id = auth.uid() and actor_role = 'owner');

revoke all on function public.is_project_owner(uuid) from public, anon, authenticated;

grant execute on function public.is_project_owner(uuid) to authenticated;

revoke all on function public.is_active_project_client(uuid) from public, anon, authenticated;

grant execute on function public.is_active_project_client(uuid) to authenticated;

revoke all on function public.portal_active_brief(uuid, uuid) from public, anon, authenticated;

grant execute on function public.portal_active_brief(uuid, uuid) to authenticated;

revoke all on function public.accept_client_invitation(text) from public, anon, authenticated;

grant execute on function public.accept_client_invitation(text) to authenticated;

revoke all on function public.portal_prepare_publication() from public, anon, authenticated;

revoke all on function public.portal_revoke_invitation() from public, anon, authenticated;

revoke all on function public.portal_validate_submission() from public, anon, authenticated;

revoke all on function public.portal_guard_change_update() from public, anon, authenticated;

revoke all on function public.portal_log_submission() from public, anon, authenticated;


notify pgrst, 'reload schema';
commit;
