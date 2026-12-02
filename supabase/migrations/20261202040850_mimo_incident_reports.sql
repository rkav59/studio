create table public.mimo_incident_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  created_by uuid not null references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 180),
  incident_details text not null check (length(btrim(incident_details)) between 20 and 5000),
  site_location text not null check (length(btrim(site_location)) between 2 and 100),
  country text not null check (length(country) <= 200),
  analysis text not null check (length(btrim(analysis)) between 1 and 50000),
  created_at timestamptz not null default now()
);
comment on table public.mimo_incident_reports is 'Immutable AI-generated draft incident reports submitted to Investigations. Not approved findings or action assignments.';
create index mimo_incident_reports_register on public.mimo_incident_reports(organization_id, created_at desc, id);
create index mimo_incident_reports_creator on public.mimo_incident_reports(created_by);
alter table public.mimo_incident_reports enable row level security;
revoke all on public.mimo_incident_reports from public, anon, authenticated;
grant select on public.mimo_incident_reports to authenticated;
grant all on public.mimo_incident_reports to service_role;
create policy mimo_incident_reports_read on public.mimo_incident_reports for select to authenticated using (
  organization_id = (select public.current_organization())
  and exists (
    select 1 from public.profiles p where p.id = (select auth.uid())
      and p.active and p.organization_id = mimo_incident_reports.organization_id
      and p.role in ('admin','she_officer','she_rep','authorizer')
      and (p.id = mimo_incident_reports.created_by or p.role in ('admin','she_officer'))
  )
);
