"use client";
import { useRegisterValue } from "@/contexts/register-navigation";

import { NativeSelect } from "@/components/ui/native-select";
import { RecordName } from "@/components/ui/record-name";
import { StatusBadge } from "@/components/ui/status-badge";
import { useId, useRef, useState, type FormEvent } from "react";
import { NativeField as Field } from "@/components/ui/native-field";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where, orderBy, RECORD_MUTATION_EVENT } from "@/lib/supabase/records";
import { toIso } from "@/lib/supabase/serialization";
import type { Contractor } from "@/lib/types";
import { blankOnboarding, contractorJobStatuses, jobStatusLabel, nextJobStatuses, onboardingHref, onboardingProblems, type ContractorJobStatus, type ContractorOnboarding } from "@/lib/contractor-onboarding";
import { BackButton } from "@/components/ui/back-button";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RecordDocument } from "@/components/records/record-document";

const control = "min-h-12 w-full min-w-0 rounded-lg bg-background px-3 py-2 text-base text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
type Save = (command: string, input: Record<string, unknown>) => Promise<void>;

function OnboardingForm({ contractor, busy, save }: { contractor: Contractor; busy: boolean; save: Save }) {
  const [data, setData] = useState<ContractorOnboarding>(() => blankOnboarding(contractor.jobOnboarding));
  const [problems, setProblems] = useState<string[]>([]);
  const checkId = useId();
  const resolved = (check: ContractorOnboarding["checks"][number]) => check.result !== "Pending" && Boolean(check.reference.trim());
  const nextCheck = data.checks.find(check => !resolved(check));
  const complete = data.checks.filter(resolved).length;
  const change = (key: keyof ContractorOnboarding, value: string) => setData(previous => ({ ...previous, [key]: value }));
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const command = (e.nativeEvent as SubmitEvent).submitter instanceof HTMLButtonElement ? ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value : "save_onboarding";
    const validation = command === "start_work" ? onboardingProblems(data, contractor) : [];
    setProblems(validation);
    if (!validation.length && !busy) void save(command, { ...data }).catch(() => {});
  }
  return <form onSubmit={submit} aria-label="Contractor onboarding form">
    <fieldset disabled={busy} className="grid min-w-0 gap-5">
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Scope of work"><Textarea value={data.scopeOfWork} onChange={e => change("scopeOfWork", e.target.value)} maxLength={4000} className="min-h-24 text-base"/></Field></div>
        <Field label="Work site / area"><Input value={data.workSite} onChange={e => change("workSite", e.target.value)} maxLength={4000} className="min-h-12 text-base"/></Field>
        <Field label="Site supervisor / client contact"><Input value={data.siteSupervisor} onChange={e => change("siteSupervisor", e.target.value)} maxLength={4000} className="min-h-12 text-base"/></Field>
        <Field label="Contractor representative"><Input value={data.contractorRepresentative} onChange={e => change("contractorRepresentative", e.target.value)} maxLength={4000} className="min-h-12 text-base"/></Field>
        <Field label="Planned start date"><Input type="date" value={data.plannedStart} onChange={e => change("plannedStart", e.target.value)} className="min-h-12 text-base"/></Field>
        <Field label="Planned end date (optional)"><Input type="date" value={data.plannedEnd} min={data.plannedStart || undefined} onChange={e => change("plannedEnd", e.target.value)} className="min-h-12 text-base"/></Field>
      </div>
      <div className="rounded-lg bg-muted p-4 text-sm leading-6">
        <p>Vetting: <StatusBadge>{contractor.vettingStatus}</StatusBadge>. Safety induction: <StatusBadge>{contractor.inductionCompleted ? "Completed" : "Pending"}</StatusBadge>{contractor.inductionDate ? " (" + new Date(contractor.inductionDate).toLocaleDateString() + ")" : ""}.</p>
        <p>Update vetting, induction and document attachments in the contractor record. Completing onboarding requires approved vetting, a valid induction date, the work details and resolved checks below.</p>
        <Link className="ui-text-link" href={"/contractor-safety/contractors/edit/" + encodeURIComponent(contractor.id)}>Edit contractor and supporting documents</Link>
        <Link className="ui-text-link" href={"/training-competence/she-induction?book=contractor&company=" + encodeURIComponent(contractor.companyName) + "&contractor=" + encodeURIComponent(contractor.id)}>Book SHE induction</Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="type-title">Onboarding checks</h3>
        <p className="text-sm" role="status">{complete} of {data.checks.length} checks resolved.</p>
        {nextCheck && <Button type="button" variant="outline" onClick={() => document.getElementById(checkId + "-" + nextCheck.id)?.focus()}>
          Go to next unresolved check
        </Button>}
      </div>
      <p className="text-sm text-muted-foreground">Use document numbers, uploaded document names or other evidence references. N/A needs an explanation and is available only for optional checks.</p>
      {data.checks.map((check, index) => <fieldset key={check.id} id={checkId + "-" + check.id} tabIndex={-1} className="min-w-0 scroll-mt-16 space-y-3 rounded-lg bg-muted p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <legend className="max-w-full px-1 text-sm font-medium">{check.label}{check.mandatory ? " (mandatory)" : ""}</legend>
        <Field label={"Result: " + check.label}><NativeSelect value={check.result} onChange={e => setData(previous => ({ ...previous, checks: previous.checks.map((c, i) => i === index ? { ...c, result: e.target.value as typeof c.result, reference: "" } : c) }))}><option>Pending</option><option>Complete</option>{!check.mandatory && <option>Not applicable</option>}</NativeSelect></Field>
        <Field label={check.result === "Not applicable" ? "Reason not applicable: " + check.label : "Evidence reference / notes: " + check.label}><Textarea value={check.reference} required={check.result !== "Pending"} maxLength={2000} className="min-h-24 text-base" onChange={e => setData(previous => ({ ...previous, checks: previous.checks.map((c, i) => i === index ? { ...c, reference: e.target.value } : c) }))}/></Field>
      </fieldset>)}
      <Field label="Additional onboarding notes"><Textarea value={data.notes} onChange={e => change("notes", e.target.value)} maxLength={4000} className="min-h-24 text-base"/></Field>
      <p className="text-sm text-muted-foreground">Job status records progress. Permits to work, job cards and site authorisation remain separate.</p>
      <div className="flex flex-wrap gap-3"><Button type="submit" value="save_onboarding" variant="outline" loading={busy} className="w-full sm:w-auto">Save onboarding draft</Button><Button type="submit" value="start_work" loading={busy} className="w-full sm:w-auto">Complete onboarding and mark Ongoing</Button></div>
    </fieldset>
    {!!problems.length && <div role="alert" className="mt-4 space-y-2 text-sm"><p className="font-medium">Complete these requirements:</p><ul className="list-disc space-y-1 pl-5">{problems.map(p => <li key={p}>{p}</li>)}</ul></div>}
  </form>;
}

