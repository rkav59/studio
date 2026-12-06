create function public.custom_she_induction_available() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role<>'visitor'
  and (p.organization_id::text='8c393d9b-dc40-4d29-ac89-125854d5e95f' or not exists(select 1 from public.organization_subscriptions s where s.organization_id=p.organization_id::text and s.plan_id='individual_starter')))
$$;
create function public.generic_she_induction_guide() returns text language sql immutable set search_path='' as $$ select '# SHE Induction: general workplace guide

This generic guide is available on every plan, including Starter. The instructor must explain the actual site''s hazards, emergency arrangements and authorised ways of working before anyone starts work or enters a controlled area. Reading a guide or receiving a booking confirmation is not proof of attendance, competence or permission to work.

## 1. Arrival and responsibilities
Sign in using the site''s access procedure. Meet your supervisor or host, confirm where you may go and ask who to contact with questions. Follow reasonable site instructions and report unsafe conditions. Stop and seek help if an activity or instruction is unclear or unsafe.

## 2. New employees, visitors and contractors
- New employees: confirm your supervisor, permitted duties, training needs and the tasks you may perform only under supervision.
- Visitors: stay with your host or escort where required. Do not operate equipment, enter restricted areas or start work without approval.
- Contractors: agree the work scope, site contact and interfaces with other work. Confirm required risk assessments, method statements, permits and competency evidence before starting the relevant task.

## 3. Emergency arrangements
Your instructor must identify the alarm signals, escape routes, assembly point, emergency contact method and first-aid arrangements. Keep exits and emergency equipment clear. On hearing an alarm, follow the site''s procedure and report to the assembly point; do not re-enter until authorised. Use emergency equipment only within your training and site instructions.

## 4. Hazards and controls
Ask about the hazards in your actual work area: moving vehicles, lifting, electricity, machinery, work at height, excavations, confined spaces, hot work, substances and stored energy where relevant. Follow the task assessment and agreed controls. Do not bypass guards, isolation, barriers or safety devices. High-risk work requires the site''s specific authorisation and competent personnel.

## 5. PPE and equipment
Confirm which PPE is required, how to wear it, its limitations and how to replace damaged items. Inspect equipment using the applicable procedure. Use only equipment you are authorised and competent to operate. Report defects and follow the isolation or removal-from-service procedure.

## 6. Health and welfare
Locate drinking water, washing facilities, toilets, rest areas and other welfare arrangements. Discuss exposure controls for noise, dust, chemicals and manual handling where relevant. Report work-related health concerns through the appropriate confidential process. Do not include private medical details in a public booking or attendance note.

## 7. Environmental care
Follow site arrangements for waste separation, spill reporting, drains and protection of surrounding land and water. Report leaks or spills promptly. Do not handle an unknown substance or attempt a clean-up beyond your training and the site''s procedure.

## 8. Reporting and communication
Know how to report an incident, near miss, hazard, defect or change in conditions. Notify the supervisor or host and seek assistance when controls are missing. Use agreed communications around moving equipment and work zones. Ask questions and raise concerns without delay.

## 9. Before work or access begins
The instructor should ask attendees to explain the alarm response, assembly location, key hazards, required controls and reporting route in their own words. Resolve uncertainties, record actual attendance and any additional training, and confirm task-specific authorisation separately.

