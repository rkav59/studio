create table public.pre_task_risk_assessments (
 id uuid primary key default gen_random_uuid(),
 number bigint generated always as identity unique,
 organization_id uuid not null references public.organizations(id),
 creator_id uuid not null references public.profiles(id),
 creator_name text not null,
 task_at timestamptz not null check(isfinite(task_at)),
 task_description text not null check(length(btrim(task_description)) between 1 and 4000),
 responsible_name text not null check(length(btrim(responsible_name)) between 1 and 160),
 hazards jsonb not null check(jsonb_typeof(hazards)='array' and jsonb_array_length(hazards) between 1 and 100),
 team jsonb not null check(jsonb_typeof(team)='array' and jsonb_array_length(team) between 1 and 100),
 permit_required boolean not null,
 permit_number text not null default '',
 job_card_done boolean not null,
 job_card_number text not null default '',
 supervisor_id uuid not null references public.profiles(id),
 supervisor_name text not null,
 supervisor_verified_by uuid references public.profiles(id),
 supervisor_verified_name text,
 supervisor_verified_at timestamptz,
 authorized_by uuid references public.profiles(id),
 authorized_name text,
 authorized_at timestamptz,
 status text not null default 'draft' check(status in ('draft','awaiting_verification','verified','authorized','in_progress','completed','cancelled')),
 version integer not null default 1,
 history jsonb not null default '[]',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(not permit_required or length(btrim(permit_number)) between 1 and 120),
 check(not job_card_done or length(btrim(job_card_number)) between 1 and 120),
 check(length(permit_number)<=120 and length(job_card_number)<=120)
);
create index pre_task_org_date on public.pre_task_risk_assessments(organization_id,task_at desc);
create index pre_task_org_status on public.pre_task_risk_assessments(organization_id,status);
alter table public.pre_task_risk_assessments enable row level security;
revoke all on public.pre_task_risk_assessments from public,anon,authenticated;
grant select on public.pre_task_risk_assessments to authenticated;
grant all on public.pre_task_risk_assessments to service_role;
grant usage,select on sequence public.pre_task_risk_assessments_number_seq to service_role;
create policy pre_task_workspace_read on public.pre_task_risk_assessments for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role<>'visitor' and p.organization_id=pre_task_risk_assessments.organization_id)
);
create trigger subscription_write_guard before insert or update or delete on public.pre_task_risk_assessments
 for each row execute function public.enforce_subscription_record_writes();
create trigger queue_mimo_operational_record after insert or update or delete on public.pre_task_risk_assessments
 for each row execute function ai_private.queue_mimo_operational_record();

create function public.pre_task_people() returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
 select member.id,coalesce(nullif(member.display_name,''),member.email,'Workspace member')
 from public.profiles me join public.profiles member on member.organization_id=me.organization_id
 where me.id=(select auth.uid()) and me.active and me.role<>'visitor' and member.active and member.role<>'visitor' order by 2,1
$$;

