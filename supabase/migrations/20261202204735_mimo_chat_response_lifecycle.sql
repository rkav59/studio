create function public.finish_mimo_chat_turn(member uuid,tenant uuid,target uuid,answer uuid,body text,state text,refs jsonb default '[]'::jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare c public.mimo_chats;idx integer;items jsonb;
begin
 if state not in('processing','complete','stopped','failed') or length(body)>128000 or jsonb_typeof(refs)<>'array' or jsonb_array_length(refs)>8 then raise exception 'Invalid response';end if;
 select * into c from public.mimo_chats where id=target and owner_id=member and organization_id=tenant for update;
 if not found or c.generating is distinct from answer or not exists(select 1 from public.profiles where id=member and organization_id=tenant and active) then return false;end if;
 select ordinality::integer-1 into idx from jsonb_array_elements(c.messages) with ordinality m where m.value->>'id'=answer::text and m.value->>'role'='assistant';
 if idx is null then return false;end if;
 items:=jsonb_set(c.messages,array[idx::text,'text'],to_jsonb(body));
 items:=jsonb_set(items,array[idx::text,'status'],to_jsonb(state));
 items:=jsonb_set(items,array[idx::text,'sources'],refs);
 update public.mimo_chats set messages=items,updated_at=now(),
 generating=case when state='processing' then answer else null end,
 run_until=case when state='processing' then now()+interval '4 minutes' else null end where id=target;
 return true;
end $$;
revoke all on function public.finish_mimo_chat_turn(uuid,uuid,uuid,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.finish_mimo_chat_turn(uuid,uuid,uuid,uuid,text,text,jsonb) to service_role;
create function public.change_mimo_chat_message(member uuid,tenant uuid,target uuid,message uuid,command text,choice text default null)
returns void language plpgsql security invoker set search_path='' as $$
declare c public.mimo_chats;idx integer;
begin
 select * into c from public.mimo_chats where id=target and owner_id=member and organization_id=tenant for update;
 if not found then raise exception 'Chat unavailable' using errcode='42501';end if;
 select ordinality::integer-1 into idx from jsonb_array_elements(c.messages) with ordinality m where m.value->>'id'=message::text;
 if idx is null then raise exception 'Message unavailable';end if;
 if command='select' then
  if c.generating is not null and c.run_until>now() then raise exception 'Response running';end if;
  update public.mimo_chats set active_leaf=message,updated_at=now() where id=target;
 elsif command='feedback' and (choice is null or choice in('positive','negative')) and c.messages->idx->>'role'='assistant' then
  update public.mimo_chats set messages=jsonb_set(c.messages,array[idx::text,'feedback'],coalesce(to_jsonb(choice),'null'::jsonb)) where id=target;
 else raise exception 'Invalid action';end if;
end $$;
revoke all on function public.change_mimo_chat_message(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.change_mimo_chat_message(uuid,uuid,uuid,uuid,text,text) to service_role;
