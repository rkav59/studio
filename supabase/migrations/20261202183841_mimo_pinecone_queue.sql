create table public.mimo_document_index_queue (
 organization_id uuid not null, document_id uuid not null, revision uuid not null default gen_random_uuid(),
 operation text not null check(operation in ('upsert','delete')), chunk_offset integer not null default 0,
 pending boolean not null default true, lease_until timestamptz not null default now(),
 updated_at timestamptz not null default now(), primary key(organization_id,document_id)
);
alter table public.mimo_document_index_queue enable row level security;
revoke all on public.mimo_document_index_queue from public,anon,authenticated;
grant select,insert,update,delete on public.mimo_document_index_queue to service_role;
create index mimo_document_index_pending on public.mimo_document_index_queue(lease_until,updated_at) where pending;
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
 on conflict(organization_id,document_id) do update set operation=excluded.operation,revision=gen_random_uuid(),chunk_offset=0,pending=true,lease_until=now(),updated_at=now();
 if TG_OP='DELETE' then return OLD; else return NEW; end if;
end $$;
revoke all on function ai_private.queue_mimo_document_index() from public,anon,authenticated;
