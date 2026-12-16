-- BUG 06/07 hardening: prevent duplicate clarification responses and repeated acceptance.
-- Safe to run once in the Supabase SQL editor.
-- Before running, check for existing duplicates:
--   select published_brief_id, question_id, count(*)
--   from public.client_clarification_responses
--   group by published_brief_id, question_id having count(*) > 1;
-- If rows are returned, resolve them manually before creating the unique index.

create unique index if not exists portal_one_clarification_response
  on public.client_clarification_responses (published_brief_id, question_id);

create or replace function public.portal_guard_clarification_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'accepted' and new.status is distinct from old.status then
    raise exception 'An accepted clarification response is final';
  end if;
  return new;
end;
$$;

drop trigger if exists portal_guard_clarification_review on public.client_clarification_responses;
create trigger portal_guard_clarification_review
before update of status on public.client_clarification_responses
for each row execute function public.portal_guard_clarification_review();

revoke all on function public.portal_guard_clarification_review() from public, anon, authenticated;

notify pgrst, 'reload schema';
