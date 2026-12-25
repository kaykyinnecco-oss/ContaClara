-- One permissive policy for all CRUD, still subject to the restrictive exclusive_access.
alter policy owner_history on public.summaries
 using (user_id=(select auth.uid()) and ((select cc_private.is_owner()) or exists(select 1 from public.subscriptions)))
 with check (user_id=(select auth.uid()) and ((select cc_private.is_owner()) or exists(select 1 from public.subscriptions)));
drop policy paid_read on public.summaries;
drop policy paid_write on public.summaries;
drop policy paid_update on public.summaries;
drop policy own_delete on public.summaries;
alter policy owner_history on public.summaries rename to authorized_history;