## Site information to confirm during delivery
Record the supervisor or host, emergency contact method, assembly point, first aider, restricted areas, relevant hazards and any additional local requirements. This template does not establish legal compliance or replace a site-specific induction.
'::text $$;
create table public.she_induction_guides (
 id uuid primary key,organization_id uuid not null references public.organizations(id),created_by uuid not null references public.profiles(id),
 title text not null check(length(title) between 1 and 200),source_filename text not null,source_path text not null,source_hash text not null,
 status text not null check(status in ('generating','draft','published','failed')),content text not null default '',review_notes text not null default '',
 version integer not null default 1,generation_token uuid not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),published_at timestamptz,published_by uuid references public.profiles(id)
);
create table public.she_induction_sessions (
 id uuid primary key,organization_id uuid not null references public.organizations(id),officer_id uuid not null references public.profiles(id),officer_name text not null,
 starts_at timestamptz not null,duration_minutes integer not null check(duration_minutes between 15 and 480),capacity integer not null check(capacity between 1 and 100),
 reserved_seats integer not null default 0 check(reserved_seats>=0),location text not null,notes text not null default '',status text not null default 'Open' check(status in ('Open','Cancelled')),
 guide_id uuid references public.she_induction_guides(id) on delete set null,guide_title text not null,guide_snapshot text not null,
 request_hash text not null,created_at timestamptz not null default now()
);
create table public.she_induction_bookings (
 id uuid primary key,organization_id uuid not null references public.organizations(id),requested_by uuid not null references public.profiles(id),requester_name text not null,
 audience text not null check(audience in ('New employee','Visitor','Contractor')),participant_names text[] not null,company text not null default '',contractor_id text,
 session_id uuid not null references public.she_induction_sessions(id) on delete cascade,requested_at timestamptz not null,duration_minutes integer not null check(duration_minutes between 15 and 480),location text not null,notes text not null default '',
 status text not null default 'Requested' check(status in ('Requested','Acknowledged','Confirmed','Declined','Cancelled','Completed')),version integer not null default 1,
 officer_id uuid references public.profiles(id),officer_name text,confirmed_at timestamptz,guide_id uuid references public.she_induction_guides(id) on delete set null,guide_snapshot text,guide_title text,
 attendance text[] not null default '{}',history jsonb not null default '[]',request_hash text not null,created_at timestamptz not null default now()
);
create index she_induction_booking_workspace on public.she_induction_bookings(organization_id,requested_at desc);
create index she_induction_booking_requester on public.she_induction_bookings(requested_by);
create index she_induction_booking_officer on public.she_induction_bookings(officer_id,confirmed_at);
create index she_induction_booking_guide on public.she_induction_bookings(guide_id);
create index she_induction_booking_session on public.she_induction_bookings(session_id);
create index she_induction_booking_contractor on public.she_induction_bookings(organization_id,contractor_id);
create index she_induction_session_workspace on public.she_induction_sessions(organization_id,starts_at);
create index she_induction_session_officer on public.she_induction_sessions(officer_id,starts_at);
create index she_induction_session_guide on public.she_induction_sessions(guide_id);
create index she_induction_guide_workspace on public.she_induction_guides(organization_id,created_at desc);
create index she_induction_guide_creator on public.she_induction_guides(created_by);
create index she_induction_guide_publisher on public.she_induction_guides(published_by);
alter table public.she_induction_bookings enable row level security;
alter table public.she_induction_guides enable row level security;
alter table public.she_induction_sessions enable row level security;
revoke all on public.she_induction_bookings,public.she_induction_guides,public.she_induction_sessions from public,anon,authenticated;
grant select on public.she_induction_bookings,public.she_induction_guides,public.she_induction_sessions to authenticated;
grant all on public.she_induction_bookings,public.she_induction_guides,public.she_induction_sessions to service_role;
create policy she_induction_sessions_read on public.she_induction_sessions for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role<>'visitor' and p.organization_id=she_induction_sessions.organization_id)
);
create policy she_induction_bookings_read on public.she_induction_bookings for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role<>'visitor' and p.organization_id=she_induction_bookings.organization_id and (p.id=requested_by or p.role in ('admin','she_officer')))
);
create policy she_induction_guides_read on public.she_induction_guides for select to authenticated using (
 public.custom_she_induction_available() and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=she_induction_guides.organization_id and (status='published' or p.role in ('admin','she_officer')))
);
create trigger she_induction_booking_subscription before insert or update or delete on public.she_induction_bookings for each row execute function public.enforce_subscription_record_writes();
create trigger she_induction_guide_subscription before insert or update or delete on public.she_induction_guides for each row execute function public.enforce_subscription_record_writes();
create trigger she_induction_session_subscription before insert or update or delete on public.she_induction_sessions for each row execute function public.enforce_subscription_record_writes();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('she-induction-guides','she-induction-guides',false,3145728,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain','text/markdown','application/octet-stream']) on conflict(id) do nothing;
create policy she_induction_source_read on storage.objects for select to authenticated using (
 bucket_id='she-induction-guides' and exists(select 1 from public.she_induction_guides g join public.profiles p on p.organization_id=g.organization_id where p.id=(select auth.uid()) and p.active and p.role in ('admin','she_officer') and g.source_path=name)
);
-- Source writes and generated text are server-only; the API verifies role, plan and source hash.

create function public.schedule_she_induction(session_id uuid,input jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare me public.profiles; existing public.she_induction_sessions; guide public.she_induction_guides; start_time timestamptz; duration integer; seats integer;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role<>'she_officer' then raise exception 'Only a SHE Officer may schedule induction sessions.' using errcode='42501'; end if;
 if session_id is null or jsonb_typeof(input) is distinct from 'object' then raise exception 'Enter session details.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('she-induction-officer/'||me.id::text,0));
 select * into existing from public.she_induction_sessions where id=session_id;
 if found then
  if existing.officer_id<>me.id or existing.organization_id<>me.organization_id or existing.request_hash is distinct from md5(input::text) then raise exception 'Session reference unavailable.'; end if;
  return existing.id;
 end if;
 start_time:=(input->>'startsAt')::timestamptz;duration:=(input->>'durationMinutes')::integer;seats:=(input->>'capacity')::integer;
 if start_time is null or not isfinite(start_time) or start_time<=now() or duration is null or duration not between 15 and 480 or seats is null or seats not between 1 and 100 or length(btrim(coalesce(input->>'location',''))) not between 1 and 500 or length(coalesce(input->>'notes',''))>4000 then raise exception 'Choose a future session, 15-480 minutes, 1-100 seats and a location.'; end if;
 if exists(select 1 from public.she_induction_sessions s where s.officer_id=me.id and s.status='Open' and tstzrange(s.starts_at,s.starts_at+make_interval(mins=>s.duration_minutes),'[)') && tstzrange(start_time,start_time+make_interval(mins=>duration),'[)')) then raise exception 'You already have a scheduled induction during that time.'; end if;
 if nullif(input->>'guideId','') is not null then
  if not public.custom_she_induction_available() then raise exception 'Starter uses the generic induction guide.'; end if;
  select * into guide from public.she_induction_guides where id=(input->>'guideId')::uuid and organization_id=me.organization_id and status='published';
  if not found then raise exception 'Choose a published guide from this workspace.'; end if;
 end if;
 insert into public.she_induction_sessions(id,organization_id,officer_id,officer_name,starts_at,duration_minutes,capacity,location,notes,guide_id,guide_title,guide_snapshot,request_hash)
 values(session_id,me.organization_id,me.id,coalesce(nullif(me.display_name,''),me.email),start_time,duration,seats,btrim(input->>'location'),btrim(coalesce(input->>'notes','')),guide.id,coalesce(guide.title,'Generic SHE Induction (generic-1)'),coalesce(guide.content,public.generic_she_induction_guide()),md5(input::text));
 return session_id;
end $$;
create function public.count_she_induction_seats() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.she_induction_sessions s set reserved_seats=(select coalesce(sum(cardinality(b.participant_names)),0) from public.she_induction_bookings b where b.session_id=new.session_id and b.status in ('Requested','Acknowledged','Confirmed')) where s.id=new.session_id;
 return new;
end $$;
create trigger she_induction_seat_count after insert or update on public.she_induction_bookings for each row execute function public.count_she_induction_seats();

create function public.she_induction_officers() returns table(id uuid,name text) language sql stable security definer set search_path='' as $$
 select officer.id,coalesce(nullif(officer.display_name,''),officer.email) from public.profiles me join public.profiles officer on officer.organization_id=me.organization_id
 where me.id=(select auth.uid()) and me.active and me.role<>'visitor' and officer.active and officer.role='she_officer' order by 2
$$;
create function public.request_she_induction(booking_id uuid,input jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare me public.profiles; existing public.she_induction_bookings; session public.she_induction_sessions; names text[]; contractor_name text;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role='visitor' then raise exception 'An active workspace account is required to book induction.' using errcode='42501'; end if;
 if booking_id is null or jsonb_typeof(input) is distinct from 'object' then raise exception 'Enter booking details.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(booking_id::text,1));
 select * into existing from public.she_induction_bookings where id=booking_id;
 if found then
  if existing.organization_id<>me.organization_id or existing.requested_by<>me.id then raise exception 'Booking unavailable.' using errcode='42501'; end if;
  if existing.request_hash is distinct from md5(input::text) then raise exception 'This request already saved different details. Refresh before booking again.'; end if;
  return existing.id;
 end if;
 if input->>'audience' is null or input->>'audience' not in ('New employee','Visitor','Contractor') or length(coalesce(input->>'notes',''))>4000 or length(coalesce(input->>'company',''))>500 then raise exception 'Choose an audience and enter the company and notes within the field limits.'; end if;
 if input->>'audience'='Contractor' and btrim(coalesce(input->>'company',''))='' then raise exception 'Enter the contractor company.'; end if;
 if nullif(input->>'contractorId','') is not null then
  if input->>'audience'<>'Contractor' then raise exception 'A contractor link may only be used for contractor induction.'; end if;
  select r.data->>'companyName' into contractor_name from public.app_records r where r.collection='contractors' and r.id=input->>'contractorId' and r.owner_id=me.id and r.organization_id=me.organization_id;
  if not found then raise exception 'The linked contractor is unavailable.' using errcode='42501'; end if;
 end if;
 if jsonb_typeof(input->'participants') is distinct from 'array' then raise exception 'Enter the participant names.'; end if;
 if jsonb_array_length(input->'participants') not between 1 and 100 or exists(select 1 from jsonb_array_elements(input->'participants') n where jsonb_typeof(n)<>'string' or length(btrim(n#>>'{}')) not between 1 and 160) then raise exception 'Enter 1 to 100 participant names, up to 160 characters each.'; end if;
 select array_agg(btrim(value) order by ord) into names from jsonb_array_elements_text(input->'participants') with ordinality a(value,ord);
 if (select count(distinct lower(n)) from unnest(names) n)<>cardinality(names) then raise exception 'Participant names must be distinct within a booking.'; end if;
 select * into session from public.she_induction_sessions where id=(input->>'sessionId')::uuid and organization_id=me.organization_id for update;
 if not found or session.status<>'Open' or session.starts_at<=now() then raise exception 'Choose an upcoming scheduled session from this workspace.'; end if;
 if not exists(select 1 from public.profiles p where p.id=session.officer_id and p.active and p.role='she_officer' and p.organization_id=me.organization_id) then raise exception 'The session SHE Officer is unavailable. Choose another session.'; end if;
 if session.reserved_seats+cardinality(names)>session.capacity then raise exception 'This session does not have enough available seats. Choose another session.'; end if;
 if exists(select 1 from public.she_induction_bookings b,unnest(b.participant_names) booked,unnest(names) chosen where b.session_id=session.id and b.status in ('Requested','Acknowledged','Confirmed') and lower(booked)=lower(chosen)) then raise exception 'A participant name is already booked in this session. Use distinct approved references for people with the same name.'; end if;
 insert into public.she_induction_bookings(id,organization_id,requested_by,requester_name,audience,participant_names,company,contractor_id,session_id,requested_at,duration_minutes,location,notes,officer_id,officer_name,request_hash,history)
 values(booking_id,me.organization_id,me.id,coalesce(nullif(me.display_name,''),me.email),input->>'audience',names,coalesce(contractor_name,btrim(coalesce(input->>'company',''))),nullif(input->>'contractorId',''),session.id,session.starts_at,session.duration_minutes,session.location,btrim(coalesce(input->>'notes','')),session.officer_id,session.officer_name,md5(input::text),jsonb_build_array(jsonb_build_object('action','Requested','actor',coalesce(nullif(me.display_name,''),me.email),'actorId',me.id,'at',now())));
 return booking_id;
end $$;

create function public.change_she_induction_booking(booking_id uuid,expected_version integer,action text,input jsonb) returns void language plpgsql security definer set search_path='' as $$
declare me public.profiles; booking public.she_induction_bookings; session public.she_induction_sessions; start_time timestamptz; next_status text; comment text; attendees text[]; event jsonb;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role='visitor' then raise exception 'An active workspace account is required.' using errcode='42501'; end if;
 select * into session from public.she_induction_sessions where id=(select b.session_id from public.she_induction_bookings b where b.id=booking_id and b.organization_id=me.organization_id) for update;
 select * into booking from public.she_induction_bookings where id=booking_id and organization_id=me.organization_id for update;
 if not found or (booking.requested_by<>me.id and me.role not in ('admin','she_officer')) then raise exception 'Booking unavailable.' using errcode='42501'; end if;
 if booking.version is distinct from expected_version then raise exception 'This booking changed. Refresh before continuing.'; end if;
 if jsonb_typeof(input) is distinct from 'object' then raise exception 'Enter action details.'; end if;
 comment:=btrim(coalesce(input->>'comment',''));if length(comment) not between 1 and 4000 then raise exception 'Enter the acknowledgment, confirmation or completion note.'; end if;
 if action='cancel' then
  if booking.status not in ('Requested','Acknowledged','Confirmed') or (booking.requested_by<>me.id and me.role<>'she_officer') then raise exception 'This booking cannot be cancelled by your account.' using errcode='42501'; end if;
  next_status:='Cancelled';
 else
  if me.role<>'she_officer' or (booking.officer_id is not null and booking.officer_id<>me.id) then raise exception 'Only the assigned SHE Officer may acknowledge, confirm or complete the booking.' using errcode='42501'; end if;
  if action='acknowledge' and booking.status='Requested' then next_status:='Acknowledged';
  elsif action='decline' and booking.status in ('Requested','Acknowledged') then next_status:='Declined';
  elsif action='confirm' and booking.status in ('Requested','Acknowledged') then
   if session.status<>'Open' or session.starts_at+make_interval(mins=>session.duration_minutes)<=now() then raise exception 'This scheduled session is cancelled or has ended.'; end if;
   start_time:=session.starts_at;
   next_status:='Confirmed';
  elsif action='complete' and booking.status='Confirmed' then
   if now()<booking.confirmed_at+make_interval(mins=>booking.duration_minutes) then raise exception 'Record attendance after the confirmed session ends.'; end if;
   if jsonb_typeof(input->'attendance') is distinct from 'array' then raise exception 'Select the people who actually attended.'; end if;
   if exists(select 1 from jsonb_array_elements(input->'attendance') a where jsonb_typeof(a)<>'string') then raise exception 'Select valid participant names.'; end if;
   select coalesce(array_agg(value),'{}') into attendees from jsonb_array_elements_text(input->'attendance');
   if not attendees <@ booking.participant_names or cardinality(attendees)<>(select count(distinct n) from unnest(attendees) n) then raise exception 'Attendance must use the booked participants without duplicates.'; end if;
   next_status:='Completed';
  else raise exception 'This action is not allowed for the booking status.'; end if;
 end if;
 event:=jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('action',next_status,'actor',coalesce(nullif(me.display_name,''),me.email),'actorId',me.id,'at',now(),'comment',comment,'sessionAt',start_time,'attendees',case when action='complete' then to_jsonb(attendees) end)));
 update public.she_induction_bookings set status=next_status,version=version+1,history=history||event,
  officer_id=case when action<>'cancel' then me.id else officer_id end,officer_name=case when action<>'cancel' then coalesce(nullif(me.display_name,''),me.email) else officer_name end,
  confirmed_at=case when action='confirm' then start_time else confirmed_at end,guide_id=case when action='confirm' then session.guide_id else guide_id end,
  guide_snapshot=case when action='confirm' then session.guide_snapshot else guide_snapshot end,
  guide_title=case when action='confirm' then session.guide_title else guide_title end,
  attendance=case when action='complete' then attendees else attendance end where id=booking.id;
end $$;

create function public.cancel_she_induction_session(session_id uuid,reason text) returns void language plpgsql security definer set search_path='' as $$
declare me public.profiles; session public.she_induction_sessions;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active;
 select * into session from public.she_induction_sessions where id=session_id and organization_id=me.organization_id for update;
 if me.role is null or me.role not in ('admin','she_officer') or session.id is null or (me.role<>'admin' and session.officer_id<>me.id) then raise exception 'Only the scheduling SHE Officer or Admin may cancel this session.' using errcode='42501'; end if;
 if length(btrim(coalesce(reason,''))) not between 1 and 4000 then raise exception 'Enter the cancellation reason.'; end if;
 if session.status='Cancelled' then return; end if;
 update public.she_induction_bookings set status='Cancelled',version=version+1,history=history||jsonb_build_array(jsonb_build_object('action','Session cancelled','actor',coalesce(nullif(me.display_name,''),me.email),'actorId',me.id,'at',now(),'comment',btrim(reason))) where she_induction_bookings.session_id=session.id and status in ('Requested','Acknowledged','Confirmed');
 update public.she_induction_sessions set status='Cancelled',notes=notes||E'\nCancellation: '||btrim(reason) where id=session.id;
end $$;

create function public.prepare_she_induction_guide(guide_id uuid,title text,filename text,file_hash text,attempt uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare me public.profiles; existing public.she_induction_guides;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role not in ('admin','she_officer') or not public.custom_she_induction_available() then raise exception 'Custom induction guides require SHE Officer/Admin access on Professional or Business.' using errcode='42501'; end if;
 if guide_id is null or attempt is null or length(btrim(coalesce(title,''))) not between 1 and 200 or length(coalesce(filename,'')) not between 1 and 255 or file_hash !~ '^[a-f0-9]{64}$' then raise exception 'Enter valid source guide details.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(guide_id::text,2));
 select * into existing from public.she_induction_guides where id=guide_id for update;
 if found then
  if existing.organization_id<>me.organization_id or existing.created_by<>me.id or existing.source_hash is distinct from file_hash then raise exception 'Guide reference unavailable.' using errcode='42501'; end if;
  if existing.status in ('draft','published') then return false; end if;
  if existing.status='generating' and existing.updated_at>now()-interval '2 minutes' then raise exception 'This guide is already being generated. Retry shortly.'; end if;
  update public.she_induction_guides set status='generating',generation_token=attempt,updated_at=now(),version=version+1 where id=guide_id;
 else
  insert into public.she_induction_guides(id,organization_id,created_by,title,source_filename,source_path,source_hash,status,generation_token)
  values(guide_id,me.organization_id,me.id,btrim(title),filename,me.organization_id::text||'/'||guide_id::text||'/source',file_hash,'generating',attempt);
 end if;
 return true;
end $$;
create function public.review_she_induction_guide(guide_id uuid,expected_version integer,title text,content text,publish boolean) returns void language plpgsql security definer set search_path='' as $$
declare me public.profiles; guide public.she_induction_guides;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role not in ('admin','she_officer') or not public.custom_she_induction_available() then raise exception 'Custom guides require SHE Officer/Admin access on Professional or Business.' using errcode='42501'; end if;
 select * into guide from public.she_induction_guides where id=guide_id and organization_id=me.organization_id for update;
 if not found then raise exception 'Guide unavailable.' using errcode='42501'; end if;
 if guide.version is distinct from expected_version then raise exception 'This guide changed. Refresh before reviewing.'; end if;
 if guide.status<>'draft' then raise exception 'Only draft guides can be edited or published. Upload a new version to revise a published guide.'; end if;
 if length(btrim(coalesce(title,''))) not between 1 and 200 or length(btrim(coalesce(content,''))) not between 100 and 60000 or publish is null then raise exception 'Enter a title and reviewed guide content (100 to 60,000 characters).'; end if;
 update public.she_induction_guides set title=btrim(review_she_induction_guide.title),content=btrim(review_she_induction_guide.content),status=case when publish then 'published' else 'draft' end,
 version=version+1,updated_at=now(),published_at=case when publish then now() end,published_by=case when publish then me.id end where id=guide.id;
end $$;
revoke all on function public.custom_she_induction_available(),public.generic_she_induction_guide(),public.she_induction_officers(),public.request_she_induction(uuid,jsonb),public.change_she_induction_booking(uuid,integer,text,jsonb),public.prepare_she_induction_guide(uuid,text,text,text,uuid),public.review_she_induction_guide(uuid,integer,text,text,boolean) from public,anon,authenticated;
grant execute on function public.custom_she_induction_available(),public.generic_she_induction_guide(),public.she_induction_officers(),public.request_she_induction(uuid,jsonb),public.change_she_induction_booking(uuid,integer,text,jsonb),public.prepare_she_induction_guide(uuid,text,text,text,uuid),public.review_she_induction_guide(uuid,integer,text,text,boolean) to authenticated;
revoke all on function public.schedule_she_induction(uuid,jsonb),public.cancel_she_induction_session(uuid,text),public.count_she_induction_seats() from public,anon,authenticated;
grant execute on function public.schedule_she_induction(uuid,jsonb),public.cancel_she_induction_session(uuid,text) to authenticated;
create trigger queue_mimo_operational_record after insert or update or delete on public.she_induction_bookings for each row execute function ai_private.queue_mimo_operational_record();
create trigger queue_mimo_operational_record after insert or update or delete on public.she_induction_sessions for each row execute function ai_private.queue_mimo_operational_record();
create trigger queue_mimo_operational_record after insert or update or delete on public.she_induction_guides for each row execute function ai_private.queue_mimo_operational_record();
