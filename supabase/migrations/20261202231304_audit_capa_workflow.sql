-- Audit CAPA records are independent of mutable legacy audit action fields.
create table public.audit_capas (
 id uuid primary key default gen_random_uuid(), number bigint generated always as identity unique,
 organization_id uuid not null references public.organizations(id),
 audit_id text not null, finding_id text not null, source jsonb not null,
 created_by uuid not null references public.profiles(id), lead_id uuid not null references public.profiles(id),
 reviewer_id uuid references public.profiles(id),
 title text not null check(length(btrim(title)) between 1 and 180),
 severity text not null check(severity in ('Minor','Major','Critical')),
 containment text not null default '' check(length(containment)<=12000),
 root_cause text not null default '' check(length(root_cause)<=12000),
 cause_method text not null default '5 Whys' check(cause_method in ('5 Whys','Fishbone','Other')),
 effectiveness_plan text not null default '' check(length(effectiveness_plan)<=12000),
 verification_due date, status text not null default 'open' check(status in ('open','in_progress','verification','closed','cancelled')),
 version integer not null default 1, closed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(organization_id,audit_id,finding_id)
);
create table public.audit_capa_actions (
 id uuid primary key default gen_random_uuid(), capa_id uuid not null references public.audit_capas(id),
 kind text not null check(kind in ('corrective','preventive')), description text not null check(length(btrim(description)) between 1 and 4000),
 assignee_id uuid not null references public.profiles(id), due_date date not null,
 completed_at timestamptz, completion_notes text not null default '' check(length(completion_notes)<=4000)
);
create table public.audit_capa_evidence (
 id uuid primary key default gen_random_uuid(), capa_id uuid not null references public.audit_capas(id),
 uploaded_by uuid not null references public.profiles(id), name text not null check(length(name) between 1 and 240),
 object_path text not null unique, notes text not null default '' check(length(notes)<=4000),
 created_at timestamptz not null default now()
);
create table public.audit_capa_history (
 id bigint generated always as identity primary key, capa_id uuid not null references public.audit_capas(id),
 actor_id uuid not null references public.profiles(id), event text not null, note text not null default '',
 detail jsonb not null default '{}', created_at timestamptz not null default now()
);
create index capa_org_status on public.audit_capas(organization_id,status,updated_at desc);
create index capa_actions_parent on public.audit_capa_actions(capa_id,assignee_id);
create index capa_evidence_parent on public.audit_capa_evidence(capa_id);
create index capa_history_parent on public.audit_capa_history(capa_id,id desc);

create function private.can_read_capa(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.audit_capas c join public.profiles p on p.id=auth.uid() and p.active and p.organization_id=c.organization_id
 where c.id=target and p.role<>'visitor' and (p.role in ('admin','she_officer') or p.id in(c.created_by,c.lead_id,c.reviewer_id)
 or exists(select 1 from public.audit_capa_actions a where a.capa_id=c.id and a.assignee_id=p.id)))
$$;
revoke all on function private.can_read_capa(uuid) from public,anon;
grant execute on function private.can_read_capa(uuid) to authenticated;
alter table public.audit_capas enable row level security;
alter table public.audit_capa_actions enable row level security;
alter table public.audit_capa_evidence enable row level security;
alter table public.audit_capa_history enable row level security;
revoke all on public.audit_capas,public.audit_capa_actions,public.audit_capa_evidence,public.audit_capa_history from public,anon,authenticated;
grant select on public.audit_capas,public.audit_capa_actions,public.audit_capa_evidence,public.audit_capa_history to authenticated;
create policy capa_read on public.audit_capas for select to authenticated using(private.can_read_capa(id));
create policy capa_actions_read on public.audit_capa_actions for select to authenticated using(private.can_read_capa(capa_id));
create policy capa_evidence_read on public.audit_capa_evidence for select to authenticated using(private.can_read_capa(capa_id));
create policy capa_history_read on public.audit_capa_history for select to authenticated using(private.can_read_capa(capa_id));
create trigger capa_subscription before insert or update or delete on public.audit_capas for each row execute function public.enforce_subscription_record_writes();

