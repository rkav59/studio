-- Officer review is limited to incidents in the current active membership's organisation.
-- Existing business-record RLS and ownership remain unchanged.
create function public.incident_review_records(record_id text default null, page_offset integer default 0)
returns table(id text,data jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
 select * into me from public.profiles where profiles.id=auth.uid() and active;
 if me.id is null or me.role not in ('admin','she_officer') then raise exception 'Officer access required' using errcode='42501'; end if;
 return query select r.id,r.data || jsonb_build_object('userId',r.owner_id,'organizationId',r.organization_id)
 from public.app_records r where r.collection='incidents' and r.organization_id=me.organization_id
 and (record_id is null or r.id=record_id)
 order by r.created_at desc,r.id limit 500 offset greatest(0,page_offset);
end $$;
create function public.classify_incident(record_id text, decision jsonb, expected_reviewed_at text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare me public.profiles; item public.app_records; review jsonb; days numeric;
begin
 select * into me from public.profiles where profiles.id=auth.uid() and active;
 if me.id is null or me.role not in ('admin','she_officer') then raise exception 'Officer access required' using errcode='42501'; end if;
 select * into item from public.app_records r where r.collection='incidents' and r.id=record_id and r.organization_id=me.organization_id for update;
 if item.id is null then raise exception 'Incident unavailable' using errcode='42501'; end if;
 if item.data->>'reviewedAt' is distinct from expected_reviewed_at then raise exception 'Classification changed. Reload before reviewing again.'; end if;
 if length(btrim(coalesce(decision->>'reportingBasis',''))) not between 2 and 300
 or jsonb_typeof(decision->'isRecordable') is distinct from 'boolean'
 or jsonb_typeof(decision->'isFatality') is distinct from 'boolean'
 or coalesce(decision->>'classification','') not in ('First Aid','Recordable','Lost Time','Fatality MVA','Non-Fatality MVA','Property Damage MVA','Environmental','Security','Other')
 then raise exception 'Complete classification and reporting basis'; end if;
 days=(decision->>'lostWorkDays')::numeric;
 if days is null or days<0 or days>100000 or days<>trunc(days) then raise exception 'Enter whole lost workdays'; end if;
 if decision->>'classification' in ('Recordable','Lost Time') and decision->>'isRecordable'<>'true' then raise exception 'Classification conflicts with recordability'; end if;
 review=jsonb_build_object('classificationStatus','Reviewed','classification',decision->>'classification','isRecordable',(decision->>'isRecordable')::boolean,'isFatality',(decision->>'isFatality')::boolean,'lostWorkDays',days,'reportingBasis',btrim(decision->>'reportingBasis'),'reviewedBy',me.id,'reviewedAt',clock_timestamp());
 update public.app_records set data=item.data || review || jsonb_build_object('classificationReviews',coalesce(item.data->'classificationReviews','[]'::jsonb)||jsonb_build_array(review)),updated_at=now()
 where collection='incidents' and id=record_id and organization_id=me.organization_id;
end $$;
revoke all on function public.incident_review_records(text,integer),public.classify_incident(text,jsonb,text) from public,anon;
grant execute on function public.incident_review_records(text,integer),public.classify_incident(text,jsonb,text) to authenticated;
-- A reporter cannot confirm or alter an officer's classification through the generic record API.
create function public.guard_incident_review() returns trigger
language plpgsql set search_path = '' as $$
declare previous jsonb; actor_role text; protected_keys text[]:=array['classificationStatus','classification','isRecordable','isFatality','lostWorkDays','reportingBasis','reviewedAt','reviewedBy','classificationReviews'];
begin
 if new.collection<>'incidents' then return new; end if;
 if tg_op='UPDATE' then previous=old.data; else previous='{}'::jsonb; end if;
 if new.data->>'classificationStatus'='Reviewed' or previous->>'classificationStatus'='Reviewed' then
   if (select jsonb_object_agg(k,new.data->k) from unnest(protected_keys) k)
      is distinct from (select jsonb_object_agg(k,previous->k) from unnest(protected_keys) k) then
     select role into actor_role from public.profiles where id=auth.uid() and active;
     if actor_role is null or actor_role not in ('admin','she_officer') then raise exception 'Officer classification required' using errcode='42501'; end if;
   end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_incident_review() from public,anon,authenticated;
create trigger guard_incident_review before insert or update on public.app_records
for each row execute function public.guard_incident_review();

