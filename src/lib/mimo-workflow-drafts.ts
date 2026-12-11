"use client";

import { z } from "zod";
import { draftTasks } from "@/ai/draft-tasks";
import { getSupabase } from "@/lib/supabase/client";

export const mimoDraftKinds = z.enum(["risk", "audit", "contractor", "drill"]);
export type MimoDraftKind = z.infer<typeof mimoDraftKinds>;
export const mimoDraftId = z.string().uuid();

const outputs = {
  risk: draftTasks.generateRiskAssessmentSuggestion.schema,
  audit: draftTasks.analyzeSheqAuditData.schema,
  contractor: draftTasks.vetContractor.schema,
  drill: draftTasks.generateDrillScenario.schema,
};

export const mimoDraftTitles = {
  risk: "Risk assessment draft",
  audit: "SHEQ audit insights",
  contractor: "Contractor vetting review",
  drill: "Emergency drill scenario",
};

export const mimoDrillType = z.enum(["Evacuation", "Fire", "Medical", "Spill", "Security", "Tabletop", "Other"]);
const draftRow = z.object({
  id: mimoDraftId, kind: mimoDraftKinds, title: z.string(), target_id: z.string().nullable(),
  form_data: z.object({ activity: z.string().optional(), hazards: z.string().optional(), drillName: z.string().optional(), drillType: mimoDrillType.optional(), sampled: z.boolean().optional() }),
  output: z.unknown(), created_at: z.string(),
});
export type MimoWorkflowDraft = z.infer<typeof draftRow>;

export async function saveMimoWorkflowDraft(draft: MimoWorkflowDraft, ownerId: string, organizationId: string) {
  const { created_at, ...fields } = draftRow.parse(draft);
  const { error } = await getSupabase().from("mimo_workflow_drafts").upsert({
    ...fields, output: outputs[draft.kind].parse(draft.output), owner_id: ownerId, organization_id: organizationId,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw Error("Could not save your draft. Check access and try again.");
}

export async function getMimoWorkflowDraft(id: string) {
  const { data, error } = await getSupabase().from("mimo_workflow_drafts").select("*").eq("id", mimoDraftId.parse(id)).single();
  if (error) throw Error("This draft is unavailable in your workspace.");
  const draft = draftRow.parse(data);
  return { ...draft, output: outputs[draft.kind].parse(draft.output) };
}

export async function listMimoWorkflowDrafts(page: number) {
  const size = 12;
  const { data, error, count } = await getSupabase().from("mimo_workflow_drafts").select("id,kind,title,target_id,created_at", { count: "exact" })
    .order("created_at", { ascending: false }).order("id").range(page * size, page * size + size - 1);
  if (error) throw Error("Could not load your saved drafts.");
  return { rows: z.array(draftRow.pick({ id: true, kind: true, title: true, target_id: true, created_at: true })).parse(data), count: count ?? 0, size };
}

export function mimoDraftTarget(draft: Pick<MimoWorkflowDraft, "kind" | "id" | "target_id">) {
  const params = new URLSearchParams({ mimoDraft: draft.id });
  switch (draft.kind) {
    case "risk": return "/risk-management/assessments/new?" + params;
    case "drill": return "/emergency-preparedness/drills/new?" + params;
    case "contractor":
      return draft.target_id ? "/contractor-safety/contractors/edit/" + encodeURIComponent(draft.target_id) + "?" + params : null;
    case "audit":
      if (!draft.target_id) return null;
      params.set("audit", draft.target_id);
      return "/sheq-audit/capa?" + params;
  }
}

export function downloadMimoWorkflowDraft(draft: MimoWorkflowDraft) {
  const blob = new Blob([`# ${draft.title}\n\nReviewed AI draft. Verify against site conditions and records before use.\n\n`, draft.form_data.sampled ? "The draft uses a sample of detailed findings. Counts cover the selected audit.\n\n" : "", mimoDraftText(draft)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "SHEiQpro-Mimo-" + draft.kind + ".md";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const block = (title: string, text?: string) => text?.trim() ? "## " + title + "\n" + text.trim() : "";
const bullets = (items?: string[]) => items?.filter(Boolean).map(item => "- " + item).join("\n");

export function mimoDraftText(draft: MimoWorkflowDraft) {
  switch (draft.kind) {
    case "risk": {
      const result = outputs.risk.parse(draft.output);
      const controls = result.recommendedControls;
      return [block("Activity", draft.form_data.activity), block("Known hazards", draft.form_data.hazards),
        block("Potential risks", result.potentialRisks), block("Suggested method", result.suggestedMethod),
        block("Elimination", bullets(controls.elimination)), block("Substitution", bullets(controls.substitution)),
        block("Engineering controls", bullets(controls.engineering)), block("Administrative controls", bullets(controls.administrative)),
        block("Personal protective equipment", bullets(controls.ppe))].filter(Boolean).join("\n\n");
    }
    case "audit": {
      const result = outputs.audit.parse(draft.output);
      return [block("Themes", result.identifiedThemes), block("Corrective action observations", result.capaEffectivenessObservations),
        block("Recommended focus areas", result.suggestedFocusAreas), block("Positive observations", result.positiveObservations)].filter(Boolean).join("\n\n");
    }
    case "contractor": {
      const result = outputs.contractor.parse(draft.output);
      return [block("Assessment", result.overallAssessment), block("Positive points", bullets(result.positivePoints)),
        block("Areas of concern", bullets(result.areasForConcern)), block("AI suggested status (advisory)", result.suggestedVettingStatus),
        block("Reasoning", result.recommendationReasoning)].filter(Boolean).join("\n\n");
    }
    case "drill": return outputs.drill.parse(draft.output).suggestedScenario;
  }
}

export function mimoDrillScenario(draft: MimoWorkflowDraft) {
  return outputs.drill.parse(draft.output).suggestedScenario;
}

export function mimoAuditFocus(draft: MimoWorkflowDraft) {
  return outputs.audit.parse(draft.output).suggestedFocusAreas;
}

export function mimoRiskAssessment(draft: MimoWorkflowDraft) {
  return outputs.risk.parse(draft.output);
}
