create index capa_created_by on public.audit_capas(created_by);
create index capa_lead on public.audit_capas(lead_id);
create index capa_reviewer on public.audit_capas(reviewer_id);
create index capa_action_assignee on public.audit_capa_actions(assignee_id,capa_id);
create index capa_evidence_uploader on public.audit_capa_evidence(uploaded_by);
create index capa_history_actor on public.audit_capa_history(actor_id,capa_id);
