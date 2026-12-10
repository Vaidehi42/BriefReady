begin;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  profession text not null default '',
  business_name text not null default '',
  bio text not null default '',
  portfolio_url text not null default '',
  preferred_language text not null default 'English',
  timezone text not null default 'UTC',
  preferences jsonb not null default '{
    "defaultAnalysisEngine": "deterministic",
    "preferredQuestionWording": "technical",
    "defaultExportFormat": "client",
    "inspectorDefaultOpen": true,
    "reducedMotion": false
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  legacy_id text,
  name text not null,
  description text not null default '',
  project_type text not null default 'Client project',
  readiness_label text not null default 'Clarification required',
  original_request text not null,
  analysis_result jsonb not null,
  original_brief jsonb,
  selected_question_ids jsonb not null default '{}'::jsonb,
  deliverables jsonb not null default '[]'::jsonb,
  clarification_log jsonb not null default '[]'::jsonb,
  analysis_version integer not null default 1 check (analysis_version > 0),
  version integer not null default 1 check (version > 0),
  primary_industry text,
  secondary_industries jsonb not null default '[]'::jsonb,
  knowledge_pack_version text,
  in_review_history boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_owner_legacy_id_unique unique (owner_id, legacy_id)
);

create index if not exists projects_owner_updated_idx
  on public.projects (owner_id, updated_at desc);
create index if not exists projects_owner_archive_idx
  on public.projects (owner_id, archived_at);

create table if not exists public.project_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  version integer not null check (version > 0),
  change_type text not null check (change_type in ('created', 'scope_change', 'analysis', 'project_update')),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  constraint project_versions_project_version_unique unique (project_id, version)
);

create index if not exists project_versions_owner_project_idx
  on public.project_versions (owner_id, project_id, version desc);

-- Memberships are schema-only for future portal work; they do not grant project access.
create table if not exists public.project_memberships (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid references auth.users (id) on delete cascade,
  invite_email text,
  role text not null check (role in ('client', 'collaborator')),
  invited_by uuid not null references auth.users (id) on delete cascade,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint project_memberships_exactly_one_member
    check ((member_id is null) <> (invite_email is null))
);

create unique index if not exists project_memberships_member_unique
  on public.project_memberships (project_id, member_id)
  where member_id is not null;
create unique index if not exists project_memberships_invite_unique
  on public.project_memberships (project_id, lower(invite_email))
  where invite_email is not null;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
drop trigger if exists briefready_create_profile on auth.users;
create trigger briefready_create_profile
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create or replace function public.prepare_project_version()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
    new.updated_at := now();
    return new;
  end if;

  if (to_jsonb(new) - 'version' - 'updated_at')
      is distinct from (to_jsonb(old) - 'version' - 'updated_at') then
    new.version := old.version + 1;
    new.updated_at := now();
  else
    new.version := old.version;
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists projects_prepare_version on public.projects;
create trigger projects_prepare_version
  before insert or update on public.projects
  for each row execute function public.prepare_project_version();

create or replace function public.capture_project_version()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_type text;
begin
  if tg_op = 'UPDATE' and new.version = old.version then
    return new;
  end if;

  if tg_op = 'INSERT' then
    event_type := 'created';
  elsif old.original_request is distinct from new.original_request then
    event_type := 'scope_change';
  elsif old.analysis_result is distinct from new.analysis_result
      or old.analysis_version is distinct from new.analysis_version then
    event_type := 'analysis';
  else
    event_type := 'project_update';
  end if;

  insert into public.project_versions (owner_id, project_id, version, change_type, snapshot)
  values (new.owner_id, new.id, new.version, event_type, to_jsonb(new));
  return new;
end;
$$;

revoke all on function public.capture_project_version() from public, anon, authenticated;
drop trigger if exists projects_capture_version on public.projects;
create trigger projects_capture_version
  after insert or update on public.projects
  for each row execute function public.capture_project_version();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_versions enable row level security;
alter table public.project_memberships enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists projects_select_own on public.projects;
create policy projects_select_own on public.projects
  for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists projects_insert_own on public.projects;
create policy projects_insert_own on public.projects
  for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists projects_update_own on public.projects;
create policy projects_update_own on public.projects
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
drop policy if exists projects_delete_own on public.projects;
create policy projects_delete_own on public.projects
  for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists project_versions_select_own on public.project_versions;
create policy project_versions_select_own on public.project_versions
  for select to authenticated using (owner_id = (select auth.uid()));

drop policy if exists project_memberships_select_own on public.project_memberships;
create policy project_memberships_select_own on public.project_memberships
  for select to authenticated using (
    owner_id = (select auth.uid()) or member_id = (select auth.uid())
  );
drop policy if exists project_memberships_insert_owner on public.project_memberships;
create policy project_memberships_insert_owner on public.project_memberships
  for insert to authenticated with check (
    owner_id = (select auth.uid())
    and invited_by = (select auth.uid())
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  );
drop policy if exists project_memberships_update_owner on public.project_memberships;
create policy project_memberships_update_owner on public.project_memberships
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  );
drop policy if exists project_memberships_delete_owner on public.project_memberships;
create policy project_memberships_delete_owner on public.project_memberships
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.profiles, public.projects, public.project_versions, public.project_memberships
  from anon, public;
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select on public.project_versions to authenticated;
grant select, insert, update, delete on public.project_memberships to authenticated;

commit;
