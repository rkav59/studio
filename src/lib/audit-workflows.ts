import type { Incident } from "./types";

export function classificationState(incident: Partial<Incident>): string {
  return incident.classificationStatus === "Reviewed" ? "Reviewed" :
    incident.classificationStatus === "Awaiting classification" ? "Awaiting classification" : "Legacy classification — review required";
}
export function recordHref(category: string, id: string): string {
  return category === "maintenance_assets" ? "/maintenance?asset=" + encodeURIComponent(id)
    : "/records/" + encodeURIComponent(category) + "/" + encodeURIComponent(id);
}
export function checkoutAction(input: { loading: boolean; enabled: boolean; active?: boolean; trialAvailable?: boolean }) {
  if (input.loading) return { label:"Checking eligibility…", disabled:true };
  if (!input.enabled) return { label:"Checkout unavailable", disabled:true };
  if (input.active) return { label:"Manage subscription", disabled:false };
  if (typeof input.trialAvailable !== "boolean") return { label:"Eligibility unavailable", disabled:true };
  return { label:input.trialAvailable ? "Start 30-day trial" : "Subscribe now", disabled:false };
}
export function periodRows<T extends { date: string }>(rows: T[], start: string, end: string): T[] {
  const from = Date.parse(start + "T00:00:00Z"), until = Date.parse(end + "T23:59:59.999Z");
  return rows.filter(row => { const time = Date.parse(row.date); return time >= from && time <= until; });
}
export function inspectionOutcome(results: string[], mandatory: number[] = []) {
  const defects = results.filter(value => value === "Defect").length;
  const notApplicable = results.filter(value => value === "Not applicable").length;
  const unassessed = results.filter(value => !value).length;
  return { defects, notApplicable, unassessed, status: defects ? "Remove from service" : unassessed || mandatory.some(i => results[i] !== "Pass") || notApplicable === results.length ? "Incomplete — reviewer assessment required" : "Recorded — awaiting competent review" };
}

