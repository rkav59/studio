create table public.she_notices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_organization() references public.organizations(id),
  author_id uuid not null default auth.uid() references public.profiles(id),
  category text not null check (category in ('incident','toolbox_talk','lototo','safety','environment','other')),
  priority text not null default 'routine' check (priority in ('routine','important','urgent')),
  title text not null check (length(btrim(title)) between 1 and 160),
  message text not null check (length(btrim(message)) between 1 and 8000),
  published_at timestamptz not null default now(),
  archived boolean not null default false
);

create index she_notices_feed on public.she_notices(organization_id, published_at desc, id) where not archived;

alter table public.she_notices enable row level security;
revoke all on public.she_notices from public, anon, authenticated;
grant select on public.she_notices to authenticated;
grant insert (category, priority, title, message) on public.she_notices to authenticated;
grant update (archived) on public.she_notices to authenticated;

create policy she_notices_read on public.she_notices for select to authenticated
  using (organization_id = (select public.current_organization()) and (
    not archived or author_id = (select auth.uid()) or (select role from public.profiles where id = (select auth.uid())) in ('admin','she_officer')
  ));
create policy she_notices_publish on public.she_notices for insert to authenticated
  with check (organization_id = (select public.current_organization())
    and author_id = (select auth.uid()) and not archived and (select role from public.profiles where id = (select auth.uid())) in ('admin','she_officer','she_rep'));
create policy she_notices_archive on public.she_notices for update to authenticated
  using (organization_id = (select public.current_organization()) and not archived
    and ((author_id = (select auth.uid()) and (select role from public.profiles where id = (select auth.uid())) = 'she_rep')
      or (select role from public.profiles where id = (select auth.uid())) in ('admin','she_officer')))
  with check (organization_id = (select public.current_organization()) and archived);
