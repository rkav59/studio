import { recordTypes } from "./record-presentation";
import type { UserRole } from "./types";

export type Destination = { href: string; label: string };
type Task = Destination & { module: string; keywords: string; roles?: readonly UserRole[] };
const reportingRoles: UserRole[] = ["admin", "she_officer", "she_rep"];
const staffOnly = ["/crane-hoist-safety", "/sheq-audit/capa", "/training-competence/she-induction", "/contractor-safety/onboarding", "/risk-management/pre-task", "/risk-management/investigations", "/she-meetings/online"];

export function navigationAllowed(path: string, role?: UserRole) {
  return Boolean(role && (role !== "visitor" || !staffOnly.some(root => within(path, root))));
}

const registerLabels: Record<string, string> = {
  incidents: "Incident reports", manualHazards: "Hazard reports", manualRiskAssessments: "Risk assessments",
  sheqAudits: "Audit program", sheMeetings: "SHE meetings", shePrograms: "SHE programs", contractors: "Contractor register",
  emergencyPlans: "Emergency plans", emergencyResources: "Emergency resources", mockDrills: "Emergency drills",
  ppeIssuances: "PPE issuance log", ppeInspections: "PPE inspection log", ppeJobRoleMatrix: "PPE job role matrix",
  trainingCourses: "Course catalog", trainingRecords: "Training records", trainingJobRoleMatrix: "Training job role matrix",
  industrialHygieneSamples: "Industrial hygiene sampling", similarExposureGroups: "Similar exposure groups",
  wellnessPrograms: "Wellness programs", kpiThresholds: "KPI settings",
};

const tasks: Task[] = [
  { label: "Completed audits", href: "/sheq-audit/completed", module: "/sheq-audit", keywords: "finished audit reports" },
  { label: "Archived audits", href: "/sheq-audit/archived", module: "/sheq-audit", keywords: "archive audit history" },
  { label: "Control monitoring", href: "/risk-management/controls", module: "/risk-management", keywords: "risk control measures" },
  { label: "Legal register", href: "/risk-management/legal-register", module: "/risk-management", keywords: "legislation obligations compliance" },
  { label: "Performance", href: "/dashboard/performance", module: "/dashboard", keywords: "indicators statistics performance table" },
  { label: "Library", href: "/library", module: "/library", keywords: "documents records" },
  { label: "SHE notifications", href: "/she-notifications", module: "/she-notifications", keywords: "notices" },
  { label: "Laboratory safety", href: "/laboratory-safety", module: "/laboratory-safety", keywords: "laboratory findings" },
  { label: "Report an incident", href: "/risk-management/incidents/new", module: "/risk-management", keywords: "near miss accident injury report event", roles: reportingRoles },
  { label: "Log a hazard", href: "/risk-management/hazards/new", module: "/risk-management", keywords: "unsafe condition observation", roles: reportingRoles },
  { label: "Create a risk assessment", href: "/risk-management/assessments/new", module: "/risk-management", keywords: "HIRA risk analysis", roles: reportingRoles },
  { label: "Pre-task risk assessments", href: "/risk-management/pre-task", module: "/risk-management", keywords: "task supervisor permit sign in sign out" },
  { label: "Incident investigations", href: "/risk-management/investigations", module: "/risk-management", keywords: "root cause evidence findings" },
  { label: "Audit CAPA", href: "/sheq-audit/capa", module: "/sheq-audit", keywords: "corrective preventive action closeout" },
  { label: "SHE induction", href: "/training-competence/she-induction", module: "/training-competence", keywords: "book session attendance visitor contractor" },
  { label: "Permit to Work", href: "/permit-to-work", module: "/permit-to-work", keywords: "ptw authorisation authorization supervision hot work" },
  { label: "Job Cards", href: "/job-cards", module: "/job-cards", keywords: "work orders maintenance safety checks" },
  { label: "Risk register", href: "/risk-management/risk-register", module: "/risk-management", keywords: "controls risk matrix" },
  { label: "PPE inventory", href: "/ppe-management/items", module: "/ppe-management", keywords: "items products equipment stock" },
  { label: "Contractor onboarding", href: "/contractor-safety/onboarding", module: "/contractor-safety", keywords: "register contractors vetting handover" },
  { label: "Online meetings", href: "/she-meetings/online", module: "/she-meetings", keywords: "schedule invite join" },
];

export function navigationTasks(pages: Destination[], role?: UserRole) {
  return tasks.filter(task => navigationAllowed(task.href, role) && pages.some(page => page.href === task.module) && (!task.roles || (role && task.roles.includes(role))));
}

export function registerDestinations(pages: Destination[], role?: UserRole) {
  const result = new Map<string, Destination>();
  for (const [category, record] of Object.entries(recordTypes)) {
    if (category === "medicalTestRecords" || (role && !navigationAllowed(record.register, role)) || !pages.some(page => within(record.register, page.href))) continue;
    if (!result.has(record.register)) result.set(record.register, { href: record.register, label: registerLabels[category] ?? record.label });
  }
  return [...result.values()];
}

export function frequentTasks(pages: Destination[], role?: UserRole) {
  const visible = navigationTasks(pages, role);
  const paths = role === "visitor" ? ["library", "she-notifications", "laboratory-safety"]
    : role === "authorizer" ? ["permit-to-work", "job-cards", "pre-task", "capa"]
    : ["incidents/new", "hazards/new", "assessments/new", "capa", "permit-to-work", "she-induction"];
  return paths.flatMap(path => visible.filter(item => item.href.endsWith("/" + path)));
}

function within(path: string, root: string) {
  return path === root || path.startsWith(root + "/");
}

export function moduleFor(path: string, pages: Destination[]) {
  const category = path.startsWith("/records/") ? path.split("/")[2] : "";
  const register = category && Object.hasOwn(recordTypes, category) ? recordTypes[category].register : path;
  return pages.find(page => within(register, page.href));
}

export function navigationTrail(path: string, pages: Destination[], role?: UserRole): Destination[] {
  const home = { href: "/dashboard", label: "Dashboard" };
  if (path === home.href) return [home];
  const module = moduleFor(path, pages);
  const trail = [home];
  if (module && module.href !== home.href) trail.push(module);
  if (module?.href === path) return trail;
  const category = path.startsWith("/records/") ? path.split("/")[2] : "";
  const record = Object.hasOwn(recordTypes, category) ? recordTypes[category] : undefined;
  const catalog = [...navigationTasks(pages, role), ...registerDestinations(pages, role)];
  const actual = record?.register ?? path;
  const parent = catalog.filter(page => page.href !== path && page.href !== module?.href && within(actual, page.href)).sort((a,b) => b.href.length - a.href.length)[0];
  if (parent && parent.href !== path) trail.push(parent);
  const segment = path.split("/").filter(Boolean).pop() || "";
  const label = record?.label ?? catalog.find(page => page.href === path)?.label ??
    (path.includes("/edit/") ? "Edit record" : segment === "new" ? "New record" :
      /\d|^[a-z0-9]{16,}$/i.test(segment) ? "Record details" : segment.replaceAll("-", " ").replace(/^./, letter => letter.toUpperCase()));
  trail.push({ href: path, label });
  return trail;
}

export function recentDestinations(previous: unknown, current: string, allowed: Destination[]): string[] {
  const paths = new Set(allowed.map(page => page.href));
  return [...new Set([current, ...(Array.isArray(previous) ? previous : [])])]
    .filter((href): href is string => typeof href === "string" && href !== "/dashboard" && paths.has(href)).slice(0, 5);
}
