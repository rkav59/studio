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
