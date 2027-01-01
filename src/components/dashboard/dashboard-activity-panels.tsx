"use client";
import { StatusBadge } from "@/components/ui/status-badge";
import { dashboardActionOrder } from "@/lib/dashboard-overview";
import { recordHref } from "@/lib/resource-links";

import { Fragment, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import FilterListRounded from "@mui/icons-material/FilterListRounded";
import { usePathname, useSearchParams } from "next/navigation";
import { Alert, Box, Button, Chip, FormControl, FormLabel, MenuItem, Pagination, Select, Stack, TextField, Typography } from "@mui/material";
import type { Incident } from "@/lib/types";
import { actionDueLabel, type HubActionItem } from "@/lib/hub-actions";


export type DashboardEvent = {
  id: string; title: string; type: "Meeting" | "Programme" | "Deadline";
  date: number; endDate?: number; status: string; href: string;
};
export function useDashboardLocation() {
  const path = usePathname();
  const params = useSearchParams();
  const update = (values: Record<string, string | number | null>) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(values).forEach(([key, value]) => value === null || value === "" ? next.delete(key) : next.set(key, String(value)));
    window.history.replaceState(null, "", path + (next.size ? "?" + next.toString() : ""));
  };
  return { params, update };
}
export function localDay(value: number) {
  const date = new Date(value);
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}
export function dateTime(value?: string) {
  if (!value) return NaN;
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00" : value).getTime();
}
function formatDate(value: number) {
  return Number.isFinite(value) ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Date not recorded";
}
const filtersSx = { display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(2,minmax(0,1fr))", xl: "repeat(3,minmax(0,1fr))" }, mb: 2 };
const rowSx = { py: 1.5, minWidth: 0, borderBottom: "1px solid", borderColor: "divider" };
const clampText = { overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontWeight: 500 } as const;
function Choice({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  const labelId = useId();
  return (
    <FormControl size="small" fullWidth>
      <FormLabel id={labelId} component="span" sx={{ mb: 0.5, fontSize: "var(--type-metadata-size)", fontWeight: 500 }}>
        {label}
      </FormLabel>
      <Select
        labelId={labelId}
        value={options.some(item => item.value === value) ? value : options[0].value}
        onChange={event => onChange(event.target.value)}
      >
        {options.map(item => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
      </Select>
    </FormControl>
  );
}
function DateFilter({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <Stack spacing={0.5}>
      <FormLabel htmlFor={id} sx={{ fontSize: "var(--type-metadata-size)", fontWeight: 500 }}>{label}</FormLabel>
      <TextField id={id} type="date" size="small" value={value} onChange={event => onChange(event.target.value)} />
    </Stack>
  );
}
const option = (value: string, label = value) => ({ value, label });

/** Freeze membership/order during refresh; update the contents of existing rows in place. */
function useStableRows<T extends { id: string }>(items: T[], filterKey: string) {
  const [snapshot, setSnapshot] = useState(() => ({ key: filterKey, ids: items.map(item => item.id) }));
  const signature = items.map(item => item.id).join("|");
  useEffect(() => {
    if (snapshot.key !== filterKey) setSnapshot({ key: filterKey, ids: items.map(item => item.id) });
  }, [filterKey, signature, snapshot.key]); // Membership changes deliberately await user acceptance.
  const ids = snapshot.key === filterKey ? snapshot.ids : items.map(item => item.id);
  const current = new Map(items.map(item => [item.id, item]));
  const rows = ids.map(id => current.get(id)).filter((item): item is T => !!item);
  return { rows, changed: ids.join("|") !== signature, accept: () => setSnapshot({ key: filterKey, ids: items.map(item => item.id) }) };
}
function PagedList<T extends { id: string }>({ items, filterKey, pageKey, label, empty, render }: {
  items: T[]; filterKey: string; pageKey: string; label: string; empty: string; render: (item: T, index: number, page: T[]) => ReactNode;
}) {
  const { params, update } = useDashboardLocation();
  const stable = useStableRows(items, filterKey);
  const pages = Math.max(1, Math.ceil(stable.rows.length / 5));
  const requested = Number(params.get(pageKey) || 1);
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(requested, pages)) : 1;
  const visible = stable.rows.slice((page - 1) * 5, page * 5);
  return <>
    {stable.changed && <Alert severity="info" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={stable.accept}>Show updates</Button>}>Updates available. Your current list order is preserved.</Alert>}
    <Typography role="status" color="text.secondary" sx={{ fontSize: "var(--type-metadata-size)", fontVariantNumeric: "tabular-nums", mb: 1.5 }}>{items.length} matching {label}</Typography>
    <Box role="region" aria-label={label} tabIndex={0} sx={{ maxHeight: { xs: "none", md: "min(62dvh, 560px)" }, overflowY: { xs: "visible", md: "auto" }, overscrollBehavior: "contain", pr: { md: 0.5 }, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 3, borderRadius: 1 } }}>
      <Stack spacing={1.5}>{visible.length ? visible.map((item, index) => <Fragment key={item.id}>{render(item, index, visible)}</Fragment>) : <Typography color="text.secondary" sx={{ py: 3, fontWeight: 400 }}>{empty}</Typography>}</Stack>
    </Box>
    {stable.rows.length > 0 && <Stack alignItems="center" spacing={1} sx={{ pt: 2 }}>
      <Pagination size="small" siblingCount={0} boundaryCount={1} count={pages} page={page} onChange={(_, value) => update({ [pageKey]: value })} aria-label={label + " pages"} sx={{ "& .MuiPaginationItem-root": { minHeight: 44 } }} />
      <Typography sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">{(page - 1) * 5 + 1}-{Math.min(page * 5, stable.rows.length)} of {stable.rows.length} displayed</Typography>
    </Stack>}
  </>;
}
function PanelTitle({ title, action }: { title: string; action?: ReactNode }) {
  return <Stack direction="row" justifyContent="space-between" alignItems="center" useFlexGap flexWrap="wrap" gap={1} sx={{ mb: 2 }}><Typography component="h2" sx={{ fontSize: "var(--type-title-size)", fontWeight: 600 }}>{title}</Typography>{action}</Stack>;
}
function SearchAndFilters({ searchLabel, placeholder = searchLabel, search, onSearch, filterLabel, activeCount, clearLabel, onClear, children }: {
  searchLabel: string;
  placeholder?: string;
  search: string;
  onSearch: (value: string) => void;
  filterLabel: string;
  activeCount: number;
  clearLabel: string;
  onClear: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const filtersId = useId();

  return <>
    <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 2 }}>
      <TextField
        type="search"
        size="small"
        placeholder={placeholder}
        value={search}
        onChange={event => onSearch(event.target.value)}
        inputProps={{ "aria-label": searchLabel, maxLength: 200 }}
        sx={{ flex: 1, minWidth: 0 }}
      />
      <Button
        variant="outlined"
        startIcon={<FilterListRounded />}
        aria-expanded={open}
        aria-controls={filtersId}
        onClick={() => setOpen(open => !open)}
        sx={{ flexShrink: 0, minHeight: 44, px: { xs: 1, sm: 2 }, "& .MuiButton-startIcon": { mr: 0.5, ml: 0 } }}
      >
        Filters{activeCount ? " (" + activeCount + ")" : ""}
      </Button>
    </Stack>
    <Box id={filtersId} role="group" aria-label={filterLabel} hidden={!open}>
      {open && <Box sx={filtersSx}>
        {children}
        {activeCount > 0 && <Button onClick={onClear} sx={{ justifySelf: "start" }}>{clearLabel}</Button>}
      </Box>}
    </Box>
  </>;
}
export function ReportsPanel({ incidents }: { incidents: Incident[] }) {
  const { params, update } = useDashboardLocation();

  const q = params.get("reportSearch") || "", status = params.get("reportStatus") || "open", type = params.get("reportType") || "all";
  const from = params.get("reportFrom") || "", to = params.get("reportTo") || "";
  const filterKey = [q, status, type, from, to].join("|");
  const filtered = incidents.filter(item => {
    const date = dateTime(item.timestamp), itemStatus = item.status || "Open";
    return (!q || [item.description, item.location, item.type].join(" ").toLowerCase().includes(q.toLowerCase()))
      && (status === "all" || (status === "open" ? itemStatus !== "Closed" : status === "pending" ? item.classificationStatus !== "Reviewed" : itemStatus === status))
      && (type === "all" || item.type === type)
      && (!from || date >= dateTime(from)) && (!to || date < dateTime(to) + 86400000);
  }).sort((a, b) => dateTime(b.timestamp) - dateTime(a.timestamp) || a.id.localeCompare(b.id));
  const set = (key: string, value: string) => update({ [key]: value, reportPage: 1 });
  return <Box component="section" aria-label="Report activity" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: "divider", py: 2 }}>
    <PanelTitle title="Reports" action={<Link className="ui-text-link" href="/risk-management/incidents">View all reports</Link>} />
    <SearchAndFilters
      searchLabel="Search reports"
      search={q}
      onSearch={value => set("reportSearch", value)}
      filterLabel="Report filters"
      activeCount={[status !== "open", type !== "all", Boolean(from), Boolean(to)].filter(Boolean).length}
      clearLabel="Clear report filters"
      onClear={() => update({ reportStatus: null, reportType: null, reportFrom: null, reportTo: null, reportPage: 1 })}
    >
      <Choice label="Report status" value={status} onChange={value => set("reportStatus", value)} options={[option("open", "Unresolved"), option("all", "All statuses"), option("pending", "Awaiting classification"), ...["Open", "Under Investigation", "Actions Pending", "Closed"].map(value => option(value))]} />
      <Choice label="Report type" value={type} onChange={value => set("reportType", value)} options={[option("all", "All types"), ...["Incident", "Near Miss", "Hazard"].map(value => option(value))]} />
      <DateFilter label="Reported from" value={from} onChange={value => set("reportFrom", value)} />
      <DateFilter label="Reported to" value={to} onChange={value => set("reportTo", value)} />
    </SearchAndFilters>
    <PagedList items={filtered} filterKey={filterKey} pageKey="reportPage" label="reports" empty="No reports match these filters." render={item => <Box component="article" sx={rowSx}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" useFlexGap flexWrap="wrap" gap={1}><Typography sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">{item.type} / {formatDate(dateTime(item.timestamp))}</Typography><StatusBadge>{item.status || "Open"}</StatusBadge></Stack>
      <Link className="ui-text-link ui-record-link mt-1" href={recordHref("incidents", item.id)}><span className="line-clamp-2">{item.description || "Read report"}</span></Link>
      <Typography sx={{ fontSize: 12, fontWeight: 400, mt: 0.5, overflowWrap: "anywhere" }} color="text.secondary">{item.location || "Location not recorded"}</Typography>
    </Box>} />

  </Box>;
}
export function ActionsPanel({ items, isPending, isError, warningCount, onRetry, now }: { items: HubActionItem[]; isPending: boolean; isError: boolean; warningCount: number; onRetry: () => void; now: number }) {
  const { params, update } = useDashboardLocation();
  const q = params.get("actionSearch") || "", urgency = params.get("urgency") || "all", kind = params.get("actionKind") || "all", due = params.get("due") || "all", source = params.get("actionSource") || "all";
  const start = dateTime(localDay(now));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const filtered = dashboardActionOrder(items).filter(item => {
    const date = dateTime(item.dueDate);
    return (!q || [item.title, item.context, item.source].join(" ").toLowerCase().includes(q.toLowerCase()))
      && (urgency === "all" || (urgency === "priority" ? ["critical", "high"].includes(item.urgency) : item.urgency === urgency))
      && (kind === "all" || item.kind === kind) && (source === "all" || item.source === source)
      && (due === "all" || (due === "overdue" ? date < start : due === "week" ? date >= start && date < end.getTime() : !Number.isFinite(date)));
  });
  const set = (key: string, value: string) => update({ [key]: value, actionPage: 1 });
  return <Box component="section" aria-label="Assigned actions and reviews" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: "divider", py: 2 }}>
    <PanelTitle title="Your actions & reviews" />
    <Typography sx={{ fontSize: 12, fontWeight: 400, mb: 2 }} color="text.secondary">Assigned to you. Open work across all dates.</Typography>
    <SearchAndFilters
      searchLabel="Search actions"
      search={q}
      onSearch={value => set("actionSearch", value)}
      filterLabel="Action filters"
      activeCount={[urgency, kind, due, source].filter(value => value !== "all").length}
      clearLabel="Clear action filters"
      onClear={() => update({ urgency: null, actionKind: null, due: null, actionSource: null, actionPage: 1 })}
    >
      <Choice label="Urgency" value={urgency} onChange={value => set("urgency", value)} options={[option("all", "All urgency levels"), option("priority", "Critical & high"), ...["critical", "high", "medium", "low"].map(value => option(value, value.charAt(0).toUpperCase() + value.slice(1)))]} />
      <Choice label="Action type" value={kind} onChange={value => set("actionKind", value)} options={[option("all", "Actions & reviews"), option("action", "Actions"), option("approval", "Pending reviews")]} />
      <Choice label="Due date" value={due} onChange={value => set("due", value)} options={[option("all", "All due dates"), option("overdue", "Overdue"), option("week", "Next 7 days"), option("none", "No due date")]} />
      <Choice label="Source" value={source} onChange={value => set("actionSource", value)} options={[option("all", "All sources"), ...Array.from(new Set(items.map(item => item.source))).sort().map(value => option(value))]} />
    </SearchAndFilters>
    {isPending && !items.length ? <Typography role="status">Loading actions...</Typography> : isError && !items.length ? <Alert severity="warning" action={<Button color="inherit" onClick={onRetry}>Retry</Button>}>Actions could not be loaded.</Alert> : <>
      {isError && <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" onClick={onRetry}>Retry</Button>}>Refresh failed. Previously loaded actions remain visible.</Alert>}
      {warningCount > 0 && <Alert severity="info" sx={{ mb: 2 }}>Some sources are unavailable. Counts and lists cover available sources.</Alert>}
      <PagedList items={filtered} filterKey={[q, urgency, kind, due, source].join("|")} pageKey="actionPage" label="actions" empty="No actions match these filters." render={item => <Box component="article" sx={rowSx}>
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}><Chip size="small" color={item.urgency === "critical" ? "error" : item.urgency === "high" ? "warning" : "default"} label={item.urgency.charAt(0).toUpperCase() + item.urgency.slice(1)} /><Typography sx={{ fontSize: 12, fontWeight: 400 }} color="text.secondary">{item.kind === "approval" ? "Review" : "Action"} / {item.source}</Typography></Stack>
        <Link className="ui-text-link ui-record-link mt-1" href={item.href}><span className="line-clamp-2">{item.title}</span></Link>
        <Typography sx={{ ...clampText, fontSize: 12, fontWeight: 400 }} color="text.secondary">{item.context}</Typography>
        <Typography sx={{ fontSize: 12, fontWeight: 400, mt: 0.5 }} color="text.secondary">{actionDueLabel(item.dueDate, new Date(now))}</Typography>
      </Box>} />
    </>}
  </Box>;
}
export function EventsWorkspace({ items, now, partial }: { items: DashboardEvent[]; now: number; partial?: boolean }) {
  const { params, update } = useDashboardLocation();
  const q = params.get("eventSearch") || "", type = params.get("eventType") || "all", status = params.get("eventStatus") || "all", range = params.get("eventRange") || "upcoming";
  const view = params.get("eventView") === "calendar" ? "calendar" : "agenda";
  const activeFilters = [type !== "all", status !== "all", range !== "upcoming"].filter(Boolean).length;
  const selectedDay = params.get("eventDay") || "";
  const today = dateTime(localDay(now));
  const weekEnd = new Date(today);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const monthParam = params.get("calendarMonth") || localDay(now).slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : localDay(now).slice(0, 7);
  const monthStart = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1);
  const nextMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
  const filtered = items.filter(item => {
    const effectiveEnd = item.endDate && Number.isFinite(item.endDate) ? item.endDate : item.date;
    const open = !["Completed", "Cancelled", "Past"].includes(item.status);
    return (!q || item.title.toLowerCase().includes(q.toLowerCase())) && (type === "all" || item.type === type) && (status === "all" || item.status === status)
      && (range === "all" || (range === "past" ? effectiveEnd < today : range === "week" ? effectiveEnd >= today && item.date < weekEnd.getTime() && open : effectiveEnd >= today && open));
  }).sort((a, b) => a.date - b.date || a.id.localeCompare(b.id));
  const monthItems = filtered.filter(item => item.date < nextMonth.getTime() && (item.endDate || item.date) >= monthStart.getTime());
  const agenda = view === "calendar" ? monthItems.filter(item => !selectedDay || (item.date < dateTime(selectedDay) + 86400000 && (item.endDate || item.date) >= dateTime(selectedDay))) : filtered;
  const days = Array.from({ length: 42 }, (_, i) => new Date(monthStart.getFullYear(), monthStart.getMonth(), 1 - monthStart.getDay() + i));
  const set = (key: string, value: string) => update({ [key]: value, eventPage: 1, ...(key !== "eventDay" ? { eventDay: null } : {}) });
  const shift = (offset: number) => { const date = new Date(monthStart.getFullYear(), monthStart.getMonth() + offset, 1); update({ calendarMonth: localDay(date.getTime()).slice(0, 7), eventDay: null, eventPage: 1 }); };
  return <Box component="section" sx={{ minWidth: 0, borderTop: "1px solid", borderColor: "divider", py: 2 }}>
    <PanelTitle title="Events & deadlines" action={<Link className="ui-text-link" href="/she-meetings">Manage events</Link>} />
    {partial && <Alert severity="info" sx={{ mb: 2 }}>Some deadline sources are unavailable.</Alert>}
    <SearchAndFilters
      searchLabel="Search events & deadlines"
      placeholder="Search events"
      search={q}
      onSearch={value => set("eventSearch", value)}
      filterLabel="Event filters"
      activeCount={activeFilters}
      clearLabel="Clear event filters"
      onClear={() => update({ eventType: null, eventRange: null, eventStatus: null, eventDay: null, eventPage: 1 })}
    >
      <Choice label="Event type" value={type} onChange={value => set("eventType", value)} options={[option("all", "All types"), ...["Meeting", "Programme", "Deadline"].map(value => option(value))]} />
      <Choice label="Event period" value={range} onChange={value => set("eventRange", value)} options={[option("upcoming", "Upcoming"), option("week", "Next 7 days"), option("all", "All dates"), option("past", "Past")]} />
      <Choice label="Event status" value={status} onChange={value => update({ eventStatus: value, eventRange: ["Completed", "Cancelled", "Past"].includes(value) ? "all" : range, eventPage: 1, eventDay: null })} options={[option("all", "All statuses"), ...["Planned", "Ongoing", "On Hold", "Completed", "Cancelled", "Past", "Due", "Overdue"].map(value => option(value))]} />
      <Choice label="Event view" value={view} onChange={value => set("eventView", value)} options={[option("agenda", "Agenda"), option("calendar", "Calendar")]} />
    </SearchAndFilters>
    {view === "calendar" && <>
      <Stack direction="row" justifyContent="space-between" alignItems="center" useFlexGap flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
        <Button onClick={() => shift(-1)} aria-label="Previous month">Previous</Button>
        <Typography component="h3" sx={{ fontWeight: 500 }}>{monthStart.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</Typography>
        <Button onClick={() => shift(1)} aria-label="Next month">Next</Button>
      </Stack>
      <Box role="region" aria-label="Scrollable monthly calendar" tabIndex={0} sx={{ overflowX: "auto", maxWidth: "100%", mb: 2 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(44px,1fr))", minWidth: 308, gap: 0.5 }}>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <Typography key={day} sx={{ textAlign: "center", fontSize: 12, fontWeight: 400 }} color="text.secondary">{day}</Typography>)}
          {days.map(day => {
            const key = localDay(day.getTime());
            const count = monthItems.filter(item => item.date < day.getTime() + 86400000 && (item.endDate || item.date) >= day.getTime()).length;
            return <Button key={key} onClick={() => set("eventDay", key)} aria-pressed={selectedDay === key} aria-label={formatDate(day.getTime()) + ": " + count + " events or deadlines"} sx={{ minWidth: 44, minHeight: 64, p: 0.5, display: "flex", flexDirection: "column", bgcolor: selectedDay === key ? "action.selected" : "background.default", opacity: day.getMonth() === monthStart.getMonth() ? 1 : 0.5 }}>
              <span>{day.getDate()}</span>{count > 0 && <Typography component="span" sx={{ fontSize: 11, fontWeight: 400 }}>{count}</Typography>}
            </Button>;
          })}
        </Box>
      </Box>
      {selectedDay && <Button size="small" onClick={() => update({ eventDay: null, eventPage: 1 })}>Show entire month</Button>}
    </>}
    <PagedList items={agenda} filterKey={[q, type, status, range, view, month, selectedDay].join("|")} pageKey="eventPage" label="events & deadlines" empty="No events or deadlines match these filters." render={(item, index, visible) => {
      const day = localDay(item.date);
      return <>{(index === 0 || localDay(visible[index - 1].date) !== day) && <Typography component="h3" sx={{ fontSize: 14, fontWeight: 500, pt: 1 }}>{formatDate(item.date)}</Typography>}
        <Box component="article" sx={rowSx}><Stack direction="row" useFlexGap flexWrap="wrap" gap={1}><Chip size="small" label={item.type} /><StatusBadge>{item.status}</StatusBadge></Stack><Link className="ui-text-link ui-record-link mt-1" href={item.href}><span className="line-clamp-2">{item.title}</span></Link></Box>
      </>;
    }} />
  </Box>;
}
