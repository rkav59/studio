create function ai_private.queue_mimo_record_row(source text, item jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare org uuid; category text:=''; item_id text;
begin
 if item is null then return; end if;
 if source='app_records' then
  category:=item->>'collection';
  if category not in ('contractors','emergencyPlans','emergencyResources','incidents','inductionQuestions','inductionRecords','industrialHygieneSamples','jobCards','kpiStaffComplement','kpiSuggestions','kpiThresholds','kpiWorkHours','manualHazards','manualRiskAssessments','mockDrills','permitsToWork','ppeInspections','ppeIssuances','ppeItems','ppeJobRoleMatrix','ptwSupervisionRecords','riskRegisterEntries','sheMeetings','shePrograms','sheqAudits','similarExposureGroups','trainingCourses','trainingJobRoleMatrix','trainingRecords','userChecklistTemplates','wellnessPrograms') then return; end if;
 end if;
 item_id:=case when source='maintenance_work_history' then item->>'job_card_id' else item->>'id' end;
 org:=nullif(item->>'organization_id','')::uuid;
 if source in ('investigation_entries','investigation_audit') then
  select organization_id into org from public.incident_investigations where id=(item->>'investigation_id')::uuid;
  if org is null then
   select organization_id into org from public.mimo_record_index_queue where source_type=source and record_id=item_id limit 1;
  end if;
 end if;
 perform ai_private.enqueue_mimo_record(org,source,category,item_id);
end $$;
revoke all on function ai_private.queue_mimo_record_row(text,jsonb) from public,anon,authenticated;
