-- Retire external assistant access without deleting business data or connection history.
-- Keep the hook registered: removing it could give OAuth sessions a normal app role.
create or replace function public.mcp_access_token_hook(event jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(event->'claims'->>'client_id', event->>'client_id', '') <> '' then
    raise exception 'External assistant access is disabled';
  end if;
  return event;
end $$;
revoke sheiq_mcp_reader from authenticator;
revoke all on public.app_records, public.profiles from sheiq_mcp_reader;
revoke select(id,organization_id,role,active) on public.profiles from sheiq_mcp_reader;
revoke execute on function public.mcp_search_records(text), public.mcp_session_active() from sheiq_mcp_reader;
