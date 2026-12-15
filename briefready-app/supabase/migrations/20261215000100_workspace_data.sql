-- Adds one backward-compatible JSONB column for source library and decision log data.
-- Existing rows receive an empty object, so old projects keep working unchanged.
-- Run this migration manually in the Supabase SQL editor before using multi-source
-- persistence and the Decision Log on saved projects.

begin;

alter table public.projects
  add column if not exists workspace_data jsonb not null default '{}'::jsonb;

-- Row level security is inherited from the projects table policies
-- (projects_select_own / projects_insert_own / projects_update_own / projects_delete_own).
-- Existing table-level grants cover the new column.

-- Ask PostgREST to reload its schema cache at commit so saves work immediately.
notify pgrst, 'reload schema';

commit;