export function ContractorJobStatusControls({ contractor, busy, save }: { contractor: Contractor; busy: boolean; save: Save }) {
  const options = nextJobStatuses(contractor.jobStatus);
  const [status, setStatus] = useState<ContractorJobStatus>(options[0] ?? "Onboarding");
  if (!options.length) return null;
  return <form aria-label="Contractor job status form" onSubmit={e => {
    e.preventDefault(); if (busy) return;
    const values = new FormData(e.currentTarget);
    void save("set_status", { status, reason: String(values.get("reason") ?? "").trim(), handoverReceivedBy: String(values.get("handoverReceivedBy") ?? "").trim(), handoverReference: String(values.get("handoverReference") ?? "").trim() }).catch(() => {});
  }}>
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <h3 className="type-title">{contractor.jobStatus ? "Update job stage" : "Confirm the existing job stage"}</h3>
      {!contractor.jobStatus && <p className="text-sm text-muted-foreground">This existing contractor has no recorded job stage. Confirm its actual status; this does not certify historical onboarding.</p>}
      <Field label="New job status"><NativeSelect value={status} onChange={e => setStatus(e.target.value as ContractorJobStatus)}>{options.map(s => <option key={s}>{s}</option>)}</NativeSelect></Field>
      {status === "Onboarding" && contractor.jobStatus === "Complete" && <p className="text-sm">Starting a new engagement clears the current onboarding checklist and retains the previous onboarding in the job history.</p>}
      <Field label={status === "Pending handover" ? "Work completion / handover readiness notes" : "Reason / progress note"}><Textarea name="reason" required maxLength={4000} className="min-h-24 text-base"/></Field>
      {status === "Complete" && <div className="grid min-w-0 gap-4 sm:grid-cols-2"><Field label="Handover received by"><Input name="handoverReceivedBy" required maxLength={500} className="min-h-12 text-base"/></Field><Field label="Handover acceptance reference"><Input name="handoverReference" required maxLength={500} className="min-h-12 text-base"/></Field></div>}
      <Button type="submit" loading={busy} className="w-full sm:w-auto sm:justify-self-start">Save job status</Button>
    </fieldset>
  </form>;
}

