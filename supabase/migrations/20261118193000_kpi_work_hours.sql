-- Monthly work-hour totals support audited, data-backed rate calculations.
-- Values are owned by the authenticated user and remain within the existing per-user record boundary.
insert into public.record_collections(name)
values ('kpiWorkHours')
on conflict (name) do nothing;

create or replace function public.can_write_collection(collection_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select active and (
      role in ('admin', 'she_officer')
      or collection_name in ('kpiSuggestions', 'kpiThresholds', 'kpiVisibilitySettings', 'kpiWorkHours')
      or (role = 'she_rep' and collection_name in ('incidents', 'sheMeetings', 'trainingRecords', 'sheqAudits', 'inductionRecords'))
      or (role = 'authorizer' and collection_name = 'permitsToWork')
    )
    from public.profiles
    where id = auth.uid()
  ), false)
$$;
