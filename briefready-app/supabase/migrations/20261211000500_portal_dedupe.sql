-- Dedupe passwordless brief approvals per invitation and brief version
alter table public.brief_approvals
  add column if not exists invitation_id uuid references public.client_invitations(id) on delete set null;

create unique index if not exists idx_brief_approvals_portal_dedupe
  on public.brief_approvals (published_brief_id, invitation_id, approval_status)
  where client_user_id is null and invitation_id is not null;
