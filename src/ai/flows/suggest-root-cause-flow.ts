
'use server';
/**
 * @fileOverview A legacy action contract for suggesting potential root causes for an incident.
 *
 * - suggestRootCause - A function that takes incident details and investigation findings to suggest root causes.
 * - SuggestRootCauseInput - The input type for the function.
 * - SuggestRootCauseOutput - The return type for the function.
 */




import {z} from "zod";
import type { SuggestRootCauseInput as SuggestRootCauseInputType, SuggestRootCauseOutput as SuggestRootCauseOutputType } from '@/lib/types';


const SuggestRootCauseInputSchema = z.object({
  incidentDescription: z
    .string()
    .describe('A description of the incident that occurred. This could be the investigation title or a brief summary of the event.'),
  summaryOfFindings: z
    .string()
    .describe('The summary of findings from the investigation so far. This provides context to the AI.'),
});
export type SuggestRootCauseInput = z.infer<typeof SuggestRootCauseInputSchema>;

const SuggestRootCauseOutputSchema = z.object({
  suggestedRootCauses: z
    .string()
    .describe('A list of potential root causes suggested by the AI, based on the provided information. Each distinct suggestion should ideally be on a new line or clearly separated.'),
});
export type SuggestRootCauseOutput = z.infer<typeof SuggestRootCauseOutputSchema>;

export async function suggestRootCause(input: SuggestRootCauseInputType, accessToken: string): Promise<SuggestRootCauseOutputType> { throw new Error("Use the authenticated OpenAI drafting endpoint in SHEiQpro."); }
