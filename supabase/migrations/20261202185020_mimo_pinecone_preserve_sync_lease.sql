create or replace function ai_private.queue_mimo_document_index() returns trigger
language plpgsql security definer set search_path='' as $$
declare row_data public.converted_documents; op text;
begin
 if TG_OP='DELETE' then row_data:=OLD; op:='delete';
 else row_data:=NEW;
 op:=case when NEW.deleted_at is null and NEW.status='ready' and length(coalesce(NEW.markdown,''))>0 then 'upsert' else 'delete' end;
 end if;
 insert into public.mimo_document_index_queue(organization_id,document_id,operation)
 values(row_data.organization_id,row_data.id,op)
 on conflict(organization_id,document_id) do update set operation=excluded.operation,revision=gen_random_uuid(),chunk_offset=0,pending=true,lease_until=greatest(mimo_document_index_queue.lease_until,now()),updated_at=now();
 if TG_OP='DELETE' then return OLD; else return NEW; end if;
end $$;
revoke all on function ai_private.queue_mimo_document_index() from public,anon,authenticated;
