-- Provisioning is a separate private operation. Empty configuration denies access.
create table cc_private.owner_access (
 singleton boolean primary key default true check(singleton),
 account_id uuid not null unique references auth.users(id) on delete cascade,
 email_digest bytea not null, enabled boolean not null default false
);
alter table cc_private.owner_access enable row level security;
revoke all on cc_private.owner_access from public,anon,authenticated;
create function cc_private.is_owner() returns boolean stable language sql security definer
 set search_path='' as $$
 select exists (
   select from cc_private.owner_access a
   join auth.users u on u.id=a.account_id
   join auth.sessions s on s.user_id=u.id and s.id::text=auth.jwt()->>'session_id'
   where a.enabled and u.id=auth.uid() and u.email_confirmed_at is not null
   and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
   and (s.not_after is null or s.not_after>now())
   and a.email_digest=pg_catalog.sha256(convert_to(lower(u.email),'UTF8'))
 )
$$;
revoke all on function cc_private.is_owner() from public,anon;
grant execute on function cc_private.is_owner() to authenticated;
create function public.check_owner_access() returns boolean stable language sql security invoker
 set search_path='' as $$select cc_private.is_owner()$$;
revoke all on function public.check_owner_access() from public,anon;
grant execute on function public.check_owner_access() to authenticated;
-- Retire legacy preview entitlement without touching accounts or billing records.
update cc_private.preview set enabled=false where singleton;
drop trigger if exists bind_confirmed_owner on auth.users;
drop policy if exists preview_history on public.summaries;
create policy owner_history on public.summaries for all to authenticated
 using(user_id=(select auth.uid()) and (select cc_private.is_owner()))
 with check(user_id=(select auth.uid()) and (select cc_private.is_owner()));
alter policy catalog_for_customer on public.energy_catalog using(
 exists(select from public.subscriptions) or (select cc_private.is_owner()));
alter policy flags_for_customer on public.energy_flags using(
 exists(select from public.subscriptions) or (select cc_private.is_owner()));
-- Even an active subscription cannot override the closed-access period.
do $$ declare t text; begin
 foreach t in array array['profiles','summaries','subscriptions','tariff_rules','energy_catalog','energy_flags'] loop
  execute format('create policy exclusive_access on public.%I as restrictive for all to authenticated
   using ((select cc_private.is_owner())) with check ((select cc_private.is_owner()))',t);
 end loop;
end $$;
revoke execute on function public.check_preview_access() from authenticated;
revoke execute on function cc_private.preview_access() from authenticated;
