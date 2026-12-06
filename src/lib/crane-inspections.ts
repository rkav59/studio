export const equipmentClasses = ["Overhead crane", "Mobile crane", "Hoist"] as const;
export type EquipmentClass = typeof equipmentClasses[number];
export type CheckResult = "Pass" | "Defect" | "Not applicable";
export type LiftCheck = { id: string; label: string; mandatory: boolean };
const common: LiftCheck[] = [
  { id: "identification", label: "Equipment identification and capacity markings are legible", mandatory: true },
  { id: "operator", label: "Operator authorisation and competency are current", mandatory: true },
  { id: "communication", label: "Signalling and communication arrangements are suitable", mandatory: true },
  { id: "controls", label: "Operating controls function correctly", mandatory: true },
  { id: "brakes", label: "Brakes hold and function correctly", mandatory: true },
  { id: "limits", label: "Applicable limit and safety devices function correctly", mandatory: false },
  { id: "hook", label: "Hook condition is satisfactory", mandatory: true },
  { id: "latch", label: "Hook safety latch is serviceable where fitted or required", mandatory: false },
  { id: "rope", label: "Wire rope condition is satisfactory where fitted", mandatory: false },
  { id: "chain", label: "Load chain condition is satisfactory where fitted", mandatory: false },
  { id: "slings", label: "Slings and lifting accessories have suitable identification and capacity", mandatory: false },
  { id: "accessories", label: "Sling and lifting accessory condition is satisfactory", mandatory: false },
  { id: "load_path", label: "Load path and exclusion zone are controlled", mandatory: true },
  { id: "maintenance", label: "Maintenance and examination records are current for this equipment", mandatory: true },
  { id: "procedure", label: "Applicable site procedure and lift plan have been checked", mandatory: true },
];
const specific: Record<EquipmentClass, LiftCheck[]> = {
  "Overhead crane": [
    { id: "travel", label: "Bridge and trolley travel are satisfactory", mandatory: true },
    { id: "runway", label: "Runway, end stops and visible supporting structure are satisfactory", mandatory: true },
    { id: "pendant", label: "Pendant or remote control and emergency stop function correctly", mandatory: true },
  ],
  "Mobile crane": [
    { id: "ground", label: "Ground conditions and supporting capacity are suitable", mandatory: true },
    { id: "outriggers", label: "Outriggers or on-tyre configuration match the load chart", mandatory: true },
    { id: "boom", label: "Boom, jib and visible structural condition are satisfactory", mandatory: true },
    { id: "chart", label: "Load chart matches configuration, radius and boom length", mandatory: true },
    { id: "indicator", label: "Rated capacity indicator and applicable anti-two-block device function correctly", mandatory: true },
    { id: "environment", label: "Wind, overhead lines and nearby obstructions are controlled", mandatory: true },
  ],
  "Hoist": [
    { id: "anchorage", label: "Suspension point, anchorage and supporting structure are suitable", mandatory: true },
    { id: "housing", label: "Hoist body, gears and visible fasteners are satisfactory", mandatory: true },
    { id: "drive", label: "Hand chain or powered drive and applicable emergency stop are satisfactory", mandatory: true },
  ],
};
export const checklistVersion = 2;
export const craneChecklists = Object.fromEntries(equipmentClasses.map(c => [c, [...common, ...specific[c]]])) as Record<EquipmentClass, LiftCheck[]>;
export type CheckAnswer = LiftCheck & { result: CheckResult; detail: string };
export type CraneDocument = {
  equipmentId: string; equipmentClass: EquipmentClass; location: string; inspectedAt: string;
  capacity: number; plannedLoad: number; riggingWeight: number; unit: string;
  configuration: string; operatingRadius: string; boomLength: string; loadChartReference: string;
  competencyReference: string; procedureReference: string; remarks: string; isolationDetails: string;
  checks: CheckAnswer[]; checklistVersion: number; inspectorName: string;
  status: string; overCapacity: boolean; history: Array<Record<string, unknown>>;
  repairDetails?: string; reinspectionId?: string;
};
export type CraneInspection = { id: string; organization_id: string; inspector_id: string; created_at: string; version: number; status: string; data: CraneDocument };
export function craneOutcome(checks: CheckAnswer[], capacity: number, plannedLoad: number, riggingWeight: number) {
  if (![capacity, plannedLoad, riggingWeight].every(Number.isFinite) || capacity <= 0 || plannedLoad <= 0 || riggingWeight < 0) throw new Error("Enter finite positive capacity and load values; rigging weight may be zero.");
  if (plannedLoad + riggingWeight > capacity || checks.some(c => c.result === "Defect")) return "Prohibited";
  if (checks.some(c => !c.result || (c.mandatory && c.result !== "Pass"))) return "Incomplete";
  return "Awaiting review";
}
export function csvCell(value: unknown) {
  const text = typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "");
  return '"' + text.replace(/^(\s*)([=+@-])/, "$1'$2").replaceAll('"', '""') + '"';
}
export function craneCsv(rows: CraneInspection[], legacy: Record<string, unknown>[] = []) {
  const headers = ["ID", "Equipment", "Class", "Work area", "Inspection time", "Inspector", "Recorded at", "Status", "Capacity", "Payload", "Rigging weight", "Unit", "Configuration", "Radius", "Boom length", "Load chart", "Competency reference", "Procedure", "Remarks", "Isolation / controls", "Checks and reasons", "Checklist version", "Repair details", "Reinspection ID", "Review and audit history"];
  const values: unknown[][] = rows.map(r => { const d = r.data; return [r.id, d.equipmentId, d.equipmentClass, d.location, d.inspectedAt, d.inspectorName, r.created_at, r.status, d.capacity, d.plannedLoad, d.riggingWeight, d.unit, d.configuration, d.operatingRadius, d.boomLength, d.loadChartReference, d.competencyReference, d.procedureReference, d.remarks, d.isolationDetails, d.checks.map(c => `${c.label}: ${c.result}${c.detail ? " - " + c.detail : ""}`).join("\n"), d.checklistVersion, d.repairDetails, d.reinspectionId, d.history]; });
  for (const d of legacy) values.push([d.id, d.activityDescription, d.equipmentClass, d.location, d.inspectedAt ?? d.dateIdentified, d.identifiedBy, d.dateIdentified, "Legacy: " + String(d.liftStatus ?? "Not recorded"), d.liftCapacity, d.liftPlannedLoad, "Not recorded", d.liftUnit ?? "Not recorded", "", "", "", "", "Not recorded", d.localReference, d.potentialConsequences, "Not recorded", [d.liftChecks, d.liftNaReason], "Legacy", "", "", "Not recorded"]);
  return "\uFEFF" + [headers, ...values].map(row => row.map(csvCell).join(",")).join("\r\n");
}
