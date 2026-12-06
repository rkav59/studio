create table public.contractor_job_workflows (
 contractor_id text primary key,
 collection text not null default 'contractors' check(collection='contractors'),
 organization_id uuid not null references public.organizations(id),
 owner_id uuid not null references public.profiles(id),
 status text not null check(status in ('Onboarding','Ongoing','Pending handover','Complete')),
 version integer not null default 1,
 onboarding jsonb not null default '{}',
 history jsonb not null default '[]',
 foreign key(collection,contractor_id) references public.app_records(collection,id) on delete cascade
);
create index contractor_job_workspace on public.contractor_job_workflows(organization_id);
create index contractor_job_owner on public.contractor_job_workflows(owner_id);
alter table public.contractor_job_workflows enable row level security;
revoke all on public.contractor_job_workflows from public,anon,authenticated;
grant select on public.contractor_job_workflows to authenticated;
grant all on public.contractor_job_workflows to service_role;
create policy contractor_job_owner_read on public.contractor_job_workflows for select to authenticated using (
 owner_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role<>'visitor' and p.organization_id=contractor_job_workflows.organization_id)
);
create trigger contractor_job_subscription before insert or update or delete on public.contractor_job_workflows for each row execute function public.enforce_subscription_record_writes();

create function public.project_contractor_job_workflow() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.app_records set data=data||jsonb_build_object('jobStatus',new.status,'jobStatusVersion',new.version,'jobOnboarding',new.onboarding,'jobStatusHistory',new.history),updated_at=now()
 where collection='contractors' and id=new.contractor_id and organization_id=new.organization_id and owner_id=new.owner_id;
 return new;
end $$;
create trigger contractor_job_projection after insert or update on public.contractor_job_workflows for each row execute function public.project_contractor_job_workflow();

-- Generic contractor edits keep the authoritative workflow fields, including replace writes.
create function public.preserve_contractor_job_workflow() returns trigger language plpgsql security definer set search_path='' as $$
declare workflow public.contractor_job_workflows;
begin
 if new.collection='contractors' then
  new.data:=new.data-'jobStatus'-'jobStatusVersion'-'jobOnboarding'-'jobStatusHistory';
  select * into workflow from public.contractor_job_workflows where contractor_id=new.id and organization_id=new.organization_id and owner_id=new.owner_id;
  if found then new.data:=new.data||jsonb_build_object('jobStatus',workflow.status,'jobStatusVersion',workflow.version,'jobOnboarding',workflow.onboarding,'jobStatusHistory',workflow.history); end if;
 end if;
 return new;
end $$;
create trigger contractor_workflow_preserved before insert or update on public.app_records for each row execute function public.preserve_contractor_job_workflow();

create function public.initialize_contractor_job_workflow() returns trigger language plpgsql security definer set search_path='' as $$
declare actor_name text;
begin
 if new.collection='contractors' then
  select coalesce(nullif(display_name,''),email) into actor_name from public.profiles where id=(select auth.uid());
  insert into public.contractor_job_workflows(contractor_id,organization_id,owner_id,status,history)
  values(new.id,new.organization_id,new.owner_id,'Onboarding',jsonb_build_array(jsonb_build_object('action','Contractor registered','from',null,'to','Onboarding','actor',coalesce(actor_name,'System'),'actorId',auth.uid(),'at',now())));
 end if;
 return new;
end $$;
create trigger contractor_workflow_initialized after insert on public.app_records for each row execute function public.initialize_contractor_job_workflow();

