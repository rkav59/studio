"use client";

import { RecordAction } from "@/components/ui/record-action";
import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ClipboardCheck, HardHat, ShieldAlert, Siren } from "lucide-react";
import { analyzeSheqAuditData, generateDrillScenario, generateRiskAssessmentSuggestion, vetContractor } from "@/ai/client";
import { isDraftCancellation } from "@/ai/cancellation";
import { useAuth } from "@/contexts/auth-context";
import { boundAuditEvidence, loadContractorVettingInput, summarizeAuditEvidence } from "@/lib/mimo-workflow-evidence";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, orderBy, query, where } from "@/lib/supabase/records";
import type { Contractor, MockDrill, SheqAudit } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AiDocumentUpload } from "./ai-document-upload";
import { SuggestionFeedback } from "@/components/mimo/suggestion-feedback";
import { DraftContent } from "./draft-review";
import {
  downloadMimoWorkflowDraft, getMimoWorkflowDraft, listMimoWorkflowDrafts, mimoDraftTarget, mimoDraftTitles,
  saveMimoWorkflowDraft, type MimoWorkflowDraft,
} from "@/lib/mimo-workflow-drafts";

const tools = [
  { key: "risk", name: "Hazards and risk assessment", action: "Draft risks and controls", icon: ShieldAlert },
  { key: "audit", name: "SHEQ audit insights", action: "Analyse audit findings", icon: ClipboardCheck },
  { key: "contractor", name: "Contractor vetting", action: "Draft vetting review", icon: HardHat },
  { key: "drill", name: "Emergency drill scenario", action: "Draft drill scenario", icon: Siren },
] as const;

const drillTypes: MockDrill["drillType"][] = ["Evacuation", "Fire", "Medical", "Spill", "Security", "Tabletop", "Other"];
const evidenceFields = {
  risk: { label: "Activity or process", hint: "Include the task steps, people, equipment and site conditions." },
  audit: { label: "Supporting audit evidence (optional)", hint: "Choose a completed or closed audit. Add supporting details if needed." },
  contractor: { label: "Supporting vetting evidence (optional)", hint: "Mimo uses the selected contractor’s permits, job cards and supervision history." },
  drill: { label: "Site and scenario context", hint: "Describe the location, people involved and what the exercise should test." },
} as const;

type Tool = typeof tools[number];

export function MimoWorkflowPanel() {
  const { user, userProfile } = useAuth();
  const [openTool, setOpenTool] = useState<Tool["key"] | null>(null);
  return (
    <>
    <section id="mimo-workflows" aria-labelledby="mimo-workflows-title" className="min-w-0 scroll-mt-24 space-y-2">
      <h2 id="mimo-workflows-title" className="type-title">Mimo AI workflows</h2>
      <div className="divide-y divide-border border-y border-border">
      {tools.map(tool => (
        <Workflow key={tool.key + ":" + user?.uid + ":" + userProfile?.organizationId + ":" + userProfile?.role}
          tool={tool} open={openTool === tool.key} toggle={() => setOpenTool(current => current === tool.key ? null : tool.key)} />
      ))}
      </div>
    </section>
    <SavedMimoDrafts key={user?.uid + ":" + userProfile?.organizationId + ":" + userProfile?.role} />
    </>
  );
}

