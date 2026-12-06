import { Timestamp } from "@/lib/supabase/serialization";

export const recordTypes: Record<string, { label: string; register: string }> = {
  she_induction_bookings: { label: "SHE induction booking", register: "/training-competence/she-induction" },
  she_induction_sessions: { label: "SHE induction session", register: "/training-competence/she-induction" },
  she_induction_guides: { label: "SHE induction guide", register: "/training-competence/she-induction" },
  pre_task_risk_assessments: { label: "Pre-task risk assessment", register: "/risk-management/pre-task" },
  incidents: { label: "Incident report", register: "/risk-management/incidents" },
  manualHazards: { label: "Hazard report", register: "/risk-management/hazards" },
  manualRiskAssessments: { label: "Risk assessment", register: "/risk-management/assessments" },
  riskRegisterEntries: { label: "Risk register entry", register: "/risk-management/risk-register" },
  auditCapas: { label: "Audit CAPA", register: "/sheq-audit/capa" },
  sheqAudits: { label: "SHEQ audit", register: "/sheq-audit/program" },
  sheMeetings: { label: "SHE meeting", register: "/she-meetings/meetings" },
  shePrograms: { label: "SHE programme", register: "/she-meetings/programs" },
  contractors: { label: "Contractor record", register: "/contractor-safety/contractors" },
  permitsToWork: { label: "Permit to work", register: "/permit-to-work" },
  jobCards: { label: "Job card", register: "/job-cards" },
  ptwSupervisionRecords: { label: "PTW supervision record", register: "/permit-to-work" },
  emergencyPlans: { label: "Emergency plan", register: "/emergency-preparedness/plans" },
  emergencyResources: { label: "Emergency resource", register: "/emergency-preparedness/resources" },
  mockDrills: { label: "Emergency drill", register: "/emergency-preparedness/drills" },
  ppeItems: { label: "PPE item", register: "/ppe-management/items" },
  ppeIssuances: { label: "PPE issuance", register: "/ppe-management/issuances" },
  ppeInspections: { label: "PPE inspection", register: "/ppe-management/inspections" },
  ppeJobRoleMatrix: { label: "PPE role requirements", register: "/ppe-management/job-role-matrix" },
  trainingCourses: { label: "Training course", register: "/training-competence/courses" },
  trainingRecords: { label: "Training record", register: "/training-competence/records" },
  trainingJobRoleMatrix: { label: "Training role requirements", register: "/training-competence/job-role-matrix" },
  industrialHygieneSamples: { label: "Industrial hygiene sample", register: "/health-monitoring/ih-samples" },
  similarExposureGroups: { label: "Similar exposure group", register: "/health-monitoring/segs" },
  wellnessPrograms: { label: "Wellness programme", register: "/health-monitoring/wellness-programs" },
  kpiThresholds: { label: "KPI target", register: "/dashboard/kpi-settings" },
  userChecklistTemplates: { label: "Checklist template", register: "/checklist-templates" },
  medicalTestRecords: { label: "Medical record", register: "/health-monitoring" },
  environmental_readings: { label: "Environmental reading", register: "/environmental-monitoring" },
  maintenance_assets: { label: "Maintenance asset", register: "/maintenance" },
};
const labels: Record<string, string> = {
  timestamp: "Occurrence date and time", hazardDescription: "Observed hazard", activityDescription: "Work activity",
  dateIdentified: "Date identified", isRecordable: "Recordable incident", lostWorkDays: "Lost workdays",
  isFatality: "Fatality confirmed", reportingBasis: "Reporting basis", reviewedBy: "Reviewed by", reviewedAt: "Date reviewed",
  classificationStatus: "Classification review", ptwId: "Permit reference", segId: "Exposure group reference",
  nextCheckDate: "Next inspection date", nextReviewDate: "Next review date", userChecklistTemplateId: "Checklist reference",
  __sheiq_timestamp: "Date and time", created_at: "Date created", updated_at: "Last updated",
};
export function fieldLabel(key: string): string {
  if (labels[key]) return labels[key];
  const text = key.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return (text.charAt(0).toUpperCase() + text.slice(1)).replace(/\b(id|ppe|ptw|kpi|sheq|utc|twa|stel)\b/gi, word => word.toUpperCase());
}
export function visibleField(key: string): boolean {
  return !["id", "userId", "organizationId", "owner_id", "ownerId", "organization_id", "user_id"].includes(key)
    && !/(?:password|access_?token|refresh_?token|api_?key)/i.test(key)
    && !/^(?:secret|client_?secret|private_?key|secret_?key)$/i.test(key);
}
export function recordDate(value: unknown, key = ""): string | null {
  let iso: string | null = null;
  if (value instanceof Timestamp) iso = value.toDate().toISOString();
  else if (value instanceof Date && Number.isFinite(value.getTime())) iso = value.toISOString();
  else if (value && typeof value === "object" && "__sheiq_timestamp" in value && typeof value.__sheiq_timestamp === "string") iso = value.__sheiq_timestamp;
  else if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) && /date|time|At$|expiry|expires/i.test(key)) iso = value;
  if (!iso || !Number.isFinite(Date.parse(iso))) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  if (dateOnly && new Date(iso).toISOString().slice(0, 10) !== iso) return null;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC", ...(dateOnly ? {} : { hour: "2-digit", minute: "2-digit", hour12: false }) }).format(new Date(iso)) + (dateOnly ? "" : " UTC");
}
export function recordTitle(data: Record<string, unknown>, fallback: string): string {
  for (const key of ["title", "name", "planName", "drillName", "courseName", "subject", "employeeName", "activityDescription", "hazardDescription", "description"]) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value.trim().length > 160 ? value.trim().slice(0, 157) + "." : value.trim();
  }
  return fallback;
}
const groups = ["Record overview", "Assessment and findings", "Actions and follow-up", "People and responsibilities", "Dates and schedule", "Supporting information", "Additional details"];
export function recordSections(data: Record<string, unknown>): { title: string; fields: [string, unknown][] }[] {
  const buckets = groups.map(title => ({ title, fields: [] as [string, unknown][] }));
  for (const [key, value] of Object.entries(data)) {
    if (!visibleField(key)) continue;
    let group = 6;
    if (/attachment|document|evidence|file|url|link/i.test(key)) group = 5;
    else if (/date|timestamp|At$|expiry|expires/i.test(key)) group = 4;
    else if (/reportedBy|identifiedBy|reviewedBy|assignedTo|employee|trainer|attendee|responsib|createdBy|updatedBy|contact/i.test(key)) group = 3;
    else if (/action|followUp|recommend|mitigation|corrective|nextStep/i.test(key)) group = 2;
    else if (/risk|hazard|likelihood|severity|control|finding|checklist|question|answer|result|measurement|classification|recordable|fatality|lostWork|reportingBasis/i.test(key) && key !== "hazardDescription") group = 1;
    else if (/^(title|name|planName|drillName|courseName|subject|description|summary|hazardDescription|activityDescription|location|status|type|category|scope|planType|notes)$/i.test(key)) group = 0;
    buckets[group].fields.push([key, value]);
  }
  return buckets.filter(group => group.fields.length);
}
export function safeRecordLink(value: string): boolean {
  if (value.includes("\\")) return false;
  if (/^\/(?!\/)/.test(value)) return true;
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password; } catch { return false; }
}

export function searchRecordDescription(category: string, details: string, id: string): string {
  if (!details || details === id) return "Saved workspace record";
  const prefix = category === "maintenance_assets" ? "Asset / location" : category === "environmental_readings" ? "Site / monitoring point" : "Status";
  return `${prefix}: ${details.replaceAll("_", " ")}`;
}

