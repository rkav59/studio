revoke delete,update on public.converted_documents from authenticated;
revoke update(status,markdown,warning,error,ocr_used,ocr_pages) on public.converted_documents from authenticated;
grant insert(category) on public.converted_documents to authenticated;
grant update(status,error) on public.converted_documents to authenticated;
grant all on public.converted_documents to service_role;
alter policy converted_documents_read on public.converted_documents using(
 deleted_at is null and organization_id=(select public.current_organization()) and (select auth.jwt()->>'client_id') is null
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=converted_documents.organization_id));
alter policy converted_documents_create on public.converted_documents with check(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization()) and (select auth.jwt()->>'client_id') is null
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=converted_documents.organization_id));
create policy converted_documents_upload_failed on public.converted_documents for update to authenticated
 using(owner_id=(select auth.uid()) and organization_id=(select public.current_organization()) and deleted_at is null and status='pending' and (select auth.jwt()->>'client_id') is null)
 with check(owner_id=(select auth.uid()) and organization_id=(select public.current_organization()) and deleted_at is null and status='failed' and (select auth.jwt()->>'client_id') is null);
alter policy ai_document_source_read on storage.objects using(
 bucket_id='ai-source-documents' and exists(select 1 from public.converted_documents d where d.source_path=name));
alter policy ai_document_source_create on storage.objects with check(
 bucket_id='ai-source-documents' and exists(select 1 from public.converted_documents d where d.source_path=name and d.owner_id=(select auth.uid()) and d.status='pending'));
alter policy converted_documents_update on public.converted_documents using(false) with check(false);
alter policy converted_documents_delete on public.converted_documents using(false);
alter policy ai_document_source_delete on storage.objects using(false);
