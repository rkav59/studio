"use client";
import { recordHref } from "@/lib/resource-links";

import { kpiSourceHref } from "@/lib/empty-state-actions";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { BackButton } from "@/components/ui/back-button";
import { ActionsPanel, EventsWorkspace, ReportsPanel, dateTime, localDay, useDashboardLocation, type DashboardEvent } from "./dashboard-activity-panels";
import {
  Alert, Avatar, Box, Button, Chip, CircularProgress,
  Grid, IconButton, MenuItem, Select, Skeleton, useMediaQuery,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Tooltip, Typography, TextField, Tabs, Tab, Pagination,
} from "@mui/material";
import {
  ArrowForwardRounded, CalendarMonthRounded,
  EventAvailableRounded, HealthAndSafetyOutlined,
  RefreshRounded, InfoOutlined,
} from "@mui/icons-material";
import { useQuery } from "@tanstack/react-query";
import {
  Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as ChartTooltip,
  XAxis, YAxis,
} from "recharts";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where, RECORD_MUTATION_EVENT } from "@/lib/supabase/records";
const c = {background:"hsl(var(--background))",paper:"hsl(var(--card))",primary:"hsl(var(--primary))",secondary:"hsl(var(--primary))",heading:"hsl(var(--foreground))",muted:"hsl(var(--muted-foreground))",subtle:"hsl(var(--muted-foreground))",border:"hsl(var(--border))",positive:"hsl(var(--success))",warning:"hsl(var(--warning))",negative:"hsl(var(--critical))",info:"hsl(var(--info))"};
import { toIso } from "@/lib/supabase/serialization";
import type { Incident, SheqAudit, SheMeeting, SheProgram, TrainingRecord, KpiThreshold, KpiWorkHoursRecord, KpiStaffComplementRecord } from "@/lib/types";
import { calculateKpiMetric, isRecordableIncident, kpiMetricCatalog } from "@/lib/kpi-metrics";

import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useWorkspaceActions } from "@/hooks/use-workspace-actions";
import { actionDueLabel } from "@/lib/hub-actions";


type DashboardData = {
  incidents: Incident[];
  audits: SheqAudit[];
  meetings: SheMeeting[];
  programs: SheProgram[];
  training: TrainingRecord[];
  targets: KpiThreshold[];
  workHours: KpiWorkHoursRecord[];
  staffComplements: KpiStaffComplementRecord[];
  visibility: Record<string, boolean>;
};
type PerformanceRow = {
  name: string;
  metricKey: string;
  value: string;
  target: number | null;
  unit: string;
  status: "On target" | "Below target" | "Above target" | "No target" | "Not available";
  kpiKey?: string;
};
const shortDate = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });
const monthName = new Intl.DateTimeFormat("en", { month: "short" });

