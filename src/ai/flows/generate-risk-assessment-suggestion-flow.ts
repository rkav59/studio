
'use server';
/**
 * @fileOverview A legacy action contract for generating AI-driven risk assessment suggestions.
 *
 * - generateRiskAssessmentSuggestion - A function that suggests potential risks, controls, and assessment methods.
 * - RiskAssessmentSuggestionInput - The input type for the function.
 * - RiskAssessmentSuggestionOutput - The return type for the function.
 */




import {z} from "zod";
import type { RiskAssessmentMethod } from '@/lib/types';
import { riskAssessmentMethodsList, type DescriptiveRiskAssessmentMethod } from '@/lib/risk-assessment-config';


const RiskAssessmentSuggestionInputSchema = z.object({
  activityDescription: z
    .string()
    .describe('A detailed description of the activity or process being assessed.'),
  identifiedHazards: z
    .string()
    .describe('A list or summary of already identified potential hazards related to the activity.'),
  preferredMethod: z
    .string()
    .optional()
    .describe('User-preferred risk assessment method. The AI should consider this but still recommend the most suitable method overall.'),
});
export type RiskAssessmentSuggestionInput = z.infer<typeof RiskAssessmentSuggestionInputSchema>;

const RiskAssessmentSuggestionOutputSchema = z.object({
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
export type RiskAssessmentSuggestionOutput = z.infer<typeof RiskAssessmentSuggestionOutputSchema>;

export async function generateRiskAssessmentSuggestion(input: RiskAssessmentSuggestionInput, accessToken: string): Promise<RiskAssessmentSuggestionOutput> { throw new Error("Use the authenticated OpenAI drafting endpoint in SHEiQpro."); }

// Extract just the names for the prompt
const methodNamesForPrompt = (riskAssessmentMethodsList as DescriptiveRiskAssessmentMethod[]).map(method => method.name);
