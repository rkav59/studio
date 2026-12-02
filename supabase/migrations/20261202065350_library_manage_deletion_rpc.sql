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
