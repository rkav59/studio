import { z } from "zod";
import * as schemas from "./draft-schemas";

export const draftTasks = {
  generateSheInductionGuide: { title: "Create a site-specific SHE induction guide from an uploaded source", schema: z.object({ title: z.string().min(1).max(200), guideMarkdown: z.string().min(100).max(60000), reviewNotes: z.string().max(4000) }), example: { title: "Custom SHE induction", guideMarkdown: "# Site induction\n\nSource-supported lessons for employees, visitors and contractors. Confirm the actual emergency arrangements and responsible site contacts before using this draft.", reviewNotes: "Missing site information and items requiring SHE Officer review." } },
  identifyHazards: { title: "Identify hazards", schema: schemas.IdentifyHazardsOutputSchema, example: { identifiedHazards: "Draft hazards, one per line" } },
  generateRiskAssessmentSuggestion: { title: "Draft risk assessment", schema: schemas.RiskAssessmentSuggestionOutputSchema, example: { potentialRisks: "Draft risks", recommendedControls: { elimination: [], substitution: [], engineering: [], administrative: [], ppe: [] }, suggestedMethod: "JSA" } },
  suggestRootCause: { title: "Explore root causes", schema: schemas.SuggestRootCauseOutputSchema, example: { suggestedRootCauses: "Potential causes requiring investigation" } },
  generateSafetyRecommendation: { title: "Ask Mimo for incident findings and recommendations", schema: schemas.SafetyRecommendationOutputSchema, example: { recommendations: "Draft recommendations" } },
  generateDrillScenario: { title: "Draft emergency drill", schema: schemas.GenerateDrillScenarioOutputSchema, example: { suggestedScenario: "Draft scenario" } },
  generateKpiRecommendation: { title: "Review KPI performance", schema: schemas.KpiRecommendationOutputSchema, example: { suggestedActions: ["Draft action"], reasoning: "Evidence and limitations" } },
  generateLegalRegister: { title: "Research legal register", schema: schemas.GenerateLegalRegisterOutputSchema, example: { legalItems: [{ title: "Verified instrument title", type: "Act", summary: "Purpose", relevanceToSheq: "Relevance", issuingBody: "Issuer", jurisdiction: "Jurisdiction", keywords: [] }], disclaimer: "Verify each instrument with the issuing authority." } },
  generateSheReport: { title: "Draft management report", schema: schemas.SheReportOutputSchema, example: { reportContent: "Report in Markdown" } },
  analyzeSheqAuditData: { title: "Review audit findings", schema: schemas.AnalyzeAuditDataOutputSchema, example: { identifiedThemes: "Themes", capaEffectivenessObservations: "Observations", suggestedFocusAreas: "Focus areas", positiveObservations: "Strengths supported by evidence" } },
  vetContractor: { title: "Review contractor evidence", schema: schemas.VetContractorOutputSchema, example: { overallAssessment: "Draft assessment", positivePoints: [], areasForConcern: [], suggestedVettingStatus: "Requires Review", recommendationReasoning: "Evidence and limitations; a person decides approval." } },
  extractDocumentField: { title: "Extract document information for a field", schema: z.object({ extractedText: z.string(), found: z.boolean(), notes: z.string() }), example: { extractedText: "Relevant facts from the document", found: true, notes: "Only source-supported information." } },
  convertDocument: { title: "Transcribe a document to Markdown", schema: z.object({markdown:z.string().min(1),warning:z.string()}), example:{markdown:"Source document transcribed in Markdown",warning:"Unreadable content or omissions"} },
  askMimo: { title: "Draft SHE materials", schema: z.object({ draft: z.string() }), example: { draft: "Draft in Markdown" } },
} as const;
export type DraftTask = keyof typeof draftTasks;
export function isDraftTask(value: unknown): value is DraftTask { return typeof value === "string" && Object.hasOwn(draftTasks, value); }
export function parseAiDraft(task: DraftTask, text: string) {
  if (new TextEncoder().encode(text).length > 65536) throw new Error("The draft is too large (maximum 64 KB).");
  const clean = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return draftTasks[task].schema.parse(JSON.parse(clean));
}


