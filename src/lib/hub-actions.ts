import type { Capa } from "@/lib/audit-capa";
import { recordHref, reviewHref, investigationHref } from "@/lib/resource-links";
import type {
  Contractor,
  ManualRiskAssessment,
  MockDrill,
  PermitToWork,
  RiskRegisterEntry,
  SheMeeting,
  SheqAudit,
  UserProfile,
} from "@/lib/types";

export type HubActionUrgency = "critical" | "high" | "medium" | "low";
export type HubActionKind = "action" | "approval";

export type HubActionItem = {
  id: string;
  kind: HubActionKind;
  urgency: HubActionUrgency;
  title: string;
  context: string;
  source: string;
  href: string;
  dueDate?: string;
};

export type InvestigationActionRecord = {
  id: string;
  title: string;
  due_date: string | null;
  investigation_id: string;
  investigation_title: string;
  investigation_number: number;
};

export type InvestigationReviewRecord = {
  id: string;
  number: number;
  title: string;
  due_date: string | null;
  reviewer_id: string | null;
};

export type HubActionData = {
  capas?: Capa[];
  meetings: SheMeeting[];
  drills: MockDrill[];
  assessments: ManualRiskAssessment[];
  riskRegister: RiskRegisterEntry[];
  audits: SheqAudit[];
  permits: PermitToWork[];
  contractors: Contractor[];
  investigationActions: InvestigationActionRecord[];
  investigationReviews: InvestigationReviewRecord[];
};

const urgencyRank: Record<HubActionUrgency, number> = { low: 1, medium: 2, high: 3, critical: 4 };

function validDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.valueOf()) ? null : date;
}

function dayStart(value: Date) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function actionUrgency(dueDate?: string | null, baseline: HubActionUrgency = "low", now = new Date()): HubActionUrgency {
  const due = validDate(dueDate);
  if (!due) return baseline;
  const days = Math.ceil((dayStart(due).valueOf() - dayStart(now).valueOf()) / 86_400_000);
  const dateUrgency: HubActionUrgency = days < 0 ? "critical" : days <= 1 ? "high" : days <= 7 ? "medium" : "low";
  return urgencyRank[dateUrgency] > urgencyRank[baseline] ? dateUrgency : baseline;
}

