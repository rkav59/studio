create table public.environmental_readings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_organization() references public.organizations(id),
  created_by uuid not null default auth.uid() references public.profiles(id),
  category text not null check (category in ('air','water','noise','soil','waste','energy','other')),
  site text not null check (length(btrim(site)) between 1 and 160),
  monitoring_point text not null check (length(btrim(monitoring_point)) between 1 and 160),
  parameter text not null check (length(btrim(parameter)) between 1 and 160),
  unit text not null check (length(btrim(unit)) between 1 and 40),
  due_on date,
  sampled_on date,
  result numeric check (abs(result) <= 1e18),
  lower_limit numeric check (abs(lower_limit) <= 1e18),
  upper_limit numeric check (abs(upper_limit) <= 1e18),
  limit_reference text not null default '' check (length(limit_reference) <= 300),
  method text not null default '' check (length(method) <= 300),
  notes text not null default '' check (length(notes) <= 4000),
  follow_up text not null default '' check (length(follow_up) <= 4000),
  status text generated always as (
    case when result is null then 'scheduled'
         when lower_limit is null and upper_limit is null then 'no_limit'
         when result < lower_limit or result > upper_limit then 'outside_limit'
         else 'within_limits' end
  ) stored,
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check (sampled_on is not null or due_on is not null),
  check ((sampled_on is null) = (result is null)),
  check (lower_limit is null or upper_limit is null or lower_limit <= upper_limit),
  check ((lower_limit is null and upper_limit is null) or length(btrim(limit_reference)) > 0)
);
create index environmental_readings_register on public.environmental_readings(organization_id, updated_at desc, id);

create function public.touch_environmental_reading() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end
$$;
revoke all on function public.touch_environmental_reading() from public, anon, authenticated;
create trigger environmental_reading_updated before update on public.environmental_readings
  for each row execute function public.touch_environmental_reading();

alter table public.environmental_readings enable row level security;
revoke all on public.environmental_readings from public, anon, authenticated;
grant select on public.environmental_readings to authenticated;
grant insert (category, site, monitoring_point, parameter, unit, due_on, sampled_on, result,
  lower_limit, upper_limit, limit_reference, method, notes, follow_up) on public.environmental_readings to authenticated;
grant update (category, site, monitoring_point, parameter, unit, due_on, sampled_on, result,
  lower_limit, upper_limit, limit_reference, method, notes, follow_up) on public.environmental_readings to authenticated;

create policy environmental_readings_read on public.environmental_readings for select to authenticated
  using (organization_id = (select public.current_organization()));
create policy environmental_readings_create on public.environmental_readings for insert to authenticated
  with check (organization_id = (select public.current_organization()) and created_by = (select auth.uid())
    and (select role from public.profiles where id = (select auth.uid())) in ('admin','she_officer','she_rep'));
create policy environmental_readings_edit on public.environmental_readings for update to authenticated
  using (organization_id = (select public.current_organization()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid())
    and (p.role in ('admin','she_officer') or (p.role = 'she_rep' and created_by = p.id))
  ))
  with check (organization_id = (select public.current_organization()));
