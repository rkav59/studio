"use client";
import { useRegisterValue } from "@/contexts/register-navigation";

import { NativeSelect } from "@/components/ui/native-select";
import { StatusBadge } from "@/components/ui/status-badge";
import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ModuleSections } from "@/components/ui/module-sections";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
import { NativeField as Field } from "@/components/ui/native-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RecordDocument } from "@/components/records/record-document";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where } from "@/lib/supabase/records";
import { toIso } from "@/lib/supabase/serialization";
import { craneChecklists, craneCsv, craneOutcome, equipmentClasses, type CheckResult, type CraneInspection, type EquipmentClass } from "@/lib/crane-inspections";

type Permission = { user_id: string; can_inspect: boolean; can_review: boolean; equipment_classes: string[]; competency_reference: string };
type Person = { id: string; name: string };

const fieldClass = "min-h-12 text-base";
function localNow() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
const text = (data: FormData, name: string) => String(data.get(name) ?? "").trim();
async function rpc(name: string, params: Record<string, unknown> = {}) {
  const { data, error } = await db.client.rpc(name, params);
  if (error) throw new Error(error.message);
  return data;
}
function sameAsset(a: CraneInspection, b: CraneInspection) {
  return a.data.equipmentId.trim().toLowerCase() === b.data.equipmentId.trim().toLowerCase() && a.data.equipmentClass === b.data.equipmentClass;
}

