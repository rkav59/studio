"use client";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { WorkspaceState } from "@/components/ui/workspace-state";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where } from "@/lib/supabase/records";
import { toIso } from "@/lib/supabase/serialization";
import { reviewIncidents } from "@/lib/incident-review";
import { periodRows } from "@/lib/audit-workflows";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { recordTypes } from "@/lib/record-presentation";
import { ManagementReportPreview } from "@/components/records/management-report-preview";
import { managementReportPdf, reportText, reportHeading, type ManagementReport } from "@/lib/management-report";

const sources = [
  ["incidents", "timestamp", "description"], ["manualHazards", "dateIdentified", "hazardDescription"],
  ["sheqAudits", "auditDate", "title"], ["trainingRecords", "trainingDate", "employeeName"],
  ["manualRiskAssessments", "assessmentDate", "activityDescription"]
];
export function GenerateReportButton({ onOpen, hideTrigger }: { onOpen?: () => void; hideTrigger?: boolean }) {
  const { user, userProfile } = useAuth();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [start, setStart] = useState(() => new Date().toISOString().slice(0,7) + "-01");
  const [end, setEnd] = useState(() => new Date().toISOString().slice(0,10));
  const [scope, setScope] = useState("personal"), [sample, setSample] = useState(false);
  const [report, setReport] = useState<ManagementReport | null>(null);
  const manager = ["admin", "she_officer"].includes(userProfile?.role ?? "");
  useEffect(() => { const show = () => setOpen(true); window.addEventListener("sheiqpro:generate-report", show); return () => window.removeEventListener("sheiqpro:generate-report", show); }, []);
  useEffect(() => { setReport(null); setScope("personal"); setError(""); }, [user?.uid, userProfile?.organizationId]);
  async function prepare() {
    if (!user || busy) return;
    setBusy(true); setError(""); setReport(null);
    try {
      if (!start || !end || start > end) throw Error("Choose a valid reporting period.");
      const rows = sample ? [{ category:"incidents", id:"SAMPLE-1", date:start + "T12:00:00Z", title:"Example observation", classification:"Awaiting classification" }] :
        (await Promise.all(sources.map(async ([category, dateKey, titleKey]) => {
          const workspace = scope === "workspace" && manager;
          if (workspace && category === "incidents") return (await reviewIncidents()).map(row=>({category,id:row.id,date:row.timestamp,title:row.description,classification:[row.classification, row.classificationStatus].filter(Boolean).join(" - ") || "Awaiting classification"}));
          const snapshot = await getDocs(query(collection(db, category), where(workspace ? "organizationId" : "userId", "==", workspace ? userProfile!.organizationId : user.uid)));
          return snapshot.docs.map(row => { const data = row.data(); return { category, id:row.id, date:toIso(data[dateKey]), title:String(data[titleKey] || recordTypes[category]?.label || "Record"), classification:category === "incidents" ? [data.classification, data.classificationStatus].filter(Boolean).join(" - ") || "Awaiting classification" : String(data.status ?? "Not provided") }; });
        }))).flat();
      setReport({ rows: periodRows(rows, start, end).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), start, end, scope: scope === "workspace" && manager ? "Workspace incidents and my other records" : "My records", sample, generated: new Date().toISOString() });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load report sources. Retry."); }
    finally { setBusy(false); }
  }
  function pdf() {
    if (!report) return;
    managementReportPdf(report).save(report.sample ? "SAMPLE-example-report.pdf" : "SHEiQpro-management-report.pdf");
  }
  function download() {
    if (!report) return;
    const url=URL.createObjectURL(new Blob([reportText(report)],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=report.sample ? "SAMPLE-example-report.txt" : "SHEiQpro-management-report.txt";link.click();URL.revokeObjectURL(url);
  }
  return <>{!hideTrigger && <Button onClick={() => {onOpen?.();setOpen(true);}}>Prepare management report</Button>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader><DialogTitle>Management report</DialogTitle><DialogDescription>Preview source counts before exporting. Operational totals come directly from authorised records.</DialogDescription></DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>From (UTC)<Input type="date" className="block w-full rounded-md border bg-background p-3 text-base" value={start} onChange={e => {setStart(e.target.value);setReport(null);}} /></label>
        <label>Through (UTC)<Input type="date" className="block w-full rounded-md border bg-background p-3 text-base" value={end} onChange={e => {setEnd(e.target.value);setReport(null);}} /></label>
      </div>
      <label>Report scope<NativeSelect value={scope} onChange={e => {setScope(e.target.value);setReport(null);}}><option value="personal">My records</option>{manager && <option value="workspace">Workspace incidents and my other records</option>}</NativeSelect></label>
      <label className="flex items-center gap-3"><input type="checkbox" checked={sample} onChange={e => {setSample(e.target.checked);setReport(null);}} />Preview sample report - example only</label>
      <Button loading={busy} onClick={() => void prepare()}>Preview source counts</Button>
      {error && <WorkspaceState tone="error" title="Report preview unavailable" description={error} />}
      {report && <><WorkspaceState tone="success" title="Report preview ready" description="Review the source records and choose an export format." /><ManagementReportPreview report={report} /><div className="flex flex-wrap gap-2"><Button onClick={pdf}>Download PDF</Button><Button variant="outline" onClick={download}>Download text report</Button><Button variant="outline" onClick={() => { window.location.href="mailto:?subject="+encodeURIComponent(reportHeading(report))+"&body="+encodeURIComponent(reportText(report)); }}>Share report by email</Button></div></>}
    </DialogContent></Dialog></>;
}
