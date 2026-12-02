insert into storage.buckets(id,name,public,file_size_limit) values('mimo-chat-files','mimo-chat-files',false,10485760) on conflict(id) do nothing;
create policy mimo_private_chat_file_read on storage.objects for select to authenticated using(
 bucket_id='mimo-chat-files' and exists(select 1 from public.mimo_chat_files f where f.source_path=name and f.kind='upload' and f.owner_id=(select auth.uid())));
create policy mimo_private_chat_file_upload on storage.objects for insert to authenticated with check(
 bucket_id='mimo-chat-files' and exists(select 1 from public.mimo_chat_files f where f.source_path=name and f.kind='upload' and f.status='pending' and f.owner_id=(select auth.uid())));
create function public.search_mimo_chats(term text default '',include_archived boolean default false,page_offset integer default 0)
returns table(id uuid,title text,pinned boolean,archived boolean,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select c.id,c.title,c.pinned,c.archived,c.updated_at from public.mimo_chats c
 where not c.temporary and c.archived=include_archived
 and (btrim(term)='' or position(lower(left(term,160)) in lower(c.title))>0
 or exists(select 1 from jsonb_array_elements(c.messages) m where position(lower(left(term,160)) in lower(m->>'text'))>0))
 order by c.pinned desc,c.updated_at desc,c.id limit 50 offset greatest(page_offset,0);
$$;
revoke all on function public.search_mimo_chats(text,boolean,integer) from public,anon;
grant execute on function public.search_mimo_chats(text,boolean,integer) to authenticated;
