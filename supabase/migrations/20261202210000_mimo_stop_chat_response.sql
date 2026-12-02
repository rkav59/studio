create or replace function public.stop_mimo_chat_turn(member uuid,tenant uuid,target uuid) returns boolean language plpgsql security invoker set search_path=public as $$
declare row public.mimo_chats; idx integer;
begin
 select * into row from public.mimo_chats where id=target and owner_id=member and organization_id=tenant for update;
 if not found or not exists(select 1 from public.profiles where id=member and organization_id=tenant and active) then return false; end if;
 if row.generating is null then return true; end if;
 select ordinality::integer-1 into idx from jsonb_array_elements(row.messages) with ordinality where value->>'id'=row.generating::text;
 if idx is not null then row.messages=jsonb_set(row.messages,array[idx::text,'status'],'"stopped"'); end if;
 update public.mimo_chats set messages=row.messages,generating=null,run_until=null,updated_at=now() where id=target;
 return true;
end $$;
revoke all on function public.stop_mimo_chat_turn(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.stop_mimo_chat_turn(uuid,uuid,uuid) to service_role;