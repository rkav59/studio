create trigger queue_mimo_library_document after insert or update of markdown,status,deleted_at,filename,category or delete
 on public.converted_documents for each row execute function ai_private.queue_mimo_document_index();
insert into public.mimo_document_index_queue(organization_id,document_id,operation)
 select organization_id,id,'upsert' from public.converted_documents
 where deleted_at is null and status='ready' and length(coalesce(markdown,''))>0
 on conflict(organization_id,document_id) do nothing;
