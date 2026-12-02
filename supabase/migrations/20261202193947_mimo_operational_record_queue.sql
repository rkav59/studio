create table public.mimo_record_index_queue (
 source_key text primary key, organization_id uuid not null, source_type text not null,
 collection text not null default '', record_id text not null, revision uuid not null default gen_random_uuid(),
 chunk_offset integer not null default 0, pending boolean not null default true,
 lease_until timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.mimo_record_index_queue enable row level security;
revoke all on public.mimo_record_index_queue from public,anon,authenticated;
grant select,insert,update,delete on public.mimo_record_index_queue to service_role;
create index mimo_record_index_pending on public.mimo_record_index_queue(organization_id,lease_until,updated_at) where pending;
create function ai_private.enqueue_mimo_record(org uuid, source text, category text, item text) returns void
language sql security definer set search_path='' as $$
 insert into public.mimo_record_index_queue(source_key,organization_id,source_type,collection,record_id)
 select md5(jsonb_build_array(org,source,category,item)::text),org,source,category,item where org is not null and item is not null
 on conflict(source_key) do update set revision=gen_random_uuid(),chunk_offset=0,pending=true,
 lease_until=greatest(mimo_record_index_queue.lease_until,now()),updated_at=now();
$$;
revoke all on function ai_private.enqueue_mimo_record(uuid,text,text,text) from public,anon,authenticated;
