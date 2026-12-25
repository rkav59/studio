import React from "react";
import { DocumentHeading } from "@/components/records/document-heading";
import { WorkspaceState } from "@/components/ui/workspace-state";
import { recordDate, recordTypes } from "@/lib/record-presentation";
import { reportCounts, reportHeading, reportPeriod, type ManagementReport } from "@/lib/management-report";

export function ManagementReportPreview({ report }: { report: ManagementReport }) {
  return <article aria-label="Management report preview" className="app-card document-surface min-w-0 rounded-xl bg-card">
    <DocumentHeading category="Management reporting" title={reportHeading(report)}>
      <div><dt className="text-muted-foreground">Reporting period</dt><dd className="mt-1 font-medium">{reportPeriod(report)}</dd></div>
      <div><dt className="text-muted-foreground">Generated</dt><dd className="mt-1">{recordDate(report.generated, "timestamp")}</dd></div>
      <div className="sm:col-span-2"><dt className="text-muted-foreground">Scope</dt><dd className="mt-1 break-words">{report.scope}</dd></div>
    </DocumentHeading>
    <section aria-label="Source summary">
      <h3 className="mb-3 font-semibold">Source summary</h3>
      <dl className="divide-y divide-border border-y border-border">
        {reportCounts(report).map(({ category, label, count }) => <div key={category} className="flex items-baseline justify-between gap-3 py-2 text-sm">
          <dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{count}</dd>
        </div>)}
      </dl>
    </section>
    <section aria-labelledby="management-report-source-records">
      <h3 id="management-report-source-records" className="mb-2 font-semibold">Source records <span className="font-normal text-muted-foreground">({report.rows.length})</span></h3>
      {report.rows.length ? <ol className="divide-y divide-border">
        {report.rows.map(row => <li key={`${row.category}:${row.id}`} className="min-w-0 space-y-2 py-3">
          <h4 className="text-sm font-semibold">{recordTypes[row.category]?.label ?? row.category}</h4>
          <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{row.title}</p>
          <dl className="document-fields grid min-w-0 text-sm sm:grid-cols-2">
            <div className="min-w-0"><dt className="text-muted-foreground">Reference</dt><dd className="mt-1 [overflow-wrap:anywhere]">{row.id}</dd></div>
            <div><dt className="text-muted-foreground">Date</dt><dd className="mt-1">{recordDate(row.date, "date") ?? "Not provided"}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted-foreground">Status / classification</dt><dd className="mt-1 [overflow-wrap:anywhere]">{row.classification}</dd></div>
          </dl>
        </li>)}
      </ol> : <WorkspaceState title="No source records matched" description="Choose a different reporting period or scope and preview the report again." />}
    </section>
  </article>;
}
