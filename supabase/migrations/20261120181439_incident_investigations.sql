create schema if not exists private;
grant usage on schema private to authenticated;

create table public.incident_investigations (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  organization_id uuid not null references public.organizations(id),
  incident_id text not null,
  incident jsonb not null,
  created_by uuid not null references public.profiles(id),
  lead_id uuid not null references public.profiles(id),
  reviewer_id uuid references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 180),
  findings text not null default '' check (length(findings) <= 12000),
  status text not null default 'open' check (status in ('open','review','approved','closed')),
  due_date date,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, incident_id),
  check (reviewer_id is null or reviewer_id not in (lead_id, created_by))
);

create table public.investigation_entries (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.incident_investigations(id),
  kind text not null check (kind in ('timeline','witness','why','fishbone','corrective','preventive','evidence')),
  title text not null check (length(btrim(title)) between 1 and 240),
  details text not null default '' check (length(details) <= 12000),
  occurred_at timestamptz,
  assignee_id uuid references public.profiles(id),
  due_date date,
  completed_at timestamptz,
  verification text check (length(verification) <= 4000),
  position integer,
  object_path text unique,
  created_at timestamptz not null default now(),
  check ((kind = 'timeline') = (occurred_at is not null)),
  check ((kind in ('corrective','preventive')) = (assignee_id is not null and due_date is not null)),
  check (kind in ('corrective','preventive') or (assignee_id is null and due_date is null and completed_at is null)),
  check ((completed_at is null) = (verification is null)),
  check ((kind = 'why' and position between 1 and 5 and position is not null) or (kind <> 'why' and position is null)),
  check ((kind = 'evidence') = (object_path is not null)),
  check (kind <> 'fishbone' or title in ('People','Equipment','Methods','Materials','Environment','Measurement')),
  unique(investigation_id, position)
);

create table public.investigation_audit (
  id bigint generated always as identity primary key,
  investigation_id uuid not null references public.incident_investigations(id),
  actor_id uuid not null references public.profiles(id),
  event text not null,
  note text not null default '' check (length(note) <= 4000),
  created_at timestamptz not null default now()
);
create index investigations_register on public.incident_investigations(organization_id, created_at desc, id);
create index investigation_entries_lookup on public.investigation_entries(investigation_id, created_at, id);
create index investigation_action_owners on public.investigation_entries(investigation_id, assignee_id) where assignee_id is not null;
create index investigation_audit_lookup on public.investigation_audit(investigation_id, id desc);

alter table public.incident_investigations enable row level security;
alter table public.investigation_entries enable row level security;
alter table public.investigation_audit enable row level security;
revoke all on public.incident_investigations, public.investigation_entries, public.investigation_audit from public, anon, authenticated;
grant select on public.incident_investigations, public.investigation_entries, public.investigation_audit to authenticated;

create function private.can_read_investigation(target text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.incident_investigations i
    join public.profiles p on p.organization_id = i.organization_id and p.id = auth.uid() and p.active
    where i.id = case when target ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then target::uuid end
      and p.role <> 'visitor'
      and (p.role in ('admin','she_officer') or p.id in (i.created_by,i.lead_id,i.reviewer_id)
        or exists (select 1 from public.investigation_entries e where e.investigation_id=i.id and e.assignee_id=p.id))
  )
$$;

create function private.can_upload_investigation(target text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.incident_investigations i
    join public.profiles p on p.organization_id = i.organization_id and p.id = auth.uid() and p.active
    where i.id = case when target ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then target::uuid end
      and i.status = 'open' and p.id is distinct from i.reviewer_id
      and (p.role in ('admin','she_officer') or (p.role = 'she_rep' and p.id = i.lead_id))
  )
$$;
revoke all on function private.can_read_investigation(text), private.can_upload_investigation(text) from public, anon, authenticated;
grant execute on function private.can_read_investigation(text), private.can_upload_investigation(text) to authenticated;

create policy investigations_read on public.incident_investigations for select to authenticated
  using (organization_id = (select public.current_organization()) and private.can_read_investigation(id::text));
create policy investigation_entries_read on public.investigation_entries for select to authenticated
  using (private.can_read_investigation(investigation_id::text));
create policy investigation_audit_read on public.investigation_audit for select to authenticated
  using (private.can_read_investigation(investigation_id::text));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('investigation-evidence','investigation-evidence',false,10485760,
  array['application/pdf','image/jpeg','image/png','image/webp','text/plain','video/mp4']);