create function public.save_pre_task_assessment(assessment_id uuid,expected_version integer,input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare me public.profiles; existing public.pre_task_risk_assessments; supervisor public.profiles;
 item jsonb; cleaned_hazards jsonb:='[]'; cleaned_team jsonb:='[]'; entry_name text;
 task_time timestamptz; event jsonb;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role not in ('admin','she_officer','she_rep','authorizer') then raise exception 'Your role cannot prepare pre-task assessments.' using errcode='42501'; end if;
 if assessment_id is null then raise exception 'An assessment reference is required.'; end if;
 select * into existing from public.pre_task_risk_assessments where id=assessment_id for update;
 if found then
  if existing.organization_id<>me.organization_id or (existing.creator_id<>me.id and me.role not in ('admin','she_officer')) then raise exception 'Assessment unavailable.' using errcode='42501'; end if;
  -- Retrying the same create after a lost response returns its saved record.
  if expected_version is null and existing.creator_id=me.id then return existing.id; end if;
  if existing.version is distinct from expected_version then raise exception 'This assessment changed. Refresh before saving.'; end if;
  if existing.status not in ('draft','awaiting_verification') then raise exception 'Return this assessment to draft before editing. Work already started cannot be revised.'; end if;
 elsif expected_version is not null then raise exception 'Assessment unavailable.' using errcode='42501';
 end if;
 if jsonb_typeof(input) is distinct from 'object' then raise exception 'Enter assessment details.'; end if;
 if length(btrim(coalesce(input->>'taskDescription',''))) not between 1 and 4000 or
    length(btrim(coalesce(input->>'responsibleName',''))) not between 1 and 160 then raise exception 'Enter the task description and responsible person name.'; end if;
 task_time:=(input->>'taskAt')::timestamptz;
 if task_time is null or not isfinite(task_time) then raise exception 'Enter a valid task date and time.'; end if;
 if jsonb_typeof(input->'permitRequired') is distinct from 'boolean' or jsonb_typeof(input->'jobCardDone') is distinct from 'boolean' then raise exception 'Answer the permit and job-card questions.'; end if;
 if length(coalesce(input->>'permitNumber',''))>120 or length(coalesce(input->>'jobCardNumber',''))>120 or
    ((input->>'permitRequired')::boolean and btrim(coalesce(input->>'permitNumber',''))='') or
    ((input->>'jobCardDone')::boolean and btrim(coalesce(input->>'jobCardNumber',''))='') then raise exception 'Supply the applicable permit or job-card number (up to 120 characters).'; end if;
 select * into supervisor from public.profiles where id=(input->>'supervisorId')::uuid and active and role<>'visitor' and organization_id=me.organization_id;
 if not found then raise exception 'Choose an active supervisor from your workspace.'; end if;
 if jsonb_typeof(input->'hazards') is distinct from 'array' then raise exception 'Enter corresponding hazards, risks and controls.'; end if;
 if jsonb_array_length(input->'hazards') not between 1 and 100 then raise exception 'Enter between 1 and 100 hazards.'; end if;
 for item in select value from jsonb_array_elements(input->'hazards') loop
  if jsonb_typeof(item) is distinct from 'object' or
     length(btrim(coalesce(item->>'hazard',''))) not between 1 and 2000 or
     length(btrim(coalesce(item->>'risk',''))) not between 1 and 2000 or
     length(btrim(coalesce(item->>'controls',''))) not between 1 and 2000 then raise exception 'Every hazard needs its corresponding risk and control measures.'; end if;
  cleaned_hazards:=cleaned_hazards||jsonb_build_array(jsonb_build_object('hazard',btrim(item->>'hazard'),'risk',btrim(item->>'risk'),'controls',btrim(item->>'controls')));
 end loop;
 if jsonb_typeof(input->'team') is distinct from 'array' then raise exception 'Add the task team.'; end if;
 if jsonb_array_length(input->'team') not between 1 and 100 then raise exception 'Add between 1 and 100 team members.'; end if;
 for item in select value from jsonb_array_elements(input->'team') loop
  entry_name:=btrim(coalesce(item->>'name',''));
  if length(entry_name) not between 1 and 160 then raise exception 'Enter each team member name (up to 160 characters).'; end if;
  -- Client-supplied attendance times and approver fields are deliberately ignored.
  cleaned_team:=cleaned_team||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'name',entry_name,
   'signInAt',null,'signOutAt',null));
 end loop;
 event:=jsonb_build_array(jsonb_build_object('action',case when existing.id is null then 'Created' else 'Revised' end,'actor',coalesce(nullif(me.display_name,''),me.email),'role',me.role,'at',now()));
 if existing.id is null then
  insert into public.pre_task_risk_assessments(id,organization_id,creator_id,creator_name,task_at,task_description,responsible_name,hazards,team,permit_required,permit_number,job_card_done,job_card_number,supervisor_id,supervisor_name,history)
  values(assessment_id,me.organization_id,me.id,coalesce(nullif(me.display_name,''),me.email),task_time,btrim(input->>'taskDescription'),btrim(input->>'responsibleName'),cleaned_hazards,cleaned_team,
   (input->>'permitRequired')::boolean,case when (input->>'permitRequired')::boolean then btrim(input->>'permitNumber') else '' end,
   (input->>'jobCardDone')::boolean,case when (input->>'jobCardDone')::boolean then btrim(input->>'jobCardNumber') else '' end,
   supervisor.id,coalesce(nullif(supervisor.display_name,''),supervisor.email),event);
 else
  update public.pre_task_risk_assessments set task_at=task_time,task_description=btrim(input->>'taskDescription'),responsible_name=btrim(input->>'responsibleName'),
   hazards=cleaned_hazards,team=cleaned_team,permit_required=(input->>'permitRequired')::boolean,
   permit_number=case when (input->>'permitRequired')::boolean then btrim(input->>'permitNumber') else '' end,
   job_card_done=(input->>'jobCardDone')::boolean,job_card_number=case when (input->>'jobCardDone')::boolean then btrim(input->>'jobCardNumber') else '' end,
   supervisor_id=supervisor.id,supervisor_name=coalesce(nullif(supervisor.display_name,''),supervisor.email),
   status='draft',supervisor_verified_by=null,supervisor_verified_name=null,supervisor_verified_at=null,
   authorized_by=null,authorized_name=null,authorized_at=null,version=version+1,updated_at=now(),history=history||event where id=assessment_id;
 end if;
 return assessment_id;
