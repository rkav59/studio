"use client";
import { MimoWorkflowAssistance } from "@/components/mimo/workflow-assistance";
import { StatusBadge } from "@/components/ui/status-badge";
import { recordHref } from "@/lib/resource-links";

import { frequentTasks } from "@/lib/workspace-navigation";
import { workspacePages } from "@/lib/workspace-preferences";
import { SectionLinks } from "@/components/ui/module-sections";
import { kpiSourceHref } from "@/lib/empty-state-actions";

import { useEffect, useMemo, useState } from "react";
import { dashboardActionOrder, dashboardIncidentHref, dashboardReportingPeriod, dashboardSectionOrder } from "@/lib/dashboard-overview";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeading } from "@/components/ui/page-heading";
import { BackButton } from "@/components/ui/back-button";
import { ActionsPanel, EventsWorkspace, ReportsPanel, dateTime, localDay, useDashboardLocation, type DashboardEvent } from "./dashboard-activity-panels";
import {
  Alert, Avatar, Box, Button, Chip, CircularProgress,
  Grid, IconButton, MenuItem, Select, Skeleton,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Tooltip, Typography, TextField, Tabs, Tab, Pagination,
} from "@mui/material";
import {
  ArrowForwardRounded,
  RefreshRounded, InfoOutlined,
} from "@mui/icons-material";
import { useQuery } from "@tanstack/react-query";
import {
  Line, LineChart, CartesianGrid,
  XAxis, YAxis,
} from "recharts";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where, RECORD_MUTATION_EVENT } from "@/lib/supabase/records";
const c = {background:"hsl(var(--background))",paper:"hsl(var(--card))",primary:"hsl(var(--primary))",secondary:"hsl(var(--primary))",heading:"hsl(var(--foreground))",muted:"hsl(var(--muted-foreground))",subtle:"hsl(var(--muted-foreground))",border:"hsl(var(--border))",positive:"hsl(var(--success))",warning:"hsl(var(--warning))",negative:"hsl(var(--critical))",info:"hsl(var(--info))"};
import { toIso } from "@/lib/supabase/serialization";
import type { Incident, SheqAudit, SheMeeting, SheProgram, TrainingRecord, KpiThreshold, KpiWorkHoursRecord, KpiStaffComplementRecord } from "@/lib/types";
import { calculateKpiMetric, isRecordableIncident, kpiMetricCatalog } from "@/lib/kpi-metrics";

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, reportingSeries } from "@/components/ui/chart";
import { WorkspaceState } from "@/components/ui/workspace-state";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useWorkspaceActions } from "@/hooks/use-workspace-actions";
import { actionDueLabel, type HubActionItem } from "@/lib/hub-actions";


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
  return (change > 0 ? "+" : "") + change + "% vs same point in prior period";
}
function SurfaceHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return <Stack direction="row" useFlexGap flexWrap="wrap" justifyContent="space-between" alignItems="flex-start" spacing={1} sx={{ mb: 2.5 }}>
    <Box sx={{ minWidth: 0, flex: "1 1 180px" }}><Typography component="h2" className="type-title">{title}</Typography>{subtitle && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{subtitle}</Typography>}</Box>
    {action}
  </Stack>;
}
function Metric({ label, value, detail, href, trend }: {
  label: string; value: string; detail: string; href: string; trend?: string;
}) {
  return <Box sx={{
    position: "relative", minWidth: 0, p: 2.5, height: "100%",
    "&&& .kpi-label, &&& .kpi-comparison": { whiteSpace: "normal", wordBreak: "normal", overflowWrap: "normal", hyphens: "none" },
  }}>
    <Tooltip title={detail}><IconButton aria-label={"About " + label} sx={{ position: "absolute", top: 8, right: 8, width: 44, height: 44 }}><InfoOutlined sx={{ fontSize: 18 }} /></IconButton></Tooltip>
    <Box sx={{ minHeight: 42, pr: 4.5 }}>
      <Link href={href} className="ui-text-link kpi-label">{label}</Link>
    </Box>
    <Typography sx={{ mt: 0.85, mb: 0.65, fontSize: { xs: 28, md: 32 }, fontWeight: 700, letterSpacing: "-0.02em", color: c.heading, overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
    {trend && <Typography className="kpi-comparison" sx={{ mt: 1, fontSize: 12, color: c.muted, fontWeight: 400 }}>{trend}</Typography>}
  </Box>;
}
function ChartPanel({ incidents, months, now, href }: { incidents: Incident[]; months: number; now: number; href: string }) {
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
    <SurfaceHeading title="Reporting trends" action={<Link className="ui-text-link" href={href}>View reports in period</Link>} />
    {hasAny && <MimoWorkflowAssistance workflow="dashboard" label="Explain this chart"
      context={() => ["Visible reporting trend for My records. Counts are reports, with no exposure-hour denominator. The latest month may be incomplete.",
        "Month | Incidents | Near misses | Hazards", ...points.map(row=>[row.key,row.incidents,row.nearMisses,row.hazards].join(" | "))].join("\n")} />}
    {hasAny ? <ChartContainer config={reportingSeries} className="h-[270px] w-full sm:h-[330px]" aria-label="Monthly counts of incidents, near misses and hazards">
      <LineChart accessibilityLayer data={points} margin={{ top: 12, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid vertical={false} strokeDasharray="4 4" />
        <XAxis dataKey="month" axisLine={false} tickLine={false} minTickGap={18} />
        <YAxis width={40} allowDecimals={false} axisLine={false} tickLine={false} />
        <ChartTooltip isAnimationActive={false} content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        {Object.entries(reportingSeries).map(([key, series]) => <Line
          key={key} dataKey={key} name={series.label} stroke={series.color} strokeDasharray={series.dash}
          strokeWidth={2.5} type="monotone" dot={false} activeDot={{ r: 4 }} isAnimationActive={false}
        />)}
      </LineChart>
    </ChartContainer> : <WorkspaceState title="No reports for this period" description="Incidents, near misses and hazards will appear here once recorded." className="mt-3" />}
  </Box>;
}
function ProgressPanel({ audits, href }: { audits: SheqAudit[]; href: string }) {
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
        
        <Button size="small" component={Link} href={audits.length ? href : "/sheq-audit/program"} endIcon={<ArrowForwardRounded />} sx={{ mt: 1.5, px: 0 }}>{audits.length ? "Open audits" : "Schedule an audit"}</Button>
      </Box>
    </Stack>
  </Box>;
}
function PerformanceTable({ rows, source }: { rows: PerformanceRow[]; source: (row: PerformanceRow) => string }) {
  return <Box component="section" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: c.border, py: 2 }}>
    <SurfaceHeading title="SHEQ performance overview" subtitle="Operational KPIs based on your recorded data and configured targets"
      action={<Button component={Link} href="/dashboard/kpi-settings" size="small" endIcon={<ArrowForwardRounded />} sx={{ whiteSpace: "nowrap" }}>KPI targets</Button>} />
    <Stack spacing={1} sx={{ display: { xs: "flex", sm: "none" } }} aria-label="SHEQ KPI performance cards">
      {rows.map(row => <Box component="article" key={row.kpiKey ?? row.name} sx={{ borderBottom: 1, borderColor: "divider", py: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" useFlexGap flexWrap="wrap" gap={1} sx={{ mb: 1.25 }}>
          <Typography component="h3" sx={{ minWidth: 0, fontSize: 13, lineHeight: 1.4, fontWeight: 500, overflowWrap: "anywhere" }}><Link className="ui-text-link ui-record-link" href={source(row)}>{row.name}</Link></Typography>
          <StatusBadge>{row.status}</StatusBadge>
        </Stack>
        {row.status === "Not available" && <Link className="ui-text-link" href={source(row)}>Add source data</Link>}
        <Grid container spacing={1}>
          <Grid item xs={6}><Typography variant="caption" color="text.secondary">Current value</Typography><Typography sx={{ fontSize: 13, fontWeight: 500, overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}>{row.value}</Typography></Grid>
          <Grid item xs={6}><Typography variant="caption" color="text.secondary">Target</Typography><Typography sx={{ fontSize: 13, fontWeight: 400, overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}>{row.target === null ? <Button component={Link} href="/dashboard/kpi-settings" size="small">Set target</Button> : row.target + row.unit}</Typography></Grid>
        </Grid>
      </Box>)}
    </Stack>
    <TableContainer role="region" tabIndex={0} aria-label="Scrollable SHEQ KPI performance table" sx={{ maxHeight: "min(65dvh, 38rem)", display: { xs: "none", sm: "block" }, maxWidth: "100%", overflowX: "auto", "&:focus-visible": { outline: "2px solid hsl(var(--ring))", outlineOffset: 2, borderRadius: 1 } }}>
      <Table stickyHeader size="small" sx={{ minWidth: 520, fontVariantNumeric: "tabular-nums" }} aria-label="SHEQ KPI performance table">
        <TableHead><TableRow sx={{ bgcolor: c.background }}>{["Indicator", "Current value", "Target", "Status"].map(h => <TableCell scope="col" key={h} sx={{ bgcolor: c.paper, fontSize: "var(--type-metadata-size)", fontWeight: 500, color: c.muted, py: 1.6 }}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>{rows.map(row => <TableRow key={row.kpiKey ?? row.name} hover>
          <TableCell component="th" scope="row" sx={{ fontSize: 13, fontWeight: 500, py: 2 }}><Link className="ui-text-link ui-record-link" href={source(row)}>{row.name}</Link></TableCell>
          <TableCell sx={{ fontSize: 13, fontWeight: 500 }}>{row.value}</TableCell>
          <TableCell sx={{ fontSize: 12.5, color: c.muted }}>{row.target === null ? <Link href="/dashboard/kpi-settings" className="ui-text-link">Set target</Link> : row.target + row.unit}</TableCell>
          <TableCell><StatusBadge>{row.status}</StatusBadge>{row.status === "Not available" && <Link className="ui-text-link block" href={source(row)}>Add source data</Link>}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer>
    <Typography sx={{ fontSize: 12, fontWeight: 400, mt: 2, color: c.muted }}>Rates per 200,000 hours use monthly work-hour records entered in KPI Settings. Employee-based rates use recorded monthly staff complement. Rates show unavailable when the required denominator is missing.</Typography>
  </Box>;
}

function TaskList({ items, now }: { items: HubActionItem[]; now: number }) {
  return <Stack component="ul" spacing={1} sx={{ listStyle: "none", m: 0, p: 0 }}>
    {items.map(item => (
      <Stack component="li" key={item.id} direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
        <Typography component={Link} href={item.href} className="ui-text-link ui-record-link"
          sx={{ minWidth: 0, flex: "1 1 220px", py: 1, fontWeight: 600, overflowWrap: "anywhere" }}>{item.title}</Typography>
        <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
          <Typography variant="body2" color="text.secondary">{actionDueLabel(item.dueDate, new Date(now))}</Typography>
          {item.urgency === "critical" || item.urgency === "high" ? <Chip size="small"
            label={item.urgency === "critical" ? "Critical" : "High"} color={item.urgency === "critical" ? "error" : "warning"} /> : null}
        </Stack>
      </Stack>
    ))}
  </Stack>;
}

function RecordPreview({ entries, empty }: { entries: { id: string; title: string; href: string; date: number }[]; empty: string }) {
  if (!entries.length) return <Typography color="text.secondary">{empty}</Typography>;
  return <Stack component="ul" spacing={1} sx={{ listStyle: "none", m: 0, p: 0 }}>
    {entries.map(entry => <Stack component="li" key={entry.id} direction="row" justifyContent="space-between" useFlexGap flexWrap="wrap" alignItems="center" gap={1}>
      <Typography component={Link} href={entry.href} className="ui-text-link ui-record-link line-clamp-2"
        sx={{ minWidth: 0, flex: "1 1 220px", py: 1, fontWeight: 600, overflowWrap: "anywhere" }}>{entry.title}</Typography>
      <Typography variant="body2" color="text.secondary">{shortDate.format(entry.date)}</Typography>
    </Stack>)}
  </Stack>;
}

export function DashboardWorkspace({ performance = false }: { performance?: boolean }) {
  const { user, userProfile } = useAuth();
  const { preferences } = useWorkspacePreferences();
  const workspaceActions = useWorkspaceActions(userProfile?.role !== "visitor");
  const { params, update } = useDashboardLocation();
  const months = params.get("months") === "12" ? 12 : 6;
  const tab = params.get("tab");
  const activeTab = tab === "reports" || tab === "events" ? tab : "overview";
  const cache = useQueryClient();
  const [openedAt] = useState(() => Date.now());
  const { data, dataUpdatedAt, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["vision-dashboard", user?.uid, userProfile?.organizationId],
    queryFn: () => loadDashboard(user!.uid),
    enabled: Boolean(user?.uid && userProfile),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  const now = dataUpdatedAt || openedAt;
  const { currentStart, previousStart, previousEnd } = dashboardReportingPeriod(now, months);
  useEffect(() => {
    const refresh = () => { void cache.invalidateQueries({ queryKey: ["vision-dashboard", user?.uid, userProfile?.organizationId] }); };
    window.addEventListener(RECORD_MUTATION_EVENT, refresh);
    return () => window.removeEventListener(RECORD_MUTATION_EVENT, refresh);
  }, [cache, user?.uid, userProfile?.organizationId]);
  const model = useMemo(() => {
    if (!data) return null;
    const inc = data.incidents.filter(i => inRange(i.timestamp, currentStart, now + 1));
    const prevInc = data.incidents.filter(i => inRange(i.timestamp, previousStart, previousEnd + 1));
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
    const previousAudits = data.audits.filter(a => inRange(a.auditDate, previousStart, previousEnd + 1));
    const previousAuditPct = calculateKpiMetric("audit_completion_rate", { ...metricData, audits: previousAudits });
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
        value: value === null ? "Unavailable" : String(value) + (unit === "%" ? "%" : unit ? " " + unit : ""),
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
    
    const visibleRows = rows.filter(row => row.kpiKey?.startsWith("Custom_")
      ? true
      : data.visibility[row.kpiKey ?? row.name] !== false);
    const openIncidentCount = data.incidents.filter(incident => incident.status !== "Closed").length;
    return { inc, recordables, previousRecordables, nearMisses, previousNearMisses, lostDays, prevLostDays, auditPct, previousAuditPct, audits, rows: visibleRows, openIncidentCount };
  }, [data, months, now, currentStart, previousStart, previousEnd]);

  const role = userProfile?.role;
  const hasTasks = Boolean(role && role !== "visitor");
  const actionItems = dashboardActionOrder(workspaceActions.data?.items ?? []);
  const priorityActions = actionItems.filter(item => item.urgency === "critical" || item.urgency === "high");
  const otherTasks = actionItems.filter(item => item.urgency === "medium" || item.urgency === "low");
  const sectionOrder = dashboardSectionOrder(role, preferences.dashboardSectionOrder);
  const incidentHref = (scope?: Parameters<typeof dashboardIncidentHref>[1], withPeriod = true) =>
    dashboardIncidentHref(user?.uid ?? "", scope, withPeriod ? { from: currentStart, to: now } : undefined);
  const auditHref = "/sheq-audit/program?" + new URLSearchParams({ from: String(currentStart), to: String(now) });
  const sourceFor = (row: PerformanceRow) => {
    if (row.status === "Not available") return kpiSourceHref(row.metricKey);
    const scopes: Record<string, Parameters<typeof dashboardIncidentHref>[1]> = {
      incident_count: "incidents", recordable_incident_count: "recordable", near_miss_count: "nearMisses",
      hazard_count: "hazards", lost_workdays: "lostDays", incident_closure_rate: "closure",
    };
    if (Object.hasOwn(scopes, row.metricKey)) return incidentHref(scopes[row.metricKey]);
    if (row.metricKey.startsWith("audit_")) return auditHref;
    if (row.metricKey.startsWith("training_")) return "/training-competence/records";
    if (row.metricKey.startsWith("meeting_")) return "/she-meetings/meetings";
    if (row.metricKey.startsWith("program_")) return "/she-meetings/programs";
    return kpiSourceHref(row.metricKey);
  };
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
  const weekEnd = new Date(today);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const upcoming = events.filter(item => !["Cancelled", "Completed", "Past"].includes(item.status)
    && (item.endDate ?? item.date) >= today && item.date < weekEnd.getTime())
    .sort((a, b) => a.date - b.date || a.id.localeCompare(b.id));
  const pendingClassification = model?.inc.filter(item => item.classificationStatus !== "Reviewed").length ?? 0;
  const recent = (data?.incidents ?? []).map(item => ({
    id: item.id, title: item.description || item.type, href: recordHref("incidents", item.id), date: ms(item.timestamp),
  })).filter(item => Number.isFinite(item.date) && item.date <= now)
    .sort((a, b) => b.date - a.date || a.id.localeCompare(b.id)).slice(0, 3);
  const keys = preferences.dashboardMetrics;
  const auditComparison = model && model.auditPct !== null && model.previousAuditPct !== null
    ? Math.round((model.auditPct - model.previousAuditPct) * 100) / 100 : null;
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
  const actionPanel = hasTasks ? <ActionsPanel key={user?.uid + ":" + userProfile?.organizationId}
    items={actionItems} isPending={workspaceActions.isPending} isError={workspaceActions.isError}
    warningCount={workspaceActions.data?.warningCount ?? 0} onRetry={() => void workspaceActions.refetch()} now={now} /> : null;
  const actionsHref = tabHref("reports", { urgency: "all", actionPage: "1", due: "all", actionSearch: null, actionSource: "all", actionKind: "all" }) + "#dashboard-actions";
  const upcomingHref = tabHref("events", { eventRange: "week", eventStatus: "all", eventType: "all", eventPage: "1", eventDay: null, eventView: "agenda", eventSearch: null });
  const partialActions = Boolean(workspaceActions.data?.warningCount || workspaceActions.isError);
  return <Box sx={{
    maxWidth: 1700, mx: "auto", minWidth: 0,
    ...(preferences.display.reducedMotion ? { "& .dashboard-card": { transition: "none", "&:hover": { transform: "none" } } } : {}),
  }}>
    {performance && <Box sx={{ mb: 2 }}><BackButton href={tabHref("overview")} label="Back to Dashboard" /></Box>}
    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "stretch", sm: "center" }} gap={2} sx={{ mb: 2 }}>
      <PageHeading className={!performance && activeTab !== "overview" ? "sr-only sm:not-sr-only" : undefined}>{performance ? "SHEQ performance" : "Dashboard"}</PageHeading>
      <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" gap={1.5}>
        <Select size="small" value={months} onChange={event => update({ months: Number(event.target.value) })} inputProps={{ "aria-label": "Dashboard reporting period" }} sx={{ bgcolor: "background.paper", borderRadius: 2, minWidth: 150 }}>
          <MenuItem value={6}>Last 6 months</MenuItem><MenuItem value={12}>Last 12 months</MenuItem>
        </Select>
        <Typography sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">My records</Typography>
        {!performance && <Link href="/settings/workspace" className="ui-text-link">Dashboard preferences</Link>}
        <Tooltip title={dataUpdatedAt ? "Last updated " + new Date(dataUpdatedAt).toLocaleString() : "Waiting for records"}><Typography tabIndex={0} sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">{dataUpdatedAt ? "Updated " + new Date(dataUpdatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "Loading"}</Typography></Tooltip>
        <IconButton aria-label="Refresh dashboard" disabled={busy} onClick={() => { void refetch(); if (userProfile?.role !== "visitor") void workspaceActions.refetch(); }} sx={{ width: 44, height: 44 }}><RefreshRounded /></IconButton>
      </Stack>
    </Stack>
    {!performance && <Tabs value={activeTab} variant="scrollable" scrollButtons="auto" aria-label="Dashboard sections" sx={{
      mb: 3, minHeight: 48, borderBottom: 1, borderColor: "divider",
      "& .MuiTabs-flexContainer": { gap: 0.5 },
      "& .MuiTab-root": { borderRadius: 2, px: 2, minHeight: 48, fontWeight: 500, textTransform: "none" },
      "& .MuiTab-root.Mui-selected": { bgcolor: "hsl(var(--accent))", color: "hsl(var(--accent-foreground))", fontWeight: 600 },
      "& .MuiTab-root.Mui-focusVisible": { outline: "2px solid hsl(var(--ring))", outlineOffset: -3 },
      "& .MuiTabs-indicator": { display: "none" },
    }}>
      <Tab component={Link} scroll={false} href={tabHref("overview")} value="overview" label="Overview" id="dashboard-overview-tab" aria-controls="dashboard-panel" />
      <Tab component={Link} scroll={false} href={tabHref("reports")} value="reports" label="Reports & actions" id="dashboard-reports-tab" aria-controls="dashboard-panel" />
      <Tab component={Link} scroll={false} href={tabHref("events")} value="events" label="Events & deadlines" id="dashboard-events-tab" aria-controls="dashboard-panel" />
    </Tabs>}
    {error && <Alert severity="warning" sx={{ mb: 3 }} action={<Button color="inherit" onClick={() => void refetch()}>Retry</Button>}>{data ? "Refresh failed. Previously loaded data remains visible." : "Dashboard records could not be loaded."}</Alert>}
    <Box id="dashboard-panel" role={performance ? "region" : "tabpanel"} aria-label={performance ? "SHEQ performance" : undefined} aria-labelledby={performance ? undefined : "dashboard-" + activeTab + "-tab"}>
      {!performance && activeTab === "overview" && <Stack spacing={3} sx={{ mb: 3 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", lg: hasTasks ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)" }, gap: 3 }}>
      <Box component="section" aria-label="Requires attention">
        <SurfaceHeading title="Requires attention" />
        {priorityActions.length > 0 ? <TaskList items={priorityActions.slice(0, 3)} now={now} /> :
          hasTasks && workspaceActions.isPending ? <Typography role="status">Loading assigned work…</Typography> :
          hasTasks && !partialActions ? <Typography color="text.secondary">No critical or overdue assigned work.</Typography> : null}
        {hasTasks && partialActions && <Typography color="text.secondary" role="status">Some assigned work is unavailable. <Link className="ui-inline-link" href={actionsHref}>Open actions</Link></Typography>}
        {model && <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
          {model.openIncidentCount > 0 && <Button component={Link} href={incidentHref("open", false)}>{model.openIncidentCount} open reports</Button>}
          {(role === "admin" || role === "she_officer") && pendingClassification > 0 &&
            <Button component={Link} href={incidentHref("pending")}>{pendingClassification} of my reports to classify</Button>}
        </Stack>}
        {!hasTasks && model && model.openIncidentCount === 0 && <Typography color="text.secondary">No open reports in your records.</Typography>}
      </Box>
      {hasTasks && !workspaceActions.isPending && <Box component="section" aria-label="My tasks">
        <SurfaceHeading title="My tasks" action={<Link className="ui-text-link" href={actionsHref}>View all assigned work{workspaceActions.data ? ` (${actionItems.length}${partialActions ? " available" : ""})` : ""}</Link>} />
        {otherTasks.length > 0 ? <TaskList items={otherTasks.slice(0, 3)} now={now} /> :
          <Typography color="text.secondary">{actionItems.length ? "Priority items are shown above." : partialActions ? "No tasks in the available sources." : "You have no assigned tasks."}</Typography>}
      </Box>}
          </Box>
          <Box component="nav" aria-label="Frequent tasks" sx={{ borderTop: "1px solid", borderColor: "divider", pt: 2 }}>
      <SurfaceHeading title="Frequent tasks" />
      <SectionLinks links={frequentTasks(workspacePages.map(([href, label]) => ({ href, label })), userProfile?.role)} />
    </Box>
      </Stack>}
      {!data && !performance && activeTab === "reports" && actionPanel ? (
        <Box id="dashboard-actions" sx={{ scrollMarginTop: 96 }}>{actionPanel}</Box>
      ) : error && !data ? (
        <Typography color="text.secondary">No figures are shown until records are available.</Typography>
      ) : isLoading || !model || !data ? (
        <Stack spacing={2} role="status"><span className="sr-only">Loading dashboard records</span><Skeleton variant="rounded" height={160} /><Skeleton variant="rounded" height={340} /></Stack>
      ) : (
      performance ? <>
        <Stack direction={{ xs: "column", sm: "row" }} gap={2} sx={{ mb: 2 }}>
          <TextField placeholder="Search performance indicators" type="search" size="small" label="Search performance indicators" value={performanceSearch} onChange={event => update({ metricSearch: event.target.value, metricPage: 1 })} inputProps={{ maxLength: 200 }} />
          <Select size="small" value={["all", "On target", "Above target", "Below target", "No target", "Not available"].includes(performanceStatus) ? performanceStatus : "all"} inputProps={{ "aria-label": "Performance status" }} onChange={event => update({ metricStatus: event.target.value, metricPage: 1 })}>
            <MenuItem value="all">All statuses</MenuItem>{["On target", "Above target", "Below target", "No target", "Not available"].map(status => <MenuItem key={status} value={status}>{status}</MenuItem>)}
          </Select>
        </Stack>
        {performanceRows.length ? <>
          <PerformanceTable rows={performanceRows.slice((performancePage - 1) * 10, performancePage * 10)} source={sourceFor} />
        <Stack alignItems="center" sx={{ mt: 2 }} spacing={1}><Pagination count={performancePages} page={performancePage} onChange={(_, page) => update({ metricPage: page })} siblingCount={0} boundaryCount={1} aria-label="Performance indicator pages" /><Typography sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">{performanceRows.length} matching indicators</Typography></Stack>
        </> : <WorkspaceState title="No performance indicators" description="No indicators match these filters."
          action={<Button onClick={() => update({ metricSearch: null, metricStatus: null, metricPage: 1 })}>Clear performance filters</Button>} />}
      </> : activeTab === "overview" ? <Stack spacing={3}>
        <Box component="section" aria-label="Key safety indicators" sx={{ borderTop: 1, borderColor: "divider", pt: 2 }}>
          <SurfaceHeading title="Key safety indicators" action={<Link className="ui-text-link" href={performanceHref}>All performance indicators</Link>} />
          <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(2,minmax(0,1fr))", lg: "repeat(auto-fit,minmax(min(100%,168px),1fr))" }, minWidth: 0 }}>
            {keys.map(key => {
              const card = {
                incidents: { label: "Recordable incidents", value: String(model.recordables), href: incidentHref("recordable"), detail: "Incidents classified as recordable or lost time in the selected period.", trend: changeLabel(model.recordables, model.previousRecordables) },
                lostDays: { label: "Lost workdays", value: String(model.lostDays), href: incidentHref("lostDays"), detail: "Recorded injury-related workdays lost in the selected period.", trend: changeLabel(model.lostDays, model.prevLostDays) },
                nearMisses: { label: "Near misses", value: String(model.nearMisses), href: incidentHref("nearMisses"), detail: "Near-miss reports recorded in the selected period.", trend: changeLabel(model.nearMisses, model.previousNearMisses) },
                audits: { label: "Audits completed", value: model.auditPct === null ? "Unavailable" : model.auditPct + "%", href: auditHref, detail: "Completed or closed audits divided by recorded audits in the selected period.", trend: auditComparison === null ? undefined : `${auditComparison > 0 ? "+" : ""}${auditComparison} percentage points vs prior period` },
              }[key];
              return <Box key={key} className="app-card" sx={{ minWidth: 0, bgcolor: c.paper, borderRadius: 2 }}>
                <Metric {...card} />
              </Box>;
            })}
          </Box>
        </Box>
        {sectionOrder.map(section => {
          if (section === "recent") return preferences.hideDashboardActivity ? null : <Box key={section} component="section">
            <SurfaceHeading title="Recent activity" action={<Link href={incidentHref(undefined, false)} className="ui-text-link">View my reports</Link>} />
            <RecordPreview entries={recent} empty="No recent reports in your records." />
          </Box>;
          if (!preferences.dashboardSections.includes(section)) return null;
          switch (section) {
            case "trends": return <ChartPanel key={section} incidents={model.inc} months={months} now={now} href={incidentHref()} />;
            case "auditProgress": return <ProgressPanel key={section} audits={model.audits} href={auditHref} />;
            case "events": return <Box key={section} component="section">
              <SurfaceHeading title="Upcoming activities" action={<Link className="ui-text-link" href={upcomingHref}>Next 7 days ({upcoming.length}{hasTasks && partialActions ? " available" : ""})</Link>} />
              <RecordPreview entries={upcoming.slice(0, 3)} empty={hasTasks && partialActions ? "No upcoming activities in available sources." : "No activities due in the next 7 days."} />
            </Box>;
            case "performance": return <Box key={section} component="section">
              <SurfaceHeading title="Performance requiring attention" action={<Link className="ui-text-link" href={performanceHref}>View all performance indicators</Link>} />
              {exceptions.length ? <Stack spacing={1}>{exceptions.slice(0, 3).map(row => (
                <Stack key={row.kpiKey ?? row.name} direction="row" alignItems="center" useFlexGap flexWrap="wrap" gap={1} justifyContent="space-between">
                  <Link className="ui-text-link ui-record-link" href={sourceFor(row)}>{row.name}</Link>
                  <StatusBadge>{row.status}</StatusBadge>
                </Stack>
              ))}</Stack> : <Typography color="text.secondary">No target breaches in the available indicators.</Typography>}
            </Box>;
          }
        })}
      </Stack> : activeTab === "reports" ? <Grid container spacing={3}>
        <Grid item xs={12} lg={hasTasks ? 6 : 12}><ReportsPanel key={user?.uid + ":" + userProfile?.organizationId} incidents={data.incidents} /></Grid>
        {actionPanel && <Grid item xs={12} lg={6} id="dashboard-actions" sx={{ scrollMarginTop: 96 }}>{actionPanel}</Grid>}
      </Grid> : <EventsWorkspace key={user?.uid + ":" + userProfile?.organizationId} items={events} now={now} partial={userProfile?.role !== "visitor" && (workspaceActions.isError || !!workspaceActions.data?.warningCount)} />
      )}
    </Box>
  </Box>;
}
