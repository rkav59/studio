import { registerDestinations, navigationTasks } from "./workspace-navigation";
import { z } from "zod";
import { dashboardSectionKeys } from "./dashboard-overview";

export const workspacePages = [
  ["/dashboard", "Dashboard"], ["/risk-management", "Risk management"],
  ["/she-meetings", "SHE meetings and programmes"], ["/sheq-audit", "SHEQ audits"],
  ["/she-notifications", "SHE notifications"],
  ["/training-competence", "Training and competence"], ["/emergency-preparedness", "Emergency preparedness"],
  ["/ppe-management", "PPE management"], ["/contractor-safety", "Contractor safety"],
  ["/permit-to-work", "Permit to Work"], ["/job-cards", "Job Cards"],
  ["/maintenance", "Asset maintenance"], ["/laboratory-safety", "Laboratory safety"], ["/crane-hoist-safety", "Crane and hoist safety"], ["/environmental-monitoring", "Environmental monitoring"], ["/library", "Library"],
  ["/health-monitoring", "Health monitoring"], ["/checklist-templates", "Checklist templates"],
  ["/ai-recommendations", "Ask Mimo"],
] as const;
const modulePages = workspacePages.map(([href, label]) => ({ href, label }));
export const quickAccessPages = [...new Map([
  ...registerDestinations(modulePages), ...navigationTasks(modulePages, "admin").filter(task => !task.href.endsWith("/new")), ...modulePages,
].map(page => [page.href, page] as const)).values()];
const favouritePath = z.preprocess(value => value === "/document-ai" ? "/library" : value,
  z.enum(quickAccessPages.map(page => page.href) as [string, ...string[]]));
const paths = workspacePages.map(([path]) => path) as [string, ...string[]];
export const metricOptions = [
  ["incidents", "Recordable incidents"], ["lostDays", "Lost workdays"],
  ["nearMisses", "Near-miss reports"], ["audits", "Audits completed"],
] as const;
export const sectionOptions = {
  trends: "Reporting trends", events: "Upcoming activities", auditProgress: "Audit progress",
  performance: "Performance requiring attention", recent: "Recent activity",
} as const;
const unique = (items: string[]) => new Set(items).size === items.length;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const pagePath = z.preprocess(value => value === "/document-ai" ? "/library" : value, z.enum(paths));
export const preferenceSchema = z.object({
  // Explicit setup completion is independent of Guide Mode or other preference writes.
  setupCompleted: z.boolean().default(false),
  landingPage: pagePath.default("/dashboard"),
  favourites: z.array(favouritePath).max(6).refine(unique, "Choose each page once.").default([]),
  dashboardMetrics: z.array(z.enum(["incidents", "lostDays", "nearMisses", "audits"])).min(1, "Keep at least one dashboard card.").max(4).refine(unique).default(["incidents", "lostDays", "nearMisses", "audits"]),
  dashboardSections: z.array(z.enum(["trends", "events", "auditProgress", "performance"])).max(4).refine(unique).default(["trends", "events", "auditProgress", "performance"]),
  dashboardSectionOrder: z.array(z.enum(dashboardSectionKeys)).max(dashboardSectionKeys.length).refine(unique).optional(),
  hideDashboardActivity: z.boolean().default(false),
  guide: z.object({ enabled: z.boolean().default(false), firstSignInAt: z.string().max(64).default("") }).default({}),
  hub: z.object({ pinned: z.boolean().default(true), width: z.union([z.literal(280), z.literal(320), z.literal(360)]).default(320), actions: z.boolean().default(true), programmes: z.boolean().default(true), workspace: z.boolean().default(true), users: z.boolean().default(true) }).default({}),
  notifications: z.object({ enabled: z.boolean().default(true), popups: z.boolean().default(true), meetings: z.boolean().default(true), programmes: z.boolean().default(true), daysAhead: z.union([z.literal(1), z.literal(3), z.literal(7)]).default(7), quietHours: z.boolean().default(false), quietStart: time.default("20:00"), quietEnd: time.default("07:00") }).default({}).refine(n => !n.quietHours || n.quietStart !== n.quietEnd, "Quiet hours must have different start and end times."),
  display: z.object({ textSize: z.enum(["standard", "large"]).default("standard"), density: z.enum(["comfortable", "compact"]).default("comfortable"), reducedMotion: z.boolean().default(false) }).default({}),
});
export type WorkspacePreferences = z.infer<typeof preferenceSchema>;
export const defaultPreferences = preferenceSchema.parse({});

export function isQuietTime(prefs: WorkspacePreferences["notifications"], date = new Date()) {
  if (!prefs.quietHours) return false;
  const current = date.getHours() * 60 + date.getMinutes();
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const start = minutes(prefs.quietStart), end = minutes(prefs.quietEnd);
  return start < end ? current >= start && current < end : current >= start || current < end;
}
export const brandingSchema = z.object({
  name: z.string().trim().min(1, "Enter an organisation name.").max(140),
  tagline: z.string().trim().max(160),
  logo_data_uri: z.string().max(280000).regex(/^(?:|data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/),
});
export type OrganisationBranding = z.infer<typeof brandingSchema> & { id: string };

