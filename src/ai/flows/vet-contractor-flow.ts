
'use server';
/**
 * @fileOverview A legacy action contract for providing an AI-assisted vetting recommendation for a contractor.
 *
 * - vetContractor - A function that analyzes historical performance data and suggests a vetting status.
 * - VetContractorInput - The input type for the function.
 * - VetContractorOutput - The return type for the function.
 */




import {z} from "zod";
import type { ContractorVettingStatus } from '@/lib/types';

// Define Zod schemas for input and output
const vettingStatusesForSchema: [ContractorVettingStatus, ...ContractorVettingStatus[]] = ['Approved', 'Pending', 'Rejected', 'Requires Review'];

const VetContractorInputSchema = z.object({
  supportingEvidence: z.string().optional(),
  contractorName: z.string().describe('The name of the contractor being vetted.'),
  tradeOrService: z.string().describe('The trade or service the contractor provides.'),
  ptwSummary: z.object({
    total: z.number(),
    closed: z.number(),
    expired: z.number(),
    cancelled: z.number(),
  }).describe('A summary of the contractor\'s Permit-to-Work history.'),
  jobCardSummary: z.object({
    total: z.number(),
    completed: z.number(),
    cancelled: z.number(),
  }).describe('A summary of the contractor\'s Job Card history.'),
  supervisionSummary: z.object({
    excellent: z.number(),
    good: z.number(),
    fair: z.number(),
    poor: z.number(),
    total: z.number(),
  }).describe('A summary of performance ratings from on-site supervision records.'),
});

const VetContractorOutputSchema = z.object({
  overallAssessment: z.string().describe('A concise, one-sentence overall assessment of the contractor\'s safety performance.'),
  positivePoints: z.array(z.string()).describe('A list of positive observations from the data.'),
  areasForConcern: z.array(z.string()).describe('A list of potential concerns or red flags from the data.'),
  suggestedVettingStatus: z.enum(vettingStatusesForSchema).describe('The AI\'s recommended vetting status based on the analysis.'),
  recommendationReasoning: z.string().describe('A brief explanation for the suggested vetting status.'),
});

export type VetContractorInput = z.infer<typeof VetContractorInputSchema>;
export type VetContractorOutput = z.infer<typeof VetContractorOutputSchema>;

// Exported wrapper function
export async function vetContractor(input: VetContractorInput, accessToken: string): Promise<VetContractorOutput> { throw new Error("Use the authenticated OpenAI drafting endpoint in SHEiQpro."); }
