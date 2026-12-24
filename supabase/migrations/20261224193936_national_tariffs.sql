-- Immutable regulatory snapshots. Large historical series are shared by hash.
create table cc_private.series (
 digest text primary key check(digest ~ '^[a-f0-9]{64}$'),
 cnpj text not null check(cnpj ~ '^[0-9]{14}$'),
 dimensions jsonb not null, periods jsonb not null, n integer not null check(n>0)
);
create table cc_private.imports (
 id bigint generated always as identity primary key, imported_at timestamptz default now(),
 version text, status text not null, meta jsonb not null
);
create table cc_private.releases (
 version text primary key, reference_date date not null, meta jsonb not null, blocks jsonb not null,
 activated_at timestamptz not null default now()
);
create table public.energy_catalog (
 cnpj text primary key check(cnpj ~ '^[0-9]{14}$'),
 version text not null, agency jsonb not null, b1 jsonb not null
);
create table public.energy_flags (
 id boolean primary key check(id), version text not null, flags jsonb not null
);
alter table public.energy_catalog enable row level security;
alter table public.energy_flags enable row level security;
revoke all on public.energy_catalog, public.energy_flags from public, anon, authenticated;
grant select on public.energy_catalog, public.energy_flags to authenticated;
create policy catalog_for_customer on public.energy_catalog for select to authenticated using(
 exists(select from public.subscriptions) or (select cc_private.preview_access()));
create policy flags_for_customer on public.energy_flags for select to authenticated using(
 exists(select from public.subscriptions) or (select cc_private.preview_access()));
revoke all on cc_private.series,cc_private.imports,cc_private.releases from public, anon, authenticated;
grant usage on schema cc_private to service_role;
grant select,insert on cc_private.series,cc_private.releases,cc_private.imports to service_role;
grant select,insert,delete,update on public.energy_catalog,public.energy_flags to service_role;
create function public.ingest_aneel(payload jsonb) returns jsonb language plpgsql security invoker
 set search_path='' as $$
declare
 op text:=payload->>'op'; tag text:=payload->>'version'; m jsonb:=payload->'meta';
 total bigint; covered integer; last_count integer; last_date date; ref date;
begin
 if op='failure' then
  insert into cc_private.imports(version,status,meta) values(tag,'failed',m);
  return '{"status":"logged"}';
 elsif op='check' then
  return jsonb_build_object('known',(select coalesce(jsonb_agg(digest),'[]') from cc_private.series where digest in (select jsonb_array_elements_text(payload->'hashes'))));
 elsif op='stage' then
  insert into cc_private.series(digest,cnpj,dimensions,periods,n)
  select obj->>'digest',obj->>'cnpj',obj->'dimensions',obj->'periods',
    (select sum(jsonb_array_length(p->4)) from jsonb_array_elements(obj->'periods') p)
  from jsonb_array_elements(payload->'blocks') obj on conflict do nothing;
  return '{"status":"staged"}';
 elsif op<>'activate' or op is null then raise exception 'operation'; end if;
 perform pg_advisory_xact_lock(7498241);
 ref:=(m->>'reference')::date;
 select reference_date into last_date from cc_private.releases order by activated_at desc limit 1;
 if ref<last_date then raise exception 'older source'; end if;
 if exists(select from cc_private.releases where version=tag) then
  insert into cc_private.imports(version,status,meta) values(tag,'unchanged',m);
  return jsonb_build_object('status','unchanged','version',tag);
 end if;
 select sum(s.n) into total from jsonb_each_text(payload->'manifest') k
 join cc_private.series s on s.digest=k.value and s.cnpj=k.key;
 if total is distinct from (m->>'rows')::integer or total<300000
 or (select count(*) from jsonb_object_keys(payload->'catalog'))<100 then raise exception 'incomplete dataset';end if;
 select count(*) into last_count from public.energy_catalog where (agency->>'activeB1')::boolean;
 select count(*) into covered from jsonb_each(payload->'catalog') where (value->'agency'->>'activeB1')::boolean;
 if covered<98 or covered<last_count-1 then raise exception 'coverage loss';end if;
 if exists(select from public.energy_catalog c where not (payload->'catalog' ? c.cnpj)) then raise exception 'missing distributor';end if;
 insert into cc_private.releases(version,reference_date,meta,blocks) values(tag,ref,m,payload->'manifest');
 insert into public.energy_catalog(cnpj,version,agency,b1)
 select key,tag,value->'agency',value->'b1' from jsonb_each(payload->'catalog')
 on conflict(cnpj) do update set version=excluded.version,agency=excluded.agency,b1=excluded.b1;
 insert into public.energy_flags values(true,tag,payload->'flags')
 on conflict(id) do update set version=excluded.version,flags=excluded.flags;
 insert into cc_private.imports(version,status,meta) values(tag,'active',m);
 return jsonb_build_object('status','active','version',tag,'rows',total,'coverage',covered);
end $$;
revoke all on function public.ingest_aneel(jsonb) from public,anon,authenticated;
grant execute on function public.ingest_aneel(jsonb) to service_role;

-- Technical view for the operator. Values retain the official unit and precision.
create view cc_private.normalized with (security_invoker=true) as
 select s.cnpj,p->>0 as agency,p->>1 as resolution,(p->>2)::date as valid_from,(p->>3)::date as valid_until,
 d->>0 as basis,d->>1 as subgroup,d->>2 as modality,d->>3 as class,d->>4 as subclass,d->>5 as detail,
 d->>6 as period,d->>7 as unit,d->>8 as accessing_agent,(r->>1)::numeric as tusd,(r->>2)::numeric as te,
 case when d->>7='MWh' then (r->>1)::numeric/1000 end as tusd_kwh,
 case when d->>7='MWh' then (r->>2)::numeric/1000 end as te_kwh
 from (select blocks from cc_private.releases order by activated_at desc limit 1) v
 cross join lateral jsonb_each_text(v.blocks) h join cc_private.series s on s.digest=h.value
 cross join lateral jsonb_array_elements(s.periods) p
 cross join lateral jsonb_array_elements(p->4) r
 cross join lateral (select s.dimensions->((r->>0)::int) d) dims;

