"use client";
import { MimoWorkflowAssistance } from "@/components/mimo/workflow-assistance";
import { useOperationalSubmission } from "@/hooks/use-operational-form";
import { FormActions } from "@/components/ui/form-actions";
import { RecordAction } from "@/components/ui/record-action";
import { StatusBadge } from "@/components/ui/status-badge";
import { BackButton } from "@/components/ui/back-button";

import { PageHeading } from "@/components/ui/page-heading";


import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeField } from "@/components/ui/native-field";
import { Choice, formValues, MemberChoice, NotesField, TextField } from "@/components/risk-management/investigation-form-fields";
import { downloadInvestigationReport } from "@/components/risk-management/investigation-report";
import {
  attachEvidence, canReview, canStart, changeInvestigation, displayDate, downloadEvidence, entryLabels,
  evidenceTypes, fishboneCategories, getInvestigation, investigationPath, isManager, listInvestigationHistory,
  listMembers, memberName, messageFor, statuses, type AuditEntry, type Entry, type EntryKind,
  type Investigation, type InvestigationCommand, type Member,
} from "@/lib/supabase/investigations";

const tabs = ["Overview", "Timeline", "Evidence", "Witnesses", "Root causes", "Actions", "Approvals", "Audit trail", "Report"] as const;
type Section = typeof tabs[number];
const sectionKinds: Partial<Record<Section, EntryKind[]>> = {
  Timeline: ["timeline"], Evidence: ["evidence"], Witnesses: ["witness"],
  "Root causes": ["why", "fishbone"], Actions: ["corrective", "preventive"],
};
const actionKind = (kind: EntryKind) => kind === "corrective" || kind === "preventive";
const touchButton = "min-h-11 w-full whitespace-normal sm:w-auto";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
type EditState = { kind: EntryKind; entry?: Entry };
type Change = { command: InvestigationCommand; payload?: Record<string, unknown> } | { file: File; details: string };

function localDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function EntryForm({ edit, members, entries, pending, onSave, onCancel }: {
  edit: EditState; members: Member[]; entries: Entry[]; pending: boolean;
  onSave: (change: Change) => void; onCancel: () => void;
}) {
  const { kind, entry } = edit;
  const camera = useRef<HTMLInputElement>(null);
  const [evidence, setEvidence] = useState<File | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = formValues(event.currentTarget);
    if (kind === "evidence") {
      if (evidence && !pending) onSave({ file: evidence, details: String(data.details ?? "") });
      return;
    }
    if (typeof data.occurred_at === "string") data.occurred_at = new Date(data.occurred_at).toISOString();
    onSave({ command: entry ? "edit" : "add", payload: { ...data, kind, entry_id: entry?.id } });
  }

  const name = kind === "witness" ? "Witness name" : kind === "why" ? "Question" : "Title";
  return (
    <form className="min-w-0 space-y-4 rounded-xl bg-muted p-4" onSubmit={submit}>
      <h3 className="font-semibold">{entry ? "Edit" : "Add"} {entryLabels[kind].toLowerCase()}</h3>
      {kind === "evidence" ? (
        <div className="min-w-0 space-y-2">
          <NativeField label="Choose evidence (up to 10 MB)">
            <Input id="file" className="h-auto min-h-11 text-base" type="file" accept={evidenceTypes.join(",")}
              disabled={pending} onChange={event => {
                const file = event.currentTarget.files?.[0];
                if (file) setEvidence(file);
                event.currentTarget.value = "";
              }} />
          </NativeField>
          <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              if (file) setEvidence(file);
              event.currentTarget.value = "";
            }} />
          <Button type="button" variant="outline" disabled={pending} className={touchButton}
            onClick={() => camera.current?.click()}>Take evidence photo</Button>
          {evidence && <p role="status" className="[overflow-wrap:anywhere]">{evidence.name}</p>}
          <p className="text-sm text-muted-foreground">Evidence uploads require a connection.</p>
        </div>
      ) : kind === "fishbone" ? (
        <Choice name="title" label="Fishbone category" value={entry?.title} options={fishboneCategories.map(category => ({ value: category, label: category }))} />
      ) : <TextField name="title" label={name} value={entry?.title} />}
      {kind === "timeline" && <TextField name="occurred_at" label="Event date and time (local time)" type="datetime-local" value={localDateTime(entry?.occurred_at)} />}
      {kind === "why" && <Choice name="position" label="Step" value={entry?.position?.toString()}
        options={[1, 2, 3, 4, 5].filter(n => !entries.some(row => row.position === n && row.id !== entry?.id)).map(n => ({ value: String(n), label: `Why ${n}` }))} />}
      {actionKind(kind) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <MemberChoice name="assignee_id" label="Action owner" value={entry?.assignee_id} required members={members.filter(member => member.role !== "visitor")} />
          <TextField name="due_date" label="Due date" type="date" value={entry?.due_date} />
        </div>
      )}
      <NotesField label={kind === "witness" ? "Statement" : kind === "why" ? "Answer" : kind === "fishbone" ? "Contributing cause" : "Details"}
        value={entry?.details} required={["timeline", "witness", "why", "fishbone"].includes(kind)} />
      <FormActions onCancel={onCancel} submitLabel={pending ? "Saving…" : "Save investigation notes"} loading={pending} disabled={kind === "evidence" && !evidence} cancelDisabled={pending} />
    </form>
  );
}

