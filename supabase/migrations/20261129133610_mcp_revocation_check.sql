create function public.mcp_session_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists (
   select 1 from auth.sessions s join auth.oauth_consents c on c.client_id=s.oauth_client_id and c.user_id=s.user_id
   where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=auth.uid()
     and s.oauth_client_id=(auth.jwt()->>'client_id')::uuid and c.revoked_at is null
     and (s.not_after is null or s.not_after>now())
 );
$$;
revoke all on function public.mcp_session_active() from public, anon, authenticated;
grant execute on function public.mcp_session_active() to sheiq_mcp_reader;
create policy mcp_live_profile on public.profiles as restrictive for select to sheiq_mcp_reader using ((select public.mcp_session_active()));
create policy mcp_live_records on public.app_records as restrictive for select to sheiq_mcp_reader using ((select public.mcp_session_active()));
