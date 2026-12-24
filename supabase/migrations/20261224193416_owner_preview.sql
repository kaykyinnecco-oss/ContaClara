create schema if not exists cc_private;
revoke all on schema cc_private from public, anon, authenticated;

-- Only the project operator can provision or revoke this single binding.
create table cc_private.preview (
 singleton boolean primary key default true check(singleton),
 user_id uuid unique,
 email_digest bytea not null,
 server_digest bytea not null,
 enabled boolean not null default false
);
revoke all on cc_private.preview from public,anon,authenticated;
alter table cc_private.preview enable row level security;

create function cc_private.bind_owner() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
 if new.email_confirmed_at is not null and new.email is not null then
   update cc_private.preview set user_id=new.id
   where enabled and user_id is null and email_digest=pg_catalog.sha256(convert_to(lower(new.email),'UTF8'));
 end if;
 return new;
end $$;
revoke all on function cc_private.bind_owner() from public,anon,authenticated;
create trigger bind_confirmed_owner after insert or update of email_confirmed_at,email on auth.users
 for each row execute function cc_private.bind_owner();

create function cc_private.preview_access() returns boolean stable language sql
security definer set search_path = '' as $$
 select exists (
   select 1 from cc_private.preview p join auth.users u on u.id=p.user_id
   where p.enabled and p.user_id=auth.uid() and u.email_confirmed_at is not null
    and u.deleted_at is null and p.email_digest=pg_catalog.sha256(convert_to(lower(u.email),'UTF8'))
    and p.server_digest=pg_catalog.sha256(convert_to(nullif(current_setting('request.headers',true),'')::jsonb->>'x-cc-preview','UTF8'))
 )
$$;
revoke all on function cc_private.preview_access() from public,anon;
grant usage on schema cc_private to authenticated;
grant execute on function cc_private.preview_access() to authenticated;
create function public.check_preview_access() returns boolean language sql stable security invoker
 set search_path='' as $$select cc_private.preview_access()$$;
revoke all on function public.check_preview_access() from public,anon;
grant execute on function public.check_preview_access() to authenticated;

create policy preview_history on public.summaries for all to authenticated
 using(user_id=(select auth.uid()) and (select cc_private.preview_access()))
 with check(user_id=(select auth.uid()) and (select cc_private.preview_access()));
alter policy own_delete on public.summaries using(user_id=(select auth.uid()) and exists(select 1 from public.subscriptions));