end $$;

create function public.pre_task_action(assessment_id uuid,expected_version integer,action text,team_member_id uuid default null,comment text default '')
returns void language plpgsql security definer set search_path='' as $$
declare me public.profiles; assessment public.pre_task_risk_assessments; member jsonb; changed_team jsonb; new_status text; manager boolean; event jsonb;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role='visitor' then raise exception 'An active workspace account is required.' using errcode='42501'; end if;
 select * into assessment from public.pre_task_risk_assessments where id=assessment_id and organization_id=me.organization_id for update;
 if not found then raise exception 'Assessment unavailable.' using errcode='42501'; end if;
 if assessment.version is distinct from expected_version then raise exception 'This assessment changed. Refresh before continuing.'; end if;
 manager:=me.id in (assessment.creator_id,assessment.supervisor_id) or me.role in ('admin','she_officer');
 if length(comment)>2000 then raise exception 'Keep the note within 2,000 characters.'; end if;
 new_status:=assessment.status;
 if action='submit' then
  if not manager or assessment.status<>'draft' then raise exception 'Only a draft can be submitted by its preparer, supervisor, SHE officer or admin.' using errcode='42501'; end if;
  new_status:='awaiting_verification';
 elsif action='verify' then
  if me.id<>assessment.supervisor_id or assessment.status<>'awaiting_verification' then raise exception 'Only the nominated supervisor can verify a submitted assessment.' using errcode='42501'; end if;
  new_status:='verified';
 elsif action='authorize' then
  if me.role not in ('admin','she_officer') or assessment.status<>'verified' or assessment.supervisor_verified_at is null then raise exception 'SHE or admin authorization requires supervisor verification.' using errcode='42501'; end if;
  new_status:='authorized';
 elsif action='revise' then
  if not manager or assessment.status not in ('awaiting_verification','verified','authorized') or
   (assessment.status='authorized' and me.role not in ('admin','she_officer')) then raise exception 'This assessment cannot be returned to draft by your account.' using errcode='42501'; end if;
  if btrim(comment)='' then raise exception 'Enter the reason for returning to draft.'; end if;
  new_status:='draft';
 elsif action='cancel' then
  if not manager or assessment.status in ('completed','cancelled') then raise exception 'This assessment cannot be cancelled by your account.' using errcode='42501'; end if;
  if exists(select 1 from jsonb_array_elements(assessment.team) t where t->>'signInAt' is not null and t->>'signOutAt' is null) then raise exception 'Sign out every attending team member before cancelling.'; end if;
  if btrim(comment)='' then raise exception 'Enter the cancellation reason.'; end if;
  new_status:='cancelled';
 elsif action in ('sign_in','sign_out') then
  if assessment.status not in ('authorized','in_progress') then raise exception 'The task needs current SHE or admin authorization before attendance can be recorded.'; end if;
  select value into member from jsonb_array_elements(assessment.team) where value->>'id'=team_member_id::text;
  if member is null then raise exception 'Team member unavailable.'; end if;
  if not manager then raise exception 'Only the preparer, supervisor, SHE officer or admin can record attendance.' using errcode='42501'; end if;
  if action='sign_in' and member->>'signInAt' is not null then raise exception 'This team member is already signed in.'; end if;
  if action='sign_out' and (member->>'signInAt' is null or member->>'signOutAt' is not null) then raise exception 'A team member must sign in once before signing out once.'; end if;
  select jsonb_agg(case when t->>'id'=team_member_id::text then t||case when action='sign_in'
   then jsonb_build_object('signInAt',now(),'signInRecordedBy',coalesce(nullif(me.display_name,''),me.email))
   else jsonb_build_object('signOutAt',now(),'signOutRecordedBy',coalesce(nullif(me.display_name,''),me.email)) end else t end order by ord)
   into changed_team from jsonb_array_elements(assessment.team) with ordinality e(t,ord);
  new_status:='in_progress';
  if not exists(select 1 from jsonb_array_elements(changed_team) t where t->>'signOutAt' is null) then new_status:='completed'; end if;
 else raise exception 'Unknown assessment action.';
 end if;
 event:=jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('action',action,'actor',coalesce(nullif(me.display_name,''),me.email),'role',me.role,'at',now(),'note',nullif(btrim(comment),''),'teamMember',member->>'name')));
 update public.pre_task_risk_assessments set status=new_status,team=coalesce(changed_team,team),version=version+1,updated_at=now(),history=history||event,
  supervisor_verified_by=case when action='verify' then me.id when action='revise' then null else supervisor_verified_by end,
  supervisor_verified_name=case when action='verify' then coalesce(nullif(me.display_name,''),me.email) when action='revise' then null else supervisor_verified_name end,
  supervisor_verified_at=case when action='verify' then now() when action='revise' then null else supervisor_verified_at end,
  authorized_by=case when action='authorize' then me.id when action='revise' then null else authorized_by end,
  authorized_name=case when action='authorize' then coalesce(nullif(me.display_name,''),me.email) when action='revise' then null else authorized_name end,
  authorized_at=case when action='authorize' then now() when action='revise' then null else authorized_at end where id=assessment_id;
