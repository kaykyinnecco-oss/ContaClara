-- Only a trusted backend may call this after verifying the provider signature.
alter table public.subscriptions add column last_event_at timestamptz;
create function public.apply_verified_event(
 p_provider text, p_event text, p_ref text, p_status text,
 p_start timestamptz, p_end timestamptz, p_occurred timestamptz
) returns text language plpgsql security invoker set search_path = '' as $$
declare last_seen timestamptz;
begin
 if p_occurred is null or nullif(p_provider,'') is null or nullif(p_event,'') is null then
   raise exception 'invalid_event';
 end if;
 select last_event_at into last_seen from public.subscriptions where provider_ref=p_ref for update;
 if not found then raise exception 'unknown_subscription'; end if;
 insert into public.payment_events(provider,event_id) values(p_provider,p_event)
 on conflict do nothing;
 if not found then return 'duplicate'; end if;
 if last_seen>=p_occurred then return 'stale'; end if;
 update public.subscriptions set status=p_status, starts_at=p_start, ends_at=p_end,
 last_event_at=p_occurred where provider_ref=p_ref;
 return 'applied';
end $$;
revoke all on function public.apply_verified_event(text,text,text,text,timestamptz,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.apply_verified_event(text,text,text,text,timestamptz,timestamptz,timestamptz) to service_role;
grant select,insert,update on public.subscriptions to service_role;
grant insert,select on public.payment_events to service_role;