export default function CraneHoistSafety() {
  const { user, userProfile } = useAuth();
  const cache = useQueryClient();
  const [equipmentClass, setClass] = useState<EquipmentClass>("Overhead crane");
  const [answers, setAnswers] = useState<Record<string, CheckResult>>({});
  const [formKey, setFormKey] = useState(0);
  const [unit, setUnit] = useState("kg");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useRegisterValue("crane-hoist-safety/page:search", "");
  const [status, setStatus] = useRegisterValue("crane-hoist-safety/page:status", "");
  const [from, setFrom] = useRegisterValue("crane-hoist-safety/page:from", "");
  const [to, setTo] = useRegisterValue("crane-hoist-safety/page:to", "");
  const inspectionId = useRef<string | null>(null);
  const submitting = useRef(false);
  const dirty = useRef(false);
  const manager = ["admin", "she_officer"].includes(userProfile?.role ?? "");
  const key = ["crane-hoist-inspections-v2", user?.uid, userProfile?.organizationId];
  const records = useQuery({
    queryKey: key, enabled: !!user && !!userProfile && userProfile.role !== "visitor",
    queryFn: async () => {
      const [people, permissionResponse, legacyRows] = await Promise.all([
        rpc("crane_hoist_people"),
        db.client.from("crane_hoist_permissions").select("*").eq("organization_id", userProfile!.organizationId),
        getDocs(query(collection(db, "manualHazards"), where("organizationId", "==", userProfile!.organizationId), where("module", "==", "crane-hoist-safety"))),
      ]);
      if (permissionResponse.error) throw new Error(permissionResponse.error.message);
      const rows: CraneInspection[] = [];
      for (let start = 0; ; start += 500) {
        const { data, error } = await db.client.from("crane_hoist_inspections").select("*").eq("organization_id", userProfile!.organizationId).order("created_at", { ascending: false }).order("id").range(start, start + 499);
        if (error) throw new Error(error.message);
        rows.push(...data as CraneInspection[]);
        if (data.length < 500) break;
      }
      return { rows, permissions: permissionResponse.data as Permission[], people: people as Person[], legacy: legacyRows.docs.map(r => ({ ...r.data(), id: r.id, dateIdentified: toIso(r.data().dateIdentified) }) as Record<string, unknown>) };
    },
  });
  const permission = records.data?.permissions.find(p => p.user_id === user?.uid);
  const canInspect = manager || !!(permission?.can_inspect && permission.equipment_classes.includes(equipmentClass));
  const canReview = (row: CraneInspection) => manager || !!(permission?.can_review && permission.equipment_classes.includes(row.data.equipmentClass));
  const checks = craneChecklists[equipmentClass];
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const save = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      const data = new FormData(form);
      const capacity = Number(text(data, "capacity")), plannedLoad = Number(text(data, "plannedLoad")), riggingWeight = Number(text(data, "riggingWeight"));
      const assessed = checks.map(c => ({ ...c, result: answers[c.id], detail: text(data, "detail-" + c.id) }));
      if (assessed.some(c => !c.result || (c.result !== "Pass" && !c.detail))) throw new Error("Assess every item and explain each defect or N/A result.");
      const outcome = craneOutcome(assessed, capacity, plannedLoad, riggingWeight);
      if (outcome === "Prohibited" && !text(data, "isolationDetails")) {
        const message = "Record the isolation, stop-work or load-control action for the prohibited lift.";
        const field = form.elements.namedItem("isolationDetails");
        if (field instanceof HTMLTextAreaElement) {
          field.setCustomValidity(message);
          field.reportValidity();
          field.setCustomValidity("");
        }
        throw new Error(message);
      }
      const input = Object.fromEntries(["equipmentId", "location", "configuration", "operatingRadius", "boomLength", "loadChartReference", "competencyReference", "procedureReference", "remarks", "isolationDetails"].map(n => [n, text(data, n)]));
      inspectionId.current ??= crypto.randomUUID();
      await rpc("save_crane_hoist_inspection", { inspection_id: inspectionId.current, input: { ...input, equipmentClass, inspectedAt: new Date(text(data, "inspectedAt")).toISOString(), capacity, plannedLoad, riggingWeight, unit, checks: assessed } });
    },
    onSuccess: async () => {
      inspectionId.current = null; dirty.current = false; setAnswers({}); setUnit("kg"); setFormKey(k => k + 1);
      setNotice("Inspection saved. Failed inspections remain prohibited until corrections and a reviewed reinspection are recorded. This record is not authorisation to operate.");
      await refresh();
    },
  });
  const review = useMutation({
    mutationFn: async ({ row, form, decision }: { row: CraneInspection; form: HTMLFormElement; decision: string }) => {
      const data = new FormData(form);
      await rpc("review_crane_hoist_inspection", { inspection_id: row.id, expected_version: row.version, decision, comments: text(data, "comments"), competency_reference: text(data, "competencyReference"), reinspection_id: text(data, "reinspectionId") || null });
    },
    onSuccess: async () => { setNotice("Review recorded with reviewer identity and timestamp."); await refresh(); },
  });
  const assignment = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      const data = new FormData(form);
      await rpc("assign_crane_hoist_permission", { member_id: text(data, "member"), inspect: data.has("inspect"), review: data.has("review"), classes: data.getAll("classes"), competency_reference: text(data, "competencyReference") });
    },
    onSuccess: async () => { setNotice("Equipment inspection and review permissions updated."); await refresh(); },
  });
  const busy = save.isPending || review.isPending || assignment.isPending;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current || busy) return;
    submitting.current = true;
    void save.mutateAsync(e.currentTarget).catch(() => {}).finally(() => { submitting.current = false; });
  }
  function matches(data: Record<string, unknown>, date: string, currentStatus: string) {
    const haystack = JSON.stringify(data).toLowerCase();
    return (!search || haystack.includes(search.toLowerCase())) && (!status || currentStatus === status) && (!from || Date.parse(date) >= Date.parse(from + "T00:00:00")) && (!to || Date.parse(date) <= Date.parse(to + "T23:59:59.999"));
  }
  const filtered = records.data?.rows.filter(r => matches({ ...r.data, id: r.id }, r.data.inspectedAt, r.status)) ?? [];
  const legacy = records.data?.legacy.filter(r => matches(r, String(r.dateIdentified), "Legacy")) ?? [];
  const count = filtered.length + legacy.length;
  function exportHistory() {
    const url = URL.createObjectURL(new Blob([craneCsv(filtered, legacy)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "crane-hoist-inspections.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 [overflow-wrap:anywhere]">
    <PageHeading>Crane and Hoist Safety</PageHeading>
    <p className="text-muted-foreground">Pre-use inspections, competent review and defect follow-up. A completed inspection does not replace a lift plan, examination certificate or site authorisation.</p>
    {notice && <p role="status" className="rounded-lg bg-muted p-4">{notice}</p>}
    {records.isPending && userProfile?.role !== "visitor" && <p role="status">Loading inspection records and permissions.</p>}
    {userProfile?.role === "visitor" && <p>Your role cannot access crane inspection records.</p>}
    {records.isError && <div role="alert" className="space-y-3"><p>Inspections could not be loaded: {records.error.message}</p><Button variant="outline" onClick={() => void records.refetch()}>Retry loading inspections</Button></div>}
    {records.isSuccess && userProfile?.role !== "visitor" && <>
      <ModuleSections title="Crane and hoist sections" groups={[
        { title: "Inspections", links: [
          { label: "Pre-use inspection", href: "#pre-use-heading" },
          { label: "Inspection history", href: "#history-heading" },
        ] },
        { title: "Authorisation", links: [
          { label: "Inspector and reviewer permissions", href: "#inspection-permissions", hidden: !manager },
        ] },
      ]} />
      {manager && <details id="inspection-permissions" className="min-w-0 scroll-mt-24 border-b border-border py-4">
        <summary className="min-h-11 cursor-pointer font-semibold">Inspector and reviewer permissions</summary>
        <p className="my-4 text-sm text-muted-foreground">Assign equipment-specific access after checking competency. Admin and SHE Officer can record and review, but must supply a competency reference. Core checklist requirements cannot be switched off.</p>
        <form onSubmit={e => { e.preventDefault(); if (!busy) assignment.mutate(e.currentTarget); }}>
          <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <Field label="Workspace member"><NativeSelect name="member" required><option value="">Select a member</option>{records.data.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect></Field>
            <Field label="Competency / authorisation reference"><Input name="competencyReference" required maxLength={500} className={fieldClass}/></Field>
            <div className="space-y-2"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="inspect"/>May record inspections</label><label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="review"/>May perform competent reviews</label></div>
            <fieldset><legend className="text-sm font-medium">Permitted equipment classes</legend>{equipmentClasses.map(c => <label key={c} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="classes" value={c}/>{c}</label>)}</fieldset>
            <div className="form-actions"><Button type="submit" loading={assignment.isPending} className="w-full sm:w-auto">Replace member permissions</Button></div>
          </fieldset>
          <p className="mt-3 text-sm text-muted-foreground">Unchecked permissions are revoked. At least one equipment class and a reference are required.</p>
          {assignment.isError && <p role="alert">{assignment.error.message}</p>}
        </form>
        <ul className="mt-4 space-y-3 text-sm">{records.data.permissions.map(p => <li key={p.user_id}>{records.data.people.find(person => person.id === p.user_id)?.name ?? "Inactive member"}: inspection {p.can_inspect ? "allowed" : "not allowed"}; review {p.can_review ? "allowed" : "not allowed"}; {p.equipment_classes.join(", ")}. Reference: {p.competency_reference}</li>)}</ul>
      </details>}
      <section className="min-w-0 space-y-5 border-t border-border pt-4" aria-labelledby="pre-use-heading">
        <h2 id="pre-use-heading" className="type-title scroll-mt-24">Pre-use inspection</h2>
        <Field label="Equipment class"><NativeSelect disabled={busy} value={equipmentClass} onChange={e => {
          if (dirty.current && !window.confirm("Changing equipment class clears this unsaved inspection. Continue?")) return;
          setClass(e.target.value as EquipmentClass); setAnswers({}); setUnit("kg"); setFormKey(k => k + 1); inspectionId.current = null; dirty.current = false; save.reset(); setNotice("");
        }}>{equipmentClasses.map(c => <option key={c}>{c}</option>)}</NativeSelect></Field>
        {!canInspect ? <p>You need inspection permission for this equipment class. Ask an Admin or SHE Officer to assign it.</p> : <form key={formKey} onSubmit={submit} onChange={() => { dirty.current = true; if (save.isSuccess) save.reset(); }}>
          <fieldset disabled={busy} className="grid min-w-0 gap-5">
            <legend className="mb-3 text-base font-semibold">Equipment and load details</legend>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <Field label="Equipment ID"><Input name="equipmentId" required maxLength={500} className={fieldClass}/></Field>
              <Field label="Work area"><Input name="location" required maxLength={500} className={fieldClass}/></Field>
              <Field label="Actual inspection date and time (your local time)"><Input name="inspectedAt" type="datetime-local" required defaultValue={localNow()} className={fieldClass}/></Field>
              <Field label="Inspector competency / authorisation reference"><Input name="competencyReference" required maxLength={500} defaultValue={permission?.competency_reference ?? ""} className={fieldClass}/></Field>
              <Field label="Load unit"><NativeSelect name="unit" value={unit} onChange={e => {
                setUnit(e.target.value); const form = e.target.form;
                for (const name of ["capacity", "plannedLoad", "riggingWeight"]) { const input = form?.elements.namedItem(name) as HTMLInputElement | null; if (input) input.value = ""; }
              }}><option value="kg">Kilograms (kg)</option><option value="tonnes">Metric tonnes (t)</option><option value="lb">Pounds (lb)</option></NativeSelect></Field>
              <Field label={`Applicable capacity for this lift (${unit})`}><Input name="capacity" type="number" min="0.000001" max="1000000000000" step="any" required className={fieldClass}/></Field>
              <Field label={`Planned payload (${unit})`}><Input name="plannedLoad" type="number" min="0.000001" max="1000000000000" step="any" required className={fieldClass}/></Field>
              <Field label={`Rigging / accessory weight to include (${unit})`}><Input name="riggingWeight" type="number" min="0" max="1000000000000" step="any" required defaultValue="0" className={fieldClass}/></Field>
            </div>
            <p className="text-sm text-muted-foreground">Compare payload plus applicable rigging/accessory deductions against the capacity for this lift. Use the manufacturer's load-chart conventions and avoid double-counting deductions. Changing the unit clears all weight values.</p>
            {equipmentClass === "Mobile crane" && <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <Field label="Crane configuration (boom/jib, outriggers or on tyres)"><Input name="configuration" required maxLength={500} className={fieldClass}/></Field>
              <Field label="Operating radius (include unit)"><Input name="operatingRadius" required maxLength={500} className={fieldClass}/></Field>
              <Field label="Boom length (include unit)"><Input name="boomLength" required maxLength={500} className={fieldClass}/></Field>
              <Field label="Applicable load chart and capacity reference"><Input name="loadChartReference" required maxLength={500} className={fieldClass}/></Field>
            </div>}
            <Field label="Applicable site procedure / lift plan reference"><Input name="procedureReference" required maxLength={500} className={fieldClass}/></Field>
            <h3 className="type-title border-t border-border pt-4">Component checks</h3>
            <p className="text-sm text-muted-foreground">Assess each component separately. N/A needs a reason for that item; a mandatory item marked N/A remains incomplete and cannot be accepted.</p>
            <div className="space-y-4">{checks.map(c => <fieldset key={c.id} className="min-w-0 rounded-lg bg-muted p-4">
              <legend className="max-w-full px-1 text-sm font-medium">{c.label}{c.mandatory ? " (mandatory)" : ""}</legend>
              <div className="flex flex-wrap gap-x-6 gap-y-2">{(["Pass", "Defect", "Not applicable"] as const).map(option => <label key={option} className="flex min-h-11 items-center gap-3 text-sm"><input type="radio" name={"check-" + c.id} value={option} required checked={answers[c.id] === option} onChange={() => setAnswers(a => ({ ...a, [c.id]: option }))}/>{option}</label>)}</div>
              {answers[c.id] && answers[c.id] !== "Pass" && <Field key={answers[c.id]} label={answers[c.id] === "Defect" ? "Describe this defect and immediate control" : "Explain why this item is not applicable"}><Textarea name={"detail-" + c.id} required maxLength={2000} className="min-h-24 text-base"/></Field>}
            </fieldset>)}</div>
            <p role="status" className="rounded-xl bg-muted px-4 py-3 text-sm font-medium tabular-nums">{checks.filter(c => !answers[c.id]).length} unassessed; {Object.values(answers).filter(v => v === "Defect").length} defects; {Object.values(answers).filter(v => v === "Not applicable").length} not applicable.</p>
            <Field label="Isolation, stop-work or load-control action (required for defects or over-capacity load)"><Textarea name="isolationDetails" maxLength={4000} required={Object.values(answers).includes("Defect")} className="min-h-24 text-base"/></Field>
            <Field label="Additional remarks"><Textarea name="remarks" maxLength={4000} className="min-h-24 text-base"/></Field>
            <p className="text-sm font-medium">Unsafe and over-capacity findings can be saved as prohibited inspections. Do not operate equipment on the strength of saving this form.</p>
            <div className="form-actions"><Button type="submit" loading={save.isPending} className="w-full sm:w-auto sm:justify-self-start">Save inspection evidence</Button></div>
          </fieldset>
          {save.isError && <div className="mt-4 space-y-3"><p role="alert">{save.error.message} Your entries have been retained. Retry saves use the same inspection reference.</p><Button type="button" variant="outline" disabled={busy} onClick={() => {
            if (!window.confirm("Discard this unsaved form and start another inspection? Check history first if the last save may have succeeded.")) return;
            inspectionId.current = null; dirty.current = false; setAnswers({}); setUnit("kg"); setFormKey(k => k + 1); save.reset(); void refresh();
          }}>Start another inspection</Button></div>}
        </form>}
      </section>
      <section className="min-w-0 space-y-5 border-t border-border pt-4" aria-labelledby="history-heading">
        <div className="flex flex-wrap items-center justify-between gap-4"><h2 id="history-heading" className="type-title scroll-mt-24">Inspection history</h2><Button variant="outline" onClick={exportHistory} disabled={count === 0} className="w-full sm:w-auto">Export matching records</Button></div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Search inspections"><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search equipment, inspector or findings" className={fieldClass}/></Field>
          <Field label="Inspection status"><NativeSelect value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{["Prohibited", "Incomplete", "Awaiting review", "Reviewed", "Rejected", "Resolved by reinspection", "Legacy"].map(s => <option key={s}>{s}</option>)}</NativeSelect></Field>
          <Field label="Inspected from (local date)"><Input type="date" value={from} onChange={e => setFrom(e.target.value)} className={fieldClass}/></Field>
          <Field label="Inspected through (local date)"><Input type="date" value={to} onChange={e => setTo(e.target.value)} className={fieldClass}/></Field>
        </div>
        <p role="status" className="text-sm text-muted-foreground tabular-nums">{count} matching inspections. Download includes findings, reasons, references and review history.</p>
        {review.isError && <p role="alert">{review.error.message} Refresh the records before retrying if another reviewer changed this inspection.</p>}
        {count === 0 && <p className="py-6 text-muted-foreground">{records.data.rows.length || records.data.legacy.length ? "No inspections match these filters." : "No crane or hoist inspections have been recorded yet."}</p>}
        {filtered.map(row => {
          const unresolved = records.data.rows.filter(r => sameAsset(row, r) && ["Prohibited", "Incomplete", "Rejected"].includes(r.status));
          const reinspections = records.data.rows.filter(r => sameAsset(row, r) && r.id !== row.id && r.status === "Reviewed" && Date.parse(r.created_at) >= Date.parse(row.created_at) && Date.parse(r.data.inspectedAt) >= Date.parse(row.data.inspectedAt));
          const blocked = ["Prohibited", "Incomplete", "Rejected"].includes(row.status);
          return <details key={row.id} id={row.id} className="min-w-0 border-b border-border py-4">
            <summary className="min-h-11 cursor-pointer space-y-1 rounded-lg px-2 py-2 hover:bg-muted focus-visible:outline focus-visible:outline-ring"><span className="font-semibold">{row.data.equipmentId} - {row.data.equipmentClass}</span><span className="block text-sm"><StatusBadge>{row.status}</StatusBadge> � {new Date(row.data.inspectedAt).toLocaleString()} � {row.data.inspectorName}</span></summary>
            <div className="mt-5 min-w-0 space-y-5">
              {unresolved.length > 0 && <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 font-semibold text-destructive">Equipment hold: {unresolved.length} unresolved prohibited, incomplete or rejected inspection(s). Competent review of another inspection does not clear these holds.</p>}
              <RecordDocument category="manualHazards" id={row.id} data={{ ...row.data, title: "Crane / hoist inspection - " + row.data.equipmentId, status: row.status, recordedAt: row.created_at, version: row.version }}/>
              {canReview(row) && (row.status === "Awaiting review" || blocked) && <form onSubmit={e => { e.preventDefault(); if (!busy) review.mutate({ row, form: e.currentTarget, decision: (e.nativeEvent as SubmitEvent).submitter instanceof HTMLButtonElement ? ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value : "" }); }}>
                <fieldset disabled={busy} className="grid min-w-0 gap-4">
                  <h3 className="font-semibold">{blocked ? "Corrections and reviewed reinspection" : "Competent review"}</h3>
                  <Field label={blocked ? "Repairs, corrections and release basis" : "Review findings and decision basis"}><Textarea name="comments" required maxLength={4000} className="min-h-24 text-base"/></Field>
                  <Field label="Reviewer competency / authorisation reference"><Input name="competencyReference" required maxLength={500} defaultValue={permission?.competency_reference ?? ""} className={fieldClass}/></Field>
                  {blocked && <Field label="Later reviewed reinspection of the same equipment"><NativeSelect name="reinspectionId" required><option value="">Select a reviewed reinspection</option>{reinspections.map(r => <option key={r.id} value={r.id}>{new Date(r.data.inspectedAt).toLocaleString()} - {r.id}</option>)}</NativeSelect></Field>}
                  {blocked && reinspections.length === 0 && <p className="text-sm">Record and review a new inspection after corrections before resolving this record.</p>}
                  <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" required className="mt-1"/>I confirm my competency for this review and that I have checked the evidence. Site authorisation to operate remains separate.</label>
                  <div className="flex flex-wrap gap-3">{blocked ? <div className="form-actions"><Button type="submit" value="resolve" disabled={!reinspections.length} loading={review.isPending} className="w-full sm:w-auto">Record resolution by reinspection</Button></div> : <><div className="form-actions"><Button type="submit" value="accept" loading={review.isPending} className="w-full sm:w-auto">Accept inspection evidence</Button></div><div className="form-actions"><Button type="submit" value="reject" variant="outline" className="w-full sm:w-auto">Reject inspection evidence</Button></div></>}</div>
                </fieldset>
              </form>}
            </div>
          </details>;
        })}
        {legacy.map(row => <details key={String(row.id)} className="min-w-0 rounded-lg bg-muted p-4"><summary className="min-h-11 cursor-pointer">{String(row.activityDescription)} - Legacy inspection</summary><p className="my-4 text-sm">This record uses the previous checklist. Original evidence is retained; record a new inspection to use the current review workflow.</p><RecordDocument category="manualHazards" id={String(row.id)} data={row}/></details>)}
      </section>
    </>}
  </div>;
}