function Overview({ item, members, canEdit, manager, pending, onSave }: {
  item: Investigation; members: Member[]; canEdit: boolean; manager: boolean; pending: boolean; onSave: (change: Change) => void;
}) {
  const findings = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="space-y-5">
      <div className="space-y-2 break-words rounded-lg bg-muted/50 p-4">
        <h3 className="font-semibold">Linked incident at time of investigation creation</h3>
        <p className="text-sm text-muted-foreground">{[item.incident.type, item.incident.location, item.incident.severityLevel, displayDate(item.incident.timestamp)].filter(Boolean).join(" · ")}</p>
        <p className="whitespace-pre-wrap">{item.incident.description || "No incident description recorded."}</p>
      </div>
      {canEdit ? (
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          const values = formValues(event.currentTarget);
          onSave({ command: "overview", payload: { ...values, lead_id: manager ? values.lead_id : item.lead_id } });
        }}>
          <TextField name="title" label="Investigation title" maxLength={180} value={item.title} />
          <div className="grid gap-4 sm:grid-cols-2">
            {manager ? <MemberChoice name="lead_id" label="Lead investigator" required value={item.lead_id} members={members.filter(member => canStart(member.role))} />
              : <p className="break-words text-sm">Lead investigator · {memberName(members, item.lead_id)}</p>}
            <MemberChoice name="reviewer_id" label="Reviewer" value={item.reviewer_id} members={members.filter(member => member.id !== item.created_by && canReview(member.role))} />
            <TextField name="due_date" label="Target date" type="date" value={item.due_date} required={false} />
          </div>
          <NotesField label="Findings" value={item.findings} inputRef={findings} />
          <MimoWorkflowAssistance workflow="investigations" disabled={pending}
            context={()=>"Investigation: " + item.title + "\nLinked incident description: " + (item.incident.description || "Unavailable")}
            destination={{ label: "investigation findings", maxLength: 12000, read: ()=>findings.current?.value,
              write: value=>{ if(findings.current) findings.current.value=value; } }} />
          <Button type="submit" className={touchButton} disabled={pending} loading={pending}>Save overview</Button>
        </form>
      ) : (
        <dl className="grid gap-4 break-words sm:grid-cols-2">
          <div><dt className="font-medium">Lead investigator</dt><dd>{memberName(members, item.lead_id)}</dd></div>
          <div><dt className="font-medium">Reviewer</dt><dd>{memberName(members, item.reviewer_id)}</dd></div>
          <div><dt className="font-medium">Target date</dt><dd>{displayDate(item.due_date)}</dd></div>
          <div className="sm:col-span-2"><dt className="font-medium">Findings</dt><dd className="whitespace-pre-wrap">{item.findings || "No findings recorded."}</dd></div>
        </dl>
      )}
    </div>
  );
}

