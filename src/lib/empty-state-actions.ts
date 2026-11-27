export function canStartMonitoringAdd(editActive: boolean, savePending: boolean): boolean {
  return !editActive && !savePending;
}

export function canManageTrainingCourses(role: string | null | undefined): boolean {
  return role === "admin" || role === "she_officer";
}

export function kpiSourceHref(metricKey: string): string {
  if (metricKey.startsWith("audit_")) return "/sheq-audit";
  if (metricKey.startsWith("training_")) return "/training-competence";
  if (metricKey.startsWith("meeting_") || metricKey.startsWith("program_")) return "/she-meetings";

  if (
    metricKey === "trir" ||
    metricKey === "near_miss_rate" ||
    metricKey === "severity_rate" ||
    metricKey === "incident_rate_per_100_employees" ||
    metricKey === "recordable_incident_rate_per_100_employees" ||
    metricKey === "near_miss_rate_per_100_employees"
  ) return "/dashboard/kpi-settings";

  if (
    metricKey === "incident_count" ||
    metricKey === "recordable_incident_count" ||
    metricKey === "near_miss_count" ||
    metricKey === "hazard_count" ||
    metricKey === "lost_workdays" ||
    metricKey === "incident_closure_rate"
  ) return "/risk-management";

  return "/dashboard/kpi-settings";
}
