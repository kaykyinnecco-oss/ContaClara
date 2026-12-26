-- Private ledger. Only the digest of the dedicated server key is provisioned separately.
create table cc_private.billing_credentials (
 singleton boolean primary key default true check(singleton),
 key_hash bytea not null check(octet_length(key_hash)=32)
);
create table cc_private.mp_orders (
 ref uuid primary key default gen_random_uuid(),
 customer uuid not null references auth.users on delete cascade,
 cycle text not null check(cycle in ('solar-monthly','solar-annual')),
 cents integer not null check(cents>0),
 provider_id text unique,
 state text not null default 'creating' check(state in ('creating','pending','authorized','paused','cancelled','failed')),
 created timestamptz not null default now(),
 modified timestamptz,
 next_charge timestamptz,
 refreshed timestamptz
);
create unique index one_open_contract on cc_private.mp_orders(customer)
 where state not in ('cancelled','failed');
create index mp_by_customer on cc_private.mp_orders(customer,created desc);
create table cc_private.mp_receipts (
 payment text primary key,
 invoice text not null,
 ref uuid not null references cc_private.mp_orders on delete cascade,
 result text not null check(result in ('paid','rejected','reversed','pending')),
 modified timestamptz not null,
 due timestamptz not null,
 expires timestamptz not null
);
create index mp_receipts_by_order on cc_private.mp_receipts(ref,due desc);
alter table cc_private.billing_credentials enable row level security;
alter table cc_private.mp_orders enable row level security;
alter table cc_private.mp_receipts enable row level security;
revoke all on cc_private.billing_credentials,cc_private.mp_orders,cc_private.mp_receipts from public,anon,authenticated;

-- A legacy subscription row or an expired/revoked session never grants access.
create function cc_private.has_solar_payment() returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select from cc_private.mp_orders o join cc_private.mp_receipts r using(ref)
  join auth.sessions s on s.user_id=o.customer and s.id::text=auth.jwt()->>'session_id'
  join auth.users u on u.id=o.customer
  where o.customer=auth.uid() and r.result='paid' and r.due<=now() and r.expires>now()
    and u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now()) and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function cc_private.has_solar_payment() from public,anon;