function InvestigationTarget({ ready, onSection }: { ready: boolean; onSection: (section: Section) => void }) {
  const params = useSearchParams();
  const section = params.get("section"), entry = params.get("entry");
  useEffect(() => { if (tabs.includes(section as Section)) onSection(section as Section); }, [section, onSection]);
  useEffect(() => {
    if (!ready || !entry) return;
    const frame = requestAnimationFrame(() => { const element = document.getElementById("investigation-entry-" + encodeURIComponent(entry)); element?.scrollIntoView({block: "center"}); element?.focus({preventScroll: true}); });
    return () => cancelAnimationFrame(frame);
  }, [ready, entry, section]);
  return null;
}
export default function InvestigationPage() {
  const { id } = useParams<{ id: string }>();
  const { userProfile: profile } = useAuth();
  const cache = useQueryClient();
  const runSave = useOperationalSubmission();
  const [section, setSection] = useState<Section>("Overview");
  const [edit, setEdit] = useState<EditState | null>(null);
  const [completion, setCompletion] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const scope = [profile?.organizationId, profile?.id, profile?.role];
  const enabled = !!profile && profile.role !== "visitor" && uuid.test(id);
  const investigation = useQuery({
    queryKey: ["investigation", ...scope, id], queryFn: () => getInvestigation(id), enabled,
  });
  const entriesQuery = useQuery({
    queryKey: ["investigation-entries", ...scope, id],
    queryFn: () => listInvestigationHistory(id, "investigation_entries"), enabled,
  });
  const auditQuery = useQuery({
    queryKey: ["investigation-audit", ...scope, id],
    queryFn: () => listInvestigationHistory(id, "investigation_audit"), enabled,
  });
  const membersQuery = useQuery({
    queryKey: ["investigation-members", ...scope],
    queryFn: () => listMembers(profile!.organizationId), enabled,
  });

  const mutation = useMutation({
    mutationFn: (change: Change) => {
      const item = investigation.data!;
      return "file" in change
        ? attachEvidence(item, profile!.id, change.file, change.details)
        : changeInvestigation(item, change.command, change.payload);
    },
    onSuccess: () => { setEdit(null); setCompletion(null); setConfirmRemove(null); },
    onSettled: async () => {
      await Promise.all(["investigation", "investigation-entries", "investigation-audit", "investigations"].map(key =>
        cache.invalidateQueries({ queryKey: [key, ...scope] })));
    },
  });

  function selectSection(next: Section) {
    if (mutation.isPending) return;
    setSection(next);
    const url = new URL(window.location.href); url.searchParams.set("section", next); url.searchParams.delete("entry"); url.hash = ""; window.history.replaceState(null, "", url);
    setEdit(null);
    setCompletion(null);
    setConfirmRemove(null);
    setDownloadError("");
    mutation.reset();
  }

  if (!profile) return <p role="status">Loading your workspace…</p>;
  if (!enabled || investigation.data === null) return <p>Investigation unavailable. <BackButton href={investigationPath} label="Back to investigations" /></p>;
  const queries = [investigation, entriesQuery, auditQuery, membersQuery];
  const error = queries.find(query => query.isError)?.error;
  if (error) return <div role="alert"><p>{messageFor(error)}</p><Button variant="outline" onClick={() => queries.forEach(query => void query.refetch())}>Retry</Button></div>;
  const item = investigation.data;
  const entries = entriesQuery.data;
  const audit = auditQuery.data;
  const members = membersQuery.data;
  if (!item || !entries || !audit || !members) return <p role="status">Loading investigation…</p>;

  const manager = isManager(profile.role);
  const editor = profile.id !== item.reviewer_id && (manager || (profile.role === "she_rep" && profile.id === item.lead_id));
  const canEdit = editor && item.status === "open";
  const isReviewer = item.reviewer_id === profile.id && canReview(profile.role);
  const kinds = sectionKinds[section];
  const reviewStages = tabs.filter(tab => tab !== "Audit trail");
  const stageIndex = reviewStages.indexOf(section as typeof reviewStages[number]);
  const previousStage = stageIndex > 0 ? reviewStages[stageIndex - 1] : undefined;
  const nextStage = stageIndex >= 0 ? reviewStages[stageIndex + 1] : undefined;
  const rows = entries.filter(entry => kinds?.includes(entry.kind));
  if (section === "Timeline") rows.sort((a, b) => Date.parse(a.occurred_at!) - Date.parse(b.occurred_at!));
  const whys = rows.filter(row => row.kind === "why").sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const pending = mutation.isPending;
  const openActions = entries.filter(entry => actionKind(entry.kind) && !entry.completed_at).length;
  const save = (change: Change) => { void runSave(async () => {
    await mutation.mutateAsync(change).catch(() => {});
  }); };
  const decisionHistory = audit.filter(row => ["Submitted for review", "Approved", "Returned for changes", "Withdrawn from review", "Investigation closed"].includes(row.event));

  function history(records: AuditEntry[]) {
    return records.length ? (
      <ol className="space-y-3">
        {records.map(row => (
          <li key={row.id} className="break-words rounded-lg border p-3">
            <p className="font-medium">{row.event}</p>
            <p className="text-sm text-muted-foreground">{displayDate(row.created_at)} · {memberName(members!, row.actor_id)}</p>
            {row.note && <p className="mt-2 whitespace-pre-wrap">{row.note}</p>}
          </li>
        ))}
      </ol>
    ) : <p className="text-sm text-muted-foreground">No events recorded.</p>;
  }

  function renderEntry(entry: Entry, showTitle = true) {
    const canComplete = actionKind(entry.kind) && !entry.completed_at && ["open", "approved"].includes(item!.status)
      && (editor || entry.assignee_id === profile!.id);
    return (
      <li key={entry.id} id={"investigation-entry-" + encodeURIComponent(entry.id)} tabIndex={-1} className="min-w-0 space-y-2 rounded-lg border p-3 [overflow-wrap:anywhere]">
        {showTitle && <h3 className="font-semibold">{entry.position ? `Why ${entry.position} · ` : ""}{entry.title}</h3>}
        {entry.occurred_at && <p className="text-sm text-muted-foreground">{displayDate(entry.occurred_at)}</p>}
        {actionKind(entry.kind) && (
          <p className="text-sm text-muted-foreground">
            {entryLabels[entry.kind]} · {memberName(members!, entry.assignee_id)} · Due {displayDate(entry.due_date)} · {entry.completed_at ? "Completed" : "Open"}
          </p>
        )}
        {entry.details && <p className="whitespace-pre-wrap">{entry.details}</p>}
        {entry.verification && <p className="whitespace-pre-wrap text-sm">Verified {displayDate(entry.completed_at)} · {entry.verification}</p>}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {entry.object_path && <RecordAction action="download" label={`Download file: ${entry.title}`} onClick={async () => {
            setDownloadError("");
            try { await downloadEvidence(entry); } catch (error) { setDownloadError(messageFor(error)); }
          }} />}
          {canEdit && entry.kind !== "evidence" && !entry.completed_at && (
            <>
              <RecordAction action="edit" label={`Edit ${entryLabels[entry.kind].toLowerCase()}: ${entry.title}`} disabled={pending} onClick={() => { setEdit({ kind: entry.kind, entry }); setCompletion(null); setConfirmRemove(null); mutation.reset(); }} />
              <RecordAction action="delete" label={`Remove ${entry.title}`} disabled={pending} onClick={() => { setConfirmRemove(entry.id); setEdit(null); setCompletion(null); mutation.reset(); }} />
            </>
          )}
          {canComplete && <Button variant="outline" disabled={pending} className={touchButton} onClick={() => { setCompletion(entry.id); setEdit(null); setConfirmRemove(null); mutation.reset(); }}>Record completion</Button>}
        </div>
        {confirmRemove === entry.id && (
          <div className="space-y-2">
            <p>Remove this {entryLabels[entry.kind].toLowerCase()}?</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={pending} className={touchButton} onClick={() => save({ command: "remove", payload: { entry_id: entry.id } })}>Confirm removal</Button>
              <Button variant="outline" disabled={pending} className={touchButton} onClick={() => setConfirmRemove(null)}>Cancel</Button>
            </div>
          </div>
        )}
        {completion === entry.id && (
          <form className="space-y-3" onSubmit={event => {
            event.preventDefault();
            save({ command: "complete", payload: { entry_id: entry.id, ...formValues(event.currentTarget) } });
          }}>
            <NotesField name="note" label="Completion and verification notes" required maxLength={4000} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className={touchButton} disabled={pending} loading={pending}>Complete action</Button>
              <Button type="button" variant="outline" className={touchButton} disabled={pending} onClick={() => setCompletion(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </li>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <Suspense fallback={null}><InvestigationTarget ready={!entriesQuery.isPending} onSection={setSection} /></Suspense>
      <BackButton href={investigationPath} label="Back to investigations" />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="text-sm text-muted-foreground tabular-nums">IN-{item.number}</p>
          <PageHeading className="">{item.title}</PageHeading>
        </div>
        <StatusBadge>{statuses[item.status]}</StatusBadge>
      </header>
      <nav aria-label="Investigation sections" className="flex flex-wrap gap-1 border-y border-border py-2">
        {tabs.map(tab => <Button key={tab} type="button" size="sm" variant="ghost"
          className="min-h-11 aria-[current=location]:bg-accent aria-[current=location]:text-accent-foreground" aria-current={section === tab ? "location" : undefined}
          disabled={pending} onClick={() => selectSection(tab)}>{tab}</Button>)}
      </nav>
      <Card>
        <CardHeader><CardTitle role="heading" aria-level={2}>{section}</CardTitle>
          {!edit && !completion && !confirmRemove && stageIndex >= 0 && <div className="flex flex-wrap items-center gap-2 pt-2">
            {previousStage && <Button variant="outline" size="sm" disabled={pending} onClick={() => selectSection(previousStage)}>Previous: {previousStage}</Button>}
            {nextStage && <Button variant="outline" size="sm" disabled={pending} onClick={() => selectSection(nextStage)}>Next: {nextStage}</Button>}
          </div>}
        </CardHeader>
        <CardContent className="space-y-4">
          <div aria-live="polite" className="space-y-1 empty:hidden">
            {mutation.isError && <p className="break-words text-sm text-destructive">{messageFor(mutation.error)}</p>}
            {mutation.isSuccess && <p className="text-sm text-muted-foreground">Changes saved.</p>}
            {downloadError && <p className="break-words text-sm text-destructive">{downloadError}</p>}
          </div>
          {section === "Overview" && <Overview key={item.id} item={item} members={members} canEdit={canEdit} manager={manager} pending={pending} onSave={save} />}
          {kinds && (
            <>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {kinds.map(kind => <Button key={kind} className={touchButton} disabled={pending || (kind === "why" && whys.length === 5)}
                    onClick={() => { setEdit({ kind }); setCompletion(null); setConfirmRemove(null); mutation.reset(); }}>Add {entryLabels[kind].toLowerCase()}</Button>)}
                </div>
              )}
              {edit && <EntryForm key={edit.entry?.id ?? edit.kind} edit={edit} members={members} entries={entries} pending={pending} onSave={save} onCancel={() => setEdit(null)} />}
              {section === "Root causes" ? (
                <div className="space-y-6">
                  <section className="space-y-2" aria-label="5 Whys">
                    <h3 className="font-semibold">5 Whys</h3>
                    {whys.length > 0 ? <ol className="space-y-2">{whys.map(entry => renderEntry(entry))}</ol> : <p className="text-sm text-muted-foreground">No why steps recorded.</p>}
                  </section>
                  <section className="space-y-2" aria-label="Fishbone analysis">
                    <h3 className="font-semibold">Fishbone analysis</h3>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {fishboneCategories.map(category => {
                        const causes = rows.filter(row => row.kind === "fishbone" && row.title === category);
                        return <section key={category} className="min-w-0 space-y-2 rounded-lg bg-muted/50 p-3">
                          <h4 className="font-medium">{category}</h4>
                          {causes.length ? <ul className="space-y-2">{causes.map(entry => renderEntry(entry, false))}</ul> : <p className="text-sm text-muted-foreground">No causes recorded.</p>}
                        </section>;
                      })}
                    </div>
                  </section>
                </div>
              ) : rows.length > 0 ? <ul className="space-y-3">{rows.map(entry => renderEntry(entry))}</ul> : <p className="text-sm text-muted-foreground">No entries recorded.</p>}
            </>
          )}
          {section === "Approvals" && (
            <div className="space-y-4">
              <p className="break-words">Reviewer · {memberName(members, item.reviewer_id)}</p>
              {canEdit && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">Record your findings and root cause analysis, then assign a reviewer in Overview.</p>
                  <Button className={touchButton} disabled={pending} onClick={() => save({ command: "submit" })}>Submit for review</Button>
                </div>
              )}
              {item.status === "review" && isReviewer && (
                <form className="space-y-4" onSubmit={event => {
                  event.preventDefault();
                  const button = (event.nativeEvent as SubmitEvent).submitter;
                  if (!(button instanceof HTMLButtonElement)) return;
                  save({ command: button.value === "return" ? "return" : "approve", payload: formValues(event.currentTarget) });
                }}>
                  <NotesField name="note" label="Review decision notes" required maxLength={4000} />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" value="approve" className={touchButton} disabled={pending} loading={pending}>Approve findings</Button>
                    <Button type="submit" value="return" variant="outline" className={touchButton} disabled={pending} loading={pending}>Return for changes</Button>
                  </div>
                </form>
              )}
              {item.status === "review" && editor && <Button variant="outline" className={touchButton} disabled={pending} onClick={() => save({ command: "withdraw" })}>Withdraw from review</Button>}
              {item.status === "approved" && editor && <div className="space-y-2">
                {openActions > 0 && <p className="text-sm">{openActions} {openActions === 1 ? "action remains" : "actions remain"} open.</p>}
                <Button className={touchButton} disabled={pending || openActions > 0} onClick={() => save({ command: "close" })}>Close investigation</Button>
              </div>}
              {history(decisionHistory)}
            </div>
          )}
          {section === "Audit trail" && history(audit)}
          {section === "Report" && (
            <>
              <p className="text-sm text-muted-foreground">Download a printable HTML report with findings, recorded evidence names, witness statements, actions and decisions.</p>
              <Button className={touchButton} onClick={() => downloadInvestigationReport(item, entries, audit, members)}>Download investigation report</Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