create policy investigation_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'investigation-evidence'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and cardinality(storage.foldername(name)) = 2
  and private.can_upload_investigation((storage.foldername(name))[1])
);
create policy investigation_files_read on storage.objects for select to authenticated using (
  bucket_id = 'investigation-evidence' and private.can_read_investigation((storage.foldername(name))[1])
  and exists (select 1 from public.investigation_entries e where e.object_path = name)
);
-- An uploader can clean up an unregistered upload. Registered evidence is retained.
create policy investigation_pending_read on storage.objects for select to authenticated using (
  bucket_id = 'investigation-evidence' and (storage.foldername(name))[2] = (select auth.uid())::text
  and private.can_read_investigation((storage.foldername(name))[1])
);
create policy investigation_pending_delete on storage.objects for delete to authenticated using (
  bucket_id = 'investigation-evidence' and (storage.foldername(name))[2] = (select auth.uid())::text
  and private.can_read_investigation((storage.foldername(name))[1])
  and not exists (select 1 from public.investigation_entries e where e.object_path = name)
);

create function public.start_incident_investigation(source_id text, investigation_title text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  source public.app_records;
  target uuid;
begin
  select * into me from public.profiles where id = auth.uid() and active;
  if me.id is null or me.role not in ('admin','she_officer','she_rep') then
    raise exception 'Your role cannot start investigations.' using errcode = '42501';
  end if;
  select * into source from public.app_records
    where collection = 'incidents' and id = source_id and organization_id = me.organization_id and owner_id = me.id
    for share;
  if not found then raise exception 'Incident unavailable.' using errcode = '42501'; end if;
  insert into public.incident_investigations(organization_id, incident_id, incident, created_by, lead_id, title)
  values(me.organization_id, source_id, jsonb_build_object(
    'type',source.data->>'type','description',source.data->>'description','location',source.data->>'location',
    'timestamp',public.record_value(source.data->'timestamp') #>> '{}','severityLevel',source.data->>'severityLevel'
  ), me.id, me.id, btrim(investigation_title))
  on conflict (organization_id, incident_id) do nothing returning id into target;
  if target is null then
    select id into target from public.incident_investigations
      where organization_id = me.organization_id and incident_id = source_id;
    if not private.can_read_investigation(target::text) then
      raise exception 'Investigation unavailable.' using errcode = '42501';
    end if;
  else
    insert into public.investigation_audit(investigation_id,actor_id,event) values(target,me.id,'Investigation created');
  end if;
  return target;
end
$$;

create function public.change_incident_investigation(target uuid, expected_version integer, command text, payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  item public.incident_investigations;
  entry public.investigation_entries;
  manager boolean;
  editor boolean;
  lead uuid;
  reviewer uuid;
  assignee uuid;
  next_status text;
  entry_kind text := payload->>'kind';
  title_text text := btrim(payload->>'title');
  details_text text := coalesce(btrim(payload->>'details'),'');
  comment_text text := coalesce(btrim(payload->>'note'),'');
  file_path text := payload->>'object_path';
  event_name text;
begin
  select * into me from public.profiles where id=auth.uid() and active;
  if me.id is null or not private.can_read_investigation(target::text) then
    raise exception 'Investigation unavailable.' using errcode='42501';
  end if;
  select * into strict item from public.incident_investigations where id=target and organization_id=me.organization_id for update;
  if item.version is distinct from expected_version then
    raise exception 'This investigation changed. Refresh and try again.' using errcode='40001';
  end if;
  if jsonb_typeof(payload) is distinct from 'object' or length(payload::text) > 50000 then
    raise exception 'Invalid investigation update.';
  end if;
  manager := me.role in ('admin','she_officer');
  editor := me.id is distinct from item.reviewer_id and (manager or (me.role='she_rep' and me.id=item.lead_id));
  if command = 'overview' and editor and item.status='open' then
    lead := (payload->>'lead_id')::uuid;
    reviewer := (payload->>'reviewer_id')::uuid;
    if not manager and lead is distinct from item.lead_id then raise exception 'Only managers can reassign a lead.'; end if;
    if not exists (select 1 from public.profiles where id=lead and organization_id=me.organization_id and active and role in ('admin','she_officer','she_rep')) then
      raise exception 'Select an active investigator in your organisation.';
    end if;
    if reviewer is not null and not exists (select 1 from public.profiles where id=reviewer and organization_id=me.organization_id and active and role in ('admin','she_officer','authorizer')) then
      raise exception 'Select an active reviewer in your organisation.';
    end if;
    if reviewer in (lead,item.created_by) then raise exception 'Choose an independent reviewer.'; end if;
    update public.incident_investigations set title=title_text, findings=details_text,
      lead_id=lead, reviewer_id=reviewer, due_date=(payload->>'due_date')::date where id=target;
    event_name := 'Overview and assignments updated';
  elsif command = 'add' and editor and item.status='open' then
    assignee := (payload->>'assignee_id')::uuid;
    if assignee is not null and not exists (select 1 from public.profiles where id=assignee and organization_id=me.organization_id and active and role<>'visitor') then
      raise exception 'Select an active action owner in your organisation.';
    end if;
    if entry_kind = 'evidence' then
      if file_path is null or (storage.foldername(file_path))[1] is distinct from target::text
        or (storage.foldername(file_path))[2] is distinct from me.id::text
        or not exists (select 1 from storage.objects where bucket_id='investigation-evidence' and name=file_path) then
        raise exception 'Evidence upload unavailable.';
      end if;
    end if;
    if entry_kind in ('timeline','witness','why','fishbone') and details_text='' then
      raise exception 'Enter details for this entry.';
    end if;
    insert into public.investigation_entries(investigation_id,kind,title,details,occurred_at,assignee_id,due_date,position,object_path)
    values(target,entry_kind,title_text,details_text,(payload->>'occurred_at')::timestamptz,assignee,
      (payload->>'due_date')::date,(payload->>'position')::integer,file_path);
    event_name := 'Added ' || entry_kind;
    comment_text := title_text;
  elsif command in ('edit','remove') and editor and item.status='open' then
    select * into entry from public.investigation_entries where id=(payload->>'entry_id')::uuid and investigation_id=target;
    if not found or entry.kind='evidence' or entry.completed_at is not null then raise exception 'Entry unavailable.'; end if;
    if command='remove' then
      delete from public.investigation_entries where id=entry.id;
      event_name := 'Removed ' || entry.kind;
    else
      assignee := (payload->>'assignee_id')::uuid;
      if assignee is not null and not exists (select 1 from public.profiles where id=assignee and organization_id=me.organization_id and active and role<>'visitor') then
        raise exception 'Select an active action owner in your organisation.';
      end if;
      if entry.kind in ('timeline','witness','why','fishbone') and details_text='' then raise exception 'Enter details for this entry.'; end if;
      update public.investigation_entries set title=title_text, details=details_text,
        occurred_at=(payload->>'occurred_at')::timestamptz, assignee_id=assignee, due_date=(payload->>'due_date')::date,
        position=(payload->>'position')::integer where id=entry.id;
      event_name := 'Updated ' || entry.kind;
    end if;
    comment_text := entry.title;
  elsif command = 'complete' and item.status in ('open','approved') then
    if comment_text='' then raise exception 'Enter completion and verification notes.'; end if;
    update public.investigation_entries set completed_at=now(), verification=comment_text
      where id=(payload->>'entry_id')::uuid and investigation_id=target
        and kind in ('corrective','preventive') and completed_at is null and (editor or assignee_id=me.id)
      returning * into entry;
    if not found then raise exception 'Action unavailable.' using errcode='42501'; end if;
    event_name := 'Completed ' || entry.kind || ' action';
    comment_text := entry.title;
  elsif command = 'submit' and editor and item.status='open' then
    if btrim(item.findings)='' or not exists (
      select 1 from public.investigation_entries where investigation_id=target and kind in ('why','fishbone')
    ) or not exists (
      select 1 from public.profiles where id=item.reviewer_id and organization_id=me.organization_id and active
        and role in ('admin','she_officer','authorizer')
    ) then raise exception 'Add findings, root cause analysis and an active reviewer before submitting.'; end if;
    next_status := 'review';
    event_name := 'Submitted for review';
  elsif command in ('approve','return') and item.status='review' and me.id=item.reviewer_id
    and me.role in ('admin','she_officer','authorizer') then
    if comment_text='' then raise exception 'Enter your review decision notes.'; end if;
    next_status := case command when 'approve' then 'approved' else 'open' end;
    event_name := case command when 'approve' then 'Approved' else 'Returned for changes' end;
  elsif command = 'withdraw' and editor and item.status='review' then
    next_status := 'open';
    event_name := 'Withdrawn from review';
  elsif command = 'close' and editor and item.status='approved' then
    if exists (select 1 from public.investigation_entries where investigation_id=target and assignee_id is not null and completed_at is null) then
      raise exception 'Complete all corrective and preventive actions before closing.';
    end if;
    next_status := 'closed';
    event_name := 'Investigation closed';
  else
    raise exception 'This operation is unavailable for your role or the current status.' using errcode='42501';
  end if;
  update public.incident_investigations set version=version+1, updated_at=now(), status=coalesce(next_status,status) where id=target;
  insert into public.investigation_audit(investigation_id,actor_id,event,note) values(target,me.id,event_name,comment_text);
end
$$;
revoke all on function public.start_incident_investigation(text,text), public.change_incident_investigation(uuid,integer,text,jsonb) from public, anon, authenticated;
grant execute on function public.start_incident_investigation(text,text), public.change_incident_investigation(uuid,integer,text,jsonb) to authenticated;
