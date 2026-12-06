import { recordTypes } from "@/lib/record-presentation";

export function recordAnchor(section: string, itemId?: string) {
  return "record-" + encodeURIComponent(section) + (itemId ? "-item-" + encodeURIComponent(itemId) : "");
}
export function recordHref(category: string, id: string, target?: { section?: string; itemId?: string; review?: boolean }) {
  if (category.startsWith("she_induction_")) return "/training-competence/she-induction?" + (category === "she_induction_bookings" ? "booking" : category === "she_induction_sessions" ? "session" : "guide") + "=" + encodeURIComponent(id);
  if (category === "pre_task_risk_assessments") return "/risk-management/pre-task/" + encodeURIComponent(id);
  if (category === "auditCapas") return "/sheq-audit/capa/" + encodeURIComponent(id);
  if (category === "maintenance_assets") return "/maintenance?asset=" + encodeURIComponent(id);
  const path = "/records/" + encodeURIComponent(category) + "/" + encodeURIComponent(id);
  return path + (target?.review ? "?review=1" : "") + (target?.section ? "#" + recordAnchor(target.section, target.itemId) : "");
}
export function reviewHref(category: string, id: string) {
  if (category === "sheqAudits") return "/sheq-audit/program?record=" + encodeURIComponent(id) + "&mode=review";
  if (category === "permitsToWork") return "/permit-to-work?record=" + encodeURIComponent(id) + "&mode=review";
  if (category === "contractors") return "/contractor-safety/contractors?record=" + encodeURIComponent(id) + "&mode=review";
  return recordHref(category, id, { review: true });
}
export function investigationHref(id: string, section = "Overview", entryId?: string) {
  return "/risk-management/investigations/" + encodeURIComponent(id) + "?section=" + encodeURIComponent(section)
    + (entryId ? "&entry=" + encodeURIComponent(entryId) + "#investigation-entry-" + encodeURIComponent(entryId) : "");
}
export const noticeHref = (id: string) => "/she-notifications/" + encodeURIComponent(id);

const references: Record<string, string> = {
  incidentId: "incidents", linkedIncidentId: "incidents", linkedHazardId: "manualHazards", hazardId: "manualHazards",
  riskAssessmentId: "manualRiskAssessments", linkedRiskAssessmentId: "manualRiskAssessments",
  riskRegisterEntryId: "riskRegisterEntries", auditId: "sheqAudits", sheqAuditId: "sheqAudits",
  meetingId: "sheMeetings", programId: "shePrograms", linkedProgramId: "shePrograms",
  contractorId: "contractors", ptwId: "permitsToWork", permitId: "permitsToWork", linkedPtwId: "permitsToWork",
  jobCardId: "jobCards", emergencyPlanId: "emergencyPlans", linkedPlanId: "emergencyPlans", planId: "emergencyPlans",
  drillId: "mockDrills", ppeItemId: "ppeItems", courseId: "trainingCourses",
  segId: "similarExposureGroups", userChecklistTemplateId: "userChecklistTemplates", assetId: "maintenance_assets",
};
export function relatedRecordHref(field: string, value: unknown) {
  const category = references[field];
  return category && typeof value === "string" && value.trim() ? recordHref(category, value) : null;
}
export function recordEditHref(category: string, id: string) {
  const register = recordTypes[category]?.register;
  return register && [
    "incidents", "manualHazards", "manualRiskAssessments", "riskRegisterEntries", "contractors", "permitsToWork", "jobCards", "emergencyPlans", "emergencyResources", "mockDrills", "ppeItems", "ppeIssuances", "ppeInspections", "ppeJobRoleMatrix", "trainingCourses", "trainingRecords", "trainingJobRoleMatrix", "industrialHygieneSamples", "similarExposureGroups", "wellnessPrograms", "sheMeetings", "shePrograms",
  ].includes(category) ? register + "/edit/" + encodeURIComponent(id) : null;
}
