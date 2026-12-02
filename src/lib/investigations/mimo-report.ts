import { z } from "zod";

export const MimoIncidentInput = z.object({
  incidentDetails: z.string().trim().min(20).max(5000),
  siteLocation: z.string().trim().min(2).max(100),
}).strict();
export type MimoIncidentInput = z.infer<typeof MimoIncidentInput>;
export type MimoIncidentReport = {
  id: string; organization_id: string; created_by: string; title: string;
  incident_details: string; site_location: string; country: string;
  analysis: string; created_at: string;
};
export const mimoReportPath = (id: string) => "/risk-management/investigations/reports/" + encodeURIComponent(id);
export function mimoReportSections(analysis: string) {
  const sections: { title: string; text: string }[] = [];
  let current = { title: "Analysis", text: "" };
  for (const line of analysis.split("\n")) {
    const heading = line.match(/^#{1,3}\s+(.+?)\s*#*$/);
    if (heading) {
      if (current.text.trim()) sections.push({ ...current, text: current.text.trim() });
      current = { title: heading[1], text: "" };
    } else current.text += line + "\n";
  }
  if (current.text.trim()) sections.push({ ...current, text: current.text.trim() });
  return sections;
}
export function mimoReportMarkdown(report: MimoIncidentReport) {
  return [
    "# SHEiQpro · Mimo incident analysis report", "",
    "Reference: " + report.id, "Prepared: " + report.created_at,
    "Status: Draft submitted to Investigations — practitioner review required",
    "Site/location: " + report.site_location, "Country: " + report.country, "",
    "## Incident details supplied", report.incident_details, "",
    report.analysis, "",
    "AI-generated draft. Findings and potential causes require verification against evidence. This report does not approve an investigation or assign actions.",
  ].join("\n");
}
