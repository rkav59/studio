// src/ai/flows/generate-safety-recommendation.ts
'use server';

/**
 * @fileOverview This file defines a legacy action contract for generating AI-driven safety recommendations.
 *
 * - generateSafetyRecommendation - A function that generates safety recommendations based on incident logs and inspection data.
 * - SafetyRecommendationInput - The input type for the generateSafetyRecommendation function.
 * - SafetyRecommendationOutput - The return type for the generateSafetyRecommendation function.
 */




import {z} from "zod";

const SafetyRecommendationInputSchema = z.object({
  incidentLogs: z
    .string()
    .optional()
    .describe('Optional incident context, only when explicitly supplied.'),
  incidentDetails: z.string().optional().describe("Factual incident details and supporting evidence for analysis."),
  inspectionData: z
    .string()
    .optional()
    .describe('Optional inspection context supplied by legacy callers.'),
  country: z
    .string()
    .describe('The country where the safety recommendations will be applied.'),
  siteLocation: z
    .string()
    .describe('The specific site or location within the country for which recommendations are sought.'),
});

export type SafetyRecommendationInput = z.infer<typeof SafetyRecommendationInputSchema>;

const SafetyRecommendationOutputSchema = z.object({
  recommendations: z
    .string()
    .describe('A list of safety recommendations based on the incident logs, inspection data, country, and site/location.'),
});

export type SafetyRecommendationOutput = z.infer<typeof SafetyRecommendationOutputSchema>;

export async function generateSafetyRecommendation(input: SafetyRecommendationInput, accessToken: string): Promise<SafetyRecommendationOutput> { throw new Error("Use the authenticated OpenAI drafting endpoint in SHEiQpro."); }
