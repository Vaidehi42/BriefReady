-- Additive migration: Evidence-Backed Scope Creep Impact Analysis
-- Do not apply automatically to hosted database; review before running.

create table if not exists public.scope_comparisons (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  baseline_version_id uuid references public.project_versions(id) on delete set null,
  baseline_version_label text not null default 'v1',
  analyzed_request text not null,
  comparison_mode text not null check (comparison_mode in ('incremental', 'replacement')),
  comparison_result jsonb not null,
  review_decisions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_scope_comparisons_project_owner
  on public.scope_comparisons (project_id, owner_id, created_at desc);

-- Ensure baseline_version_id belongs to the same project
create or replace function public.verify_scope_comparison_baseline()
returns trigger
language plpgsql
as $$
declare
  v_project_id uuid;
begin
  if new.baseline_version_id is not null then
    select project_id into v_project_id
    from public.project_versions
    where id = new.baseline_version_id;

    if v_project_id is null or v_project_id <> new.project_id then
      raise exception 'baseline_version_id must belong to the same project_id';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_verify_scope_comparison_baseline on public.scope_comparisons;
create trigger trg_verify_scope_comparison_baseline
  before insert on public.scope_comparisons
  for each row
  execute function public.verify_scope_comparison_baseline();

-- Keep analyzed_request, baseline_version_id, comparison_mode, and comparison_result immutable
create or replace function public.enforce_scope_comparison_immutability()
returns trigger
language plpgsql
as $$
begin
  new.id := old.id;
  new.project_id := old.project_id;
  new.owner_id := old.owner_id;
  new.baseline_version_id := old.baseline_version_id;
  new.baseline_version_label := old.baseline_version_label;
  new.analyzed_request := old.analyzed_request;
  new.comparison_mode := old.comparison_mode;
  new.comparison_result := old.comparison_result;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_scope_comparison_immutability on public.scope_comparisons;
create trigger trg_enforce_scope_comparison_immutability
  before update on public.scope_comparisons
  for each row
  execute function public.enforce_scope_comparison_immutability();

alter table public.scope_comparisons enable row level security;

revoke all on public.scope_comparisons from anon;
grant select, insert, update on public.scope_comparisons to authenticated;

create policy "Users can view their own scope comparisons"
  on public.scope_comparisons
  for select
  to authenticated
  using (auth.uid() = owner_id);

create policy "Users can insert scope comparisons for their own projects"
  on public.scope_comparisons
  for insert
  to authenticated
  with check (
    auth.uid() = owner_id
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = auth.uid()
    )
  );

create policy "Users can update review decisions on their own scope comparisons"
  on public.scope_comparisons
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
