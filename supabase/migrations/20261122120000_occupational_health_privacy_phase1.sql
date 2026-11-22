-- Occupational health privacy phase 1: fail closed for legacy clinical records.
-- Apply only after a backup and restore test. This migration does not delete data.
-- Legacy medicalTestRecords remain in app_records for authorised migration.
-- The general-purpose application API must not expose them.

create or replace function public.can_write_collection(collection_name text)
returns boolean language sql stable security definer set search_path = '' as $$
 select case when collection_name = 'medicalTestRecords' then false
 else coalesce((select active and (
   role in ('admin','she_officer')
   or collection_name in ('kpiSuggestions','kpiThresholds','kpiVisibilitySettings')
   or (role='she_rep' and collection_name in ('incidents','sheMeetings','trainingRecords','sheqAudits','inductionRecords'))
   or (role='authorizer' and collection_name='permitsToWork')
 ) from public.profiles where id=auth.uid()),false) end
$$;

drop policy if exists records_read on public.app_records;
create policy records_read on public.app_records for select to authenticated
 using (
   collection <> 'medicalTestRecords'
   and owner_id = (select auth.uid())
   and organization_id = (select public.current_organization())
 );

-- Structured employer-facing fitness outcomes, with no diagnosis, results or lab values.
create table if not exists public.occupational_fitness (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 employee_reference text not null check (length(employee_reference) between 1 and 100),
 examination_type text not null check (length(examination_type) between 1 and 120),
 examination_date date not null,
 outcome text not null check (outcome in ('fit','fit_with_restrictions','temporarily_unfit','pending','not_assessed')),
 valid_until date,
 review_date date,
 restrictions_code text check (restrictions_code is null or restrictions_code in
 ('no_heights','no_driving','no_confined_spaces','no_heavy_lifting','modified_duties','other_work_restriction')),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (valid_until is null or valid_until >= examination_date)
);

create index if not exists occupational_fitness_org_idx on public.occupational_fitness(organization_id,employee_reference);
alter table public.occupational_fitness enable row level security;
revoke all on public.occupational_fitness from anon, authenticated;
-- Fail closed: no client access until clinical attestation and disclosure workflow are implemented.
-- No SELECT/INSERT/UPDATE/DELETE policies are deliberately defined.
comment on table public.occupational_fitness is
 'Reserved employer-facing fitness outcomes; access disabled pending attestation, verified professional and privacy review.';