function ms(value: unknown): number {
  try {
    const time = Date.parse(toIso(value));
    return Number.isFinite(time) ? time : NaN;
  } catch { return NaN; }
}
function inRange(date: unknown, start: number, end: number) {
  const n = ms(date); return Number.isFinite(n) && n >= start && n < end;
}
function monthInRange(period: string, start: number, end: number) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (!match) return false;
  const monthStart = new Date(Number(match[1]), Number(match[2]) - 1, 1).getTime();
  return monthStart >= start && monthStart < end;
}
async function read<T>(name: string, uid: string): Promise<T[]> {
  const snap = await getDocs(query(collection(db, name), where("userId", "==", uid)));
  return snap.docs.map(doc => ({ ...doc.data(), id: doc.id } as T));
}
async function loadDashboard(uid: string): Promise<DashboardData> {
  const [incidents, audits, meetings, programs, training, targets, workHours, staffComplements, visibilityDocs] = await Promise.all([
    read<Incident>("incidents", uid),
    read<SheqAudit>("sheqAudits", uid),
    read<SheMeeting>("sheMeetings", uid),
    read<SheProgram>("shePrograms", uid),
    read<TrainingRecord>("trainingRecords", uid),
    read<KpiThreshold>("kpiThresholds", uid),
    read<KpiWorkHoursRecord>("kpiWorkHours", uid),
    read<KpiStaffComplementRecord>("kpiStaffComplement", uid),
    read<{ visibility?: Record<string, boolean> }>("kpiVisibilitySettings", uid),
  ]);
  return { incidents, audits, meetings, programs, training, targets, workHours, staffComplements, visibility: visibilityDocs[0]?.visibility ?? {} };
}
function changeLabel(now: number, before: number) {
  if (before === 0) return now === 0 ? "No change" : "New this period";
  const change = Math.round(((now - before) / before) * 100);
  return (change > 0 ? "+" : "") + change + "% vs prior period";
}
function SurfaceHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return <Stack direction="row" useFlexGap flexWrap="wrap" justifyContent="space-between" alignItems="flex-start" spacing={1} sx={{ mb: 2.5 }}>
    <Box sx={{ minWidth: 0, flex: "1 1 180px" }}><Typography component="h2" sx={{ fontSize: 18, fontWeight: 500 }}>{title}</Typography>{subtitle && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{subtitle}</Typography>}</Box>
    {action}
  </Stack>;
}
function Metric({ label, value, detail, trend, featured = false }: {
  label: string; value: string; detail: string; trend?: string; featured?: boolean;
}) {
  return <Box sx={{
    position: "relative", minWidth: 0, py: 1.5, px: 1.5,
    "&&& .kpi-label, &&& .kpi-comparison": { whiteSpace: "normal", wordBreak: "normal", overflowWrap: "normal", hyphens: "none" },
  }}>
    <Tooltip title={detail}><IconButton aria-label={"About " + label} sx={{ position: "absolute", top: 8, right: 8, width: 44, height: 44 }}><InfoOutlined sx={{ fontSize: 18 }} /></IconButton></Tooltip>
    <Box sx={{ minHeight: 42, pr: 4 }}>
      <Typography className="kpi-label" sx={{ fontSize: "var(--type-label-size)", fontWeight: 400, color: c.muted }}>{label}</Typography>
    </Box>
    <Typography sx={{ mt: 0.85, mb: 0.65, fontSize: featured ? { xs: 38, lg: 46 } : { xs: 27, lg: 30 }, fontWeight: 800, letterSpacing: "-0.05em", color: c.heading, overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
    {trend && <Typography className="kpi-comparison" sx={{ mt: 1, fontSize: 12, color: c.muted, fontWeight: 400 }}>{trend}</Typography>}
  </Box>;
}
function ChartPanel({ incidents, months, now }: { incidents: Incident[]; months: number; now: number }) {
  const { preferences } = useWorkspacePreferences();
  const systemReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const points = useMemo(() => {
    const today = new Date(now);
    const map = new Map<string, { key: string; month: string; incidents: number; nearMisses: number; hazards: number }>();
    for (let offset = months - 1; offset >= 0; offset--) {
      const date = new Date(today.getFullYear(), today.getMonth() - offset, 1);
      const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
      map.set(key, { key, month: monthName.format(date), incidents: 0, nearMisses: 0, hazards: 0 });
    }
    incidents.forEach(incident => {
      const date = new Date(incident.timestamp);
      if (Number.isNaN(date.getTime())) return;
      const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
      const row = map.get(key);
      if (!row) return;
      if (incident.type === "Incident") row.incidents++;
      else if (incident.type === "Near Miss") row.nearMisses++;
      else if (incident.type === "Hazard") row.hazards++;
    });
    return [...map.values()];
  }, [incidents, months, now]);
  const hasAny = points.some(row => row.incidents || row.nearMisses || row.hazards);
  return <Box component="section" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: c.border, py: 2 }}>
    <SurfaceHeading title="Reporting trends" />
    {hasAny ? <Box role="img" aria-label="Monthly trend chart of incidents, near misses and hazards" sx={{ width: "100%", height: { xs: 270, sm: 330 } }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 12, right: 8, bottom: 0, left: -22 }}>
          <defs>
            <linearGradient id="incidentArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={c.secondary} stopOpacity={0.22} /><stop offset="100%" stopColor={c.secondary} stopOpacity={0} /></linearGradient>
            <linearGradient id="nearArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={c.primary} stopOpacity={0.12} /><stop offset="100%" stopColor={c.primary} stopOpacity={0} /></linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={c.border} strokeDasharray="4 4" />
          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: c.muted, fontSize: 11 }} />
          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: c.muted, fontSize: 11 }} />
          <ChartTooltip contentStyle={{ backgroundColor: c.paper, color: c.heading, border: "1px solid " + c.border, borderRadius: 12, boxShadow: "var(--app-menu-shadow)" }} labelStyle={{ color: c.heading }} />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
          <Area isAnimationActive={!preferences.display.reducedMotion && !systemReducedMotion} type="monotone" dataKey="incidents" name="Incidents" stroke={c.secondary} strokeWidth={2.6} fill="url(#incidentArea)" />
          <Area isAnimationActive={!preferences.display.reducedMotion && !systemReducedMotion} type="monotone" dataKey="nearMisses" name="Near misses" stroke={c.primary} strokeWidth={2.4} fill="url(#nearArea)" />
          <Area isAnimationActive={!preferences.display.reducedMotion && !systemReducedMotion} type="monotone" dataKey="hazards" name="Hazards" stroke={c.warning} strokeWidth={2.2} fill="none" />
        </AreaChart>
      </ResponsiveContainer>
    </Box> : <Stack alignItems="center" justifyContent="center" sx={{ height: 310, color: c.subtle }}>
      <HealthAndSafetyOutlined sx={{ fontSize: 36, mb: 1 }} /><Typography fontWeight={650} color="text.primary">No reports for this period</Typography>
      <Typography variant="body2">Incident trends will appear after reports are recorded.</Typography>
    </Stack>}
  </Box>;
}
function ProgressPanel({ audits }: { audits: SheqAudit[] }) {
  const completed = audits.filter(a => a.status === "Completed" || a.status === "Closed").length;
  const percent = audits.length ? Math.round(completed / audits.length * 100) : null;
  return <Box component="section" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: c.border, py: 2 }}>
    <SurfaceHeading title="Audit progress" />
    <Stack direction={{ xs: "row", lg: "row" }} spacing={2.5} alignItems="center">
      <Box sx={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
        <CircularProgress variant="determinate" value={100} size={102} thickness={5} sx={{ color: c.border }} />
        <CircularProgress variant="determinate" value={percent ?? 0} size={102} thickness={5} sx={{ color: c.primary, position: "absolute", left: 0, "& .MuiCircularProgress-circle": { strokeLinecap: "round" } }} />
        <Box sx={{ inset: 0, position: "absolute", display: "grid", placeItems: "center" }}>
          <Typography fontSize={24} fontWeight={800}>{percent === null ? "-" : percent + "%"}</Typography>
        </Box>
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography fontWeight={400} fontSize={14}>{audits.length ? completed + " of " + audits.length + " complete" : "Start your audit programme"}</Typography>
        
        <Button size="small" component={Link} href="/sheq-audit" endIcon={<ArrowForwardRounded />} sx={{ mt: 1.5, px: 0 }}>{audits.length ? "Open audits" : "Schedule an audit"}</Button>
      </Box>
    </Stack>
  </Box>;
}
function StatusChip({ status }: { status: "On target" | "Below target" | "Above target" | "No target" | "Not available" }) {
  const tone = status === "On target"
    ? { color: "hsl(var(--success))", backgroundColor: "hsl(var(--success-background))", borderColor: "hsl(var(--success))" }
    : status === "No target" || status === "Not available"
      ? { color: c.muted, backgroundColor: c.background, borderColor: c.border }
      : { color: "hsl(var(--warning))", backgroundColor: "hsl(var(--warning-background))", borderColor: "hsl(var(--warning))" };
  return <Chip label={status} size="small" variant="outlined" sx={{ ...tone, borderWidth: 1, fontSize: "var(--type-label-size)", fontWeight: 500 }} />;
}
function PerformanceTable({ rows }: { rows: PerformanceRow[] }) {
  return <Box component="section" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: c.border, py: 2 }}>
    <SurfaceHeading title="SHEQ performance overview" subtitle="Operational KPIs based on your recorded data and configured targets"
      action={<Button component={Link} href="/dashboard/kpi-settings" size="small" endIcon={<ArrowForwardRounded />} sx={{ whiteSpace: "nowrap" }}>KPI targets</Button>} />
    <Stack spacing={1} sx={{ display: { xs: "flex", sm: "none" } }} aria-label="SHEQ KPI performance cards">
      {rows.map(row => <Box component="article" key={row.kpiKey ?? row.name} sx={{ border: 0, boxShadow: "0 2px 10px rgba(15,23,42,0.08)", borderRadius: 2, p: 1.5, bgcolor: c.paper }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1} sx={{ mb: 1.25 }}>
          <Typography component="h3" sx={{ minWidth: 0, fontSize: 13, lineHeight: 1.4, fontWeight: 500, overflowWrap: "anywhere" }}>{row.name}</Typography>
          {row.status === "No target" ? <Button component={Link} href="/dashboard/kpi-settings" size="small">Set target</Button> : row.status === "Not available" ? <Button component={Link} href={kpiSourceHref(row.metricKey)} size="small">Add source data</Button> : <StatusChip status={row.status} />}
        </Stack>
        <Grid container spacing={1}>
          <Grid item xs={6}><Typography variant="caption" color="text.secondary">Current value</Typography><Typography sx={{ fontSize: 13, fontWeight: 500, overflowWrap: "anywhere" }}>{row.value}</Typography></Grid>
          <Grid item xs={6}><Typography variant="caption" color="text.secondary">Target</Typography><Typography sx={{ fontSize: 13, fontWeight: 400, overflowWrap: "anywhere" }}>{row.target === null ? <Button component={Link} href="/dashboard/kpi-settings" size="small">Set target</Button> : row.target + row.unit}</Typography></Grid>
        </Grid>
      </Box>)}
    </Stack>
    <TableContainer role="region" tabIndex={0} aria-label="Scrollable SHEQ KPI performance table" sx={{ display: { xs: "none", sm: "block" }, maxWidth: "100%", overflowX: "auto", "&:focus-visible": { outline: "3px solid rgba(37, 99, 235, 0.45)", outlineOffset: 2, borderRadius: 1 } }}>
      <Table size="small" sx={{ minWidth: 520 }} aria-label="SHEQ KPI performance table">
        <TableHead><TableRow sx={{ bgcolor: c.background }}>{["Indicator", "Current value", "Target", "Status"].map(h => <TableCell key={h} sx={{ fontSize: 14, letterSpacing: 0, fontWeight: 600, color: c.muted, py: 1.6 }}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>{rows.map(row => <TableRow key={row.kpiKey ?? row.name} hover>
          <TableCell sx={{ fontSize: 13, fontWeight: 500, py: 2 }}>{row.name}</TableCell>
          <TableCell sx={{ fontSize: 13, fontWeight: 500 }}>{row.value}</TableCell>
          <TableCell sx={{ fontSize: 12.5, color: c.muted }}>{row.target === null ? "Not set" : row.target + row.unit}</TableCell>
          <TableCell><StatusChip status={row.status} /></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer>
    <Typography sx={{ fontSize: 12, fontWeight: 400, mt: 2, color: c.muted }}>Rates per 200,000 hours use monthly work-hour records entered in KPI Settings. Employee-based rates use recorded monthly staff complement. Rates show unavailable when the required denominator is missing.</Typography>
  </Box>;
}

export function DashboardWorkspace({ performance = false }: { performance?: boolean }) {
  const { user, userProfile } = useAuth();
  const { preferences } = useWorkspacePreferences();
  const workspaceActions = useWorkspaceActions(userProfile?.role !== "visitor");
  const { params, update } = useDashboardLocation();
  const months = params.get("months") === "12" ? 12 : 6;
  const activeTab = ["reports", "events"].includes(params.get("tab") || "") ? params.get("tab")! : "overview";
  const cache = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const { data, dataUpdatedAt, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["vision-dashboard", user?.uid, userProfile?.organizationId],
    queryFn: () => loadDashboard(user!.uid),
    enabled: Boolean(user?.uid),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  useEffect(() => { if (dataUpdatedAt) setNow(dataUpdatedAt); }, [dataUpdatedAt]);
  useEffect(() => {
    const refresh = () => { void cache.invalidateQueries({ queryKey: ["vision-dashboard", user?.uid, userProfile?.organizationId] }); };
    window.addEventListener(RECORD_MUTATION_EVENT, refresh);
    return () => window.removeEventListener(RECORD_MUTATION_EVENT, refresh);
  }, [cache, user?.uid, userProfile?.organizationId]);
  const model = useMemo(() => {
    if (!data) return null;
    const date = new Date(now);
    const currentStart = new Date(date.getFullYear(), date.getMonth() - months + 1, 1).getTime();
    const previousStart = new Date(date.getFullYear(), date.getMonth() - months * 2 + 1, 1).getTime();
    const inc = data.incidents.filter(i => inRange(i.timestamp, currentStart, now + 1));
    const prevInc = data.incidents.filter(i => inRange(i.timestamp, previousStart, currentStart));
    const recordables = inc.filter(isRecordableIncident).length, previousRecordables = prevInc.filter(isRecordableIncident).length;
    const nearMisses = inc.filter(i => i.type === "Near Miss").length, previousNearMisses = prevInc.filter(i => i.type === "Near Miss").length;
    const lostDays = inc.filter(i => i.type === "Incident").reduce((sum, i) => sum + Math.max(0, Number(i.lostWorkDays) || 0), 0);
    const prevLostDays = prevInc.filter(i => i.type === "Incident").reduce((sum, i) => sum + Math.max(0, Number(i.lostWorkDays) || 0), 0);
    const audits = data.audits.filter(a => inRange(a.auditDate, currentStart, now + 1));
    const training = data.training.filter(t => inRange(t.trainingDate, currentStart, now + 1));
    const meetings = data.meetings.filter(m => inRange(m.meetingDate, currentStart, now + 1));
    const programs = data.programs.filter(p => inRange(p.startDate, currentStart, now + 1));
    const workHours = data.workHours.filter(item => monthInRange(item.period, currentStart, now + 1));
    const staffComplement = data.staffComplements.filter(item => monthInRange(item.period, currentStart, now + 1));
    const metricData = { incidents: inc, audits, training, meetings, programs, workHours, staffComplement, expectedMonths: months };
    const auditPct = calculateKpiMetric("audit_completion_rate", metricData);
    const trainingPct = calculateKpiMetric("training_completion_rate", metricData);
    const closurePct = calculateKpiMetric("incident_closure_rate", metricData);
    const target = (key: string) => data.targets.find(t => t.kpiKey === key);
    const result = (value: number | null, targetValue: number | null, direction: "above" | "below") => {
      if (value === null) return "Not available" as const;
      if (targetValue === null) return "No target" as const;
      if ((direction === "above" && value >= targetValue) || (direction === "below" && value <= targetValue)) return "On target" as const;
      return direction === "above" ? "Below target" as const : "Above target" as const;
    };
    const makeRow = (name: string, kpiKey: string, metricKey: string, definitionKey = kpiKey): PerformanceRow => {
      const definition = kpiMetricCatalog[metricKey];
      const value = calculateKpiMetric(metricKey, metricData);
      const configured = target(definitionKey);
      const unit = definition?.unit ?? "";
      return {
        name,
        metricKey,
        kpiKey: definitionKey,
        value: value === null ? "-" : String(value) + (unit === "%" ? "%" : unit ? " " + unit : ""),
        target: configured?.value ?? null,
        unit: unit === "%" ? "%" : unit ? " " + unit : "",
        status: result(value, configured?.value ?? null, configured?.targetDirection ?? definition?.defaultTargetDirection ?? "below"),
      };
    };
    const baseRows: PerformanceRow[] = [
      makeRow("Incident closure rate", "IncidentClosureRate", "incident_closure_rate"),
      makeRow("Total recordable incident rate", "TRIR", "trir"),
      makeRow("Injury severity rate", "SeverityRate", "severity_rate"),
      makeRow("Near-miss reports", "NMFR", "near_miss_count"),
      makeRow("Audit completion rate", "AuditCompletion", "audit_completion_rate"),
      makeRow("Audit checklist compliance rate", "AuditComplianceRate", "audit_compliance_rate"),
      makeRow("Training record completion rate", "TrainingCompletion", "training_completion_rate"),
    ];
    const customRows: PerformanceRow[] = data.targets
      .filter(item => item.isCustom === true && item.isVisible !== false && !!item.metricKey)
      .map(item => makeRow(item.title?.trim() || item.kpiKey, item.kpiKey, item.metricKey!, item.kpiKey));
    const rows: PerformanceRow[] = [...baseRows, ...customRows];
    
    const visibilityKey: Record<string, string> = {};
    const visibleRows = rows.filter(row => row.kpiKey?.startsWith("Custom_")
      ? true
      : data.visibility[row.kpiKey ?? visibilityKey[row.name] ?? row.name] !== false);
    const openIncidentCount = data.incidents.filter(incident => incident.status !== "Closed").length;
    return { inc, recordables, previousRecordables, nearMisses, previousNearMisses, lostDays, prevLostDays, auditPct, audits, rows: visibleRows, openIncidentCount };
  }, [data, months, now]);

  const actionItems = workspaceActions.data?.items ?? [];
  const actionCountsReady = !workspaceActions.isPending && !workspaceActions.isError;
  const priorityActions = actionItems.filter(item => item.urgency === "critical" || item.urgency === "high");
  const priorityActionPreview = [...priorityActions].sort((a, b) =>
    Number(b.urgency === "critical") - Number(a.urgency === "critical")
    || (dateTime(a.dueDate) || Infinity) - (dateTime(b.dueDate) || Infinity)
    || a.id.localeCompare(b.id)
  ).slice(0, 3);
  const dueSoonCount = actionItems.filter(item => {
    if (!item.dueDate) return false;
    const due = new Date(item.dueDate.length === 10 ? item.dueDate + "T00:00:00" : item.dueDate);
    const today = new Date(now); today.setHours(0, 0, 0, 0);
    const limit = new Date(today); limit.setDate(limit.getDate() + 7);
    return !Number.isNaN(due.getTime()) && due >= today && due <= limit;
  }).length;


  const today = dateTime(localDay(now));
  const events: DashboardEvent[] = data ? [
    ...data.meetings.map(item => ({
      id: "meeting-" + item.id, title: item.title, type: "Meeting" as const,
      date: ms(item.meetingDate), status: ms(item.meetingDate) < today ? "Past" : "Planned", href: recordHref("sheMeetings", item.id),
    })),
    ...data.programs.map(item => ({
      id: "program-" + item.id, title: item.programName, type: "Programme" as const,
      date: ms(item.startDate), endDate: item.endDate ? ms(item.endDate) : item.status === "Ongoing" ? Math.max(today, ms(item.startDate)) : undefined,
      status: item.status, href: recordHref("shePrograms", item.id),
    })),
    ...actionItems.filter(item => Number.isFinite(dateTime(item.dueDate))).map(item => ({
      id: "deadline-" + item.id, title: item.title, type: "Deadline" as const,
      date: dateTime(item.dueDate), status: dateTime(item.dueDate) < today ? "Overdue" : "Due", href: item.href,
    })),
  ].filter(item => Number.isFinite(item.date)) : [];
  const weekEvents = events.filter(item => !["Cancelled", "Completed", "Past"].includes(item.status) && (item.endDate || item.date) >= today && item.date < today + 7 * 86400000).length;
  const pendingClassification = model?.inc.filter(item => item.classificationStatus !== "Reviewed").length ?? 0;
  const keys = [...preferences.dashboardMetrics].sort((a, b) => a === "incidents" ? -1 : b === "incidents" ? 1 : 0);
  const tabHref = (tab: string, values: Record<string, string | null> = {}) => {
    const next = new URLSearchParams(params.toString());
    next.set("tab", tab); next.set("months", String(months));
    Object.entries(values).forEach(([key, value]) => value === null ? next.delete(key) : next.set(key, value));
    return "/dashboard?" + next.toString();
  };
  const performanceHref = "/dashboard/performance?months=" + months;
  const performanceSearch = params.get("metricSearch") || "";
  const performanceStatus = params.get("metricStatus") || "all";
  const performanceRows = (model?.rows || []).filter(row => row.name.toLowerCase().includes(performanceSearch.toLowerCase()) && (performanceStatus === "all" || row.status === performanceStatus));
  const performancePages = Math.max(1, Math.ceil(performanceRows.length / 10));
  const requestedPage = Number(params.get("metricPage") || 1);
  const performancePage = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, performancePages)) : 1;
  const exceptions = (model?.rows || []).filter(row => ["Above target", "Below target", "Not available"].includes(row.status));
  const busy = isFetching || workspaceActions.isFetching;
  return <Box sx={{
    maxWidth: 1700, mx: "auto", minWidth: 0,
    ...(preferences.display.reducedMotion ? { "& .dashboard-card": { transition: "none", "&:hover": { transform: "none" } } } : {}),
  }}>
    {performance && <Box sx={{ mb: 2 }}><BackButton href={tabHref("overview")} label="Back to Dashboard" /></Box>}
    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "stretch", sm: "center" }} gap={2} sx={{ mb: 2 }}>
      <Typography component="h1" variant="h4">{performance ? "SHEQ performance" : "Dashboard"}</Typography>
      <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" gap={1.5}>
        <Select size="small" value={months} onChange={event => update({ months: Number(event.target.value) })} inputProps={{ "aria-label": "Dashboard reporting period" }} sx={{ bgcolor: "background.paper", borderRadius: 2, minWidth: 150 }}>
          <MenuItem value={6}>Last 6 months</MenuItem><MenuItem value={12}>Last 12 months</MenuItem>
        </Select>
        <Typography sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">My records</Typography>
        <Tooltip title={dataUpdatedAt ? "Last updated " + new Date(dataUpdatedAt).toLocaleString() : "Waiting for records"}><Typography tabIndex={0} sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">{dataUpdatedAt ? "Updated " + new Date(dataUpdatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "Loading"}</Typography></Tooltip>
        <IconButton aria-label="Refresh dashboard" disabled={busy} onClick={() => { void refetch(); if (userProfile?.role !== "visitor") void workspaceActions.refetch(); }} sx={{ width: 44, height: 44 }}><RefreshRounded /></IconButton>
      </Stack>
    </Stack>
    {!performance && <Tabs value={activeTab} variant="scrollable" scrollButtons="auto" aria-label="Dashboard sections" sx={{ mb: 3, "& .MuiTab-root": { fontWeight: 500, minHeight: 48, textTransform: "none" } }}>
      <Tab component={Link} scroll={false} href={tabHref("overview")} value="overview" label="Overview" id="dashboard-overview-tab" aria-controls="dashboard-panel" />
      <Tab component={Link} scroll={false} href={tabHref("reports")} value="reports" label="Reports & actions" id="dashboard-reports-tab" aria-controls="dashboard-panel" />
      <Tab component={Link} scroll={false} href={tabHref("events")} value="events" label="Events & deadlines" id="dashboard-events-tab" aria-controls="dashboard-panel" />
    </Tabs>}
    {error && <Alert severity="warning" sx={{ mb: 3 }} action={<Button color="inherit" onClick={() => void refetch()}>Retry</Button>}>{data ? "Refresh failed. Previously loaded data remains visible." : "Dashboard records could not be loaded."}</Alert>}
    {error && !data ? <Box component="section" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: c.border, py: 2 }}><Typography>No figures are shown until records are available.</Typography></Box> : isLoading || !model || !data ? <Stack spacing={2}><Skeleton variant="rounded" height={160} /><Skeleton variant="rounded" height={340} /></Stack> :
      <Box id="dashboard-panel" role={performance ? "region" : "tabpanel"} aria-label={performance ? "SHEQ performance" : undefined} aria-labelledby={performance ? undefined : "dashboard-" + activeTab + "-tab"}>
      {performance ? <>
        <Stack direction={{ xs: "column", sm: "row" }} gap={2} sx={{ mb: 2 }}>
          <TextField placeholder="Search performance indicators" type="search" size="small" label="Search performance indicators" value={performanceSearch} onChange={event => update({ metricSearch: event.target.value, metricPage: 1 })} inputProps={{ maxLength: 200 }} />
          <Select size="small" value={["all", "On target", "Above target", "Below target", "No target", "Not available"].includes(performanceStatus) ? performanceStatus : "all"} inputProps={{ "aria-label": "Performance status" }} onChange={event => update({ metricStatus: event.target.value, metricPage: 1 })}>
            <MenuItem value="all">All statuses</MenuItem>{["On target", "Above target", "Below target", "No target", "Not available"].map(status => <MenuItem key={status} value={status}>{status}</MenuItem>)}
          </Select>
        </Stack>
        <PerformanceTable rows={performanceRows.slice((performancePage - 1) * 10, performancePage * 10)} />
        {!performanceRows.length && <Typography sx={{ mt: 2 }} color="text.secondary">No indicators match these filters.</Typography>}
        <Stack alignItems="center" sx={{ mt: 2 }} spacing={1}><Pagination count={performancePages} page={performancePage} onChange={(_, page) => update({ metricPage: page })} siblingCount={0} boundaryCount={1} aria-label="Performance indicator pages" /><Typography sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">{performanceRows.length} matching indicators</Typography></Stack>
      </> : activeTab === "overview" ? <Stack spacing={3}>
        <Box component="section" aria-label="Key safety indicators" sx={{ display: "grid", gap: 1, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 168px), 1fr))", minWidth: 0, borderBlock: "1px solid", borderColor: c.border }}>
          {keys.map(key => <Box key={key} sx={{ minWidth: 0 }}>
            {({
              incidents: <Metric featured label="Recordable incidents" value={String(model.recordables)} detail="Incidents classified as recordable or lost time in the selected period. Reports awaiting classification are excluded." trend={changeLabel(model.recordables, model.previousRecordables)} />,
              lostDays: <Metric label="Lost workdays" value={String(model.lostDays)} detail="Recorded injury-related workdays lost in the selected period." trend={changeLabel(model.lostDays, model.prevLostDays)} />,
              nearMisses: <Metric label="Near misses" value={String(model.nearMisses)} detail="Near-miss reports recorded in the selected period." trend={changeLabel(model.nearMisses, model.previousNearMisses)} />,
              audits: <Metric label="Audits completed" value={model.auditPct === null ? "Unavailable" : model.auditPct + "%"} detail="Completed or closed audits divided by recorded audits in the selected period." trend={model.audits.length + (model.audits.length === 1 ? " audit in period" : " audits in period")} />,
            })[key]}
          </Box>)}
        </Box>
        <Box component="section" sx={{ borderTop: "1px solid", borderColor: c.border, pt: 2 }}>
        <SurfaceHeading title="Priority work" />
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
          <Button component={Link} href={tabHref("reports", { reportStatus: "open", reportPage: "1", reportSearch: null, reportType: "all", reportFrom: null, reportTo: null })}>{model.openIncidentCount} open reports</Button>
          {userProfile?.role !== "visitor" && <Button component={Link} href={tabHref("reports", { urgency: "priority", actionPage: "1", due: "all", actionSearch: null, actionSource: "all", actionKind: "all" })}>{actionCountsReady ? priorityActions.length : "-"} priority actions{workspaceActions.data?.warningCount ? " (partial)" : ""}</Button>}
          {preferences.dashboardSections.includes("events") && <Button component={Link} href={tabHref("events", { eventRange: "week", eventStatus: "all", eventType: "all", eventPage: "1", eventDay: null, eventView: "agenda", eventSearch: null })}>{weekEvents} events & deadlines in 7 days{workspaceActions.data?.warningCount ? " (partial)" : ""}</Button>}
          <Button component={Link} href={tabHref("reports", { reportStatus: "pending", reportPage: "1", reportSearch: null, reportFrom: localDay(new Date(new Date(now).getFullYear(), new Date(now).getMonth() - months + 1, 1).getTime()), reportTo: localDay(now), reportType: "all" })}>{pendingClassification} reports to classify in period</Button>
        </Stack>
        {userProfile?.role !== "visitor" && priorityActionPreview.length > 0 && (
          <Box component="ul" aria-label="Highest priority actions and reviews" sx={{ listStyle: "none", p: 0, m: 0 }}>
            {priorityActionPreview.map(item => (
              <Stack component="li" key={item.id} direction="row" alignItems="center" useFlexGap flexWrap="wrap" gap={1}
                sx={{ py: 1, borderBottom: "1px solid", borderColor: c.border }}>
                <Typography component={Link} href={item.href} sx={{ minWidth: 0, flex: "1 1 180px", overflowWrap: "anywhere", color: c.primary, py: 1.5, "&:hover": { textDecoration: "underline" } }}>
                  {item.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">{actionDueLabel(item.dueDate, new Date(now))}</Typography>
                <Chip size="small" label={item.urgency === "critical" ? "Critical" : "High"} color={item.urgency === "critical" ? "error" : "warning"} />
              </Stack>
            ))}
          </Box>
        )}
        {workspaceActions.isError && userProfile?.role !== "visitor" && <Alert severity="warning">Action counts are unavailable. Open Reports & actions to retry.</Alert>}
        </Box>
        <Grid container spacing={3}>
          {preferences.dashboardSections.includes("trends") && <Grid item xs={12} lg={preferences.dashboardSections.includes("auditProgress") ? 8 : 12}><ChartPanel incidents={data.incidents} months={months} now={now} /></Grid>}
          {preferences.dashboardSections.includes("auditProgress") && <Grid item xs={12} lg={preferences.dashboardSections.includes("trends") ? 4 : 12}><ProgressPanel audits={model.audits} /></Grid>}
        </Grid>
        {preferences.dashboardSections.includes("performance") && <Box component="section" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: c.border, py: 2 }}>
          <SurfaceHeading title="Performance requiring attention" action={<Button component={Link} href={performanceHref} size="small">View all performance indicators</Button>} />
          {exceptions.length ? <Stack spacing={1.5}>{exceptions.slice(0, 3).map(row => <Stack key={row.kpiKey || row.name} direction="row" justifyContent="space-between" alignItems="center" gap={1} useFlexGap flexWrap="wrap"><Typography sx={{ fontWeight: 400, fontSize: 14 }}>{row.name}</Typography><Button component={Link} href={performanceHref + "&metricStatus=" + encodeURIComponent(row.status)} size="small">{row.status}</Button></Stack>)}</Stack> : <Typography sx={{ fontWeight: 400 }} color="text.secondary">No target breaches in the available indicators.</Typography>}
        </Box>}
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
          <Button component={Link} href={performanceHref} size="small">All performance indicators</Button>
          <Button component={Link} href={"/risk-management/incidents?recordable=true&from=" + new Date(new Date(now).getFullYear(), new Date(now).getMonth() - months + 1, 1).getTime() + "&to=" + now + "&owner=" + encodeURIComponent(user?.uid || "")} size="small">Recordable source reports</Button>
        </Stack>
      </Stack> : activeTab === "reports" ? <Grid container spacing={3}>
        <Grid item xs={12} lg={userProfile?.role !== "visitor" ? 6 : 12}><ReportsPanel key={user?.uid + ":" + userProfile?.organizationId} incidents={data.incidents} /></Grid>
        {userProfile?.role !== "visitor" && <Grid item xs={12} lg={6}><ActionsPanel key={user?.uid + ":" + userProfile?.organizationId} items={actionItems} isPending={workspaceActions.isPending} isError={workspaceActions.isError} warningCount={workspaceActions.data?.warningCount || 0} onRetry={() => void workspaceActions.refetch()} now={now} /></Grid>}
      </Grid> : <EventsWorkspace key={user?.uid + ":" + userProfile?.organizationId} items={events} now={now} partial={userProfile?.role !== "visitor" && (workspaceActions.isError || !!workspaceActions.data?.warningCount)} />}
      </Box>}
  </Box>;
}