create function public.start_audit_capa(source_audit text, source_finding text) returns uuid language plpgsql security definer set search_path='' as $$
declare me public.profiles; audit public.app_records; finding jsonb; result uuid;
begin
 select * into me from public.profiles where id=auth.uid() and active;
 if me.id is null or me.role not in ('admin','she_officer','she_rep') then raise exception 'Your role cannot create CAPAs.' using errcode='42501'; end if;
 select * into audit from public.app_records where collection='sheqAudits' and id=source_audit and owner_id=me.id and organization_id=me.organization_id for share;
 if not found then raise exception 'Audit unavailable.' using errcode='42501'; end if;
 select value into finding from jsonb_array_elements(coalesce(audit.data->'nonConformances','[]')) where value->>'id'=source_finding;
 if finding is null or nullif(btrim(finding->>'description'),'') is null then raise exception 'Select a recorded non-conformance with a description.'; end if;
 insert into public.audit_capas(organization_id,audit_id,finding_id,source,created_by,lead_id,title,severity)
 values(me.organization_id,source_audit,source_finding,jsonb_build_object('auditName',audit.data->>'auditName','auditDate',audit.data->>'auditDate',
 'scope',audit.data->>'scope','finding',finding),me.id,me.id,left(finding->>'description',180),coalesce(finding->>'severity','Minor'))
 on conflict(organization_id,audit_id,finding_id) do nothing returning id into result;
 if result is null then
  select id into result from public.audit_capas where organization_id=me.organization_id and audit_id=source_audit and finding_id=source_finding;
  if not private.can_read_capa(result) then raise exception 'CAPA unavailable.' using errcode='42501'; end if;
 else
  insert into public.audit_capa_history(capa_id,actor_id,event,detail) values(result,me.id,'created',jsonb_build_object('auditId',source_audit,'findingId',source_finding));
 end if;
 return result;
end $$;

create function public.change_audit_capa(target uuid, expected_version integer, command text, payload jsonb default '{}') returns void
language plpgsql security definer set search_path='' as $$
declare me public.profiles; c public.audit_capas; a public.audit_capa_actions; actor uuid;
 editor boolean; manager boolean; note text:=coalesce(btrim(payload->>'note'),''); next_id uuid; path text;
