-- One statement so the schema change and the price update always commit together.
do $migration$
begin
  alter table public.plans add column annual_cents integer;

  update public.plans
     set monthly_cents = 1490, annual_cents = 11880
   where id = 'solar' and monthly_cents = 990;
  if not found then
    raise exception 'Unexpected solar catalog version';
  end if;

  alter table public.plans add constraint plans_annual_cycle check (
    (annual_cents is null and id <> 'solar') or
    (annual_cents is not null and annual_cents > 0 and
     annual_cents % 12 = 0 and annual_cents < monthly_cents::bigint * 12)
  );
end
$migration$;
