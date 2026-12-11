create table public.mimo_workflow_drafts (
  id uuid primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid not null,
  kind text not null check (kind in ('risk', 'audit', 'contractor', 'drill')),
  title text not null check (char_length(title) between 1 and 180),
  target_id text check (char_length(target_id) between 1 and 160),
  form_data jsonb not null default '{}'::jsonb check (jsonb_typeof(form_data) = 'object' and octet_length(form_data::text) <= 20000),
  output jsonb not null check (jsonb_typeof(output) = 'object' and octet_length(output::text) <= 70000),
  created_at timestamptz not null default now()
);

create index mimo_workflow_drafts_owner_created_idx
  on public.mimo_workflow_drafts (owner_id, organization_id, created_at desc);

alter table public.mimo_workflow_drafts enable row level security;
revoke all on public.mimo_workflow_drafts from public, anon, authenticated;
grant select, insert on public.mimo_workflow_drafts to authenticated;

create policy "Owners read Mimo workflow drafts in their active workspace"
  on public.mimo_workflow_drafts for select to authenticated
  using (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles profile
    where profile.id = (select auth.uid())
      and profile.active
      and profile.organization_id = mimo_workflow_drafts.organization_id
      and profile.role in ('admin', 'she_officer', 'authorizer', 'she_rep')
      and (mimo_workflow_drafts.kind <> 'contractor' or profile.role in ('admin', 'she_officer'))
  ));

create policy "Owners save Mimo workflow drafts in their active workspace"
  on public.mimo_workflow_drafts for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles profile
    where profile.id = (select auth.uid())
      and profile.active
      and profile.organization_id = mimo_workflow_drafts.organization_id
      and profile.role in ('admin', 'she_officer', 'authorizer', 'she_rep')
      and (mimo_workflow_drafts.kind <> 'contractor' or profile.role in ('admin', 'she_officer'))
  ));
