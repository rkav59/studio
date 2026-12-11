import { MAX_AI_INPUT_BYTES } from "@/ai/model-config";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where } from "@/lib/supabase/records";
import type { AnalyzeAuditDataInput, SheqAudit, PermitToWork, JobCard, PtwSupervisionRecord } from "@/lib/types";
import type { VetContractorInput } from "@/ai/client";

export function summarizeAuditEvidence(audits: SheqAudit[], documentContext = ""): AnalyzeAuditDataInput {
  const completedAuditsForInsight = audits.filter(audit => audit.status === "Completed" || audit.status === "Closed");
  const nonConformanceDescriptions: string[] = [];
  const failedChecklistItemsText: string[] = [];
  const capaStatusCounts = { open: 0, inProgress: 0, completed: 0, overdue: 0 };
  const overallFindingsSummary: string[] = [];
  const overallRecommendationsSummary: string[] = [];

  completedAuditsForInsight.forEach(audit => {
    (audit.nonConformances || []).forEach(nc => {
      if (nc.description) nonConformanceDescriptions.push(nc.description);
      switch (nc.actionStatus || "Open") {
        case "Open": capaStatusCounts.open++; break;
        case "In Progress": capaStatusCounts.inProgress++; break;
        case "Completed": capaStatusCounts.completed++; break;
        case "Overdue": capaStatusCounts.overdue++; break;
      }
    });
    (audit.checklist || []).forEach(item => {
      if (item.status === 'Non-Compliant' && item.text) {
        failedChecklistItemsText.push(item.text);
      }
    });
    if (audit.overallFindings) overallFindingsSummary.push(audit.overallFindings);
    if (audit.recommendations) overallRecommendationsSummary.push(audit.recommendations);
  });
  
  return {
    totalAudits: audits.length,
    completedAuditsCount: completedAuditsForInsight.length,
    nonConformanceDescriptions,
    failedChecklistItemsText,
    capaStatusSummary: capaStatusCounts,
    overallFindingsSummary: [...overallFindingsSummary,documentContext].filter(Boolean),
    overallRecommendationsSummary: overallRecommendationsSummary.length > 0 ? overallRecommendationsSummary : undefined,
  };
}

export async function loadContractorVettingInput(userId: string, contractorId: string, contractorName: string, tradeOrService: string, supportingEvidence?: string): Promise<VetContractorInput> {
  const ptwQuery = query(collection(db, 'permitsToWork'), where("userId", "==", userId), where("contractorId", "==", contractorId));
  const ptwSnapshot = await getDocs(ptwQuery);
  const ptws = ptwSnapshot.docs.map(d => ({id: d.id, ...d.data()}) as PermitToWork);
  const ptwSummary = { total: ptws.length, closed: 0, expired: 0, cancelled: 0 };
  ptws.forEach(ptw => {
      if (ptw.status === 'Closed') ptwSummary.closed++;
      if (ptw.status === 'Expired') ptwSummary.expired++;
      if (ptw.status === 'Cancelled') ptwSummary.cancelled++;
  });

  const jobCardQuery = query(collection(db, 'jobCards'), where("userId", "==", userId), where("contractorId", "==", contractorId));
  const jobCardSnapshot = await getDocs(jobCardQuery);
  const jobCards = jobCardSnapshot.docs.map(d => d.data() as JobCard);
  const jobCardSummary = { total: jobCards.length, completed: 0, cancelled: 0 };
  jobCards.forEach(jc => {
      if (jc.status === 'Completed') jobCardSummary.completed++;
      if (jc.status === 'Cancelled') jobCardSummary.cancelled++;
  });
  
  let supervisionRecords: PtwSupervisionRecord[] = [];
  const ptwIds = ptws.map(p => p.id);
  if(ptwIds.length > 0) {
      const supervisionQuery = query(collection(db, 'ptwSupervisionRecords'), where("userId", "==", userId), where("ptwId", "in", ptwIds));
      const supervisionSnapshot = await getDocs(supervisionQuery);
      supervisionRecords = supervisionSnapshot.docs.map(d => d.data() as PtwSupervisionRecord);
  }
  const supervisionSummary = { excellent: 0, good: 0, fair: 0, poor: 0, total: supervisionRecords.length };
  supervisionRecords.forEach(sr => {
      const rating = sr.overallPerformanceRating.toLowerCase() as keyof typeof supervisionSummary;
      if (supervisionSummary.hasOwnProperty(rating)) {
          supervisionSummary[rating]++;
      }
  });
  
  return {
      contractorName,
      supportingEvidence: supportingEvidence?.slice(0, 3000),
      tradeOrService,
      ptwSummary,
      jobCardSummary,
      supervisionSummary,
  };
}

/** Preserve counts while sampling findings across the available evidence categories. */
export function boundAuditEvidence(input: AnalyzeAuditDataInput) {
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
  if (bytes(input) <= MAX_AI_INPUT_BYTES) return { input, omitted: false };

  const findings = input.overallFindingsSummary ?? [];
  const context = findings.at(-1);
  const bounded: AnalyzeAuditDataInput = {
    ...input,
    nonConformanceDescriptions: [],
    failedChecklistItemsText: [],
    overallFindingsSummary: context ? [context.slice(0, 1500)] : [],
    overallRecommendationsSummary: [],
  };
  const sources = [
    [input.nonConformanceDescriptions, bounded.nonConformanceDescriptions],
    [input.failedChecklistItemsText, bounded.failedChecklistItemsText],
    [findings.slice(0, -1), bounded.overallFindingsSummary!],
    [input.overallRecommendationsSummary ?? [], bounded.overallRecommendationsSummary!],
  ] as const;

  for (const [source, target] of sources) {
    const before = bytes(bounded);
    for (const entry of source) {
      target.push(entry.slice(0, 900));
      const size = bytes(bounded);
      if (size > MAX_AI_INPUT_BYTES || size - before > 2000) {
        target.pop();
        break;
      }
    }
  }
  return { input: bounded, omitted: true };
}