export function actionDueLabel(dueDate?: string, now = new Date()) {
  const due = validDate(dueDate);
  if (!due) return "No due date";
  const days = Math.ceil((dayStart(due).valueOf() - dayStart(now).valueOf()) / 86_400_000);
  if (days < -1) return `Overdue by ${Math.abs(days)} days`;
  if (days === -1) return "Overdue by 1 day";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days <= 7) return `Due in ${days} days`;
  return `Due ${due.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
}

const normalize = (value?: string) => value?.trim().toLocaleLowerCase().replace(/\s+/g, " ") ?? "";

export function isAssignedToUser(value: string | undefined, profile: Pick<UserProfile, "id" | "email" | "displayName">) {
  const assigned = normalize(value);
  if (!assigned) return false;
  return [profile.id, profile.email, profile.displayName].some(candidate => normalize(candidate) === assigned);
}

const openStatus = (status?: string) => !status || !["completed", "closed", "cancelled", "deferred", "mitigated", "accepted"].includes(normalize(status));

function add(items: HubActionItem[], item: Omit<HubActionItem, "urgency"> & { baseline?: HubActionUrgency }) {
  const { baseline, ...details } = item;
  items.push({ ...details, urgency: actionUrgency(item.dueDate, baseline) });
}

export function buildHubActionItems(data: HubActionData, profile: UserProfile) {
  const items: HubActionItem[] = [];

  for (const meeting of data.meetings) for (const action of meeting.actionItems ?? []) {
    if (openStatus(action.status) && isAssignedToUser(action.assignedTo, profile)) add(items, {
      id: `meeting-${meeting.id}-${action.id}`, kind: "action", title: action.description,
      context: meeting.title, source: "Meeting action", href: recordHref("sheMeetings", meeting.id, {section: "actionItems", itemId: action.id}), dueDate: action.dueDate,
    });
  }

  for (const drill of data.drills) for (const action of drill.actionItems ?? []) {
    if (openStatus(action.status) && isAssignedToUser(action.assignedTo, profile)) add(items, {
      id: `drill-${drill.id}-${action.id}`, kind: "action", title: action.description,
      context: drill.drillName, source: "Drill action", href: recordHref("mockDrills", drill.id, {section: "actionItems", itemId: action.id}), dueDate: action.dueDate,
    });
  }

  for (const assessment of data.assessments) for (const control of assessment.additionalControls ?? []) {
    if (openStatus(control.status) && isAssignedToUser(control.responsiblePerson, profile)) add(items, {
      id: `risk-control-${assessment.id}-${control.id}`, kind: "action", title: control.description,
      context: assessment.activityOrProcess, source: "Risk control", href: recordHref("manualRiskAssessments", assessment.id, {section: "additionalControls", itemId: control.id}), dueDate: control.dueDate,
      baseline: assessment.initialRiskLevel === "Extreme" ? "critical" : assessment.initialRiskLevel === "High" ? "high" : "low",
    });
  }

  for (const risk of data.riskRegister) {
    if (openStatus(risk.status) && isAssignedToUser(risk.riskOwner, profile)) add(items, {
      id: `risk-${risk.id}`, kind: "action", title: risk.riskTitle,
      context: risk.treatmentPlan, source: "Risk treatment", href: recordHref("riskRegisterEntries", risk.id, {section: "treatmentPlan"}), dueDate: risk.treatmentDueDate,
      baseline: risk.initialRiskLevel === "Extreme" ? "critical" : risk.initialRiskLevel === "High" ? "high" : "low",
    });
  }

  for (const audit of data.audits) {
    for (const nonConformance of audit.nonConformances ?? []) {
      if (openStatus(nonConformance.actionStatus) && isAssignedToUser(nonConformance.actionAssignedTo, profile)) add(items, {
        id: `audit-action-${audit.id}-${nonConformance.id}`, kind: "action", title: nonConformance.description,
        context: audit.auditName, source: "Audit action", href: recordHref("sheqAudits", audit.id, {section: "nonConformances", itemId: nonConformance.id}), dueDate: nonConformance.actionDueDate,
        baseline: nonConformance.severity === "Critical" ? "critical" : nonConformance.severity === "Major" ? "high" : "low",
      });
    }
    if (audit.status === "Awaiting Review" && ["admin", "she_officer"].includes(profile.role)) add(items, {
      id: `audit-review-${audit.id}`, kind: "approval", title: `Review ${audit.auditName}`,
      context: `${audit.auditType} audit awaiting review`, source: "Audit approval", href: reviewHref("sheqAudits", audit.id), dueDate: audit.auditDate, baseline: "medium",
    });
  }

  for (const action of data.investigationActions) add(items, {
    id: `investigation-action-${action.id}`, kind: "action", title: action.title,
    context: `IN-${action.investigation_number} · ${action.investigation_title}`, source: "Investigation action",
    href: investigationHref(action.investigation_id, "Actions", action.id), dueDate: action.due_date ?? undefined,
  });

  for (const review of data.investigationReviews) {
    if (review.reviewer_id === profile.id) add(items, {
      id: `investigation-review-${review.id}`, kind: "approval", title: `Review ${review.title}`,
      context: `IN-${review.number} is awaiting your decision`, source: "Investigation approval",
      href: investigationHref(review.id, "Approvals"), dueDate: review.due_date ?? undefined, baseline: "high",
    });
  }

  if (profile.role === "authorizer") for (const permit of data.permits) {
    if (permit.status === "Requested") add(items, {
      id: `permit-${permit.id}`, kind: "approval", title: `Authorise permit ${permit.ptwNumber}`,
      context: `${permit.workDescription} · ${permit.location}`, source: "Permit approval", href: reviewHref("permitsToWork", permit.id),
      dueDate: permit.startDate, baseline: "high",
    });
  }

  if (["admin", "she_officer"].includes(profile.role)) for (const contractor of data.contractors) {
    if (["Pending", "Requires Review"].includes(contractor.vettingStatus)) add(items, {
      id: `contractor-${contractor.id}`, kind: "approval", title: `Review ${contractor.companyName}`,
      context: `${contractor.tradeOrService} contractor vetting`, source: "Contractor approval", href: reviewHref("contractors", contractor.id),
      baseline: contractor.vettingStatus === "Requires Review" ? "high" : "medium",
    });
  }

  for (const capa of data.capas ?? []) {
    if (["closed","cancelled"].includes(capa.status)) continue;
    for (const action of capa.audit_capa_actions) {
      if (!action.completed_at && action.assignee_id === profile.id) add(items, {
        id: "capa-action-"+action.id, kind: "action", title: action.description,
        context: "CAPA-"+capa.number+" · "+capa.title, source: "Audit CAPA action",
        href: "/sheq-audit/capa/"+encodeURIComponent(capa.id)+"#capa-action-"+encodeURIComponent(action.id),
        dueDate: action.due_date, baseline: capa.severity==="Critical"?"high":"low",
      });
    }
    if (capa.status==="verification" && capa.reviewer_id===profile.id) add(items, {
      id: "capa-review-"+capa.id, kind: "approval", title: "Verify effectiveness: "+capa.title,
      context: "CAPA-"+capa.number+" requires your review", source: "CAPA effectiveness review",
      href: "/sheq-audit/capa/"+encodeURIComponent(capa.id), dueDate: capa.verification_due??undefined, baseline: "high",
    });
  }

  return items.sort((a, b) => urgencyRank[b.urgency] - urgencyRank[a.urgency]
    || (validDate(a.dueDate)?.valueOf() ?? Number.MAX_SAFE_INTEGER) - (validDate(b.dueDate)?.valueOf() ?? Number.MAX_SAFE_INTEGER)
    || a.title.localeCompare(b.title));
}