create function public.change_contractor_job(contractor_id text,expected_version integer,command text,input jsonb,request_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare me public.profiles; contractor public.app_records; workflow public.contractor_job_workflows;
 next_status text; current_status text; new_onboarding jsonb; catalogue jsonb; check_item jsonb; answer jsonb; cleaned_checks jsonb:='[]';
 key text; val text; reason text; start_date date; end_date date; induction_time timestamptz; event jsonb; previous_request jsonb; fingerprint text;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role not in ('admin','she_officer') then raise exception 'Only Admin or SHE Officer may manage contractor onboarding and job status.' using errcode='42501'; end if;
 if jsonb_typeof(input) is distinct from 'object' or request_id is null then raise exception 'Enter workflow details and a request reference.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('contractors/'||contractor_id,0));
 select * into contractor from public.app_records r where r.collection='contractors' and r.id=contractor_id and r.owner_id=me.id and r.organization_id=me.organization_id for update;
 if not found then raise exception 'Contractor unavailable.' using errcode='42501'; end if;
 select * into workflow from public.contractor_job_workflows w where w.contractor_id=change_contractor_job.contractor_id for update;
 fingerprint:=md5(coalesce(command,'')||input::text);
 select value into previous_request from jsonb_array_elements(coalesce(workflow.history,'[]')) where value->>'requestId'=request_id::text;
 if found then
  if previous_request->>'fingerprint' is distinct from fingerprint then raise exception 'This request already saved different details. Refresh the contractor before continuing.'; end if;
  return workflow.version;
 end if;
 if coalesce(workflow.version,0) is distinct from expected_version then raise exception 'The contractor job changed. Refresh before saving.'; end if;
 current_status:=workflow.status;new_onboarding:=coalesce(workflow.onboarding,'{}');
 reason:=btrim(coalesce(input->>'reason',''));
 if length(reason)>4000 then raise exception 'Workflow notes may contain up to 4000 characters.'; end if;
 if command in ('save_onboarding','start_work') then
  if current_status is not null and current_status<>'Onboarding' then raise exception 'Onboarding can only be edited while the job is in Onboarding.'; end if;
  new_onboarding:='{}';
  foreach key in array array['scopeOfWork','workSite','siteSupervisor','contractorRepresentative','plannedStart','plannedEnd','notes'] loop
   val:=btrim(coalesce(input->>key,''));
   if length(val)>4000 then raise exception 'Each onboarding field may contain up to 4000 characters.'; end if;
   new_onboarding:=new_onboarding||jsonb_build_object(key,val);
  end loop;
  if new_onboarding->>'plannedStart'<>'' then start_date:=(new_onboarding->>'plannedStart')::date; end if;
  if new_onboarding->>'plannedEnd'<>'' then end_date:=(new_onboarding->>'plannedEnd')::date; end if;
  if (start_date is not null and not isfinite(start_date)) or (end_date is not null and not isfinite(end_date)) or end_date<start_date then raise exception 'Enter valid planned dates; the end cannot precede the start.'; end if;
  catalogue:='[{"id":"scope","label":"Work scope and site conditions agreed","mandatory":true},{"id":"risk","label":"Task risk assessment and method statement reviewed","mandatory":true},{"id":"competency","label":"Personnel competency and training evidence reviewed","mandatory":true},{"id":"emergency","label":"Emergency arrangements and site rules briefed","mandatory":true},{"id":"equipment","label":"PPE and equipment arrangements checked","mandatory":true},{"id":"insurance","label":"Insurance and statutory documents checked where applicable","mandatory":false}]'::jsonb;
  if jsonb_typeof(input->'checks') is distinct from 'array' then raise exception 'Enter the onboarding checklist.'; end if;
  if jsonb_array_length(input->'checks')<>jsonb_array_length(catalogue) then raise exception 'Assess every onboarding checklist item.'; end if;
  for check_item in select value from jsonb_array_elements(catalogue) loop
   if (select count(*) from jsonb_array_elements(input->'checks') a where a->>'id'=check_item->>'id')<>1 then raise exception 'Each onboarding check must appear exactly once.'; end if;
   select value into answer from jsonb_array_elements(input->'checks') where value->>'id'=check_item->>'id';
   val:=btrim(coalesce(answer->>'reference',''));
   if answer->>'result' is null or answer->>'result' not in ('Pending','Complete','Not applicable') or length(val)>2000 then raise exception 'Choose a valid result and use references up to 2000 characters.'; end if;
   if answer->>'result'<>'Pending' and val='' then raise exception 'Completed and N/A checks need supporting references or explanations.'; end if;
   if command='start_work' and (answer->>'result'='Pending' or ((check_item->>'mandatory')::boolean and answer->>'result'<>'Complete')) then raise exception 'Complete the mandatory onboarding checks and resolve every remaining item.'; end if;
   cleaned_checks:=cleaned_checks||jsonb_build_array(check_item||jsonb_build_object('result',answer->>'result','reference',val));
  end loop;
  new_onboarding:=new_onboarding||jsonb_build_object('checks',cleaned_checks);
  next_status:='Onboarding';
  if command='start_work' then
   foreach key in array array['scopeOfWork','workSite','siteSupervisor','contractorRepresentative','plannedStart'] loop
    if new_onboarding->>key='' then raise exception 'Enter the work scope, site, both responsible contacts and planned start date.'; end if;
   end loop;
   if contractor.data->>'vettingStatus' is distinct from 'Approved' or contractor.data->>'inductionCompleted' is distinct from 'true' then raise exception 'Record approved vetting and completed safety induction before completing onboarding.'; end if;
   induction_time:=coalesce(contractor.data->'inductionDate'->>'__sheiq_timestamp',contractor.data->>'inductionDate')::timestamptz;
   if induction_time is null or not isfinite(induction_time) or induction_time>now() then raise exception 'Record a valid completed induction date.'; end if;
   next_status:='Ongoing';
   new_onboarding:=new_onboarding||jsonb_build_object('completedAt',now(),'completedBy',coalesce(nullif(me.display_name,''),me.email));
  end if;
 elsif command='set_status' then
  next_status:=input->>'status';
  if next_status is null or next_status not in ('Onboarding','Ongoing','Pending handover','Complete') or reason='' then raise exception 'Select a job status and enter the reason or progress note.'; end if;
  if current_status is not null then
   if not ((current_status='Ongoing' and next_status='Pending handover') or
      (current_status='Pending handover' and next_status in ('Complete','Ongoing')) or
      (current_status='Complete' and next_status in ('Onboarding','Pending handover'))) then
    raise exception 'Complete onboarding to start work, then follow the work and handover stages.';
   end if;
   if next_status='Onboarding' then new_onboarding:='{}'; end if;
  end if;
  if next_status='Complete' and (length(btrim(coalesce(input->>'handoverReceivedBy',''))) not between 1 and 500 or length(btrim(coalesce(input->>'handoverReference',''))) not between 1 and 500) then
   raise exception 'Record who received the handover and its acceptance reference before marking Complete.'; end if;
 else raise exception 'Unknown contractor workflow action.'; end if;
 event:=jsonb_strip_nulls(jsonb_build_object('action',case when current_status is null and command='set_status' then 'Existing job status confirmed' when command='start_work' then 'Onboarding completed' when command='save_onboarding' then 'Onboarding saved' else 'Job status updated' end,
  'from',current_status,'to',next_status,'actor',coalesce(nullif(me.display_name,''),me.email),'actorId',me.id,'at',now(),'reason',nullif(reason,''),
  'handoverReceivedBy',case when next_status='Complete' then btrim(input->>'handoverReceivedBy') end,'handoverReference',case when next_status='Complete' then btrim(input->>'handoverReference') end,
  'previousOnboarding',case when next_status='Onboarding' and current_status='Complete' then workflow.onboarding end,'requestId',request_id,'fingerprint',fingerprint));
 insert into public.contractor_job_workflows(contractor_id,organization_id,owner_id,status,version,onboarding,history)
 values(contractor.id,me.organization_id,me.id,next_status,coalesce(workflow.version,0)+1,new_onboarding,coalesce(workflow.history,'[]')||jsonb_build_array(event))
 on conflict on constraint contractor_job_workflows_pkey do update set status=excluded.status,version=excluded.version,onboarding=excluded.onboarding,history=excluded.history;
 return coalesce(workflow.version,0)+1;
end $$;
revoke all on function public.project_contractor_job_workflow(),public.preserve_contractor_job_workflow(),public.initialize_contractor_job_workflow(),public.change_contractor_job(text,integer,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.change_contractor_job(text,integer,text,jsonb,uuid) to authenticated;
