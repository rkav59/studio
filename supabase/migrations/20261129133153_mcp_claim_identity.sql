alter policy mcp_own_profile on public.profiles using (id = ((current_setting('request.jwt.claims',true)::jsonb)->>'sub')::uuid and active and role in ('admin','she_officer','she_rep'));
alter policy mcp_operational_records on public.app_records using (
 owner_id = ((current_setting('request.jwt.claims',true)::jsonb)->>'sub')::uuid
 and organization_id = (select public.current_organization())
 and exists(select 1 from public.profiles p where p.id = ((current_setting('request.jwt.claims',true)::jsonb)->>'sub')::uuid and p.active and p.role in ('admin','she_officer','she_rep'))
 and collection in ('incidents','manualHazards','manualRiskAssessments','riskRegisterEntries','sheqAudits','contractors','jobCards','permitsToWork','ptwSupervisionRecords','emergencyPlans','emergencyResources','mockDrills','sheMeetings','shePrograms','trainingCourses','trainingJobRoleMatrix','trainingRecords','ppeItems','ppeInspections','ppeJobRoleMatrix','kpiWorkHours','kpiStaffComplement','userChecklistTemplates')
);
