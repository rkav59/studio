"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { displayDate } from "@/lib/supabase/investigations";
import { mimoReportMarkdown, mimoReportSections, type MimoIncidentReport } from "@/lib/investigations/mimo-report";

const disclaimer = "AI-generated draft. Review findings and potential causes against evidence before accepting conclusions. This report does not approve an investigation or assign actions.";
function escapeHtml(value: string) {
  const entities: Record<string,string> = { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" };
  return value.replace(/[&<>"']/g, character => entities[character]);
}
function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href=url; link.download=filename; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function MimoReportDownloads({ report }: { report: MimoIncidentReport }) {
  const [error,setError]=useState("");
  function downloadReport() {
    try {
      setError("");
      const sections = [{title:"Incident details supplied",text:report.incident_details},...mimoReportSections(report.analysis)];
      const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mimo incident analysis report</title><style>body{font:16px system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem;color:#0f172a;overflow-wrap:anywhere}header,section{border-bottom:1px solid #cbd5e1;padding-bottom:1rem;margin-bottom:1.5rem}h1{font-size:1.75rem}h2{font-size:1.15rem}p{line-height:1.6}section p{white-space:pre-wrap}dt{font-weight:600}dd{margin:0 0 .7rem}footer{font-size:.85rem;color:#475569}@media print{body{margin:0}h1,h2{break-after:avoid}}</style></head><body><header><p>SHEiQpro · Investigations</p><h1>Mimo incident analysis report</h1><p>Draft submitted to Investigations · practitioner review required</p><dl><dt>Reference</dt><dd>'+escapeHtml(report.id)+'</dd><dt>Prepared</dt><dd>'+escapeHtml(displayDate(report.created_at))+'</dd><dt>Site/location</dt><dd>'+escapeHtml(report.site_location)+'</dd><dt>Country</dt><dd>'+escapeHtml(report.country)+'</dd></dl></header>'+sections.map(section=>'<section><h2>'+escapeHtml(section.title)+'</h2><p>'+escapeHtml(section.text)+'</p></section>').join("")+'<footer>'+escapeHtml(disclaimer)+'</footer></body></html>';
      download(html,"text/html;charset=utf-8","Mimo-incident-report-"+report.id+".html");
    } catch { setError("The report could not be downloaded. Please retry."); }
  }
  return <div className="space-y-2"><div className="flex flex-wrap gap-2">
    <Button type="button" variant="outline" onClick={downloadReport}>Download report</Button>
    <Button type="button" variant="outline" onClick={()=>download(mimoReportMarkdown(report),"text/markdown;charset=utf-8","Mimo-incident-report-"+report.id+".md")}>Download Markdown</Button>
  </div><p className="text-xs text-muted-foreground">The formatted report opens in your browser and can be printed or saved as PDF. Markdown can be reused in document-upload fields.</p>{error&&<p role="alert" className="text-destructive">{error}</p>}</div>;
}
export function MimoIncidentReportPreview({ report }: { report: MimoIncidentReport }) {
  return <article aria-label="Mimo incident analysis report" className="app-card min-w-0 space-y-6 rounded-xl bg-card p-4 sm:p-6">
    <header className="space-y-3 border-b pb-4">
      <p className="text-xs font-medium text-primary">SHEiQpro · Investigations</p>
      <h2 className="type-title break-words">Mimo incident analysis report</h2>
      <p className="text-sm text-muted-foreground">Saved online · submitted to Investigations · draft requiring practitioner review</p>
      <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
        <div className="min-w-0"><dt className="text-muted-foreground">Reference</dt><dd className="mt-1 break-all">{report.id}</dd></div>
        <div><dt className="text-muted-foreground">Prepared</dt><dd className="mt-1">{displayDate(report.created_at)}</dd></div>
        <div className="min-w-0"><dt className="text-muted-foreground">Site/location</dt><dd className="mt-1 break-words">{report.site_location}</dd></div>
        <div><dt className="text-muted-foreground">Country</dt><dd className="mt-1 break-words">{report.country}</dd></div>
      </dl>
    </header>
    {[{ title:"Incident details supplied", text:report.incident_details },...mimoReportSections(report.analysis)].map((section,index)=><section key={index} className="min-w-0 space-y-2"><h3 className="font-medium break-words">{section.title}</h3><p className="whitespace-pre-wrap break-words text-sm leading-6">{section.text}</p></section>)}
    <footer className="border-t pt-4 text-xs leading-5 text-muted-foreground">{disclaimer}</footer>
  </article>;
}
