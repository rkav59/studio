import { recordAnchor, relatedRecordHref } from "@/lib/resource-links";
import Link from "next/link";
import React from "react";
import { DocumentHeading } from "@/components/records/document-heading";
import { StatusBadge } from "@/components/ui/status-badge";
import { fieldLabel, recordDate, recordSections, recordTitle, recordTypes, safeRecordLink, visibleField } from "@/lib/record-presentation";

export function RecordValue({ value, name }: { value: unknown; name: string }) {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">Not provided</span>;
  const related = relatedRecordHref(name, value);
  if (related) return <Link className="inline-flex min-h-11 items-center text-primary underline" href={related}>Open {fieldLabel(name).replace(/ Id$/, "").toLowerCase()}</Link>;
  const date = recordDate(value, name);
  if (date) return <span>{date}</span>;
  if (typeof value === "boolean") return <span>{value ? "Yes" : "No"}</span>;
  if (Array.isArray(value)) return value.length ? <ol className="space-y-3">{value.map((item, index) => <li key={index} id={typeof item === "object" && item !== null && "id" in item ? recordAnchor(name, String(item.id)) : undefined} tabIndex={-1} className="rounded-lg bg-muted/50 p-3 sm:p-4"><RecordValue value={item} name={name} /></li>)}</ol> : <span className="text-muted-foreground">None recorded</span>;
  if (typeof value === "object") {
    const fields = Object.entries(value).filter(([key]) => visibleField(key));
    return fields.length ? <dl className="grid min-w-0 gap-3">{fields.map(([key, item]) => <div key={key} className="min-w-0"><dt className="mb-1 text-sm font-medium text-muted-foreground">{fieldLabel(key)}</dt><dd className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]"><RecordValue value={item} name={key} /></dd></div>)}</dl> : <span className="text-muted-foreground">No displayable details</span>;
  }
  if (typeof value === "string" && safeRecordLink(value)) return <a className="inline-flex min-h-11 max-w-full items-center break-all text-primary underline underline-offset-4" href={value} target={value.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer">Open {fieldLabel(name).toLowerCase()}</a>;
  return <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{String(value)}</span>;
}

export function RecordDocument({ category, id, data, local = false }: { category: string; id: string; data: Record<string, unknown>; local?: boolean }) {
  const type = recordTypes[category]?.label ?? "Record";
  const sections = recordSections(data);
  return <article className="app-card printable-area document-surface min-w-0 rounded-xl bg-card text-card-foreground" aria-label={`${type} document`}>
    <DocumentHeading category={type} title={recordTitle(data, type)}>
      <div className="min-w-0"><dt className="text-muted-foreground">Record reference</dt><dd className="mt-1 font-medium [overflow-wrap:anywhere]">{id}</dd></div>
      {typeof data.status === "string" && <div><dt className="text-muted-foreground">Current status</dt><dd className="mt-1"><StatusBadge>{data.status}</StatusBadge></dd></div>}
      {local && <div><dt className="text-muted-foreground">Record location</dt><dd className="mt-1">This device (awaiting sync)</dd></div>}
    </DocumentHeading>
    {sections.length ? sections.map(section => <section key={section.title} className="document-section min-w-0" aria-label={section.title}>
      <h3 className="mb-3 text-base font-semibold">{section.title}</h3>
      <dl className="document-fields grid min-w-0 sm:grid-cols-2 print:block">{section.fields.map(([name, value]) => <div key={name} id={recordAnchor(name)} tabIndex={-1} className={`min-w-0 print:mb-4 ${typeof value === "object" || (typeof value === "string" && value.length > 100) || /description|notes|summary|basis/i.test(name) ? "sm:col-span-2" : ""}`}>
        <dt className="mb-1.5 text-sm font-medium text-muted-foreground">{fieldLabel(name)}</dt>
        <dd className="min-w-0 text-sm leading-6"><RecordValue value={value} name={name} /></dd>
      </div>)}</dl>
    </section>) : <p className="text-muted-foreground">No additional details have been recorded.</p>}
    <footer className="border-t border-border pt-4 text-xs leading-5 text-muted-foreground">Timed entries are shown in UTC.</footer>
  </article>;
}
