"use client";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";


import { useState, type FormEvent } from "react";
import Link from "next/link";
import { NativeField } from "@/components/ui/native-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { addDoc, collection, getDocs, query, where, Timestamp, updateDoc, doc } from "@/lib/supabase/records";

const topics = {
  "Chemical hazards": "Review labels, safety data sheets, storage compatibility and ventilation checks.",
  "Biological exposure": "Review access, exposure reporting, sharps disposal and containment equipment inspection records.",
  "Physical hazards": "Review noise, radiation, repetitive tasks and workstation layout.",
  "Laboratory equipment": "Review inspection and maintenance records for centrifuges, sterilizers, gas cylinders and cryogenic equipment.",
  "Fire and electrical safety": "Check emergency arrangements, energy isolation, electrical defects and escape routes.",
  "Housekeeping": "Check walking surfaces, spill reporting and waste collection arrangements."
};
type Finding = { id: string; location: string; hazardDescription: string; labControl: string; labOwner: string; labDue: string; labEvidence?: string; labEvidenceHistory?: string[]; activityDescription?: string; localReference?: string };
const register = "manualHazards";

export default function LaboratorySafety() {
  const { user, userProfile } = useAuth();
  const canWrite = userProfile?.role === "admin" || userProfile?.role === "she_officer";
  const canReportIncident = canWrite || userProfile?.role === "she_rep";
  const cache = useQueryClient();
  const key = ["laboratorySafety", user?.uid];
  const [entryOpen, setEntryOpen] = useState(false);
  const [topic, setTopic] = useState<keyof typeof topics>("Chemical hazards");
  const findings = useQuery({ queryKey: key, enabled: !!user, queryFn: async () => {
    const snapshot = await getDocs(query(collection(db, register), where("userId", "==", user!.uid)));
    return snapshot.docs.filter(row => row.data().module === "laboratory-safety").map(row => ({ ...row.data(), id: row.id } as Finding));
  }});
  const refresh = async () => {
    await cache.invalidateQueries({queryKey:key});
    await cache.invalidateQueries({queryKey:[register]});
  };
  const save = useMutation({ mutationFn: async (form: HTMLFormElement) => {
    if (!user || !canWrite) throw new Error("Your role cannot save laboratory findings.");
    const data = new FormData(form);
    const value = (name:string) => String(data.get(name) ?? "").trim();
    if (["location","finding","control","owner","due"].some(name => !value(name))) throw new Error("Complete the finding and corrective action.");
    await addDoc(collection(db, register), { module:"laboratory-safety", userId:user.uid, activityDescription:"Laboratory inspection – " + topic, hazardDescription:value("finding"), location:value("location"), dateIdentified:Timestamp.fromDate(new Date()), identifiedBy:user.displayName || user.uid, labControl:value("level") + " – " + value("control"), labOwner:value("owner"), labDue:value("due"), localReference:value("reference") });
    form.reset();
  }, onSuccess:refresh });
  const close = useMutation({mutationFn:async ({id,evidence}:{id:string;evidence:string}) => {
    if (!canWrite) throw new Error("Your role cannot verify findings.");
    if (!evidence.trim()) throw new Error("Enter verification evidence.");
    await updateDoc(doc(db,register,id),{labEvidence:evidence.trim()});
  },onSuccess:refresh});
  const [view, setView] = useState<"all" | "open" | "verified">("all");
  const visibleFindings = (findings.data ?? []).filter(finding =>
    view === "all" || (view === "verified" ? Boolean(finding.labEvidence) : !finding.labEvidence),
  );
  function submit(event:FormEvent<HTMLFormElement>) { event.preventDefault(); save.mutate(event.currentTarget); }
  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <header className="flex min-w-0 flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <PageHeading>Laboratory Safety</PageHeading>
      <div className="flex flex-wrap items-center gap-3">
        {canReportIncident && <Link className="ui-text-link" href="/risk-management/incidents/new">Report a laboratory incident</Link>}
        {canWrite && <Button aria-expanded={entryOpen} aria-controls={entryOpen ? "lab-finding-form" : undefined} onClick={() => { save.reset(); setEntryOpen(true); }}>Record finding</Button>}
      </div>
    </header>
    <ModuleSections title="Laboratory Safety sections" groups={[
      { title: "Inspection findings", links: [
        { label: "My laboratory findings", href: "#lab-register-title" },
        { label: "Record an inspection finding", hidden: !canWrite, onSelect: () => { save.reset(); setEntryOpen(true); } },
      ] },
      { title: "Incident reporting", links: [
        { label: "Report a laboratory incident", href: "/risk-management/incidents/new", hidden: !canReportIncident },
      ] },
    ]} />
    {canWrite && entryOpen && <form id="lab-finding-form" aria-labelledby="lab-finding-title" onChange={() => { if (save.isSuccess) save.reset(); }} onSubmit={submit} className="grid min-w-0 gap-4 rounded-[var(--radius)] border border-border bg-card p-5 sm:p-6">
      <h2 id="lab-finding-title" className="type-title">Record an inspection finding</h2>
      <NativeField label="Hazard category"><NativeSelect value={topic} onChange={e=>setTopic(e.target.value as keyof typeof topics)}>{Object.keys(topics).map(t=><option key={t}>{t}</option>)}</NativeSelect></NativeField>
      <p className="text-sm text-muted-foreground">{topics[topic]}</p>
      <NativeField label="Laboratory or work area"><Input required name="location" maxLength={200}/></NativeField>
      <NativeField label="Observed hazard"><Textarea required name="finding" maxLength={1000}/></NativeField>
      <NativeField label="Control level"><NativeSelect name="level">{["Elimination","Substitution","Engineering controls","Administrative controls","Personal protective equipment"].map(l=><option key={l}>{l}</option>)}</NativeSelect></NativeField>
      <NativeField label="Corrective action"><Textarea required name="control" maxLength={1000}/></NativeField>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <NativeField label="Responsible person"><Input required name="owner"/></NativeField>
      <NativeField label="Due date"><Input type="date" required name="due"/></NativeField>
      </div>
      <NativeField label="Applicable local requirement or site procedure (optional)"><Input name="reference"/></NativeField>
      <div className="form-actions"><Button type="submit" disabled={!canWrite || save.isPending} loading={save.isPending} done={save.isSuccess}>Save laboratory finding</Button></div>
      {!canWrite && <p>Your role can view findings. Ask an administrator or SHE officer to record and verify them.</p>}
      {save.isError && <p role="alert">{save.error.message}</p>}
    </form>}
    <section aria-labelledby="lab-register-title" className="min-w-0 space-y-4 border-t border-border pt-4">
      <h2 id="lab-register-title" className="type-title">My laboratory findings</h2>
      <div role="group" aria-label="Finding status" className="flex flex-wrap gap-1">
        {([{ value: "all", label: "All findings" }, { value: "open", label: "Open" }, { value: "verified", label: "Verified" }] as const).map(option => (
          <Button key={option.value} type="button" variant="ghost" aria-pressed={view === option.value} className="aria-pressed:bg-accent aria-pressed:text-accent-foreground" onClick={() => setView(option.value)}>{option.label}</Button>
        ))}
      </div>
      {findings.isLoading && <p role="status">Loading findings…</p>}
      {findings.isError && <div role="alert" className="space-y-2"><p>Laboratory findings could not be refreshed.</p><Button type="button" variant="outline" onClick={() => void findings.refetch()} loading={findings.isFetching}>Retry loading findings</Button></div>}
      {findings.isSuccess && <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {visibleFindings.length ? `${visibleFindings.length} ${visibleFindings.length === 1 ? "finding" : "findings"}` : "No findings in this view."}
      </p>}
      {visibleFindings.map(f => <article key={f.id} className="min-w-0 space-y-3 border-b border-border pb-4 [overflow-wrap:anywhere]">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{f.location}</h3>
          <StatusBadge tone={f.labEvidence ? "success" : "info"}>{f.labEvidence ? "Verified" : "Open"}</StatusBadge>
        </header>
        <p className="text-sm text-muted-foreground">{f.activityDescription}</p>
        <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Observed hazard</dt><dd className="whitespace-pre-wrap">{f.hazardDescription}</dd></div>
          <div><dt className="text-muted-foreground">Corrective action</dt><dd className="whitespace-pre-wrap">{f.labControl}</dd></div>
          <div><dt className="text-muted-foreground">Responsible person</dt><dd>{f.labOwner}</dd></div>
          <div><dt className="text-muted-foreground">Due date</dt><dd className="tabular-nums">{f.labDue}</dd></div>
          {f.localReference && <div className="sm:col-span-2"><dt className="text-muted-foreground">Site procedure</dt><dd>{f.localReference}</dd></div>}
        </dl>
      {f.labEvidence ? <p>Verification evidence: {f.labEvidence}</p> : canWrite ? <form className="space-y-4" onSubmit={e=>{e.preventDefault();close.mutate({id:f.id,evidence:String(new FormData(e.currentTarget).get("evidence")||"")});}}><NativeField label="Verification evidence"><Input name="evidence" required/></NativeField><div className="form-actions"><Button type="submit" disabled={close.isPending} loading={close.isPending && close.variables?.id === f.id}>Verify and close finding</Button></div>{close.isError && close.variables?.id === f.id && <p role="alert">{close.error.message}</p>}</form> : null}</article>)}
      </section>
    <p className="text-sm text-muted-foreground">Inspection topics adapted from OSHA Laboratory Safety Guidance (2011). Record the requirements applicable to your site.</p>
  </div>;
}