end $$;

create function public.search_pre_task_assessments(search_term text default '',status_filter text default '',from_date date default null,to_date date default null,page_offset integer default 0)
returns setof public.pre_task_risk_assessments language sql stable security invoker set search_path='' as $$
 select p.* from public.pre_task_risk_assessments p
 where (status_filter='' or p.status=status_filter)
 and (from_date is null or p.task_at>=from_date::timestamptz)
 and (to_date is null or p.task_at<(to_date+1)::timestamptz)
 and (btrim(search_term)='' or concat_ws(' ','PTA-'||p.number,p.task_description,p.responsible_name,p.supervisor_name,p.permit_number,p.job_card_number,p.hazards::text,p.team::text)
 ilike '%'||replace(replace(replace(left(search_term,200),'\','\\'),'%','\%'),'_','\_')||'%' escape '\')
 order by p.task_at desc,p.id limit 51 offset greatest(0,least(page_offset,100000))
$$;
revoke all on function public.pre_task_people(),public.save_pre_task_assessment(uuid,integer,jsonb),
 public.pre_task_action(uuid,integer,text,uuid,text),public.search_pre_task_assessments(text,text,date,date,integer) from public,anon,authenticated;
grant execute on function public.pre_task_people(),public.save_pre_task_assessment(uuid,integer,jsonb),
 public.pre_task_action(uuid,integer,text,uuid,text),public.search_pre_task_assessments(text,text,date,date,integer) to authenticated;
