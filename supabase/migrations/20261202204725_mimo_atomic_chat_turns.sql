create function public.begin_mimo_chat_turn(member uuid,tenant uuid,target uuid,parent uuid,prompt text,files uuid[],regenerate uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.mimo_chats; u jsonb; a uuid:=gen_random_uuid(); uid uuid; idx integer;
begin
 select * into c from public.mimo_chats where id=target and owner_id=member and organization_id=tenant for update;
 if not found or not exists(select 1 from public.profiles where id=member and organization_id=tenant and active and role in('admin','she_officer','she_rep','authorizer')) then raise exception 'Chat unavailable' using errcode='42501';end if;
 if c.generating is not null and c.run_until>now() then raise exception 'Response already running' using errcode='40001';end if;
 if c.generating is not null then
  select ordinality::integer-1 into idx from jsonb_array_elements(c.messages) with ordinality m where m.value->>'id'=c.generating::text;
  if idx is not null then c.messages:=jsonb_set(c.messages,array[idx::text,'status'],'"failed"'::jsonb);end if;
 end if;
 if regenerate is not null then
  select value into u from jsonb_array_elements(c.messages) where value->>'id'=regenerate::text and value->>'role'='user';
  if u is null then raise exception 'Message unavailable';end if;uid:=regenerate;
 else
  if length(btrim(prompt)) not between 1 and 12000 or coalesce(array_length(files,1),0)>5 then raise exception 'Invalid message';end if;
  if parent is not null and not exists(select 1 from jsonb_array_elements(c.messages) m where m->>'id'=parent::text and m->>'role'='assistant') then raise exception 'Parent unavailable';end if;
  if exists(select 1 from unnest(files) f where not exists(select 1 from public.mimo_chat_files d where d.id=f and d.chat_id=target and d.owner_id=member and d.organization_id=tenant and d.status='ready')) then raise exception 'Attachment unavailable';end if;
  uid:=gen_random_uuid();u:=jsonb_build_object('id',uid,'parentId',parent,'role','user','text',btrim(prompt),'attachments',coalesce(to_jsonb(files),'[]'::jsonb),'status','complete','createdAt',now());
  c.messages:=c.messages||jsonb_build_array(u);
 end if;
 c.messages:=c.messages||jsonb_build_array(jsonb_build_object('id',a,'parentId',uid,'role','assistant','text','','sources','[]'::jsonb,'status','processing','createdAt',now()));
 update public.mimo_chats set messages=c.messages,active_leaf=a,generating=a,run_until=now()+interval '4 minutes',updated_at=now(),
 title=case when title='New chat' then left(u->>'text',72) else title end where id=target;
 return jsonb_build_object('assistantId',a,'userId',uid);
end $$;
revoke all on function public.begin_mimo_chat_turn(uuid,uuid,uuid,uuid,text,uuid[],uuid) from public,anon,authenticated;
grant execute on function public.begin_mimo_chat_turn(uuid,uuid,uuid,uuid,text,uuid[],uuid) to service_role;