begin
 select * into me from public.profiles where id=auth.uid() and active;
 if me.id is null or not private.can_read_capa(target) then raise exception 'CAPA unavailable.' using errcode='42501'; end if;
 select * into strict c from public.audit_capas where id=target and organization_id=me.organization_id for update;
 if expected_version is distinct from c.version then raise exception 'This CAPA changed. Refresh before saving.' using errcode='40001'; end if;
 if jsonb_typeof(payload) is distinct from 'object' or length(payload::text)>60000 or length(note)>4000 then raise exception 'Invalid CAPA update.'; end if;
 manager:=me.role in ('admin','she_officer');
 editor:=(manager or me.id=c.lead_id) and (me.id is distinct from c.reviewer_id or
  (select count(*) from public.profiles where organization_id=c.organization_id and active and role<>'visitor')=1);
 if command='plan' and editor and c.status in ('open','in_progress') then
  if not exists(select 1 from public.profiles where id=(payload->>'lead_id')::uuid and organization_id=c.organization_id and active and role in ('admin','she_officer','she_rep')) then raise exception 'Choose an active CAPA lead.'; end if;
  if not manager and (payload->>'lead_id')::uuid<>c.lead_id then raise exception 'Only managers can reassign a lead.'; end if;
  if nullif(payload->>'reviewer_id','') is not null and not exists(select 1 from public.profiles where id=(payload->>'reviewer_id')::uuid and organization_id=c.organization_id and active and role in ('admin','she_officer','authorizer')) then raise exception 'Choose an active qualified reviewer.'; end if;
  update public.audit_capas set title=btrim(payload->>'title'),containment=coalesce(payload->>'containment',''),root_cause=coalesce(payload->>'root_cause',''),
   cause_method=payload->>'cause_method',effectiveness_plan=coalesce(payload->>'effectiveness_plan',''),verification_due=nullif(payload->>'verification_due','')::date,
   lead_id=(payload->>'lead_id')::uuid,reviewer_id=nullif(payload->>'reviewer_id','')::uuid,status='in_progress' where id=target;
 elsif command in ('add_action','edit_action','remove_action') and editor and c.status in ('open','in_progress') then
  if command<>'add_action' then
   select * into a from public.audit_capa_actions where id=(payload->>'id')::uuid and capa_id=target for update;
   if a.id is null or a.completed_at is not null then raise exception 'Only incomplete actions can be changed.'; end if;
  end if;
  if command='remove_action' then
   if length(note)<5 then raise exception 'Explain why this action is being removed.'; end if;
   delete from public.audit_capa_actions where id=a.id;
  else
   actor:=(payload->>'assignee_id')::uuid;
   if not exists(select 1 from public.profiles where id=actor and organization_id=c.organization_id and active and role<>'visitor') then raise exception 'Choose an active action owner.'; end if;
   if command='add_action' then
    if (select count(*) from public.audit_capa_actions where capa_id=target)>=100 then raise exception 'Maximum 100 actions per CAPA.'; end if;
    insert into public.audit_capa_actions(capa_id,kind,description,assignee_id,due_date) values(target,payload->>'kind',btrim(payload->>'description'),actor,(payload->>'due_date')::date) returning id into next_id;
   else
    update public.audit_capa_actions set kind=payload->>'kind',description=btrim(payload->>'description'),assignee_id=actor,due_date=(payload->>'due_date')::date where id=a.id;
   end if;
  end if;
 elsif command in ('complete_action','reopen_action') and c.status in ('open','in_progress') then
  select * into a from public.audit_capa_actions where id=(payload->>'id')::uuid and capa_id=target for update;
  if a.id is null or not (editor or me.id=a.assignee_id) then raise exception 'Only the owner or CAPA lead can update this action.' using errcode='42501'; end if;
  if length(note)<5 then raise exception 'Provide completion evidence or a reason to reopen.'; end if;
  if command='complete_action' and a.completed_at is not null then raise exception 'Action already completed.'; end if;
  if command='reopen_action' and a.completed_at is null then raise exception 'Action is already open.'; end if;
  update public.audit_capa_actions set completed_at=case when command='complete_action' then now() end,completion_notes=case when command='complete_action' then note else '' end where id=a.id;
 elsif command='evidence' and c.status in ('open','in_progress','verification') and (editor or me.id=c.reviewer_id or exists(select 1 from public.audit_capa_actions where capa_id=target and assignee_id=me.id)) then
  path:=payload->>'object_path';
  if path not like target::text||'/'||me.id::text||'/%' or cardinality(string_to_array(path,'/'))<>3 or not exists(select 1 from storage.objects where bucket_id='audit-capa-evidence' and name=path) then raise exception 'Upload evidence before attaching it.'; end if;
  insert into public.audit_capa_evidence(capa_id,uploaded_by,name,object_path,notes) values(target,me.id,payload->>'name',path,note);
 elsif command='withdraw' and editor and c.status='verification' then
  if length(note)<10 then raise exception 'Explain why verification is being withdrawn.'; end if;
  update public.audit_capas set status='in_progress' where id=target;
 elsif command='submit' and editor and c.status in ('open','in_progress') then
  if nullif(btrim(c.containment),'') is null or nullif(btrim(c.root_cause),'') is null or nullif(btrim(c.effectiveness_plan),'') is null or c.verification_due is null or c.reviewer_id is null then raise exception 'Complete containment, root cause, effectiveness plan, review date and reviewer first.'; end if;
  if not exists(select 1 from public.audit_capa_actions where capa_id=target and kind='corrective') or exists(select 1 from public.audit_capa_actions where capa_id=target and completed_at is null) then raise exception 'Complete at least one corrective action and all other actions first.'; end if;
  if not exists(select 1 from public.audit_capa_evidence where capa_id=target) then raise exception 'Attach objective evidence before requesting verification.'; end if;
  update public.audit_capas set status='verification' where id=target;
 elsif command in ('close','return') and me.id=c.reviewer_id and c.status='verification' then
  if length(note)<20 then raise exception 'Record the effectiveness assessment (at least 20 characters).'; end if;
  if not exists(select 1 from public.profiles where id=me.id and active and role in ('admin','she_officer','authorizer')) then raise exception 'Reviewer permissions have changed.'; end if;
  if me.id in (c.created_by,c.lead_id) or exists(select 1 from public.audit_capa_actions where capa_id=target and assignee_id=me.id)
    or exists(select 1 from public.audit_capa_history where capa_id=target and actor_id=me.id and event in ('plan','add_action','edit_action','complete_action','reopen_action')) then
   if me.role<>'admin' or (select count(*) from public.profiles where organization_id=c.organization_id and active and role<>'visitor')<>1
    or coalesce(payload->>'self_review_reason','') !~ '.{20,}' then raise exception 'An independent reviewer is required. Sole-member administrators must record a self-review justification.'; end if;
  end if;
  if command='close' and c.verification_due>current_date then raise exception 'Wait until the planned effectiveness review date before closing.'; end if;
  update public.audit_capas set status=case when command='close' then 'closed' else 'in_progress' end,closed_at=case when command='close' then now() end where id=target;
 elsif command in ('reopen','cancel') and (manager or me.id=c.reviewer_id) then
  if length(note)<10 then raise exception 'Record a reason of at least 10 characters.'; end if;
  if command='reopen' and c.status not in ('closed','cancelled') then raise exception 'Only closed or cancelled CAPAs can be reopened.'; end if;
  if command='cancel' and (not manager or c.status in ('closed','cancelled')) then raise exception 'Only a manager can cancel an active CAPA.'; end if;
  update public.audit_capas set status=case when command='cancel' then 'cancelled' else 'in_progress' end,closed_at=null where id=target;
 elsif command='comment' and length(note)>=1 then
  null;
 else raise exception 'This action is not permitted at the current stage.' using errcode='42501';
 end if;
 -- Updating the parent enforces billing even for child-only changes; a failure rolls back the entire command.
 update public.audit_capas set version=version+1,updated_at=now() where id=target;
 insert into public.audit_capa_history(capa_id,actor_id,event,note,detail) values(target,me.id,command,note,
  (payload-'object_path')||jsonb_build_object('action_id',coalesce(next_id,a.id)));
