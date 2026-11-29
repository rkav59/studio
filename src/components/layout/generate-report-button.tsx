"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { collection, getDocs, query, where } from "@/lib/supabase/records";
import { toIso } from "@/lib/supabase/serialization";
import { reviewIncidents } from "@/lib/incident-review";
import { periodRows } from "@/lib/audit-workflows";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import jsPDF from "jspdf";

type Source = { category: string; id: string; date: string; title: string; classification: string };
const sourceNames: Record<string,string> = {incidents:"Incident reports",manualHazards:"Hazard reports",sheqAudits:"SHEQ audits",trainingRecords:"Training records",manualRiskAssessments:"Risk assessments"};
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
  const [report, setReport] = useState<{ rows: Source[]; heading: string; generated: string } | null>(null);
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
          if (workspace && category === "incidents") return (await reviewIncidents()).map(row=>({category,id:row.id,date:row.timestamp,title:row.description,classification:row.classificationStatus??"Legacy classification - review required"}));
          const snapshot = await getDocs(query(collection(db, category), where("userId", "==", user.uid)));
          return snapshot.docs.map(row => { const data = row.data(); return { category, id:row.id, date:toIso(data[dateKey]), title:String(data[titleKey] ?? category), classification:category === "incidents" ? String(data.classificationStatus ?? "Legacy classification - review required") : String(data.status ?? "Recorded") }; });
        }))).flat();
      setReport({ rows:periodRows(rows, start, end), heading:(sample ? "SAMPLE - EXAMPLE ONLY" : "Operational management report") + "\n" + (scope === "workspace" && manager ? "Workspace incidents and my other records - " + userProfile?.organizationId : "My records") + "\n" + start + " to " + end + " (UTC)", generated:new Date().toISOString() });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load report sources. Retry."); }
    finally { setBusy(false); }
  }
  function lines() {
    if (!report) return [];
    return [report.heading, "As of " + report.generated, ...sources.map(([name]) => sourceNames[name] + ": " + report.rows.filter(row => row.category === name).length), "", "Source records", ...report.rows.map(row => sourceNames[row.category] + " | " + row.id + " | " + row.date + " | " + row.classification + " | " + row.title)];
  }
  function pdf() {
    if (!report) return;
    const pdf = new jsPDF(); let y=35;
    const header = () => { pdf.setFontSize(10); pdf.text(report.heading.split("\n")[0],14,15); pdf.text(start + " to " + end + " UTC - " + (sample ? "SAMPLE ONLY" : scope === "personal" ? "My records" : "Workspace incidents and my other records"),14,22); };
    header(); pdf.setFontSize(10);
    for (const line of lines()) for (const part of pdf.splitTextToSize(line,180)) { if(y>275){pdf.addPage();header();y=35;} pdf.text(part,14,y);y+=6; }
    pdf.save(sample ? "SAMPLE-example-report.pdf" : "SHEiQpro-management-report.pdf");
  }
  function download() {
    const url=URL.createObjectURL(new Blob([lines().join("\n")],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=sample ? "SAMPLE-example-report.txt" : "SHEiQpro-management-report.txt";link.click();URL.revokeObjectURL(url);
  }
  return <>{!hideTrigger && <Button onClick={() => {onOpen?.();setOpen(true);}}>Prepare management report</Button>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader><DialogTitle>Management report</DialogTitle><DialogDescription>Preview source counts before exporting. Operational totals come directly from authorised records.</DialogDescription></DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>From (UTC)<input type="date" className="block w-full rounded-md border bg-background p-3 text-base" value={start} onChange={e => {setStart(e.target.value);setReport(null);}} /></label>
        <label>Through (UTC)<input type="date" className="block w-full rounded-md border bg-background p-3 text-base" value={end} onChange={e => {setEnd(e.target.value);setReport(null);}} /></label>
      </div>
      <label>Report scope<select className="block w-full rounded-md border bg-background p-3 text-base" value={scope} onChange={e => {setScope(e.target.value);setReport(null);}}><option value="personal">My records</option>{manager && <option value="workspace">Workspace incidents and my other records</option>}</select></label>
      <label className="flex items-center gap-3"><input type="checkbox" checked={sample} onChange={e => {setSample(e.target.checked);setReport(null);}} />Preview sample report - example only</label>
      <Button loading={busy} onClick={() => void prepare()}>Preview source counts</Button>
      {error && <p role="alert">{error}</p>}
      {report && <><pre className="whitespace-pre-wrap break-words rounded-lg border p-4 text-sm">{lines().join("\n")}</pre><div className="flex flex-wrap gap-2"><Button onClick={pdf}>Download PDF</Button><Button variant="outline" onClick={download}>Download text report</Button><Button variant="outline" onClick={() => { window.location.href="mailto:?subject="+encodeURIComponent(report.heading.split("\n")[0])+"&body="+encodeURIComponent(lines().join("\n")); }}>Share report by email</Button></div></>}
    </DialogContent></Dialog></>;
}
