"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ClipboardCheck, HardHat, ShieldAlert, Siren } from "lucide-react";
import { analyzeSheqAuditData, generateDrillScenario, generateRiskAssessmentSuggestion, vetContractor } from "@/ai/client";
import { isDraftCancellation } from "@/ai/cancellation";
import { useAuth } from "@/contexts/auth-context";
import { loadContractorVettingInput, summarizeAuditEvidence } from "@/lib/mimo-workflow-evidence";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, orderBy, query, where } from "@/lib/supabase/records";
import type { Contractor, MockDrill, SheqAudit } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AiDocumentUpload } from "./ai-document-upload";
import { DraftContent } from "./draft-review";

const tools = [
  { key: "risk", name: "Hazards and risk assessment", action: "Draft risks and controls", icon: ShieldAlert },
  { key: "audit", name: "SHEQ audit insights", action: "Analyse audit findings", icon: ClipboardCheck },
  { key: "contractor", name: "Contractor vetting", action: "Draft vetting review", icon: HardHat },
  { key: "drill", name: "Emergency drill scenario", action: "Draft drill scenario", icon: Siren },
] as const;

const drillTypes: MockDrill["drillType"][] = ["Evacuation", "Fire", "Medical", "Spill", "Security", "Tabletop", "Other"];
const evidenceFields = {
  risk: { label: "Activity or process", hint: "Include the task steps, people, equipment and site conditions." },
  audit: { label: "Supporting audit evidence (optional)", hint: "Mimo uses your completed and closed audits. Add supporting details if needed." },
  contractor: { label: "Supporting vetting evidence (optional)", hint: "Mimo uses the selected contractor’s permits, job cards and supervision history." },
  drill: { label: "Site and scenario context", hint: "Describe the location, people involved and what the exercise should test." },
} as const;

type Tool = typeof tools[number];

export function MimoWorkflowPanel() {
  const { user, userProfile } = useAuth();
  const [openTool, setOpenTool] = useState<Tool["key"] | null>(null);
  return (
    <section aria-label="Mimo AI workflows" className="min-w-0 divide-y divide-border border-y border-border">
      {tools.map(tool => (
        <Workflow key={tool.key + ":" + user?.uid + ":" + userProfile?.organizationId + ":" + userProfile?.role}
          tool={tool} open={openTool === tool.key} toggle={() => setOpenTool(current => current === tool.key ? null : tool.key)} />
      ))}
    </section>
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
  const [draft, setDraft] = useState<unknown>(null);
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
  const selectedContractor = contractors.data?.find(contractor => contractor.id === contractorId);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user?.uid || !userProfile || reading || inFlight.current || (tool.key === "contractor" && !canVet)) return;
    const context = evidence.trim();
    if ((tool.key === "risk" || tool.key === "drill") && !context) {
      setError("Add a short description before generating a draft.");
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      switch (tool.key) {
        case "risk":
          setDraft(await generateRiskAssessmentSuggestion({ activityDescription: context, identifiedHazards: hazards.trim() }));
          break;
        case "audit": {
          const records = await getDocs(query(collection(db, "sheqAudits"), where("userId", "==", user.uid), orderBy("auditDate", "desc")));
          const input = summarizeAuditEvidence(records.docs.map(record => ({ ...record.data(), id: record.id } as SheqAudit)), context);
          if (!input.completedAuditsCount) {
            setError("Complete or close an audit before generating insights.");
            return;
          }
          setDraft(await analyzeSheqAuditData(input));
          break;
        }
        case "contractor": {
          if (!selectedContractor) {
            setError("Choose a saved contractor.");
            return;
          }
          const input = await loadContractorVettingInput(user.uid, selectedContractor.id, selectedContractor.companyName, selectedContractor.tradeOrService, context);
          setDraft(await vetContractor(input));
          break;
        }
        case "drill":
          setDraft(await generateDrillScenario({ drillType, currentDrillName: drillName.trim(), currentScenario: context }));
          break;
      }
    } catch (cause) {
      if (!isDraftCancellation(cause)) setError(cause instanceof Error ? cause.message : "Could not generate a draft. Try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const Icon = tool.icon;
  return (
    <section className="min-w-0 py-2">
      <h2>
        <button type="button" id={id + "-toggle"} aria-expanded={open} aria-controls={id + "-section"} onClick={toggle}
          className="flex min-h-12 w-full min-w-0 items-center gap-3 rounded-md px-2 text-left font-semibold hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
          <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">{tool.name}</span>
          <ChevronDown className={open ? "h-4 w-4 shrink-0 rotate-180" : "h-4 w-4 shrink-0"} aria-hidden="true" />
        </button>
      </h2>
      <div id={id + "-section"} aria-labelledby={id + "-toggle"} role="region" hidden={!open} className="min-w-0 space-y-5 px-2 py-3">
        {tool.key === "contractor" && !canVet ? (
          <p className="text-sm text-muted-foreground">Contractor vetting is available to administrators and SHE officers.</p>
        ) : (
          <form onSubmit={generate} className="max-w-3xl space-y-4">
            {tool.key === "contractor" && (
              <div className="space-y-2">
                <Label htmlFor={id + "-contractor"}>Saved contractor</Label>
                {contractors.isLoading ? <p role="status" className="text-sm">Loading contractors…</p> : contractors.isError ? (
                  <div className="space-y-2"><p role="alert">Could not load contractors.</p><Button type="button" variant="outline" onClick={() => void contractors.refetch()}>Retry</Button></div>
                ) : contractors.data?.length ? (
                  <Select value={contractorId} onValueChange={value => { setContractorId(value); setDraft(null); setError(""); }} disabled={pending}>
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
              disabled={!user || !userProfile || pending || reading || (tool.key === "contractor" && !selectedContractor)}>
              {pending ? "Generating draft…" : tool.action}
            </Button>
          </form>
        )}
        {draft !== null && (
          <section aria-label="Reviewed draft" className="min-w-0 space-y-3 border-t border-border pt-4 [overflow-wrap:anywhere]">
            <h3 className="font-semibold">Reviewed draft</h3>
            <DraftContent value={draft} />
          </section>
        )}
      </div>
    </section>
  );
}
