create table public.mimo_chats(
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id),
 owner_id uuid not null references auth.users(id),title text not null default 'New chat' check(length(title) between 1 and 160),
 pinned boolean not null default false,archived boolean not null default false,temporary boolean not null default false,
 messages jsonb not null default '[]'::jsonb check(jsonb_typeof(messages)='array' and octet_length(messages::text)<=4000000),
 active_leaf uuid,generating uuid,run_until timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.mimo_chats enable row level security;
revoke all on public.mimo_chats from public,anon,authenticated;
grant select on public.mimo_chats to authenticated;
grant all on public.mimo_chats to service_role;
create policy mimo_chats_private_read on public.mimo_chats for select to authenticated using(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization())
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active));
create index mimo_chats_owner_history on public.mimo_chats(owner_id,organization_id,updated_at desc);
create table public.mimo_chat_files(
 id uuid primary key default gen_random_uuid(),chat_id uuid not null references public.mimo_chats(id) on delete cascade,
 organization_id uuid not null,owner_id uuid not null,filename text not null check(length(filename) between 1 and 255),
 kind text not null check(kind in('upload','library')),extension text,source_bytes integer check(source_bytes between 1 and 10485760),
 source_path text,library_id uuid,status text not null default 'pending' check(status in('pending','processing','ready','failed')),
 markdown text check(octet_length(markdown)<=2000000),warning text,created_at timestamptz not null default now()
);
alter table public.mimo_chat_files enable row level security;
revoke all on public.mimo_chat_files from public,anon,authenticated;
grant select on public.mimo_chat_files to authenticated;
grant all on public.mimo_chat_files to service_role;
create policy mimo_chat_files_private_read on public.mimo_chat_files for select to authenticated using(
 owner_id=(select auth.uid()) and organization_id=(select public.current_organization())
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active)
 and exists(select 1 from public.mimo_chats c where c.id=chat_id));
create index mimo_chat_files_chat on public.mimo_chat_files(chat_id);
