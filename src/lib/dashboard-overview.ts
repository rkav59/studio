import { startOfMonth, subMonths } from "date-fns";
import type { HubActionItem } from "./hub-actions";
import type { UserRole } from "./types";

export const dashboardSectionKeys = ["trends", "events", "auditProgress", "performance", "recent"] as const;
type DashboardSection = typeof dashboardSectionKeys[number];

const sectionOrderByRole: Record<UserRole, readonly DashboardSection[]> = {
  admin: ["performance", "trends", "auditProgress", "events", "recent"],
  she_officer: ["trends", "auditProgress", "performance", "events", "recent"],
  authorizer: ["events", "auditProgress", "trends", "performance", "recent"],
  she_rep: ["events", "recent", "trends", "auditProgress", "performance"],
  visitor: ["events", "recent", "trends", "performance", "auditProgress"],
};

export function dashboardSectionOrder(role?: UserRole, saved?: readonly DashboardSection[]) {
  const defaults = role ? sectionOrderByRole[role] : dashboardSectionKeys;
  return [...new Set([...(saved ?? []), ...defaults])];
}

export function dashboardReportingPeriod(now: number, months: number) {
  const current = new Date(now);
  return {
    currentStart: startOfMonth(subMonths(current, months - 1)).getTime(),
    previousStart: startOfMonth(subMonths(current, months * 2 - 1)).getTime(),
    previousEnd: subMonths(current, months).getTime(),
  };
}

export function dashboardActionOrder(items: HubActionItem[]) {
  const rank = { critical: 0, high: 1, medium: 2, low: 3 };
  const due = (item: HubActionItem) => {
    const value = item.dueDate;
    const time = value ? Date.parse(value.length === 10 ? value + "T00:00:00" : value) : NaN;
    return Number.isFinite(time) ? time : Infinity;
  };
  return [...items].sort((a, b) => rank[a.urgency] - rank[b.urgency] || due(a) - due(b) || a.id.localeCompare(b.id));
}

type DashboardIncidentScope = "open" | "pending" | "recordable" | "nearMisses" | "lostDays" | "incidents" | "hazards" | "closure";

export function dashboardIncidentHref(owner: string, scope?: DashboardIncidentScope, period?: { from: number; to: number }) {
  const params = new URLSearchParams({ owner });
  if (scope === "open") params.set("status", "open");
  if (scope === "pending") params.set("review", "pending");
  if (scope === "recordable") params.set("recordable", "true");
  if (scope === "nearMisses") params.set("type", "Near Miss");
  if (scope === "hazards") params.set("type", "Hazard");
  if (scope === "closure") params.set("type", "Tracked");
  if (scope === "incidents" || scope === "lostDays") params.set("type", "Incident");
  if (scope === "lostDays") params.set("lostDays", "true");
  if (period) {
    params.set("from", String(period.from));
    params.set("to", String(period.to));
  }
  return "/risk-management/incidents?" + params.toString();
}
