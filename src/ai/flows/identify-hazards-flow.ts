
'use server';
/**
 * @fileOverview A legacy action contract for identifying potential hazards based on an activity description.
 *
 * - identifyHazards - A function that suggests potential hazards for a given activity.
 * - IdentifyHazardsInput - The input type for the function.
 * - IdentifyHazardsOutput - The return type for the function.
 */




import {z} from "zod";

const IdentifyHazardsInputSchema = z.object({
  activityDescription: z
    .string()
    .describe('A detailed description of the activity or process for which hazards need to be identified.'),
});
export type IdentifyHazardsInput = z.infer<typeof IdentifyHazardsInputSchema>;

const IdentifyHazardsOutputSchema = z.object({
  identifiedHazards: z
    .string()
    .describe('A list of potential hazards associated with the described activity. Each hazard should be clearly described. Present as a multi-line string or comma-separated list.'),
});
export type IdentifyHazardsOutput = z.infer<typeof IdentifyHazardsOutputSchema>;

export async function identifyHazards(input: IdentifyHazardsInput, accessToken: string): Promise<IdentifyHazardsOutput> { throw new Error("Use the authenticated OpenAI drafting endpoint in SHEiQpro."); }
