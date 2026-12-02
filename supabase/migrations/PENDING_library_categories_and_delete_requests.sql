alter table public.converted_documents
 add column category text not null default 'Other' check(category in ('Investigation report','Incident report','Audit report','Meeting minutes','Certificates','Training records','Risk assessment','Policies and procedures','Inspection report','Permits and approvals','Safety data sheets','Environmental records','Other')),
 add column deleted_at timestamptz,
 add column deleted_by uuid references public.profiles(id);
create index converted_documents_library on public.converted_documents(organization_id,category,created_at desc,id) where deleted_at is null;
create index converted_documents_deleted_by on public.converted_documents(deleted_by);
drop policy converted_documents_read on public.converted_documents;
drop policy converted_documents_create on public.converted_documents;
drop policy converted_documents_update on public.converted_documents;
drop policy converted_documents_delete on public.converted_documents;
revoke delete,update on public.converted_documents from authenticated;
revoke update(status,markdown,warning,error,ocr_used,ocr_pages) on public.converted_documents from authenticated;
grant insert(category) on public.converted_documents to authenticated;
grant update(status,error) on public.converted_documents to authenticated;
grant all on public.converted_documents to service_role;
create policy converted_documents_read on public.converted_documents for select to authenticated using(
 deleted_at is null and organization_id=(select public.current_organization()) and (select auth.jwt()->>'client_id') is null
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=converted_documents.organization_id));
create policy converted_documents_create on public.converted_documents for insert to authenticated with check(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization()) and (select auth.jwt()->>'client_id') is null
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=converted_documents.organization_id));
create policy converted_documents_upload_failed on public.converted_documents for update to authenticated
 using(owner_id=(select auth.uid()) and organization_id=(select public.current_organization()) and deleted_at is null and status='pending' and (select auth.jwt()->>'client_id') is null)
 with check(owner_id=(select auth.uid()) and organization_id=(select public.current_organization()) and deleted_at is null and status='failed' and (select auth.jwt()->>'client_id') is null);
drop policy ai_document_source_read on storage.objects;
drop policy ai_document_source_create on storage.objects;
drop policy ai_document_source_delete on storage.objects;
create policy ai_document_source_read on storage.objects for select to authenticated using(
 bucket_id='ai-source-documents' and exists(select 1 from public.converted_documents d where d.source_path=name));
create policy ai_document_source_create on storage.objects for insert to authenticated with check(
 bucket_id='ai-source-documents' and exists(select 1 from public.converted_documents d where d.source_path=name and d.owner_id=(select auth.uid()) and d.status='pending'));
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
create function public.request_library_deletion(target uuid,request_reason text) returns uuid
language plpgsql security definer set search_path='' as $$
declare me public.profiles; item public.converted_documents; request_id uuid;
begin
 select * into me from public.profiles where id=auth.uid() and active;
 if me.id is null or auth.jwt()->>'client_id' is not null then raise exception 'An active workspace account is required.' using errcode='42501'; end if;
 if length(btrim(request_reason)) not between 5 and 2000 then raise exception 'Provide a reason between 5 and 2000 characters.'; end if;
 select * into item from public.converted_documents where id=target and organization_id=me.organization_id and deleted_at is null for share;
 if not found then raise exception 'Document unavailable.' using errcode='42501'; end if;
 insert into public.library_deletion_requests(organization_id,document_id,document_title,requested_by,requester_name,reason)
 values(me.organization_id,item.id,item.filename,me.id,left(coalesce(nullif(btrim(me.display_name),''),'Workspace member'),200),btrim(request_reason))
 on conflict(document_id,requested_by) where status='pending' do nothing returning id into request_id;
 if request_id is null then select id into request_id from public.library_deletion_requests where document_id=target and requested_by=me.id and status='pending'; end if;
 return request_id;
end $$;
revoke all on function public.request_library_deletion(uuid,text) from public,anon,authenticated;
grant execute on function public.request_library_deletion(uuid,text) to authenticated;
create function public.manage_library_document(target uuid,decision text,review_request uuid default null,decision_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare me public.profiles; item public.converted_documents; request public.library_deletion_requests;
begin
 select * into me from public.profiles where id=auth.uid() and active;
 if me.id is null or me.role not in ('admin','she_officer') or auth.jwt()->>'client_id' is not null then raise exception 'Only admins and SHE officers may delete Library items or review requests.' using errcode='42501'; end if;
 if length(coalesce(decision_note,''))>2000 then raise exception 'The review note is too long.'; end if;
 select * into item from public.converted_documents where id=target and organization_id=me.organization_id for update;
 if not found then raise exception 'Document unavailable.' using errcode='42501'; end if;
 if decision='reject' and length(btrim(coalesce(decision_note,'')))<5 then raise exception 'Give a reason for rejecting the request.'; end if;
 if review_request is not null then
   select * into request from public.library_deletion_requests where id=review_request and document_id=target and organization_id=me.organization_id for update;
   if not found or request.status<>'pending' then raise exception 'This request has already been reviewed. Refresh the queue.' using errcode='40001'; end if;
 end if;
 if decision='delete' then
   update public.converted_documents set deleted_at=coalesce(deleted_at,clock_timestamp()),deleted_by=coalesce(deleted_by,me.id),markdown=null,status='failed',warning=null,error=null where id=target;
   update public.library_deletion_requests set status='approved',reviewed_at=clock_timestamp(),reviewed_by=me.id,review_note=coalesce(decision_note,'') where document_id=target and status='pending';
 elsif decision='reject' and review_request is not null then
   update public.library_deletion_requests set status='rejected',reviewed_at=clock_timestamp(),reviewed_by=me.id,review_note=coalesce(decision_note,'') where id=review_request;
 else raise exception 'Choose a valid Library action.';
 end if;
end $$;
revoke all on function public.manage_library_document(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.manage_library_document(uuid,text,uuid,text) to authenticated;
