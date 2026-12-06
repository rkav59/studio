-- Invite-only schedules keep their existing RLS. Microsoft credentials never reach the client.
alter table public.online_meeting_schedules
  add column teams_join_url text,
  add column teams_managed boolean not null default false,
  add column teams_synced_version integer,
  add column teams_meeting_id text,
  add column teams_account_id text;
grant select (teams_join_url,teams_managed,teams_synced_version)
  on public.online_meeting_schedules to authenticated;
grant all on public.online_meeting_schedules to service_role;

create table public.microsoft_teams_connections (
  user_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_id text not null,
  display_name text not null,
  refresh_token text not null,
  primary key(user_id,organization_id)
);
create table public.microsoft_teams_oauth_states (
  state_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  verifier text not null,
  expires_at timestamptz not null
);
create index microsoft_teams_oauth_expiry on public.microsoft_teams_oauth_states(expires_at);
alter table public.microsoft_teams_connections enable row level security;
alter table public.microsoft_teams_oauth_states enable row level security;
revoke all on public.microsoft_teams_connections,public.microsoft_teams_oauth_states from public,anon,authenticated;
grant all on public.microsoft_teams_connections,public.microsoft_teams_oauth_states to service_role;

create function public.save_teams_online_meeting(
  meeting_id uuid, expected_version integer, meeting_title text, meeting_agenda text,
  start_time timestamptz, end_time timestamptz, invited_members uuid[], teams_url text
) returns uuid language plpgsql security definer set search_path='' as $$
declare saved_id uuid; current_url text; normalized text := nullif(btrim(teams_url),'');
begin
  if normalized is not null and (
    length(normalized)>2048 or normalized !~ '^https://(teams[.]microsoft[.]com/(l/meetup-join/[^[:space:]#]+|meet/[0-9]+([?][^[:space:]#]*)?)|teams[.]live[.]com/meet/[A-Za-z0-9_-]+([?][^[:space:]#]*)?))$'
  ) then raise exception 'Enter a valid HTTPS Microsoft Teams meeting link.'; end if;
  -- Reuse all existing host, role, membership, version, time and billing checks.
  saved_id := public.save_online_meeting(meeting_id,expected_version,meeting_title,meeting_agenda,start_time,end_time,invited_members);
  select teams_join_url into current_url from public.online_meeting_schedules where id=saved_id;
  if normalized is distinct from current_url then
    update public.online_meeting_schedules set teams_join_url=normalized,teams_managed=false,
      teams_synced_version=null,teams_meeting_id=null,teams_account_id=null where id=saved_id;
  end if;
  return saved_id;
end $$;
revoke all on function public.save_teams_online_meeting(uuid,integer,text,text,timestamptz,timestamptz,uuid[],text) from public,anon,authenticated;
grant execute on function public.save_teams_online_meeting(uuid,integer,text,text,timestamptz,timestamptz,uuid[],text) to authenticated;
