-- The dedicated inspection store is authoritative. app_records contains only a searchable projection.
create table public.crane_hoist_inspections (
 id uuid primary key,
 organization_id uuid not null references public.organizations(id),
 inspector_id uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 request_hash text not null,
 version integer not null default 1,
 status text not null check(status in ('Prohibited','Incomplete','Awaiting review','Reviewed','Rejected','Resolved by reinspection')),
 data jsonb not null
);
create index crane_inspections_workspace_date on public.crane_hoist_inspections(organization_id,created_at desc,id);
create index crane_inspections_asset on public.crane_hoist_inspections(organization_id,lower(btrim(data->>'equipmentId')));
create table public.crane_hoist_permissions (
 user_id uuid primary key references public.profiles(id),
 organization_id uuid not null references public.organizations(id),
 can_inspect boolean not null default false,
 can_review boolean not null default false,
 equipment_classes text[] not null,
 competency_reference text not null check(length(btrim(competency_reference)) between 1 and 500),
 assigned_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now()
);
alter table public.crane_hoist_inspections enable row level security;
alter table public.crane_hoist_permissions enable row level security;
revoke all on public.crane_hoist_inspections,public.crane_hoist_permissions from public,anon,authenticated;
grant select on public.crane_hoist_inspections,public.crane_hoist_permissions to authenticated;
grant all on public.crane_hoist_inspections,public.crane_hoist_permissions to service_role;
create policy crane_inspections_workspace_read on public.crane_hoist_inspections for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role<>'visitor' and p.organization_id=crane_hoist_inspections.organization_id)
);
create policy crane_permissions_workspace_read on public.crane_hoist_permissions for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.role<>'visitor' and p.organization_id=crane_hoist_permissions.organization_id)
);
create trigger subscription_write_guard before insert or update or delete on public.crane_hoist_inspections
 for each row execute function public.enforce_subscription_record_writes();

