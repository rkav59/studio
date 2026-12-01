
'use server';
/**
 * @fileOverview A legacy action contract for generating recommendations for an underperforming KPI.
 *
 * - generateKpiRecommendation - A function that takes KPI details and returns improvement suggestions.
 * - KpiRecommendationInput - The input type for the function.
 * - KpiRecommendationOutput - The return type for the function.
 */




import {z} from "zod";
import type { KpiRecommendationInput as KpiRecommendationInputType, KpiRecommendationOutput as KpiRecommendationOutputType } from '@/lib/types';

const KpiRecommendationInputSchema = z.object({
  kpiKey: z.string().describe("The unique key or code for the KPI."),
  kpiTitle: z.string().describe("The user-friendly title of the KPI."),
  currentValue: z.union([z.number(), z.string()]).describe("The current measured value of the KPI."),
  thresholdValue: z.coerce.number().describe("The target or threshold value for this KPI."),
  targetDirection: z.enum(['above', 'below']).describe("Indicates if a higher value is better ('above') or a lower value is better ('below') for this KPI."),
  kpiDefinition: z.string().describe("A brief definition explaining what the KPI measures."),
  kpiRelevance: z.string().describe("A brief explanation of why this KPI is important for SHEQ performance."),
});

const KpiRecommendationOutputSchema = z.object({
  suggestedActions: z.array(z.string()).describe("A list of 3-5 concise, actionable recommendations to improve the KPI. Each recommendation should be a separate string in the array."),
  reasoning: z.string().describe("A brief overall reasoning explaining why these actions are suggested for this specific KPI and its current performance."),
});

export async function generateKpiRecommendation(input: KpiRecommendationInputType, accessToken: string): Promise<KpiRecommendationOutputType> { throw new Error("Use the authenticated OpenAI drafting endpoint in SHEiQpro."); }
