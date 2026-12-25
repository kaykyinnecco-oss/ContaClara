-- Não cria identidades, pagamentos ou acessos. Requer executor autorizado a trocar de papel.
begin;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000002111","role":"authenticated"}';
set local request.headers='{"x-cc-preview":"invalid"}';
do $$ begin
 if public.check_owner_access() or exists(select from public.summaries)
   or exists(select from public.energy_catalog) or exists(select from public.energy_flags)
   or has_table_privilege(current_user,'cc_private.owner_access','update')
   or has_table_privilege(current_user,'public.subscriptions','insert')
   or has_function_privilege(current_user,'public.ingest_aneel(jsonb)','execute')
 then raise exception 'excesso de privilégios';end if;
 begin
  insert into public.summaries(unit_hash,month,fields) values(repeat('a',64),'2026-12-01','{}');
  raise exception 'escrita indevida';
 exception when insufficient_privilege then null; end;
end $$;
select 'ok' as blocked;
rollback;
