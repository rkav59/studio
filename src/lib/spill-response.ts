import { z } from "zod";

export const spillStages = {
  assessing: "Assessment pending",
  ongoing: "Release ongoing",
  contained: "Contained · recovery pending",
  complete: "Response and recovery complete",
};

export const spillPathways = {
  unknown: "Unknown",
  on_site: "On-site surface",
  soil: "Soil or ground",
  drain: "Drain or sewer",
  water: "Surface water",
  multiple: "Multiple pathways",
  none: "No environmental pathway identified",
};

export const spillResponseSchema = z.object({
  material: z.string().trim().max(160),
  quantity: z.string().trim().max(80),
  pathway: z.enum(["unknown", "on_site", "soil", "drain", "water", "multiple", "none"]),
  stage: z.enum(["assessing", "ongoing", "contained", "complete"]),
  immediateActions: z.string().trim().max(2000),
  notifications: z.string().trim().max(1500),
  recovery: z.string().trim().max(2000),
});

export type SpillResponse = z.infer<typeof spillResponseSchema>;

export const emptySpillResponse: SpillResponse = {
  material: "", quantity: "", pathway: "unknown", stage: "assessing", immediateActions: "", notifications: "", recovery: "",
};

export function spillResponsesMatch(first?: SpillResponse | null, second?: SpillResponse | null) {
  if (!first || !second) return !first && !second;
  const fields = Object.keys(emptySpillResponse) as (keyof SpillResponse)[];
  return fields.every(field => first[field] === second[field]);
}

export function validateSpillClosure(
  fields: { isEnvironmentalSpill: boolean; spillResponse: SpillResponse; status: string },
  context: z.RefinementCtx,
) {
  if (!fields.isEnvironmentalSpill || fields.status !== "Closed") return;
  if (fields.spillResponse.stage !== "complete") {
    context.addIssue({ code: "custom", path: ["spillResponse", "stage"], message: "Complete the spill response before closing the incident." });
  }
  if (!fields.spillResponse.recovery) {
    context.addIssue({ code: "custom", path: ["spillResponse", "recovery"], message: "Record the recovery outcome before closing the incident." });
  }
}

export function spillResponseRows(response: SpillResponse): [string, string][] {
  return [
    ["Response status", spillStages[response.stage]],
    ["Material", response.material || "Unknown"],
    ["Estimated quantity and unit", response.quantity || "Unknown"],
    ["Affected pathway", spillPathways[response.pathway]],
    ["Immediate actions", response.immediateActions || "Not recorded"],
    ["Notifications", response.notifications || "Not recorded"],
    ["Recovery and follow-up", response.recovery || "Not recorded"],
  ];
}