create function public.crane_hoist_checklist(equipment_class text) returns jsonb
language sql immutable set search_path='' as $$select ('{"Overhead crane":[{"id":"identification","label":"Equipment identification and capacity markings are legible","mandatory":true},{"id":"operator","label":"Operator authorisation and competency are current","mandatory":true},{"id":"communication","label":"Signalling and communication arrangements are suitable","mandatory":true},{"id":"controls","label":"Operating controls function correctly","mandatory":true},{"id":"brakes","label":"Brakes hold and function correctly","mandatory":true},{"id":"limits","label":"Applicable limit and safety devices function correctly","mandatory":false},{"id":"hook","label":"Hook condition is satisfactory","mandatory":true},{"id":"latch","label":"Hook safety latch is serviceable where fitted or required","mandatory":false},{"id":"rope","label":"Wire rope condition is satisfactory where fitted","mandatory":false},{"id":"chain","label":"Load chain condition is satisfactory where fitted","mandatory":false},{"id":"slings","label":"Slings and lifting accessories have suitable identification and capacity","mandatory":false},{"id":"accessories","label":"Sling and lifting accessory condition is satisfactory","mandatory":false},{"id":"load_path","label":"Load path and exclusion zone are controlled","mandatory":true},{"id":"maintenance","label":"Maintenance and examination records are current for this equipment","mandatory":true},{"id":"procedure","label":"Applicable site procedure and lift plan have been checked","mandatory":true},{"id":"travel","label":"Bridge and trolley travel are satisfactory","mandatory":true},{"id":"runway","label":"Runway, end stops and visible supporting structure are satisfactory","mandatory":true},{"id":"pendant","label":"Pendant or remote control and emergency stop function correctly","mandatory":true}],"Mobile crane":[{"id":"identification","label":"Equipment identification and capacity markings are legible","mandatory":true},{"id":"operator","label":"Operator authorisation and competency are current","mandatory":true},{"id":"communication","label":"Signalling and communication arrangements are suitable","mandatory":true},{"id":"controls","label":"Operating controls function correctly","mandatory":true},{"id":"brakes","label":"Brakes hold and function correctly","mandatory":true},{"id":"limits","label":"Applicable limit and safety devices function correctly","mandatory":false},{"id":"hook","label":"Hook condition is satisfactory","mandatory":true},{"id":"latch","label":"Hook safety latch is serviceable where fitted or required","mandatory":false},{"id":"rope","label":"Wire rope condition is satisfactory where fitted","mandatory":false},{"id":"chain","label":"Load chain condition is satisfactory where fitted","mandatory":false},{"id":"slings","label":"Slings and lifting accessories have suitable identification and capacity","mandatory":false},{"id":"accessories","label":"Sling and lifting accessory condition is satisfactory","mandatory":false},{"id":"load_path","label":"Load path and exclusion zone are controlled","mandatory":true},{"id":"maintenance","label":"Maintenance and examination records are current for this equipment","mandatory":true},{"id":"procedure","label":"Applicable site procedure and lift plan have been checked","mandatory":true},{"id":"ground","label":"Ground conditions and supporting capacity are suitable","mandatory":true},{"id":"outriggers","label":"Outriggers or on-tyre configuration match the load chart","mandatory":true},{"id":"boom","label":"Boom, jib and visible structural condition are satisfactory","mandatory":true},{"id":"chart","label":"Load chart matches configuration, radius and boom length","mandatory":true},{"id":"indicator","label":"Rated capacity indicator and applicable anti-two-block device function correctly","mandatory":true},{"id":"environment","label":"Wind, overhead lines and nearby obstructions are controlled","mandatory":true}],"Hoist":[{"id":"identification","label":"Equipment identification and capacity markings are legible","mandatory":true},{"id":"operator","label":"Operator authorisation and competency are current","mandatory":true},{"id":"communication","label":"Signalling and communication arrangements are suitable","mandatory":true},{"id":"controls","label":"Operating controls function correctly","mandatory":true},{"id":"brakes","label":"Brakes hold and function correctly","mandatory":true},{"id":"limits","label":"Applicable limit and safety devices function correctly","mandatory":false},{"id":"hook","label":"Hook condition is satisfactory","mandatory":true},{"id":"latch","label":"Hook safety latch is serviceable where fitted or required","mandatory":false},{"id":"rope","label":"Wire rope condition is satisfactory where fitted","mandatory":false},{"id":"chain","label":"Load chain condition is satisfactory where fitted","mandatory":false},{"id":"slings","label":"Slings and lifting accessories have suitable identification and capacity","mandatory":false},{"id":"accessories","label":"Sling and lifting accessory condition is satisfactory","mandatory":false},{"id":"load_path","label":"Load path and exclusion zone are controlled","mandatory":true},{"id":"maintenance","label":"Maintenance and examination records are current for this equipment","mandatory":true},{"id":"procedure","label":"Applicable site procedure and lift plan have been checked","mandatory":true},{"id":"anchorage","label":"Suspension point, anchorage and supporting structure are suitable","mandatory":true},{"id":"housing","label":"Hoist body, gears and visible fasteners are satisfactory","mandatory":true},{"id":"drive","label":"Hand chain or powered drive and applicable emergency stop are satisfactory","mandatory":true}]}'::jsonb)->equipment_class$$;

create function public.crane_hoist_people() returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
 select member.id,coalesce(nullif(member.display_name,''),member.email,'Workspace member')
 from public.profiles me join public.profiles member on member.organization_id=me.organization_id
 where me.id=(select auth.uid()) and me.active and me.role<>'visitor' and member.active and member.role<>'visitor' order by 2,1
$$;