end $$;
revoke all on function public.start_audit_capa(text,text),public.change_audit_capa(uuid,integer,text,jsonb) from public,anon;
grant execute on function public.start_audit_capa(text,text),public.change_audit_capa(uuid,integer,text,jsonb) to authenticated;

-- Registered evidence is immutable. Only the uploader can remove an orphan upload.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('audit-capa-evidence','audit-capa-evidence',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp','text/plain']);
create function private.can_upload_capa(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.can_read_capa(target) and exists(select 1 from public.audit_capas where id=target and status in ('open','in_progress','verification'))
$$;
revoke all on function private.can_upload_capa(uuid) from public,anon;
grant execute on function private.can_upload_capa(uuid) to authenticated;
create policy capa_upload on storage.objects for insert to authenticated with check(bucket_id='audit-capa-evidence'
 and cardinality(storage.foldername(name))=2 and (storage.foldername(name))[2]=auth.uid()::text
 and (storage.foldername(name))[1] ~ '^[a-f0-9-]{36}$'
 and private.can_upload_capa(((storage.foldername(name))[1])::uuid));
create policy capa_file_read on storage.objects for select to authenticated using(bucket_id='audit-capa-evidence'
 and exists(select 1 from public.audit_capa_evidence e where e.object_path=storage.objects.name and private.can_read_capa(e.capa_id)));
create policy capa_orphan_read on storage.objects for select to authenticated using(bucket_id='audit-capa-evidence'
 and (storage.foldername(name))[2]=auth.uid()::text and (storage.foldername(name))[1] ~ '^[a-f0-9-]{36}$'
 and private.can_read_capa(((storage.foldername(name))[1])::uuid));
create policy capa_orphan_delete on storage.objects for delete to authenticated using(bucket_id='audit-capa-evidence'
 and (storage.foldername(name))[2]=auth.uid()::text
 and not exists(select 1 from public.audit_capa_evidence e where e.object_path=storage.objects.name));
