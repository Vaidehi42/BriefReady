-- Harden security definer portal functions with explicit empty search_path
alter function public.get_client_portal_by_token(text) set search_path = '';
alter function public.submit_client_portal_action(text, text, jsonb) set search_path = '';
