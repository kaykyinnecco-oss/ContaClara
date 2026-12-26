create function cc_private.billing_batch() returns jsonb language plpgsql security definer set search_path='' as $$
declare batch jsonb;
begin
 perform cc_private.billing('health','{}');
 with pending as (
 select ref from cc_private.mp_orders m where state <> 'failed'
 and (state <> 'cancelled' or exists(select from cc_private.mp_receipts r where r.ref=m.ref and r.expires>now()))
 and (refreshed is null or refreshed<now()-interval '6 hours')
 order by refreshed nulls first,created limit 8 for update skip locked
 ), claimed as (
 update cc_private.mp_orders set refreshed=now() where ref in (select ref from pending) returning ref
 ) select coalesce(jsonb_agg(ref),'[]') into batch from claimed;
 return batch;
end $$;
revoke all on function cc_private.billing_batch() from public,authenticated;
grant execute on function cc_private.billing_batch() to anon;
create or replace function public.billing_command(action text,input jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select case when action='batch' then cc_private.billing_batch() else cc_private.billing(action,input) end
$$;
