-- Only keyed digests and counters. No addresses, OTPs or session tokens.
create table cc_private.auth_limits (
 bucket text primary key, attempts int not null, until_at timestamptz not null
);
create index auth_limits_expiry on cc_private.auth_limits(until_at);
create table cc_private.auth_config(singleton boolean primary key default true check(singleton), digest bytea not null);
revoke all on cc_private.auth_config,cc_private.auth_limits from public,anon,authenticated;
create function cc_private.take_attempt(bucket_id text,seconds int,maximum int)
returns int language plpgsql security definer set search_path='' as $$
declare row_limit cc_private.auth_limits;
begin
 insert into cc_private.auth_limits as a values(bucket_id,1,now()+make_interval(secs=>seconds))
 on conflict(bucket) do update set
 attempts=case when a.until_at<=now() then 1 else a.attempts+1 end,
 until_at=case when a.until_at<=now() then excluded.until_at else a.until_at end
 returning * into row_limit;
 if row_limit.attempts>maximum then return greatest(1,ceil(extract(epoch from row_limit.until_at-now()))::int); end if;
 return 0;
end $$;
revoke all on function cc_private.take_attempt(text,int,int) from public,anon,authenticated;
create function cc_private.auth_guard(kind text,recipient text,source text)
returns int language plpgsql security definer set search_path='' as $$
declare secret text:=current_setting('request.headers',true)::jsonb->>'x-cc-auth'; delay int;
begin
 if secret is null or not exists(select from cc_private.auth_config where digest=sha256(convert_to(secret,'UTF8'))) then raise insufficient_privilege; end if;
 if kind not in ('send','verify','login') or recipient !~ '^[a-f0-9]{64}$' or source !~ '^[a-f0-9]{64}$' then raise exception 'invalid'; end if;
 delete from cc_private.auth_limits where until_at<=now();
 delay:=cc_private.take_attempt(kind||':ip:'||source,60,case when kind='send' then 10 else 30 end);
 if delay>0 then return delay; end if;
 if kind='send' then
 delay:=cc_private.take_attempt('cooldown:'||recipient,60,1);
 if delay>0 then return delay; end if;
 return cc_private.take_attempt('mail:'||recipient,3600,6);
 end if;
 return cc_private.take_attempt(kind||':user:'||recipient,600,case when kind='verify' then 6 else 15 end);
end $$;
create function public.auth_guard(kind text,recipient text,source text) returns int language sql security invoker set search_path='' as $$
 select cc_private.auth_guard(kind,recipient,source)
$$;
revoke all on function cc_private.auth_guard(text,text,text),public.auth_guard(text,text,text) from public,authenticated;
grant execute on function cc_private.auth_guard(text,text,text),public.auth_guard(text,text,text) to anon;
