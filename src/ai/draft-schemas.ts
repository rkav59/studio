import { z } from "zod";
import type { ContractorVettingStatus } from "@/lib/types";
export const AnalyzeAuditDataOutputSchema = z.object({
  identifiedThemes: z.string().describe("Common themes or recurring patterns observed across non-conformances and failed checklist items. Each distinct theme should be listed on a new line. Be concise but descriptive."),
  capaEffectivenessObservations: z.string().describe("Observations regarding the status and potential effectiveness of corrective and preventive actions. For example, comment on the ratio of open to completed CAPAs, or if many are overdue."),
  suggestedFocusAreas: z.string().describe("Specific areas or topics that might require more attention, training, or systemic improvement based on the analysis of the provided data. List each area on a new line."),
  positiveObservations: z.string().optional().describe("Any positive observations or potential strengths that can be inferred from the audit data summary, if apparent."),
});
export const GenerateDrillScenarioOutputSchema = z.object({
  suggestedScenario: z
    .string()
    .describe('A detailed and realistic drill scenario suggestion. It should be a few sentences to a short paragraph, suitable for initiating a mock drill.'),
});
export const KpiRecommendationOutputSchema = z.object({
  suggestedActions: z.array(z.string()).describe("A list of 3-5 concise, actionable recommendations to improve the KPI. Each recommendation should be a separate string in the array."),
  reasoning: z.string().describe("A brief overall reasoning explaining why these actions are suggested for this specific KPI and its current performance."),
});
const LegalRegisterItemSchema = z.object({
    title: z.string().describe("The official title or name of the legal instrument or document."),
    type: z.enum(['Act', 'Regulation', 'Policy', 'Framework', 'Guideline', 'Code of Practice', 'Other']).describe("The type of legal instrument (e.g., Act, Regulation)."),
    summary: z.string().describe("A concise summary of the legal item's purpose and key provisions relevant to SHEQ."),
    relevanceToSheq: z.string().describe("Specific relevance of this item to Safety, Health, Environment, and/or Quality management."),
    issuingBody: z.string().optional().describe("The governmental or regulatory body that issued this item (e.g., Ministry of Labour, EPA)."),
    jurisdiction: z.string().optional().describe("The jurisdiction this item applies to (e.g., National, State/Provincial, Local)."),
    keywords: z.array(z.string()).optional().describe("A few keywords related to this legal item (e.g., 'Workplace Safety', 'Hazardous Waste', 'Machinery Guarding').")
});
export const GenerateLegalRegisterOutputSchema = z.object({
  legalItems: z.array(LegalRegisterItemSchema).describe("A list of key legal and regulatory items relevant to SHEQ for the specified country and industry."),
  disclaimer: z.string().describe("A standard disclaimer stating that this is an AI-generated list for informational purposes and professional legal advice should be sought for compliance."),
});
export const RiskAssessmentSuggestionOutputSchema = z.object({
  potentialRisks: z
    .string()
    .describe('A detailed list of potential risks associated with the described activity and hazards. Each risk should be clearly explained and listed on a new line.'),
  recommendedControls: z.object({
    elimination: z.array(z.string()).optional().describe("Specific control measures for Elimination, if any. Each measure as a string."),
    substitution: z.array(z.string()).optional().describe("Specific control measures for Substitution, if any. Each measure as a string."),
    engineering: z.array(z.string()).optional().describe("Specific control measures for Engineering Controls, if any. Each measure as a string."),
    administrative: z.array(z.string()).optional().describe("Specific control measures for Administrative Controls, if any. Each measure as a string."),
    ppe: z.array(z.string()).optional().describe("Specific control measures for Personal Protective Equipment (PPE), if any. Each measure as a string.")
  }).describe("Recommended control measures categorized by the hierarchy of controls. Provide lists of specific, actionable control measures for each applicable category. If a category has no specific measures, the list can be empty or the key omitted."),
  suggestedMethod: z
    .string()
    .describe('The name of a suitable risk assessment methodology (e.g., JSA, HAZOP, FMEA, What-If). Choose from common SHEQ methodologies.')
});
export const SafetyRecommendationOutputSchema = z.object({
  recommendations: z
    .string()
    .describe('Draft findings and practical recommendations based on the supplied incident details and evidence. Present a full incident analysis report with Markdown sections Reported facts, Sequence of events, Findings and potential causes, Recommendations, and Missing information and follow-up; distinguish source facts from tentative analysis.'),
});
export const SheReportOutputSchema = z.object({
  reportContent: z
    .string()
    .describe('The full textual content of the generated SHE report summary, formatted with markdown for readability (e.g., headings, bullet points).'),
});
export const IdentifyHazardsOutputSchema = z.object({
  identifiedHazards: z
    .string()
    .describe('A list of potential hazards associated with the described activity. Each hazard should be clearly described. Present as a multi-line string or comma-separated list.'),
});
export const SuggestRootCauseOutputSchema = z.object({
  suggestedRootCauses: z
    .string()
    .describe('A list of potential root causes suggested by the AI, based on the provided information. Each distinct suggestion should ideally be on a new line or clearly separated.'),
});
const vettingStatusesForSchema: [ContractorVettingStatus, ...ContractorVettingStatus[]] = ['Approved', 'Pending', 'Rejected', 'Requires Review'];
export const VetContractorOutputSchema = z.object({
  overallAssessment: z.string().describe('A concise, one-sentence overall assessment of the contractor\'s safety performance.'),
  positivePoints: z.array(z.string()).describe('A list of positive observations from the data.'),
  areasForConcern: z.array(z.string()).describe('A list of potential concerns or red flags from the data.'),
  suggestedVettingStatus: z.enum(vettingStatusesForSchema).describe('The AI\'s recommended vetting status based on the analysis.'),
  recommendationReasoning: z.string().describe('A brief explanation for the suggested vetting status.'),
});
