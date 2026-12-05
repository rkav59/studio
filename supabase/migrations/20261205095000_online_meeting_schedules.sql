-- Provider-independent online meeting schedules; never share the private roster.
create table public.online_meeting_schedules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 160),
  agenda text not null default '' check (length(agenda) <= 4000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  invitee_ids uuid[] not null default '{}' check (cardinality(invitee_ids) <= 50),
  cancelled_at timestamptz,
  version integer not null default 1,
  check (isfinite(starts_at) and isfinite(ends_at) and ends_at > starts_at
    and ends_at <= starts_at + interval '24 hours')
);
create index online_meeting_schedules_org_start on public.online_meeting_schedules(organization_id, starts_at);
create index online_meeting_schedules_host on public.online_meeting_schedules(host_id);

alter table public.online_meeting_schedules enable row level security;
revoke all on public.online_meeting_schedules from public, anon, authenticated;
grant select (id, host_id, title, agenda, starts_at, ends_at, cancelled_at, version)
  on public.online_meeting_schedules to authenticated;
create policy online_meeting_schedule_access on public.online_meeting_schedules
  for select to authenticated using (
    exists (select 1 from public.profiles p where p.id = (select auth.uid())
      and p.active and p.role <> 'visitor'
      and p.organization_id = online_meeting_schedules.organization_id
      and (p.id = online_meeting_schedules.host_id or p.id = any(online_meeting_schedules.invitee_ids)))
  );
create trigger subscription_write_guard before insert or update or delete on public.online_meeting_schedules
  for each row execute function public.enforce_subscription_record_writes();

-- The hint list comes from active membership, not free-form email addresses.
create function public.online_meeting_invite_candidates()
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select member.id, coalesce(nullif(btrim(member.display_name), ''), nullif(member.email, ''), 'Workspace member')
  from public.profiles me
  join public.profiles member on member.organization_id = me.organization_id
  where me.id = (select auth.uid()) and me.active and me.role in ('admin','she_officer','she_rep')
    and member.id <> me.id and member.active and member.role <> 'visitor'
  order by 2, 1
$$;

create function public.online_meeting_host_invitees(meeting_id uuid)
returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(
    select member.id from public.profiles member
    where member.id = any(s.invitee_ids) and member.organization_id = s.organization_id
      and member.active and member.role <> 'visitor'
    order by member.id
  )
  from public.online_meeting_schedules s
  join public.profiles p on p.id = s.host_id and p.organization_id = s.organization_id
  where s.id = meeting_id and p.id = (select auth.uid()) and p.active
    and p.role in ('admin','she_officer','she_rep')
$$;

create function public.save_online_meeting(
  meeting_id uuid, expected_version integer, meeting_title text, meeting_agenda text,
  start_time timestamptz, end_time timestamptz, invited_members uuid[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  existing public.online_meeting_schedules;
  roster uuid[];
  saved_id uuid;
begin
  select * into me from public.profiles where id = (select auth.uid()) and active for share;
  if me.id is null or me.role not in ('admin','she_officer','she_rep') then
    raise exception 'Your role cannot schedule online meetings.' using errcode = '42501';
  end if;

  if meeting_id is not null then
    select * into existing from public.online_meeting_schedules
      where id = meeting_id and organization_id = me.organization_id and host_id = me.id for update;
    if not found then raise exception 'Meeting unavailable.' using errcode = '42501'; end if;
    if existing.version is distinct from expected_version then
      raise exception 'This meeting has changed. Refresh and try again.';
    end if;
    if existing.cancelled_at is not null or existing.ends_at <= now() then
      raise exception 'Cancelled or ended meetings cannot be edited.';
    end if;
  end if;

  if meeting_title is null or length(btrim(meeting_title)) not between 1 and 160
    or length(coalesce(meeting_agenda, '')) > 4000 then
    raise exception 'Enter a title of 1 to 160 characters and an agenda of up to 4,000 characters.';
  end if;
  if start_time is null or end_time is null or not isfinite(start_time) or not isfinite(end_time)
    or (start_time <= now() and start_time is distinct from existing.starts_at)
    or end_time <= greatest(start_time, now()) or end_time > start_time + interval '24 hours' then
    raise exception 'Choose valid meeting times. The meeting may last up to 24 hours.';
  end if;
  if cardinality(coalesce(invited_members, '{}'::uuid[])) > 50 then
    raise exception 'Select no more than 50 invitees.';
  end if;
  select coalesce(array_agg(distinct member_id order by member_id), '{}'::uuid[]) into roster
    from unnest(invited_members) as input(member_id) where member_id is distinct from me.id;
  if exists (
    select 1 from unnest(roster) as input(member_id)
    where not exists (select 1 from public.profiles p where p.id = member_id
      and p.organization_id = me.organization_id and p.active and p.role <> 'visitor')
  ) then raise exception 'Every invitee must be an active member of this workspace.'; end if;

  if meeting_id is null then
    insert into public.online_meeting_schedules
      (organization_id, host_id, title, agenda, starts_at, ends_at, invitee_ids)
      values (me.organization_id, me.id, btrim(meeting_title), coalesce(meeting_agenda,''), start_time, end_time, roster)
      returning id into saved_id;
  else
    update public.online_meeting_schedules
      set title = btrim(meeting_title), agenda = coalesce(meeting_agenda,''), starts_at = start_time,
        ends_at = end_time, invitee_ids = roster, version = version + 1
      where id = meeting_id returning id into saved_id;
  end if;
  return saved_id;
end
$$;

create function public.cancel_online_meeting(meeting_id uuid, expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  existing public.online_meeting_schedules;
begin
  select * into me from public.profiles where id = (select auth.uid()) and active for share;
  if me.id is null or me.role not in ('admin','she_officer','she_rep') then
    raise exception 'Meeting unavailable.' using errcode = '42501';
  end if;
  select * into existing from public.online_meeting_schedules
    where id = meeting_id and organization_id = me.organization_id and host_id = me.id for update;
  if not found then raise exception 'Meeting unavailable.' using errcode = '42501'; end if;
  if existing.version is distinct from expected_version then
    raise exception 'This meeting has changed. Refresh and try again.';
  end if;
  if existing.cancelled_at is not null or existing.ends_at <= now() then
    raise exception 'This meeting is already cancelled or has ended.';
  end if;
  update public.online_meeting_schedules set cancelled_at = now(), version = version + 1 where id = meeting_id;
end
$$;

revoke all on function public.online_meeting_invite_candidates(),
  public.online_meeting_host_invitees(uuid),
  public.save_online_meeting(uuid, integer, text, text, timestamptz, timestamptz, uuid[]),
  public.cancel_online_meeting(uuid, integer) from public, anon, authenticated;
grant execute on function public.online_meeting_invite_candidates(),
  public.online_meeting_host_invitees(uuid),
  public.save_online_meeting(uuid, integer, text, text, timestamptz, timestamptz, uuid[]),
  public.cancel_online_meeting(uuid, integer) to authenticated;
