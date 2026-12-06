export const contractorJobStatuses = ["Onboarding", "Ongoing", "Pending handover", "Complete"] as const;
export type ContractorJobStatus = typeof contractorJobStatuses[number];
export const onboardingChecks = [
  { id: "scope", label: "Work scope and site conditions agreed", mandatory: true },
  { id: "risk", label: "Task risk assessment and method statement reviewed", mandatory: true },
  { id: "competency", label: "Personnel competency and training evidence reviewed", mandatory: true },
  { id: "emergency", label: "Emergency arrangements and site rules briefed", mandatory: true },
  { id: "equipment", label: "PPE and equipment arrangements checked", mandatory: true },
  { id: "insurance", label: "Insurance and statutory documents checked where applicable", mandatory: false },
] as const;
export type OnboardingCheck = { id: string; label: string; mandatory: boolean; result: "Pending" | "Complete" | "Not applicable"; reference: string };
export type ContractorOnboarding = {
  scopeOfWork: string; workSite: string; siteSupervisor: string; contractorRepresentative: string;
  plannedStart: string; plannedEnd: string; notes: string; checks: OnboardingCheck[];
  completedAt?: string; completedBy?: string;
};
export type ContractorJobEvent = {
  action: string; from: string | null; to: ContractorJobStatus; actor: string; actorId: string; at: string;
  reason?: string; handoverReceivedBy?: string; handoverReference?: string; previousOnboarding?: ContractorOnboarding;
};
export const onboardingHref = (id: string) => "/contractor-safety/onboarding/" + encodeURIComponent(id);
export function jobStatusLabel(status: unknown): string {
  return contractorJobStatuses.includes(status as ContractorJobStatus) ? String(status) : "Status not recorded";
}
export function nextJobStatuses(status?: ContractorJobStatus): readonly ContractorJobStatus[] {
  if (!status) return contractorJobStatuses;
  return ({ Onboarding: [], Ongoing: ["Pending handover"], "Pending handover": ["Complete", "Ongoing"], Complete: ["Onboarding", "Pending handover"] } as const)[status];
}
export function blankOnboarding(existing?: Partial<ContractorOnboarding>): ContractorOnboarding {
  return { scopeOfWork: existing?.scopeOfWork ?? "", workSite: existing?.workSite ?? "", siteSupervisor: existing?.siteSupervisor ?? "", contractorRepresentative: existing?.contractorRepresentative ?? "", plannedStart: existing?.plannedStart ?? "", plannedEnd: existing?.plannedEnd ?? "", notes: existing?.notes ?? "", checks: onboardingChecks.map(c => ({ ...c, result: existing?.checks?.find(a => a.id === c.id)?.result ?? "Pending", reference: existing?.checks?.find(a => a.id === c.id)?.reference ?? "" })) };
}
export function onboardingProblems(data: ContractorOnboarding, contractor: { vettingStatus?: string; inductionCompleted?: boolean; inductionDate?: string }): string[] {
  const problems: string[] = [];
  for (const [key, label] of [["scopeOfWork", "work scope"], ["workSite", "work site"], ["siteSupervisor", "site supervisor"], ["contractorRepresentative", "contractor representative"], ["plannedStart", "planned start date"]] as const) if (!data[key].trim()) problems.push("Enter the " + label + ".");
  if (data.plannedStart && data.plannedEnd && data.plannedEnd < data.plannedStart) problems.push("The planned end date must follow the start date.");
  if (contractor.vettingStatus !== "Approved") problems.push("Approve contractor vetting before completing onboarding.");
  if (!contractor.inductionCompleted || !contractor.inductionDate || !Number.isFinite(Date.parse(contractor.inductionDate))) problems.push("Record completed safety induction with a valid date.");
  for (const check of onboardingChecks) {
    const answer = data.checks.find(c => c.id === check.id);
    if (!answer || answer.result === "Pending" || (check.mandatory && answer.result !== "Complete") || !answer.reference.trim()) problems.push("Complete and reference: " + check.label + ".");
  }
  return problems;
}
