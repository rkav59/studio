import type {
  Incident,
  KpiWorkHoursRecord,
  KpiStaffComplementRecord,
  SheMeeting,
  SheProgram,
  SheqAudit,
  TrainingRecord,
} from "@/lib/types";

export const kpiInfoMap: Record<string, { title: string; defaultTargetDirection: "above" | "below"; unit?: string }> = {
  IncidentClosureRate: { title: "Incident closure rate", defaultTargetDirection: "above", unit: "%" },
  TRIR: { title: "Total recordable incident rate (per 200,000 hours)", defaultTargetDirection: "below", unit: "rate" },
  SeverityRate: { title: "Injury severity rate (per 200,000 hours)", defaultTargetDirection: "below", unit: "rate" },
  AuditCompletion: { title: "Audit completion rate", defaultTargetDirection: "above", unit: "%" },
  AuditComplianceRate: { title: "Audit checklist compliance rate", defaultTargetDirection: "above", unit: "%" },
  TrainingCompletion: { title: "Training record completion rate", defaultTargetDirection: "above", unit: "%" },
};

export type KpiMetricDefinition = {
  label: string;
  unit: string;
  defaultTargetDirection: "above" | "below";
  description: string;
};

export const kpiMetricCatalog: Record<string, KpiMetricDefinition> = {
  incident_count: { label: "Incident reports", unit: "reports", defaultTargetDirection: "below", description: "Count of incident records created in the selected period." },
  recordable_incident_count: { label: "Recordable incidents", unit: "cases", defaultTargetDirection: "below", description: "Count of incident records marked recordable in the selected period." },
  near_miss_count: { label: "Near-miss reports", unit: "reports", defaultTargetDirection: "above", description: "Count of near-miss records created in the selected period." },
  hazard_count: { label: "Hazard reports", unit: "reports", defaultTargetDirection: "below", description: "Count of hazard records created in the selected period." },
  lost_workdays: { label: "Lost workdays", unit: "days", defaultTargetDirection: "below", description: "Sum of lost workdays recorded for incidents in the selected period." },
  incident_closure_rate: { label: "Incident closure rate", unit: "%", defaultTargetDirection: "above", description: "Closed incident and near-miss records divided by all such records in the selected period." },
  trir: { label: "Total recordable incident rate (per 200,000 hours)", unit: "per 200,000 h", defaultTargetDirection: "below", description: "Recordable incidents x 200,000 � hours worked recorded for the selected period." },
  near_miss_rate: { label: "Near-miss frequency rate (per 200,000 hours)", unit: "per 200,000 h", defaultTargetDirection: "above", description: "Near-miss reports x 200,000 � hours worked recorded for the selected period." },
  incident_rate_per_100_employees: { label: "Incidents per 100 employees", unit: "per 100 employees", defaultTargetDirection: "below", description: "Incident reports x 100 � the average monthly staff complement recorded in the selected period." },
  recordable_incident_rate_per_100_employees: { label: "Recordable incidents per 100 employees", unit: "per 100 employees", defaultTargetDirection: "below", description: "Recordable incidents x 100 � the average monthly staff complement recorded in the selected period." },
  near_miss_rate_per_100_employees: { label: "Near-miss reports per 100 employees", unit: "per 100 employees", defaultTargetDirection: "above", description: "Near-miss reports x 100 � the average monthly staff complement recorded in the selected period." },
  severity_rate: { label: "Injury severity rate (per 200,000 hours)", unit: "per 200,000 h", defaultTargetDirection: "below", description: "Lost workdays x 200,000 � hours worked recorded for the selected period." },
  audit_count: { label: "Audits recorded", unit: "audits", defaultTargetDirection: "above", description: "Count of audits dated in the selected period." },
  audit_completion_rate: { label: "Audit completion rate", unit: "%", defaultTargetDirection: "above", description: "Audits marked completed or closed divided by audits dated in the selected period." },
  audit_compliance_rate: { label: "Audit checklist compliance rate", unit: "%", defaultTargetDirection: "above", description: "Compliant checklist items divided by compliant and non-compliant items; pending and not applicable items are excluded." },
  audit_action_completion_rate: { label: "Audit corrective-action completion rate", unit: "%", defaultTargetDirection: "above", description: "Completed non-conformance actions divided by actions with a recorded status on audits dated in the selected period." },
  training_record_count: { label: "Training records", unit: "records", defaultTargetDirection: "above", description: "Count of training records dated in the selected period." },
  training_completion_rate: { label: "Training record completion rate", unit: "%", defaultTargetDirection: "above", description: "Training records marked completed divided by training records dated in the selected period." },
  meeting_count: { label: "SHE meetings", unit: "meetings", defaultTargetDirection: "above", description: "Count of SHE meetings dated in the selected period." },
  meeting_action_completion_rate: { label: "SHE meeting action completion rate", unit: "%", defaultTargetDirection: "above", description: "Completed meeting action items divided by action items with a recorded status on meetings dated in the selected period." },
  program_count: { label: "SHE programmes", unit: "programmes", defaultTargetDirection: "above", description: "Count of SHE programmes with a start date in the selected period." },
};

