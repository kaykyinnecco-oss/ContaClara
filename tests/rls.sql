begin;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into public.subscriptions(user_id,plan_id,status,starts_at,ends_at)
select id,'solar','active',now()-interval '1 day',now()+interval '1 day' from auth.users where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
update public.subscriptions set provider_ref='test-pending' where user_id='22222222-2222-4222-8222-222222222222';
set local role service_role;
do $$ begin
 if public.apply_verified_event('test','first','test-pending','pending',now(),now()+interval '1 day',now())<>'applied' then raise exception 'event'; end if;
 if public.apply_verified_event('test','first','test-pending','pending',now(),now()+interval '1 day',now())<>'duplicate' then raise exception 'duplicate'; end if;
 if public.apply_verified_event('test','older','test-pending','pending',now(),now()+interval '1 day',now()-interval '1 hour')<>'stale' then raise exception 'stale'; end if;
end $$;
reset role;
update public.subscriptions set status='active' where user_id='22222222-2222-4222-8222-222222222222';
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
do $$ begin
 if has_function_privilege('authenticated','public.apply_verified_event(text,text,text,text,timestamptz,timestamptz,timestamptz)','execute') then raise exception 'client'; end if;
end $$;
insert into public.summaries(unit_hash,month,fields) values(repeat('a',64),'2026-12-01','{}');
do $$ begin
 if (select count(*) from public.summaries)<>1 then raise exception 'leitura'; end if;
 begin
 update public.subscriptions set ends_at=now()+interval '5 years';
 raise exception 'alteração financeira';
 exception when insufficient_privilege then null; end;
 begin
 insert into public.summaries(user_id,unit_hash,month,fields) values ('22222222-2222-4222-8222-222222222222',repeat('a',64),'2026-12-01','{}');
 raise exception 'escrita cruzada';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
do $$ begin
 if exists(select from public.summaries) then raise exception 'outra pessoa'; end if;
 delete from public.summaries;
 if found then raise exception 'exclusão cruzada'; end if;
end $$;
reset role;
update public.subscriptions set status='past_due' where user_id='11111111-1111-4111-8111-111111111111';
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
do $$ begin
 if exists(select from public.summaries) then raise exception 'inativo'; end if;
 begin
 insert into public.summaries(unit_hash,month,fields) values(repeat('b',64),'2026-12-01','{}');
 raise exception 'gravou sem assinatura';
 exception when insufficient_privilege then null; end;
end $$;
select 'ok' as rls;
rollback;