create function public.assign_crane_hoist_permission(member_id uuid,inspect boolean,review boolean,classes text[],competency_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare me public.profiles; member public.profiles;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role not in ('admin','she_officer') then raise exception 'Only Admin or SHE Officer may assign inspection permissions.' using errcode='42501'; end if;
 select * into member from public.profiles where id=member_id and active and role<>'visitor' and organization_id=me.organization_id for share;
 if not found then raise exception 'Choose an active member of this workspace.'; end if;
 if inspect is null or review is null or classes is null or cardinality(classes)=0 or
    not classes <@ array['Overhead crane','Mobile crane','Hoist']::text[] or array_position(classes,null) is not null or
    length(btrim(coalesce(competency_reference,''))) not between 1 and 500 then raise exception 'Select equipment classes and record a competency or authorisation reference.'; end if;
 insert into public.crane_hoist_permissions(user_id,organization_id,can_inspect,can_review,equipment_classes,competency_reference,assigned_by)
 values(member_id,me.organization_id,inspect,review,classes,btrim(competency_reference),me.id)
 on conflict(user_id) do update set organization_id=excluded.organization_id,can_inspect=excluded.can_inspect,can_review=excluded.can_review,
 equipment_classes=excluded.equipment_classes,competency_reference=excluded.competency_reference,assigned_by=me.id,updated_at=now();
end $$;

create function public.save_crane_hoist_inspection(inspection_id uuid,input jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare me public.profiles; existing public.crane_hoist_inspections; permission public.crane_hoist_permissions;
 catalogue jsonb; check_item jsonb; answer jsonb; answers jsonb:='[]'; clean jsonb:='{}'; key text; val text;
 capacity numeric; payload numeric; rigging numeric; inspected_at timestamptz; has_defect boolean:=false; incomplete boolean:=false;
 over_capacity boolean; outcome text; event jsonb;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role='visitor' then raise exception 'Your role cannot record inspections.' using errcode='42501'; end if;
 if inspection_id is null then raise exception 'An inspection reference is required.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(inspection_id::text,0));
 select * into existing from public.crane_hoist_inspections where id=inspection_id;
 if found then
  if existing.inspector_id=me.id and existing.organization_id=me.organization_id then
   if existing.request_hash is distinct from md5(input::text) then raise exception 'This reference already contains different saved evidence. Refresh history and start a new inspection for changed findings.'; end if;
   return existing.id;
  end if;
  raise exception 'Inspection reference unavailable.' using errcode='42501';
 end if;
 if exists(select 1 from public.app_records where collection='manualHazards' and id=inspection_id::text) then
  raise exception 'Inspection reference unavailable.' using errcode='42501'; end if;
 if jsonb_typeof(input) is distinct from 'object' then raise exception 'Enter inspection details.'; end if;
 catalogue:=public.crane_hoist_checklist(input->>'equipmentClass');
 if catalogue is null then raise exception 'Select a supported equipment class.'; end if;
 select * into permission from public.crane_hoist_permissions where user_id=me.id and organization_id=me.organization_id for share;
 if me.role not in ('admin','she_officer') and not(coalesce(permission.can_inspect,false) and (input->>'equipmentClass')=any(permission.equipment_classes)) then
  raise exception 'You need inspection permission for this equipment class.' using errcode='42501'; end if;
 foreach key in array array['equipmentId','location','competencyReference','procedureReference'] loop
  val:=btrim(coalesce(input->>key,''));
  if length(val) not between 1 and 500 then raise exception 'Enter equipment ID, work area, competency reference and site procedure (up to 500 characters each).'; end if;
  clean:=clean||jsonb_build_object(key,val);
 end loop;
 foreach key in array array['configuration','operatingRadius','boomLength','loadChartReference','remarks','isolationDetails'] loop
  val:=btrim(coalesce(input->>key,''));
  if length(val)>4000 then raise exception 'Inspection notes may contain up to 4000 characters.'; end if;
  clean:=clean||jsonb_build_object(key,val);
 end loop;
 if input->>'equipmentClass'='Mobile crane' and (clean->>'configuration'='' or clean->>'operatingRadius'='' or clean->>'boomLength'='' or clean->>'loadChartReference'='') then
  raise exception 'For a mobile crane, record configuration, operating radius, boom length and the applicable load chart reference.'; end if;
 if input->>'unit' is null or input->>'unit' not in ('kg','tonnes','lb') then raise exception 'Choose a supported load unit.'; end if;
 foreach key in array array['capacity','plannedLoad','riggingWeight'] loop
  if jsonb_typeof(input->key) is distinct from 'number' then raise exception 'Enter finite capacity, payload and rigging weight values.'; end if;
 end loop;
 capacity:=(input->>'capacity')::numeric;payload:=(input->>'plannedLoad')::numeric;rigging:=(input->>'riggingWeight')::numeric;
 if capacity<=0 or payload<=0 or rigging<0 or capacity>1e12 or payload>1e12 or rigging>1e12 then raise exception 'Capacity and payload must be positive; rigging weight may be zero. Maximum value is 1 trillion.'; end if;
 inspected_at:=(input->>'inspectedAt')::timestamptz;
 if inspected_at is null or not isfinite(inspected_at) or inspected_at>now()+interval '5 minutes' then raise exception 'Enter the actual inspection date and time; future inspections cannot be recorded.'; end if;
 if jsonb_typeof(input->'checks') is distinct from 'array' then raise exception 'Assess every checklist item.'; end if;
 if jsonb_array_length(input->'checks')<>jsonb_array_length(catalogue) then raise exception 'Assess every item in the current equipment checklist.'; end if;
 for check_item in select value from jsonb_array_elements(catalogue) loop
  if (select count(*) from jsonb_array_elements(input->'checks') a where a->>'id'=check_item->>'id')<>1 then raise exception 'Assess each checklist item exactly once.'; end if;
  select value into answer from jsonb_array_elements(input->'checks') where value->>'id'=check_item->>'id';
  if answer->>'result' is null or answer->>'result' not in ('Pass','Defect','Not applicable') then raise exception 'Choose Pass, Defect or Not applicable for every item.'; end if;
  val:=btrim(coalesce(answer->>'detail',''));
  if length(val)>2000 or (answer->>'result'<>'Pass' and val='') then raise exception 'Every defect and N/A result needs an item-specific explanation (up to 2000 characters).'; end if;
  has_defect:=has_defect or answer->>'result'='Defect';
  incomplete:=incomplete or ((check_item->>'mandatory')::boolean and answer->>'result'<>'Pass');
  answers:=answers||jsonb_build_array(check_item||jsonb_build_object('result',answer->>'result','detail',val));
 end loop;
 over_capacity:=payload+rigging>capacity;
 outcome:=case when has_defect or over_capacity then 'Prohibited' when incomplete then 'Incomplete' else 'Awaiting review' end;
 if outcome='Prohibited' and clean->>'isolationDetails'='' then raise exception 'Record the isolation, stop-work or load-control action for this prohibited inspection.'; end if;
 event:=jsonb_build_array(jsonb_build_object('action','Inspection recorded','actor',coalesce(nullif(me.display_name,''),me.email),'actorId',me.id,'at',now()));
 clean:=clean||jsonb_build_object('equipmentClass',input->>'equipmentClass','capacity',capacity,'plannedLoad',payload,'riggingWeight',rigging,'unit',input->>'unit',
  'inspectedAt',inspected_at,'checks',answers,'checklistVersion',2,'inspectorName',coalesce(nullif(me.display_name,''),me.email),
  'assignmentReference',permission.competency_reference,'overCapacity',over_capacity,'status',outcome,'history',event);
 insert into public.crane_hoist_inspections(id,organization_id,inspector_id,status,data,request_hash) values(inspection_id,me.organization_id,me.id,outcome,clean,md5(input::text));
 return inspection_id;
end $$;

create function public.review_crane_hoist_inspection(inspection_id uuid,expected_version integer,decision text,comments text,competency_reference text,reinspection_id uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare me public.profiles; inspection public.crane_hoist_inspections; reinspection public.crane_hoist_inspections; permission public.crane_hoist_permissions; new_status text; event jsonb;
begin
 select * into me from public.profiles where id=(select auth.uid()) and active for share;
 if me.id is null or me.role='visitor' then raise exception 'Reviewer access is required.' using errcode='42501'; end if;
 select * into inspection from public.crane_hoist_inspections where id=inspection_id and organization_id=me.organization_id for update;
 if not found then raise exception 'Inspection unavailable.' using errcode='42501'; end if;
 select * into permission from public.crane_hoist_permissions where user_id=me.id and organization_id=me.organization_id for share;
 if me.role not in ('admin','she_officer') and not(coalesce(permission.can_review,false) and (inspection.data->>'equipmentClass')=any(permission.equipment_classes)) then
  raise exception 'You need competent-review permission for this equipment class.' using errcode='42501'; end if;
 if inspection.version is distinct from expected_version then raise exception 'This inspection changed. Refresh before reviewing.'; end if;
 if length(btrim(coalesce(comments,''))) not between 1 and 4000 or length(btrim(coalesce(competency_reference,''))) not between 1 and 500 then
  raise exception 'Enter review comments and your competency or authorisation reference.'; end if;
 if decision='accept' and inspection.status='Awaiting review' then new_status:='Reviewed';
 elsif decision='reject' and inspection.status='Awaiting review' then new_status:='Rejected';
 elsif decision='resolve' and inspection.status in ('Prohibited','Incomplete','Rejected') then
  select * into reinspection from public.crane_hoist_inspections where id=reinspection_id and organization_id=me.organization_id for share;
  if not found or reinspection.id=inspection.id or reinspection.status<>'Reviewed' or reinspection.created_at<inspection.created_at or
   (reinspection.data->>'inspectedAt')::timestamptz<(inspection.data->>'inspectedAt')::timestamptz or
   lower(btrim(reinspection.data->>'equipmentId'))<>lower(btrim(inspection.data->>'equipmentId')) or
   reinspection.data->>'equipmentClass'<>inspection.data->>'equipmentClass' then
   raise exception 'Link a later, reviewed reinspection of the same equipment and class after corrections.'; end if;
  new_status:='Resolved by reinspection';
 else raise exception 'This decision is not allowed for the current inspection status.'; end if;
 event:=jsonb_build_array(jsonb_build_object('action',new_status,'actor',coalesce(nullif(me.display_name,''),me.email),'actorId',me.id,'at',now(),
   'comments',btrim(comments),'competencyReference',btrim(competency_reference),'reinspectionId',reinspection_id));
 update public.crane_hoist_inspections set status=new_status,version=version+1,
  data=data||jsonb_build_object('status',new_status,'history',(data->'history')||event)||
   case when decision='resolve' then jsonb_build_object('repairDetails',btrim(comments),'reinspectionId',reinspection_id) else '{}'::jsonb end where id=inspection.id;
end $$;

create function public.project_crane_hoist_inspection() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.app_records(collection,id,owner_id,organization_id,data)
 values('manualHazards',new.id::text,new.inspector_id,new.organization_id,new.data||jsonb_build_object(
  'module','crane-hoist-safety-v2','activityDescription','Crane/hoist inspection - '||(new.data->>'equipmentId'),
  'hazardDescription',new.status,'userId',new.inspector_id,'organizationId',new.organization_id,'dateIdentified',new.created_at,
  'identifiedBy',new.data->>'inspectorName','craneInspectionId',new.id))
 on conflict(collection,id) do update set data=excluded.data,updated_at=now();
 return new;
end $$;
create trigger crane_search_projection after insert or update on public.crane_hoist_inspections for each row execute function public.project_crane_hoist_inspection();

-- Generic record editing must not forge or alter the searchable inspection evidence.
create function public.guard_crane_hoist_projection() returns trigger language plpgsql security definer set search_path='' as $$
declare inspection public.crane_hoist_inspections; expected jsonb;
begin
 if new.collection='manualHazards' and (new.data->>'module'='crane-hoist-safety-v2' or
  (tg_op='UPDATE' and old.data->>'module'='crane-hoist-safety-v2')) then
  if tg_op='UPDATE' and old.data->>'module' is distinct from 'crane-hoist-safety-v2' then
   raise exception 'An existing business record cannot be replaced by an inspection.'; end if;
  select * into inspection from public.crane_hoist_inspections where id::text=new.id;
  if not found then raise exception 'Crane inspection evidence must be recorded through the inspection workflow.'; end if;
  expected:=inspection.data||jsonb_build_object('module','crane-hoist-safety-v2',
   'activityDescription','Crane/hoist inspection - '||(inspection.data->>'equipmentId'),
   'hazardDescription',inspection.status,'userId',inspection.inspector_id,'organizationId',inspection.organization_id,
   'dateIdentified',inspection.created_at,'identifiedBy',inspection.data->>'inspectorName','craneInspectionId',inspection.id);
  if new.data is distinct from expected or new.owner_id<>inspection.inspector_id or new.organization_id<>inspection.organization_id then
   raise exception 'Crane inspection evidence is immutable outside the inspection workflow.'; end if;
 end if;
 return new;
end $$;
create trigger crane_projection_guard before insert or update on public.app_records for each row execute function public.guard_crane_hoist_projection();
revoke all on function public.guard_crane_hoist_projection() from public,anon,authenticated;

revoke all on function public.crane_hoist_checklist(text),public.crane_hoist_people(),public.assign_crane_hoist_permission(uuid,boolean,boolean,text[],text),public.save_crane_hoist_inspection(uuid,jsonb),public.review_crane_hoist_inspection(uuid,integer,text,text,text,uuid),public.project_crane_hoist_inspection() from public,anon,authenticated;
grant execute on function public.crane_hoist_checklist(text),public.crane_hoist_people(),public.assign_crane_hoist_permission(uuid,boolean,boolean,text[],text),public.save_crane_hoist_inspection(uuid,jsonb),public.review_crane_hoist_inspection(uuid,integer,text,text,text,uuid) to authenticated;