export type KpiMetricData = {
  incidents: Incident[];
  audits: SheqAudit[];
  training: TrainingRecord[];
  meetings: SheMeeting[];
  programs: SheProgram[];
  workHours: KpiWorkHoursRecord[];
  staffComplement: KpiStaffComplementRecord[];
  expectedMonths: number;
};

export function isRecordableIncident(incident: Incident): boolean {
  return incident.classificationStatus !== "Awaiting classification" && incident.type === "Incident" &&
    (incident.isRecordable === true || incident.classification === "Recordable" || incident.classification === "Lost Time");
}

function roundRate(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateKpiMetric(metricKey: string, data: KpiMetricData): number | null {
  const hours = data.workHours.reduce((sum, entry) => sum + Math.max(0, Number(entry.hoursWorked) || 0), 0);
  const staffComplements = data.staffComplement
    .map(entry => Math.max(0, Number(entry.staffComplement) || 0))
    .filter(value => value > 0);
  const recordedStaffMonths = new Set(data.staffComplement.map(entry => entry.period)).size;
  const averageStaffComplement = data.expectedMonths > 0 && recordedStaffMonths >= data.expectedMonths
    ? staffComplements.reduce((sum, value) => sum + value, 0) / recordedStaffMonths
    : 0;
  const incidents = data.incidents;
  const recordables = incidents.filter(isRecordableIncident).length;
  const nearMisses = incidents.filter(item => item.type === "Near Miss").length;
  const lostWorkdays = incidents.filter(item => item.type === "Incident")
    .reduce((sum, item) => sum + Math.max(0, Number(item.lostWorkDays) || 0), 0);
  const trackedIncidents = incidents.filter(item => item.type !== "Hazard");
  const closedIncidents = trackedIncidents.filter(item => item.status === "Closed").length;

  switch (metricKey) {
    case "incident_count": return incidents.filter(item => item.type === "Incident").length;
    case "recordable_incident_count": return recordables;
    case "near_miss_count": return nearMisses;
    case "hazard_count": return incidents.filter(item => item.type === "Hazard").length;
    case "lost_workdays": return lostWorkdays;
    case "incident_closure_rate":
      return trackedIncidents.length ? roundRate(closedIncidents / trackedIncidents.length * 100) : null;
    case "trir":
      return hours > 0 ? roundRate(recordables * 200_000 / hours) : null;
    case "near_miss_rate":
      return hours > 0 ? roundRate(nearMisses * 200_000 / hours) : null;
    case "severity_rate":
      return hours > 0 ? roundRate(lostWorkdays * 200_000 / hours) : null;
    case "incident_rate_per_100_employees":
      return averageStaffComplement > 0
        ? roundRate(incidents.filter(item => item.type === "Incident").length * 100 / averageStaffComplement)
        : null;
    case "recordable_incident_rate_per_100_employees":
      return averageStaffComplement > 0 ? roundRate(recordables * 100 / averageStaffComplement) : null;
    case "near_miss_rate_per_100_employees":
      return averageStaffComplement > 0 ? roundRate(nearMisses * 100 / averageStaffComplement) : null;
    case "audit_count": return data.audits.length;
    case "audit_completion_rate":
      return data.audits.length
        ? roundRate(data.audits.filter(item => item.status === "Completed" || item.status === "Closed").length / data.audits.length * 100)
        : null;
    case "audit_compliance_rate": {
      const items = data.audits.flatMap(audit => audit.checklist ?? []);
      const scored = items.filter(item => item.status === "Compliant" || item.status === "Non-Compliant");
      return scored.length ? roundRate(scored.filter(item => item.status === "Compliant").length / scored.length * 100) : null;
    }
    case "audit_action_completion_rate": {
      const actions = data.audits.flatMap(audit => audit.nonConformances ?? [])
        .filter(item => item.actionStatus === "Open" || item.actionStatus === "In Progress" || item.actionStatus === "Completed" || item.actionStatus === "Overdue");
      return actions.length ? roundRate(actions.filter(item => item.actionStatus === "Completed").length / actions.length * 100) : null;
    }
    case "training_record_count": return data.training.length;
    case "training_completion_rate":
      return data.training.length
        ? roundRate(data.training.filter(item => item.status === "Completed").length / data.training.length * 100)
        : null;
    case "meeting_count": return data.meetings.length;
    case "meeting_action_completion_rate": {
      const actions = data.meetings.flatMap(meeting => meeting.actionItems ?? []);
      return actions.length ? roundRate(actions.filter(item => item.status === "Completed").length / actions.length * 100) : null;
    }
    case "program_count": return data.programs.length;
    default: return null;
  }
}
