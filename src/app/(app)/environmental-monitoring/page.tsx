"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { RecordAction } from "@/components/ui/record-action";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { SearchField } from "@/components/ui/search-field";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";


import { useEffect, useRef, useState, type FormEvent } from "react";
import { format } from "date-fns";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { useBillingPlan } from "@/lib/billing/use-billing-plan";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/supabase/client";
import {
  monitoringCategories, monitoringCsv, monitoringStatuses, readingInput, readingStatus,
  type EnvironmentalReading,
} from "@/lib/environmental-monitoring";
import { canStartMonitoringAdd } from "@/lib/empty-state-actions";

const table = "environmental_readings";
const actionClass = "min-h-11 w-full whitespace-normal sm:w-auto";

async function loadReadings(organizationId: string) {
  const readings: EnvironmentalReading[] = [];
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await db.client.from(table).select("*").eq("organization_id", organizationId)
      .order("updated_at", { ascending: false }).order("id").range(offset, offset + 249);
    if (error) throw error;
    readings.push(...data as EnvironmentalReading[]);
    if (data.length < 250) return readings;
  }
}

function describeError(error: unknown) {
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") return error.message;
  return "The request failed. Try again.";
}

const fields = [
  { name: "site", label: "Site", limit: 160 },
  { name: "monitoring_point", label: "Monitoring point", limit: 160 },
  { name: "parameter", label: "Parameter", limit: 160 },
  { name: "unit", label: "Unit", limit: 40 },
  { name: "due_on", label: "Sampling due date", type: "date" },
  { name: "sampled_on", label: "Date sampled", type: "date" },
  { name: "result", label: "Measured result", type: "number" },
  { name: "lower_limit", label: "Lower limit", type: "number" },
  { name: "upper_limit", label: "Upper limit", type: "number" },
  { name: "limit_reference", label: "Limit reference", limit: 300, optional: true },
  { name: "method", label: "Sampling method or lab reference", limit: 300, optional: true },
] as const;

export default function EnvironmentalMonitoringPage() {
  const { userProfile } = useAuth();
  if (!userProfile) return <p role="status">Loading your workspace…</p>;
  return <MonitoringRegister key={`${userProfile.organizationId}/${userProfile.id}/${userProfile.role}`} profile={userProfile} />;
}

