create table public.converted_documents (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null default public.current_organization() references public.organizations(id),
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 filename text not null check(length(filename) between 1 and 255),
 extension text not null check(extension in ('pdf','doc','docx','ppt','pptx','xls','xlsx','csv','txt','html','htm','md','png','jpg','jpeg','tif','tiff','bmp')),
 source_bytes integer not null check(source_bytes between 1 and 10485760),
 source_path text generated always as (organization_id::text || '/' || owner_id::text || '/' || id::text || '/source.' || extension) stored,
 status text not null default 'pending' check(status in ('pending','processing','ready','failed')),
 markdown text check(octet_length(markdown) <= 2000000),
 warning text,
 error text,
 ocr_used boolean not null default false,
 ocr_pages integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(status <> 'ready' or length(btrim(markdown)) > 0)
);
create index converted_documents_owner_created on public.converted_documents(owner_id,organization_id,created_at desc,id);
create function public.touch_converted_document() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
revoke all on function public.touch_converted_document() from public,anon,authenticated;
create trigger converted_document_updated before update on public.converted_documents for each row execute function public.touch_converted_document();
alter table public.converted_documents enable row level security;
revoke all on public.converted_documents from public,anon,authenticated;
grant select,delete on public.converted_documents to authenticated;
grant insert(filename,extension,source_bytes) on public.converted_documents to authenticated;
grant update(status,markdown,warning,error,ocr_used,ocr_pages) on public.converted_documents to authenticated;
create policy converted_documents_read on public.converted_documents for select to authenticated using(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization()));
create policy converted_documents_create on public.converted_documents for insert to authenticated with check(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization()) and exists(
 select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role in ('admin','she_officer','she_rep','authorizer')));
create policy converted_documents_update on public.converted_documents for update to authenticated using(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization()))
 with check(owner_id=(select auth.uid()) and organization_id=(select public.current_organization()));
create policy converted_documents_delete on public.converted_documents for delete to authenticated using(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization()));
insert into storage.buckets(id,name,public,file_size_limit) values('ai-source-documents','ai-source-documents',false,10485760);
create policy ai_document_source_read on storage.objects for select to authenticated using(
 bucket_id='ai-source-documents' and exists(select 1 from public.converted_documents d where d.source_path=name and d.owner_id=(select auth.uid()) and d.organization_id=(select public.current_organization())));
create policy ai_document_source_create on storage.objects for insert to authenticated with check(
 bucket_id='ai-source-documents' and exists(select 1 from public.converted_documents d where d.source_path=name and d.owner_id=(select auth.uid()) and d.organization_id=(select public.current_organization()) and d.status='pending'));
create policy ai_document_source_delete on storage.objects for delete to authenticated using(
 bucket_id='ai-source-documents' and exists(select 1 from public.converted_documents d where d.source_path=name and d.owner_id=(select auth.uid()) and d.organization_id=(select public.current_organization())));

