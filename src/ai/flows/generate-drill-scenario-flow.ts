'use server';
/**
 * @fileOverview A legacy action contract for generating AI-driven mock drill scenarios.
 *
 * - generateDrillScenario - A function that suggests a drill scenario based on drill type and context.
 * - GenerateDrillScenarioInput - The input type for the function.
 * - GenerateDrillScenarioOutput - The return type for the function.
 */




import {z} from "zod";
import type { MockDrill } from '@/lib/types';

// Ensure all possible drill types from MockDrill are included
const drillTypesForSchema: [MockDrill['drillType'], ...MockDrill['drillType'][]] = ['Evacuation', 'Fire', 'Medical', 'Spill', 'Security', 'Tabletop', 'Other'];


const GenerateDrillScenarioInputSchema = z.object({
  currentScenario: z.string().optional(),
  drillType: z.enum(drillTypesForSchema).describe('The type of mock drill being planned.'),
  planName: z.string().optional().describe('Optional name of a linked emergency plan for context.'),
  planType: z.string().optional().describe('Optional type of the linked emergency plan (e.g., Evacuation, Fire Response).'),
  planScope: z.string().optional().describe('Optional scope/area covered by the linked emergency plan (e.g., Entire Facility, Warehouse B).'),
  currentDrillName: z.string().optional().describe('The current name or title entered for the drill, which might contain scope information.'),
});
export type GenerateDrillScenarioInput = z.infer<typeof GenerateDrillScenarioInputSchema>;

const GenerateDrillScenarioOutputSchema = z.object({
  suggestedScenario: z
    .string()
    .describe('A detailed and realistic drill scenario suggestion. It should be a few sentences to a short paragraph, suitable for initiating a mock drill.'),
});
export type GenerateDrillScenarioOutput = z.infer<typeof GenerateDrillScenarioOutputSchema>;

export async function generateDrillScenario(input: GenerateDrillScenarioInput, accessToken: string): Promise<GenerateDrillScenarioOutput> { throw new Error("Use the authenticated OpenAI drafting endpoint in SHEiQpro."); }