function MonitoringRegister({ profile }: { profile: NonNullable<ReturnType<typeof useAuth>["userProfile"]> }) {
  const { blocksStarterBulkExport } = useBillingPlan();
  const cache = useQueryClient();
  const queryKey = [table, profile.organizationId, profile.id, profile.role];
  const readings = useQuery({ queryKey, queryFn: () => loadReadings(profile.organizationId) });
  const [edit, setEdit] = useState<EnvironmentalReading | "new" | null>(null);
  const [search, setSearch] = useRegisterValue("environmental-monitoring/page:search", "");
  const [category, setCategory] = useRegisterValue("environmental-monitoring/page:category", "");
  const [status, setStatus] = useRegisterValue("environmental-monitoring/page:status", "");
  const [page, setPage] = useRegisterValue("environmental-monitoring/page:page", 0);
  const [notice, setNotice] = useState("");
  const formHeading = useRef<HTMLHeadingElement>(null);
  const formTrigger = useRef<HTMLButtonElement | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const manager = ["admin", "she_officer"].includes(profile.role);
  const writer = manager || profile.role === "she_rep";
  const today = format(new Date(), "yyyy-MM-dd");
  const record = edit && edit !== "new" ? edit : null;
  useEffect(() => {
    if (edit) formHeading.current?.focus();
    else if (formTrigger.current) {
      const trigger = formTrigger.current.isConnected ? formTrigger.current : addButton.current;
      trigger?.focus();
      formTrigger.current = null;
    }
  }, [edit]);

  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const input = readingInput(form);
      const source = db.client.from(table);
      const request = record
        ? source.update(input).eq("id", record.id).eq("organization_id", profile.organizationId).eq("version", record.version)
        : source.insert(input);
      const { data, error } = await request.select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("This record changed or is no longer editable. Close the form and reopen it to use the latest version.");
    },
    onSuccess: () => {
      setEdit(null);
      setNotice("Monitoring record saved.");
    },
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });

  function openForm(value: typeof edit, trigger?: HTMLButtonElement) {
    if (save.isPending || (value !== null && edit !== null)) return;
    if (trigger) formTrigger.current = trigger;
    save.reset();
    setNotice("");
    setEdit(value);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    save.mutate(new FormData(event.currentTarget));
  }

  const all = readings.data ?? [];
  const term = search.trim().toLowerCase();
  const matchingSite = all.filter(row => (!category || row.category === category)
    && (!term || [row.site, row.monitoring_point, row.parameter].some(value => value.toLowerCase().includes(term))));
  const filtered = matchingSite.filter(row => !status || readingStatus(row, today) === status);
  const visiblePage = Math.min(page, Math.max(0, Math.ceil(filtered.length / 20) - 1));
  const summaryStatuses = ["scheduled", "overdue", "outside_limit"] as const;

  function exportResults() {
    const url = URL.createObjectURL(new Blob(["\uFEFF", monitoringCsv(filtered, today)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `environmental-monitoring-${today}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <PageHeading>Environmental monitoring</PageHeading>
          <p className="mt-1 text-sm text-muted-foreground">Schedule sampling, record measurements and track results against site-specific limits.</p>
        </div>
        {writer && canStartMonitoringAdd(Boolean(edit), save.isPending) && <Button ref={addButton} className={actionClass} onClick={event => openForm("new", event.currentTarget)}>Add monitoring record</Button>}
      </header>
      <ModuleSections title="Environmental monitoring sections" groups={[
        { title: "Monitoring", links: [
          { label: "Monitoring register", href: "#monitoring-register" },
          { label: "Status summary", href: "#monitoring-status", hidden: !readings.isSuccess },
          { label: "Monitoring record form", href: "#monitoring-form-heading", hidden: !edit },
        ] },
      ]} />
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {readings.isSuccess && <div id="monitoring-status" role="group" aria-label="Monitoring status shortcuts" className="grid gap-2 border-y border-border py-3 sm:grid-cols-3">
        {summaryStatuses.map(value => (
          <Button
            key={value}
            type="button"
            variant="ghost"
            aria-pressed={status === value}
            className="min-w-0 justify-between gap-3 px-3 text-start aria-pressed:bg-accent aria-pressed:text-accent-foreground sm:items-start sm:justify-between"
            onClick={() => { setStatus(status === value ? "" : value); setPage(0); }}
          >
            <span>{monitoringStatuses[value]}</span>
            <span className="type-title tabular-nums">{matchingSite.filter(row => readingStatus(row, today) === value).length}</span>
          </Button>
        ))}
      </div>}
      {edit && (
        <section className="min-w-0 space-y-4 rounded-[var(--radius)] border border-border bg-card p-5 sm:p-6">
          <header><h2 id="monitoring-form-heading" tabIndex={-1} ref={formHeading} className="type-title">
            {record ? "Edit monitoring record" : "Add monitoring record"}
          </h2></header>
          <div>
            <form key={record?.id ?? "new"} aria-labelledby="monitoring-form-heading" className="space-y-4" onSubmit={submit}>
              <p className="text-sm text-muted-foreground">Enter a due date to schedule a sample. Enter the sampling date and result when you have a measurement. Limits and results use the same unit.</p>
              <fieldset className="grid min-w-0 gap-4 md:grid-cols-2">
                <legend className="mb-3 font-semibold">Sample and measurement</legend>
                <div className="space-y-2">
                  <Label htmlFor="reading-category">Category</Label>
                  <NativeSelect id="reading-category" name="category" defaultValue={record?.category ?? ""} required>
                    <option value="">Select a category</option>
                    {Object.entries(monitoringCategories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </NativeSelect>
                </div>
                {fields.map(field => (
                  <div key={field.name} className="min-w-0 space-y-2">
                    <Label htmlFor={field.name}>{field.label}</Label>
                    <Input id={field.name} name={field.name} className="h-11 text-base" type={"type" in field ? field.type : "text"}
                      step={"type" in field && field.type === "number" ? "any" : undefined}
                      maxLength={"limit" in field ? field.limit : undefined} defaultValue={record?.[field.name] ?? ""}
                      required={!("type" in field) && !("optional" in field)} />
                  </div>
                ))}
              </fieldset>
              <fieldset className="grid min-w-0 gap-4 md:grid-cols-2">
                <legend className="mb-3 font-semibold">Follow-up and notes</legend>
                <div className="space-y-2"><Label htmlFor="notes">Notes</Label><Textarea id="notes" name="notes" className="text-base" defaultValue={record?.notes} maxLength={4000} /></div>
                <div className="space-y-2"><Label htmlFor="follow_up">Follow-up actions</Label><Textarea id="follow_up" name="follow_up" className="text-base" defaultValue={record?.follow_up} maxLength={4000} /></div>
              </fieldset>
              {save.isError && <p role="alert" className="break-words text-sm text-destructive">{describeError(save.error)}</p>}
              <div className="form-actions">
                <Button type="button" variant="outline" className={actionClass} disabled={save.isPending} onClick={() => openForm(null)}>Cancel</Button>
                <Button type="submit" className={actionClass} disabled={save.isPending} loading={save.isPending} done={save.isSuccess}>{save.isPending ? "Saving…" : "Save monitoring record"}</Button>
              </div>
            </form>
          </div>
        </section>
      )}
      <section aria-labelledby="monitoring-register" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="monitoring-register" className="type-title">Monitoring register</h2>
          <Button variant="outline" className={actionClass} disabled={!filtered.length || blocksStarterBulkExport} title={blocksStarterBulkExport ? "Bulk CSV export is available on Professional and Organization plans." : undefined} onClick={exportResults}>Export filtered records</Button>
        </div>
        <div role="group" aria-label="Monitoring filters" className="grid gap-3 border-y border-border py-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="monitoring-search">Search site, point or parameter</Label>
            <SearchField placeholder="Search monitoring records" className="h-11 text-base" id="monitoring-search" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="monitoring-category-filter">Category</Label>
            <NativeSelect id="monitoring-category-filter" value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}>
              <option value="">All categories</option>
              {Object.entries(monitoringCategories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="monitoring-status-filter">Status</Label>
            <NativeSelect id="monitoring-status-filter" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
              <option value="">All statuses</option>
              {Object.entries(monitoringStatuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </div>
        </div>
        {readings.isPending && <p role="status">Loading monitoring records…</p>}
        {readings.isError && <div role="alert" className="space-y-2"><p>Could not load the monitoring register.</p><Button variant="outline" onClick={() => void readings.refetch()}>Retry</Button></div>}
        {readings.isSuccess && (filtered.length ? <p role="status" className="text-sm text-muted-foreground tabular-nums">{filtered.length} matching records</p> : <div className="flex flex-wrap gap-2">{all.length ? <Button variant="outline" onClick={() => { setSearch(""); setCategory(""); setStatus(""); setPage(0); }}>Clear filters</Button> : writer ? <Button disabled={!canStartMonitoringAdd(Boolean(edit), save.isPending)} onClick={event => openForm("new", event.currentTarget)}>Add monitoring record</Button> : <Link className="ui-text-link" href="/settings#guide">Open guide</Link>}</div>)}
        <ul className="divide-y divide-border border-y border-border">{filtered.slice(visiblePage * 20, visiblePage * 20 + 20).map(row => {
          const current = readingStatus(row, today);
          const editable = manager || (profile.role === "she_rep" && row.created_by === profile.id);
          return <li key={row.id} className="min-w-0 space-y-3 py-4 [overflow-wrap:anywhere]"><div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{monitoringCategories[row.category]} · {row.site} · {row.monitoring_point}</p>
                <h3 className="font-semibold">{row.parameter}</h3>
              </div>
              <StatusBadge tone={["outside_limit", "overdue"].includes(current) ? "critical" : undefined}>{monitoringStatuses[current]}</StatusBadge>
            </div>
            <p className="text-sm tabular-nums">
              {row.result !== null ? <><strong>{row.result} {row.unit}</strong>{row.sampled_on && <> · Sampled <time dateTime={row.sampled_on}>{row.sampled_on}</time></>}</> :
                <>Sampling due {row.due_on ? <time dateTime={row.due_on}>{row.due_on}</time> : "—"}</>}
            </p>
            <details>
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Record details</summary>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div><dt className="font-medium">Limits ({row.unit})</dt><dd className="tabular-nums">Lower {row.lower_limit ?? "—"} · Upper {row.upper_limit ?? "—"}</dd></div>
                <div><dt className="font-medium">Limit reference</dt><dd>{row.limit_reference || "—"}</dd></div>
                <div><dt className="font-medium">Method</dt><dd>{row.method || "—"}</dd></div>
                <div><dt className="font-medium">Scheduled date</dt><dd className="tabular-nums">{row.due_on || "—"}</dd></div>
                <div><dt className="font-medium">Notes</dt><dd className="whitespace-pre-wrap">{row.notes || "—"}</dd></div>
                <div><dt className="font-medium">Follow-up actions</dt><dd className="whitespace-pre-wrap">{row.follow_up || "—"}</dd></div>
              </dl>
            </details>{editable && <RecordAction action="edit" label={`Edit record: ${row.parameter}`} disabled={save.isPending} onClick={event => openForm(row, event.currentTarget)} />}</li>;
        })}</ul>
        {filtered.length > 20 && <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground tabular-nums">Page {visiblePage + 1} of {Math.ceil(filtered.length / 20)}</span>
          <Button className="min-h-11" variant="outline" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)}>Previous</Button>
          <Button className="min-h-11" variant="outline" disabled={(visiblePage + 1) * 20 >= filtered.length} onClick={() => setPage(visiblePage + 1)}>Next</Button>
        </div>}
      </section>
    </div>
  );
}