grant execute on function cc_private.has_solar_payment() to authenticated;
do $$ declare t text; begin
 foreach t in array array['profiles','summaries','subscriptions','tariff_rules','energy_catalog','energy_flags'] loop
  execute format('alter policy exclusive_access on public.%I using
   ((select cc_private.is_owner()) or (select cc_private.has_solar_payment()))
   with check ((select cc_private.is_owner()) or (select cc_private.has_solar_payment()))',t);
 end loop;
end $$;

-- The anonymous PostgREST client carries a separate server-only header. No service role in the app.
create function cc_private.billing(action text, input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 k text:=current_setting('request.headers',true)::jsonb->>'x-cc-billing';
 uid uuid;
 o cc_private.mp_orders;
 p jsonb;
 amount integer;
 first_day timestamptz;
 last_day timestamptz;
 period interval;
 fresh boolean:=false;
begin
 if k is null or length(k)<40 or not exists(select from cc_private.billing_credentials where key_hash=sha256(convert_to(k,'UTF8'))) then
   raise insufficient_privilege;
 end if;
 if action='health' then return 'true'; end if;
 uid:=(input->>'customer')::uuid;
 if action in ('current','reserve') then
   perform pg_advisory_xact_lock(hashtextextended(uid::text,5));
   select * into o from cc_private.mp_orders where customer=uid order by created desc limit 1 for update;
   if action='reserve' then
     if exists(select from public.subscriptions where user_id=uid and status='active' and ends_at>now())
        or exists(select from cc_private.owner_access where account_id=uid and enabled) then raise exception 'already covered'; end if;
     if o.ref is null or o.state in ('cancelled','failed') then
       select case input->>'cycle' when 'solar-annual' then annual_cents when 'solar-monthly' then monthly_cents end
         into amount from public.plans where id='solar' for share;
       if amount is distinct from (input->>'cents')::integer then raise exception 'price changed'; end if;
       insert into cc_private.mp_orders(customer,cycle,cents) values(uid,input->>'cycle',amount) returning * into o;
       fresh:=true;
     end if;
   end if;
 elsif action in ('lookup','sync','failed') then
   select customer into uid from cc_private.mp_orders where ref=(input->>'ref')::uuid;
   if not found then return null; end if;
   perform pg_advisory_xact_lock(hashtextextended(uid::text,5));
   select * into strict o from cc_private.mp_orders where ref=(input->>'ref')::uuid for update;
   if action='failed' and o.state='creating' then
     update cc_private.mp_orders set state='failed' where ref=o.ref;
     return null;
   end if;
   if action='sync' then
     if o.state='failed' or nullif(input->>'provider_id','') is null or
       (o.provider_id is not null and o.provider_id<>input->>'provider_id') then raise exception 'wrong agreement'; end if;
     if o.modified is null or (input->>'modified')::timestamptz>=o.modified then
       update cc_private.mp_orders set provider_id=input->>'provider_id',
        modified=(input->>'modified')::timestamptz,
        state=case when o.state='cancelled' then 'cancelled' else input->>'state' end,
        next_charge=(input->>'next_charge')::timestamptz,refreshed=now()
        where ref=o.ref returning * into o;
     end if;
     period:=case when o.cycle='solar-annual' then interval '12 months' else interval '1 month' end;
     for p in select value from jsonb_array_elements(input->'receipts') loop
       first_day:=(p->>'due')::timestamptz;
       last_day:=((first_day at time zone 'America/Sao_Paulo')+period) at time zone 'America/Sao_Paulo';
       if first_day<o.created-interval '1 day' then raise exception 'invalid cycle'; end if;
       insert into cc_private.mp_receipts as old(payment,invoice,ref,result,modified,due,expires)
       values(p->>'payment',p->>'invoice',o.ref,p->>'result',(p->>'modified')::timestamptz,first_day,last_day)
       on conflict(payment) do update set result=excluded.result,modified=excluded.modified
       where old.ref=excluded.ref and old.invoice=excluded.invoice and
         (old.modified<excluded.modified or (old.modified=excluded.modified and excluded.result='reversed'));
     end loop;
     select r.due,r.expires into first_day,last_day from cc_private.mp_receipts r join cc_private.mp_orders m using(ref)
       where m.customer=uid and r.result='paid' and r.due<=now() and r.expires>now() order by r.expires desc limit 1;
     if last_day is null then
       update public.subscriptions set status='past_due' where user_id=uid and provider_ref like 'mp:%';
     else
       insert into public.subscriptions(user_id,plan_id,status,starts_at,ends_at,provider_ref,last_event_at)
       values(uid,'solar','active',first_day,last_day,'mp:'||uid,now())
       on conflict(user_id) do update set status='active',starts_at=excluded.starts_at,ends_at=excluded.ends_at,
         provider_ref=excluded.provider_ref,last_event_at=excluded.last_event_at;
     end if;
   end if;
 else raise exception 'unknown command'; end if;
 if o.ref is null then return null; end if;
 return to_jsonb(o)||jsonb_build_object('fresh',fresh,
  'paid_until',(select max(expires) from cc_private.mp_receipts where ref=o.ref and result='paid' and due<=now()),
  'payment',(select result from cc_private.mp_receipts where ref=o.ref order by due desc,modified desc limit 1));
end $$;
revoke all on function cc_private.billing(text,jsonb) from public,authenticated;
create function public.billing_command(action text,input jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select cc_private.billing(action,input)
$$;
revoke all on function public.billing_command(text,jsonb) from public,authenticated;
grant usage on schema cc_private to anon;
grant execute on function cc_private.billing(text,jsonb),public.billing_command(text,jsonb) to anon;