export function ContractorOnboardingWorkspace({ contractorId }: { contractorId?: string }) {
  const { user, userProfile } = useAuth();
  const cache = useQueryClient();
  const [search, setSearch] = useRegisterValue("contractor-safety/contractor-onboarding:search", "");
  const [statusFilter, setStatusFilter] = useRegisterValue("contractor-safety/contractor-onboarding:statusFilter", "");
  const [notice, setNotice] = useState("");
  const request = useRef<{ id: string; body: string } | null>(null);
  const lock = useRef(false);
  const manager = ["admin", "she_officer"].includes(userProfile?.role ?? "");
  const records = useQuery({ queryKey: ["contractor-onboarding", user?.uid, userProfile?.organizationId], enabled: !!user?.uid && userProfile?.role !== "visitor", refetchOnWindowFocus: false,
    queryFn: async () => {
      const rows = await getDocs(query(collection(db, "contractors"), where("userId", "==", user!.uid), orderBy("companyName")));
      return rows.docs.map(row => ({ ...row.data(), id: row.id, inductionDate: row.data().inductionDate ? toIso(row.data().inductionDate) : undefined }) as Contractor);
    },
  });
  const contractor = records.data?.find(c => c.id === contractorId);
  const mutation = useMutation({ mutationFn: async ({ command, input }: { command: string; input: Record<string, unknown> }) => {
    if (!contractor || !manager) throw new Error("You do not have permission to update this contractor.");
    const body = JSON.stringify({ id: contractor.id, version: contractor.jobStatusVersion ?? 0, command, input });
    if (request.current?.body !== body) request.current = { id: crypto.randomUUID(), body };
    const { error } = await db.client.rpc("change_contractor_job", { contractor_id: contractor.id, expected_version: contractor.jobStatusVersion ?? 0, command, input, request_id: request.current.id });
    if (error) throw new Error(error.message);
  }, onSuccess: async () => {
    request.current = null; setNotice("Contractor workflow saved. The register now shows the updated job status.");
    window.dispatchEvent(new CustomEvent(RECORD_MUTATION_EVENT, { detail: { collectionName: "contractors" } }));
    await Promise.all([cache.invalidateQueries({ queryKey: ["contractors"] }), cache.invalidateQueries({ queryKey: ["contractor-onboarding"] })]);
  } });
  const save: Save = async (command, input) => { if (lock.current) return; lock.current = true; setNotice(""); try { await mutation.mutateAsync({ command, input }); } finally { lock.current = false; } };
  const matches = records.data?.filter(c => (!statusFilter || (statusFilter === "unrecorded" ? !c.jobStatus : c.jobStatus === statusFilter)) && [c.companyName, c.contactPerson, c.tradeOrService, c.jobOnboarding?.scopeOfWork, jobStatusLabel(c.jobStatus)].join(" ").toLowerCase().includes(search.toLowerCase())) ?? [];
  return <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 [overflow-wrap:anywhere]">
    <BackButton href={contractorId ? "/contractor-safety/onboarding" : "/contractor-safety"} label={contractorId ? "Back to Contractor Onboarding" : "Back to Contractor Safety"}/>
    <PageHeading>Contractor Onboarding{contractor ? ": " + contractor.companyName : ""}</PageHeading>
    <p className="text-muted-foreground">Prepare contractors for work and track Onboarding, Ongoing, Pending handover and Complete separately from vetting, induction and individual job cards.</p>
    {notice && <p role="status" className="rounded-lg bg-muted p-4">{notice}</p>}
    {mutation.isError && <div role="alert" className="space-y-3"><p>{mutation.error.message} Unsaved entries have been retained.</p><Button variant="outline" onClick={() => void records.refetch()}>Refresh saved contractor</Button></div>}
    {records.isPending && userProfile?.role !== "visitor" && <p role="status">Loading contractors.</p>}
    {userProfile?.role === "visitor" && <p>Your role cannot access contractor onboarding.</p>}
    {records.isError && <div role="alert" className="space-y-3"><p>Contractors could not be loaded: {records.error.message}</p><Button variant="outline" onClick={() => void records.refetch()}>Retry loading contractors</Button></div>}
    {records.isSuccess && userProfile?.role !== "visitor" && (!contractorId ? <>
      <Card><CardHeader><CardTitle role="heading" aria-level={2}>Contractor Onboarding sections</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-3"><Button asChild variant="outline"><Link href="/contractor-safety/contractors">Contractor Register</Link></Button>{manager && <Button asChild><Link href="/contractor-safety/contractors/new">Register new contractor</Link></Button>}</CardContent></Card>
      <Card><CardHeader><CardTitle role="heading" aria-level={2}>Contractors and current job stages</CardTitle></CardHeader><CardContent className="space-y-5">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2"><Field label="Search onboarding contractors"><Input placeholder="Search company, contact, trade or work scope" value={search} onChange={e => setSearch(e.target.value)} className="min-h-12 text-base"/></Field><Field label="Filter by job status"><NativeSelect value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All job statuses</option>{contractorJobStatuses.map(s => <option key={s}>{s}</option>)}<option value="unrecorded">Status not recorded</option></NativeSelect></Field></div>
        <p role="status" className="text-sm text-muted-foreground tabular-nums">{matches.length} matching contractors</p>
        {!matches.length && <p className="py-6 text-muted-foreground">{records.data.length ? "No contractors match these filters." : "Register a contractor to begin onboarding."}</p>}
        {matches.map(c => <article key={c.id} className="flex min-w-0 flex-col gap-4 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><h3 className="font-semibold"><RecordName href={onboardingHref(c.id)}>{c.companyName}</RecordName></h3><p className="text-sm text-muted-foreground">{c.tradeOrService} � {c.contactPerson}</p><p className="mt-2 text-sm">Job status: <StatusBadge>{jobStatusLabel(c.jobStatus)}</StatusBadge></p></div></article>)}
      </CardContent></Card>
    </> : !contractor ? <p>Contractor not found or unavailable to your account.</p> : <>
      <Card><CardHeader><CardTitle role="heading" aria-level={2}>Current job status: {jobStatusLabel(contractor.jobStatus)}</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-sm">Vetting: <StatusBadge>{contractor.vettingStatus}</StatusBadge> Induction: <StatusBadge>{contractor.inductionCompleted ? "Completed" : "Pending"}</StatusBadge></p><p className="text-sm text-muted-foreground">Status changes record the responsible account and time. Complete requires handover acceptance details. A new engagement can begin after completion.</p>{!contractor.jobOnboarding?.completedAt && contractor.jobStatus && contractor.jobStatus !== "Onboarding" && <p className="rounded-lg bg-muted p-3 text-sm">This job stage was confirmed without recorded onboarding completion. The status is not evidence of safety clearance.</p>}{manager && <ContractorJobStatusControls key={contractor.id + ":" + (contractor.jobStatusVersion ?? 0)} contractor={contractor} busy={mutation.isPending} save={save}/>}</CardContent></Card>
      {manager && (!contractor.jobStatus || contractor.jobStatus === "Onboarding") && <Card><CardHeader><CardTitle role="heading" aria-level={2}>Prepare contractor for work</CardTitle></CardHeader><CardContent><OnboardingForm key={contractor.id + ":" + (contractor.jobStatusVersion ?? 0)} contractor={contractor} busy={mutation.isPending} save={save}/></CardContent></Card>}
      {!manager && <p className="text-sm text-muted-foreground">Only Admin and SHE Officer may prepare onboarding or update job stages.</p>}
      <RecordDocument category="contractors" id={contractor.id} data={{ title: contractor.companyName + " - onboarding and job history", status: jobStatusLabel(contractor.jobStatus), onboarding: contractor.jobOnboarding ?? "No onboarding details recorded", jobHistory: contractor.jobStatusHistory ?? [] }}/>
    </>)}
  </div>;
}
