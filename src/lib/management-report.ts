import jsPDF from "jspdf";
import { recordDate, recordTypes } from "./record-presentation";

export type ReportSource = { category: string; id: string; date: string; title: string; classification: string };
export type ManagementReport = { rows: ReportSource[]; generated: string; start: string; end: string; scope: string; sample: boolean };
export const reportSources: Record<string, string> = { incidents: "Incident reports", manualHazards: "Hazard reports", sheqAudits: "SHEQ audits", trainingRecords: "Training records", manualRiskAssessments: "Risk assessments" };
export const reportHeading = (report: ManagementReport) => report.sample ? "SAMPLE — EXAMPLE ONLY" : "Operational management report";
export const reportPeriod = (report: ManagementReport) => `${recordDate(report.start, "date") ?? report.start} to ${recordDate(report.end, "date") ?? report.end} (UTC)`;
export function reportCounts(report: ManagementReport) {
  return Object.entries(reportSources).map(([category, label]) => ({ category, label, count: report.rows.filter(row => row.category === category).length }));
}
export function reportText(report: ManagementReport): string {
  return ["SHEiQpro", reportHeading(report), "", `Reporting period: ${reportPeriod(report)}`, `Scope: ${report.scope}`, `Generated: ${recordDate(report.generated, "timestamp")}`, "", "SUMMARY", ...reportCounts(report).map(item => `${item.label}: ${item.count}`), `Total source records: ${report.rows.length}`, "", "SOURCE RECORDS", ...(report.rows.length ? report.rows.flatMap((row, index) => [`${index + 1}. ${recordTypes[row.category]?.label ?? row.category}`, `Reference: ${row.id}`, `Date: ${recordDate(row.date, "date") ?? "Not provided"}`, `Status / classification: ${row.classification}`, `Description: ${row.title}`, ""]) : ["No source records matched this reporting period."]), "Prepared from the authorised source records listed above. Counts cover the selected reporting period."].join("\n");
}

/** Shared PDF layout: bounded lines, repeating headers and numbered pages. */
export function managementReportPdf(report: ManagementReport): jsPDF {
  const pdf = new jsPDF({ format: "a4" });
  pdf.setProperties({
    title: reportHeading(report),
    subject: reportPeriod(report),
    creator: "SHEiQpro",
  });
  const margin = 16, width = 178, bottom = 274;
  let y = 39;
  const plain = (value: string) => value.replace(/[—–]/g, "-").replace(/…/g, "...").replace(/·/g, "|");
  function header() {
    pdf.setTextColor(15, 23, 42); pdf.setFont("helvetica", "bold"); pdf.setFontSize(16); pdf.text("SHEiQpro", margin, 16);
    pdf.setFontSize(11); pdf.text(plain(reportHeading(report)), margin, 23);
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(71, 85, 105); pdf.text(plain(reportPeriod(report)), margin, 29);
    pdf.setDrawColor(203, 213, 225); pdf.line(margin, 33, 194, 33);
  }
  function newPage() { pdf.addPage(); header(); y = 41; }
  function text(value: string, size = 10, bold = false, spacing = 5) {
    pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size); pdf.setTextColor(15, 23, 42);
    const lines = pdf.splitTextToSize(plain(value), width) as string[];
    for (const line of lines) { if (y + spacing > bottom) newPage(); pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(size); pdf.setTextColor(15, 23, 42); pdf.text(line, margin, y); y += spacing; }
  }
  header();
  text(`Scope: ${report.scope}`, 9);
  text(`Generated: ${recordDate(report.generated, "timestamp")}`, 9);
  y += 4; text("Summary of source records", 12, true, 7);
  for (const { label, count } of reportCounts(report)) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text(label, margin, y);
    pdf.text(String(count), margin + 100, y, { align: "right" });
    y += 5;
  }
  text(`Total source records: ${report.rows.length}`, 10, true); y += 5;
  if (y + 34 > bottom) newPage();
  text("Source records", 12, true, 7);
  if (!report.rows.length) text("No source records matched this reporting period.");
  report.rows.forEach((row, index) => {
    if (y + 28 > bottom) newPage();
    text(`${index + 1}. ${recordTypes[row.category]?.label ?? row.category}`, 11, true, 6);
    text(`Reference: ${row.id}`, 9);
    text(`Date: ${recordDate(row.date, "date") ?? "Not provided"}`, 9);
    text(`Status / classification: ${row.classification}`, 9);
    text(row.title, 10);
    y += 3; if (y < bottom) { pdf.setDrawColor(226, 232, 240); pdf.line(margin, y, 194, y); y += 7; }
  });
  y += 4; text("Prepared from the authorised source records listed above. Counts cover the selected reporting period.", 9);
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i); pdf.setDrawColor(203, 213, 225); pdf.line(margin, 282, 194, 282);
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(71, 85, 105);
    pdf.text(report.sample ? "SAMPLE - NOT AN OPERATIONAL REPORT" : "Internal use | Authorised recipients only", margin, 288);
    pdf.text(`Page ${i} of ${pages}`, 194, 288, { align: "right" });
  }
  return pdf;
}
