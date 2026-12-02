create table public.library_deletion_requests(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 document_id uuid not null references public.converted_documents(id),
 document_title text not null,
 requested_by uuid not null references public.profiles(id),
 requester_name text not null check(length(requester_name)<=200),
 reason text not null check(length(btrim(reason)) between 5 and 2000),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references public.profiles(id),
 review_note text not null default '' check(length(review_note)<=2000)
);
create unique index library_one_pending_request on public.library_deletion_requests(document_id,requested_by) where status='pending';
create index library_requests_queue on public.library_deletion_requests(organization_id,status,created_at desc,id);
create index library_requests_document on public.library_deletion_requests(document_id);
create index library_requests_requester on public.library_deletion_requests(requested_by);
create index library_requests_reviewer on public.library_deletion_requests(reviewed_by);
alter table public.library_deletion_requests enable row level security;
revoke all on public.library_deletion_requests from public,anon,authenticated;
grant select on public.library_deletion_requests to authenticated;
grant all on public.library_deletion_requests to service_role;
create policy library_requests_read on public.library_deletion_requests for select to authenticated using(
 organization_id=(select public.current_organization()) and (select auth.jwt()->>'client_id') is null
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=library_deletion_requests.organization_id
 and (p.id=library_deletion_requests.requested_by or p.role in ('admin','she_officer'))));
