create table public.profiles (
 user_id uuid primary key default auth.uid() references auth.users on delete cascade,
 history_enabled boolean not null default false
);
create table public.plans (
 id text primary key, monthly_cents integer not null check(monthly_cents > 0)
);
insert into public.plans values ('solar',990);
create table public.subscriptions (
 user_id uuid primary key references auth.users on delete cascade,
 plan_id text not null references public.plans,
 status text not null check(status in ('pending','active','past_due','cancelled')),
 starts_at timestamptz not null,
 ends_at timestamptz not null check(ends_at > starts_at),
 provider_ref text unique
);
create index by_plan on public.subscriptions(plan_id);
create table public.payment_events (
 provider text not null, event_id text not null, received_at timestamptz default now(),
 primary key(provider,event_id)
);
create table public.tariff_rules (
 version text primary key, distributor text not null, municipality text not null,
 category text not null, valid_from date not null, valid_until date not null check(valid_until>=valid_from),
 source text not null, terms jsonb not null, verified boolean not null default false
);
create table public.summaries (
 user_id uuid default auth.uid() references auth.users on delete cascade,
 unit_hash text check(unit_hash ~ '^[a-f0-9]{64}$'),
 month date check(extract(day from month)=1),
 fields jsonb not null check(jsonb_typeof(fields)='object' and octet_length(fields::text)<=4096),
 primary key(user_id,unit_hash,month)
);
alter table public.profiles enable row level security;
alter table public.summaries enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.tariff_rules enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.profiles, public.plans, public.summaries, public.subscriptions, public.tariff_rules, public.payment_events from public, anon, authenticated;
grant select on public.plans to anon, authenticated;
create policy pricing on public.plans for select to anon,authenticated using(true);
grant select on public.tariff_rules to authenticated;
create policy verified on public.tariff_rules for select to authenticated using(verified);
grant select(user_id,plan_id,status,starts_at,ends_at) on public.subscriptions to authenticated;
create policy entitlement on public.subscriptions for select to authenticated using (
 user_id=(select auth.uid()) and status='active' and starts_at<=now() and ends_at>now()
);
grant select,insert,update(history_enabled) on public.profiles to authenticated;
create policy own_profile on public.profiles for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant select,insert,update(fields),delete on public.summaries to authenticated;
create policy paid_read on public.summaries for select to authenticated using(
 user_id=(select auth.uid()) and exists(select 1 from public.subscriptions)
);
create policy paid_write on public.summaries for insert to authenticated with check(
 user_id=(select auth.uid()) and exists(select 1 from public.subscriptions)
);
create policy paid_update on public.summaries for update to authenticated using(
 user_id=(select auth.uid()) and exists(select 1 from public.subscriptions)
) with check(user_id=(select auth.uid()) and exists(select 1 from public.subscriptions));
create policy own_delete on public.summaries for delete to authenticated using(user_id=(select auth.uid()));
