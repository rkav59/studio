-- OAuth sessions get a separate, non-inheriting role; normal app sessions are unchanged.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'sheiq_mcp_reader') then
    create role sheiq_mcp_reader nologin noinherit;
  end if;
end $$;
grant sheiq_mcp_reader to authenticator;
grant usage on schema public, auth to sheiq_mcp_reader;
grant execute on function auth.uid(), auth.jwt(), public.current_organization() to sheiq_mcp_reader;
grant select (id, organization_id, role, active) on public.profiles to sheiq_mcp_reader;
grant select on public.app_records to sheiq_mcp_reader;

create policy mcp_own_profile on public.profiles for select to sheiq_mcp_reader
using (id = (select auth.uid()) and active and role in ('admin','she_officer','she_rep'));
create policy mcp_operational_records on public.app_records for select to sheiq_mcp_reader
using (
  owner_id = (select auth.uid()) and organization_id = (select public.current_organization())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and p.role in ('admin','she_officer','she_rep'))
  and collection in ('incidents','manualHazards','manualRiskAssessments','riskRegisterEntries','sheqAudits','contractors','jobCards','permitsToWork','ptwSupervisionRecords','emergencyPlans','emergencyResources','mockDrills','sheMeetings','shePrograms','trainingCourses','trainingJobRoleMatrix','trainingRecords','ppeItems','ppeInspections','ppeJobRoleMatrix','kpiWorkHours','kpiStaffComplement','userChecklistTemplates')
);

create function public.mcp_search_records(search_term text)
returns table(id text, category text, title text)
language sql stable security invoker set search_path = '' as $$
  select r.id, r.collection,
    left(coalesce(nullif(r.data->>'title',''), nullif(r.data->>'name',''), nullif(r.data->>'planName',''), nullif(r.data->>'drillName',''), nullif(r.data->>'hazardDescription',''), nullif(r.data->>'activityDescription',''), nullif(r.data->>'description',''), r.id),160)
  from public.app_records r
  where length(btrim(search_term)) between 2 and 100
    and position(lower(btrim(search_term)) in lower(r.collection || ' ' || r.data::text)) > 0
  order by r.updated_at desc, r.id limit 50
$$;
revoke all on function public.mcp_search_records(text) from public, anon, authenticated;
grant execute on function public.mcp_search_records(text) to sheiq_mcp_reader;

-- No data access and no SECURITY DEFINER: Supabase Auth owns token issuance.
create function public.mcp_access_token_hook(event jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare claims jsonb := event->'claims';
begin
  if coalesce(claims->>'client_id', event->>'client_id','') <> '' then
    claims := jsonb_set(claims, '{role}', '"sheiq_mcp_reader"'::jsonb);
    claims := jsonb_set(claims, '{aud}', '"https://sheiqpro.com/mcp"'::jsonb);
    -- Do not disclose editable user metadata to an external client.
    claims := claims - 'user_metadata';
    return jsonb_set(event, '{claims}', claims);
  end if;
  return event;
end $$;
revoke all on function public.mcp_access_token_hook(jsonb) from public, anon, authenticated, sheiq_mcp_reader;
grant execute on function public.mcp_access_token_hook(jsonb) to supabase_auth_admin;

-- Stop rather than accidentally inherit a PUBLIC privileged RPC through this role.
do $$ begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace,
      lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
    where n.nspname='public' and p.prosecdef and acl.grantee=0 and acl.privilege_type='EXECUTE'
  ) then raise exception 'Review PUBLIC SECURITY DEFINER function grants before enabling MCP'; end if;
end $$;
