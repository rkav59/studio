"use client";

import { listCapas } from "@/lib/audit-capa";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, RECORD_MUTATION_EVENT } from "@/lib/supabase/records";
import { toIso } from "@/lib/supabase/serialization";
import { buildHubActionItems, type HubActionData, type InvestigationActionRecord, type InvestigationReviewRecord } from "@/lib/hub-actions";
import type { Contractor, ManualRiskAssessment, MockDrill, PermitToWork, RiskRegisterEntry, SheMeeting, SheqAudit } from "@/lib/types";

const emptyData = (): HubActionData => ({
  meetings: [], drills: [], assessments: [], riskRegister: [], audits: [], permits: [], contractors: [],
  investigationActions: [], investigationReviews: [],
});

async function readRecords<T>(name: string) {
  const result = await getDocs(collection(db, name));
  return result.docs.map(row => ({ ...row.data(), id: row.id }) as T);
}

function optionalDate(value: unknown) {
  try { return value == null ? undefined : toIso(value); }
  catch { return undefined; }
}

export function useWorkspaceActions(enabled = true) {
  const { userProfile: profile } = useAuth();
  const cache = useQueryClient();
  const key = ["workspace-actions", profile?.organizationId, profile?.id, profile?.role];
  const query = useQuery({
    queryKey: key,
    enabled: enabled && !!profile && profile.role !== "visitor",
    refetchInterval: 60_000,
    staleTime: 30_000,
    queryFn: async () => {
      const data = emptyData();
      const warnings: string[] = [];
      const loads = await Promise.allSettled([
        readRecords<SheMeeting>("sheMeetings"), readRecords<MockDrill>("mockDrills"),
        readRecords<ManualRiskAssessment>("manualRiskAssessments"), readRecords<RiskRegisterEntry>("riskRegisterEntries"),
        readRecords<SheqAudit>("sheqAudits"), readRecords<PermitToWork>("permitsToWork"), readRecords<Contractor>("contractors"),
      ]);
      const fields = ["meetings", "drills", "assessments", "riskRegister", "audits", "permits", "contractors"] as const;
      loads.forEach((result, index) => {
        if (result.status === "fulfilled") (data[fields[index]] as unknown[]) = result.value;
        else warnings.push(fields[index]);
      });

      for (const meeting of data.meetings) for (const item of meeting.actionItems ?? []) item.dueDate = optionalDate(item.dueDate);
      for (const drill of data.drills) for (const item of drill.actionItems ?? []) item.dueDate = optionalDate(item.dueDate);
      for (const assessment of data.assessments) for (const control of assessment.additionalControls ?? []) control.dueDate = optionalDate(control.dueDate);
      for (const risk of data.riskRegister) risk.treatmentDueDate = optionalDate(risk.treatmentDueDate);
      for (const audit of data.audits) {
        audit.auditDate = optionalDate(audit.auditDate) ?? audit.auditDate;
        for (const item of audit.nonConformances ?? []) item.actionDueDate = optionalDate(item.actionDueDate);
      }
      for (const permit of data.permits) permit.startDate = optionalDate(permit.startDate) ?? permit.startDate;

      const [actions, reviews] = await Promise.allSettled([
        db.client.from("investigation_entries")
          .select("id,title,due_date,investigation_id,incident_investigations!inner(id,number,title,organization_id)")
          .eq("assignee_id", profile!.id).is("completed_at", null).in("kind", ["corrective", "preventive"])
          .eq("incident_investigations.organization_id", profile!.organizationId),
        db.client.from("incident_investigations")
          .select("id,number,title,due_date,reviewer_id").eq("organization_id", profile!.organizationId)
          .eq("status", "review").eq("reviewer_id", profile!.id),
      ]);
      if (actions.status === "fulfilled" && !actions.value.error) {
        data.investigationActions = (actions.value.data ?? []).map((row: any): InvestigationActionRecord => {
          const investigation = Array.isArray(row.incident_investigations) ? row.incident_investigations[0] : row.incident_investigations;
          return { id: row.id, title: row.title, due_date: row.due_date, investigation_id: row.investigation_id,
            investigation_title: investigation?.title ?? "Investigation", investigation_number: investigation?.number ?? 0 };
        });
      } else warnings.push("investigation actions");
      if (reviews.status === "fulfilled" && !reviews.value.error) data.investigationReviews = (reviews.value.data ?? []) as InvestigationReviewRecord[];
      else warnings.push("investigation reviews");

      try { data.capas = await listCapas(); } catch { warnings.push("audit CAPA"); }
      return { items: buildHubActionItems(data, profile!), warningCount: warnings.length };
    },
  });

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => { void cache.invalidateQueries({ queryKey: ["workspace-actions"] }); };
    window.addEventListener(RECORD_MUTATION_EVENT, refresh);
    return () => window.removeEventListener(RECORD_MUTATION_EVENT, refresh);
  }, [cache, enabled]);

  return query;
}
