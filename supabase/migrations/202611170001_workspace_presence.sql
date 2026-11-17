-- Session heartbeats avoid one tab signing another tab out of presence.
create table public.workspace_presence (
 user_id uuid not null references public.profiles(id) on delete cascade,
 session_id uuid not null,
 seen_at timestamptz not null default now(),
 primary key (user_id, session_id)
);
alter table public.workspace_presence enable row level security;
revoke all on public.workspace_presence from anon, authenticated;

create function public.workspace_heartbeat(session_id uuid, connected boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if public.current_organization() is null then raise exception 'Active membership required'; end if;
 if connected then
  -- Expired sessions have no ongoing presence value; bound storage per user.
  delete from public.workspace_presence p where p.user_id=auth.uid() and p.seen_at < now()-interval '2 minutes';
  insert into public.workspace_presence(user_id,session_id) values(auth.uid(),session_id)
  on conflict on constraint workspace_presence_pkey do update set seen_at=now();
 else
  delete from public.workspace_presence p where p.user_id=auth.uid() and p.session_id=workspace_heartbeat.session_id;
 end if;
end $$;

-- Return only the member directory fields, scoped by server-owned membership.
create function public.workspace_members()
returns table(id uuid, display_name text, role text, online boolean)
language sql stable security definer set search_path = '' as $$
 select p.id, coalesce(nullif(p.display_name,''),'Organisation member'), p.role,
 exists(select 1 from public.workspace_presence s where s.user_id=p.id and s.seen_at > now()-interval '90 seconds')
 from public.profiles p
 where p.active and p.organization_id=public.current_organization()
 order by p.display_name,p.id
$$;
revoke all on function public.workspace_heartbeat(uuid,boolean), public.workspace_members() from public, anon;
grant execute on function public.workspace_heartbeat(uuid,boolean), public.workspace_members() to authenticated;
