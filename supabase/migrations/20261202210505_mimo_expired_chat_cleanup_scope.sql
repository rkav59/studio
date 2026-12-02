create or replace function public.expired_mimo_chats() returns table(id uuid,organization_id uuid,owner_id uuid)
language sql stable security invoker set search_path=public as $$
 select c.id,c.organization_id,c.owner_id from public.mimo_chats c
 join public.organization_subscriptions s on s.organization_id=c.organization_id::text
 where s.status in ('cancelled','expired') and s.retain_until<=now() and s.purged_at is null
 order by c.updated_at,c.id limit 20
$$;
revoke all on function public.expired_mimo_chats() from public,anon,authenticated;
grant execute on function public.expired_mimo_chats() to service_role;