function Workflow({ tool, open, toggle }: { tool: Tool; open: boolean; toggle: () => void }) {
  const { user, userProfile } = useAuth();
  const id = useId();
  const [evidence, setEvidence] = useState("");
  const [hazards, setHazards] = useState("");
  const [drillType, setDrillType] = useState<MockDrill["drillType"]>("Evacuation");
  const [drillName, setDrillName] = useState("");
  const [contractorId, setContractorId] = useState("");
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<MimoWorkflowDraft | null>(null);
  const [auditId, setAuditId] = useState("");
  const [sampled, setSampled] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saveLock = useRef(false);
  const cache = useQueryClient();
  const inFlight = useRef(false);
  const canVet = userProfile?.role === "admin" || userProfile?.role === "she_officer";
  const { label, hint } = evidenceFields[tool.key];
  const contractors = useQuery({
    queryKey: ["mimo-vetting-contractors", user?.uid, userProfile?.organizationId],
    enabled: open && tool.key === "contractor" && canVet && !!user?.uid,
    queryFn: async () => {
      if (!user?.uid) return [];
      const records = await getDocs(query(collection(db, "contractors"), where("userId", "==", user.uid), orderBy("companyName")));
      return records.docs.map(record => ({ ...record.data(), id: record.id } as Contractor));
    },
  });
  const audits = useQuery({
    queryKey: ["mimo-audit-sources", user?.uid, userProfile?.organizationId],
    enabled: open && tool.key === "audit" && !!user?.uid,
    queryFn: async () => {
      if (!user?.uid) return [];
      const records = await getDocs(query(collection(db, "sheqAudits"), where("userId", "==", user.uid), orderBy("auditDate", "desc")));
      return records.docs.map(record => ({ ...record.data(), id: record.id } as SheqAudit))
        .filter(audit => audit.status === "Completed" || audit.status === "Closed");
    },
  });
  const selectedAudit = audits.data?.find(audit => audit.id === auditId);
  const selectedContractor = contractors.data?.find(contractor => contractor.id === contractorId);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user?.uid || !userProfile || reading || saveLock.current || inFlight.current || (tool.key === "contractor" && !canVet)) return;
    const context = evidence.trim();
    if ((tool.key === "risk" || tool.key === "drill") && !context) {
      setError("Add a short description before generating a draft.");
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError("");
    let output: unknown;
    let targetId: string | null = null;
    let formData: MimoWorkflowDraft["form_data"] = {};
    let subject = "";
    let usedSample = false;
    try {
      switch (tool.key) {
        case "risk":
          output = await generateRiskAssessmentSuggestion({ activityDescription: context, identifiedHazards: hazards.trim() });
          formData = { activity: context.slice(0, 1000), hazards: hazards.trim().slice(0, 2000) };
          break;
        case "audit": {
          if (!selectedAudit) {
            setError("Choose a completed or closed audit before generating insights.");
            return;
          }
          const { input, omitted } = boundAuditEvidence(summarizeAuditEvidence([selectedAudit], context));
          output = await analyzeSheqAuditData(input);
          targetId = selectedAudit.id;
          subject = selectedAudit.auditName;
          usedSample = omitted;
          formData = { sampled: omitted };
          break;
        }
        case "contractor": {
          if (!selectedContractor) {
            setError("Choose a saved contractor.");
            return;
          }
          const input = await loadContractorVettingInput(user.uid, selectedContractor.id, selectedContractor.companyName, selectedContractor.tradeOrService, context);
          output = await vetContractor(input);
          targetId = selectedContractor.id;
          subject = selectedContractor.companyName;
          break;
        }
        case "drill":
          output = await generateDrillScenario({ drillType, currentDrillName: drillName.trim(), currentScenario: context });
          formData = { drillName: drillName.trim(), drillType };
          subject = drillName.trim() || drillType;
          break;
      }
      setDraft({
        id: crypto.randomUUID(), kind: tool.key, target_id: targetId, form_data: formData,
        output, title: [mimoDraftTitles[tool.key], subject].filter(Boolean).join(" · ").slice(0, 180),
        created_at: new Date().toISOString(),
      });
      setSampled(usedSample);
      setSaved(false);
      setSaveError("");
    } catch (cause) {
      if (!isDraftCancellation(cause)) setError(cause instanceof Error ? cause.message : "Could not generate a draft. Try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  async function saveDraft() {
    if (!draft || !user?.uid || !userProfile?.organizationId || saveLock.current || inFlight.current) return;
    saveLock.current = true;
    setSaving(true);
    setSaveError("");
    try {
      await saveMimoWorkflowDraft(draft, user.uid, userProfile.organizationId);
      setSaved(true);
      void cache.invalidateQueries({ queryKey: ["mimoSavedWorkflowDrafts"] });
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "The draft could not be saved.");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  const Icon = tool.icon;
  return (
    <section className="min-w-0 py-2">
      <h3>
        <button type="button" id={id + "-toggle"} aria-expanded={open} aria-controls={id + "-section"} onClick={toggle}
          className="flex min-h-12 w-full min-w-0 items-center gap-3 rounded-md px-2 text-left font-semibold hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-accent aria-expanded:text-accent-foreground">
          <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">{tool.name}</span>
          <ChevronDown className={open ? "h-4 w-4 shrink-0 rotate-180" : "h-4 w-4 shrink-0"} aria-hidden="true" />
        </button>
      </h3>
      <div id={id + "-section"} aria-labelledby={id + "-toggle"} role="region" hidden={!open} className="min-w-0 space-y-5 px-2 py-3">
        {tool.key === "contractor" && !canVet ? (
          <p className="text-sm text-muted-foreground">Contractor vetting is available to administrators and SHE officers.</p>
        ) : (
          <form onSubmit={generate} className="max-w-3xl space-y-4 rounded-[var(--radius)] border border-border bg-card p-5 sm:p-6">
            {tool.key === "audit" && (
              <div className="space-y-2">
                <Label htmlFor={id + "-audit"}>Completed or closed audit</Label>
                {audits.isLoading ? <p role="status" className="text-sm">Loading audits…</p> : audits.isError ? (
                  <div className="space-y-2"><p role="alert">Could not load audits.</p><Button type="button" variant="outline" onClick={() => void audits.refetch()}>Retry</Button></div>
                ) : audits.data?.length ? (
                  <Select value={auditId} onValueChange={setAuditId} disabled={pending || saving}>
                    <SelectTrigger id={id + "-audit"}><SelectValue placeholder="Choose an audit" /></SelectTrigger>
                    <SelectContent>{audits.data.map(audit => <SelectItem key={audit.id} value={audit.id}>{audit.auditName}</SelectItem>)}</SelectContent>
                  </Select>
                ) : <p className="text-sm text-muted-foreground">Complete or close an audit before generating insights.</p>}
              </div>
            )}
            {tool.key === "contractor" && (
              <div className="space-y-2">
                <Label htmlFor={id + "-contractor"}>Saved contractor</Label>
                {contractors.isLoading ? <p role="status" className="text-sm">Loading contractors…</p> : contractors.isError ? (
                  <div className="space-y-2"><p role="alert">Could not load contractors.</p><Button type="button" variant="outline" onClick={() => void contractors.refetch()}>Retry</Button></div>
                ) : contractors.data?.length ? (
                  <Select value={contractorId} onValueChange={value => { setContractorId(value); setError(""); }} disabled={pending || saving}>
                    <SelectTrigger id={id + "-contractor"}><SelectValue placeholder="Choose a contractor" /></SelectTrigger>
                    <SelectContent>
                      {contractors.data.map(contractor => <SelectItem key={contractor.id} value={contractor.id}>{contractor.companyName}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : <p className="text-sm text-muted-foreground">Add a contractor to the register before requesting a vetting review.</p>}
              </div>
            )}
            {tool.key === "drill" && (
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor={id + "-type"}>Drill type</Label>
                  <Select value={drillType} onValueChange={value => setDrillType(value as MockDrill["drillType"])} disabled={pending}>
                    <SelectTrigger id={id + "-type"}><SelectValue /></SelectTrigger>
                    <SelectContent>{drillTypes.map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor={id + "-name"}>Drill name (optional)</Label>
                  <Input id={id + "-name"} value={drillName} maxLength={120} onChange={event => setDrillName(event.target.value)} disabled={pending} />
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor={id + "-evidence"}>{label}</Label>
              <p id={id + "-hint"} className="text-sm text-muted-foreground">{hint}</p>
              <Textarea id={id + "-evidence"} aria-describedby={id + "-hint"} rows={4} maxLength={3000}
                value={evidence} onChange={event => setEvidence(event.target.value)} disabled={pending || reading}
                required={tool.key === "risk" || tool.key === "drill"} />
              {(open || reading) && <AiDocumentUpload label={label} disabled={pending} maxCharacters={3000}
                onBusyChange={setReading} onImport={text => setEvidence(text.slice(0, 3000))} />}
            </div>
            {tool.key === "risk" && (
              <div className="space-y-2">
                <Label htmlFor={id + "-hazards"}>Known hazards (optional)</Label>
                <Textarea id={id + "-hazards"} rows={2} maxLength={2000} value={hazards} disabled={pending}
                  onChange={event => setHazards(event.target.value)} />
              </div>
            )}
            {error && <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
            <Button type="submit" className="w-full sm:w-auto" loading={pending}
              disabled={!user || !userProfile || pending || saving || reading || (tool.key === "contractor" && !selectedContractor) || (tool.key === "audit" && !selectedAudit)}>
              {pending ? "Generating draft…" : tool.action}
            </Button>
          </form>
        )}
        {draft !== null && (
          <section aria-label="Reviewed draft" className="min-w-0 space-y-3 border-t border-border pt-4 [overflow-wrap:anywhere]">
            <h3 className="font-semibold">{draft.title}</h3>
            {sampled && <p className="text-sm text-muted-foreground">The draft uses a sample of detailed findings. Counts cover the selected audit.</p>}
            <DraftContent value={draft.output} />
            {saved && <SuggestionFeedback key={draft.id} target={{ draftId: draft.id }} />}
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void saveDraft()} disabled={pending || saving || saved} loading={saving}>{saved ? "Saved privately" : "Save draft"}</Button>
              <RecordAction action="download" label="Download draft" onClick={() => downloadMimoWorkflowDraft(draft)} />
              {saved && <MimoDraftDestination draft={draft} />}
            </div>
            {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
          </section>
        )}
      </div>
    </section>
  );
}

function MimoDraftDestination({ draft }: { draft: Pick<MimoWorkflowDraft, "kind" | "id" | "target_id"> }) {
  const destination = mimoDraftTarget(draft);
  if (!destination) return null;
  const labels = { risk: "Open new risk assessment", audit: "Open CAPA for this audit", contractor: "Open contractor vetting notes", drill: "Open new drill" };
  return <Link className="ui-text-link" href={destination}>{labels[draft.kind]}</Link>;
}

function SavedMimoDrafts() {
  const { user, userProfile } = useAuth();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState("");
  const scope = [user?.uid, userProfile?.organizationId, userProfile?.role];
  const allowed = !!user && !!userProfile?.organizationId && ["admin", "she_officer", "authorizer", "she_rep"].includes(userProfile.role);
  const drafts = useQuery({
    queryKey: ["mimoSavedWorkflowDrafts", ...scope, page], enabled: allowed,
    queryFn: () => listMimoWorkflowDrafts(page), retry: false,
  });
  const detail = useQuery({
    queryKey: ["mimoWorkflowDraft", ...scope, selected], enabled: allowed && !!selected,
    queryFn: () => getMimoWorkflowDraft(selected), retry: false,
  });
  if (!allowed) return null;
  return (
    <section aria-label="Private Mimo drafts" className="min-w-0 space-y-4">
      <h2 className="type-title">My saved Mimo drafts</h2>
      {drafts.isPending && <p role="status" className="text-sm">Loading saved drafts…</p>}
      {drafts.isError && <div role="alert" className="space-y-2"><p>Could not load your private drafts.</p><Button type="button" variant="outline" onClick={() => void drafts.refetch()}>Retry</Button></div>}
      {drafts.data && (drafts.data.rows.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {drafts.data.rows.map(draft => (
            <li key={draft.id} className="min-w-0 space-y-3 py-3">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-words text-sm font-medium">{draft.title}</p>
                <Button type="button" variant="ghost" aria-expanded={selected === draft.id}
                  aria-controls={selected === draft.id ? `mimo-draft-${draft.id}` : undefined}
                  onClick={() => setSelected(previous => previous === draft.id ? "" : draft.id)}>
                  {selected === draft.id ? "Close draft" : "View draft"}<span className="sr-only"> {draft.title}</span>
                </Button>
              </div>
              {selected === draft.id && <div id={`mimo-draft-${draft.id}`}>
                {detail.isPending ? <p role="status" className="text-sm">Loading draft…</p> : detail.isError ? (
                  <p role="alert" className="text-sm">Could not open this draft.</p>
                ) : detail.data && (
                  <section aria-label={detail.data.title} className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 [overflow-wrap:anywhere] sm:p-5">
                    <h3 className="font-semibold">{detail.data.title}</h3>
                    {detail.data.form_data.sampled && <p className="text-sm text-muted-foreground">The draft uses a sample of detailed findings. Counts cover the selected audit.</p>}
                    <DraftContent value={detail.data.output} />
                    <SuggestionFeedback key={detail.data.id} target={{ draftId: detail.data.id }} />
                    <div className="flex flex-wrap gap-2">
                      <RecordAction action="download" label="Download draft" onClick={() => detail.data && downloadMimoWorkflowDraft(detail.data)} />
                      <MimoDraftDestination draft={detail.data} />
                    </div>
                  </section>
                )}
              </div>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">No saved drafts.</p>)}
      {drafts.data && drafts.data.count > drafts.data.size && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={page === 0} onClick={() => { setPage(page - 1); setSelected(""); }}>Previous</Button>
          <span className="text-sm text-muted-foreground tabular-nums">Page {page + 1} of {Math.ceil(drafts.data.count / drafts.data.size)}</span>
          <Button type="button" variant="outline" disabled={(page + 1) * drafts.data.size >= drafts.data.count} onClick={() => { setPage(page + 1); setSelected(""); }}>Next</Button>
        </div>
      )}

    </section>
  );
}
