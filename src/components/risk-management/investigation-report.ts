import { displayDate, entryLabels, memberName, statuses, type AuditEntry, type Entry, type Investigation, type Member } from "@/lib/supabase/investigations";

function escapeHtml(value: string) {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

export function downloadInvestigationReport(item: Investigation, entries: Entry[], audit: AuditEntry[], members: Member[]) {
  const heading = `IN-${item.number} · ${item.title}`;
  const fields = (values: [string, string][]) => values.map(([label, value]) =>
    `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join("");
  const sections = Object.entries(entryLabels).map(([kind, label]) => {
    const records = entries.filter(entry => entry.kind === kind);
    if (kind === "timeline") records.sort((a, b) => Date.parse(a.occurred_at!) - Date.parse(b.occurred_at!));
    if (kind === "why") records.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const content = records.map(entry => {
      const detail: [string, string][] = [];
      if (entry.details) detail.push(["Details", entry.details]);
      if (entry.occurred_at) detail.push(["Occurred", displayDate(entry.occurred_at)]);
      if (entry.assignee_id) detail.push(["Owner", memberName(members, entry.assignee_id)], ["Due", displayDate(entry.due_date)],
        ["Status", entry.completed_at ? `Completed ${displayDate(entry.completed_at)}` : "Open"]);
      if (entry.verification) detail.push(["Verification", entry.verification]);
      return `<article><h3>${escapeHtml(entry.position ? `Why ${entry.position} · ${entry.title}` : entry.title)}</h3><dl>${fields(detail)}</dl></article>`;
    }).join("");
    return `<section><h2>${escapeHtml(label)}</h2>${content || "<p>None recorded.</p>"}</section>`;
  }).join("");
  const report = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(heading)}</title><style>
body{font:16px system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem;color:#172133;overflow-wrap:anywhere}
header,section{border-bottom:1px solid #cbd5e1;padding:0 0 1rem;margin:0 0 1rem}
dt{font-weight:600}dd{white-space:pre-wrap;margin:0 0 .65rem}li{margin-bottom:.75rem;white-space:pre-wrap}
@media print{body{margin:0}h2,h3{break-after:avoid}}
</style><body><header><h1>${escapeHtml(heading)}</h1><p>Internal investigation report · ${escapeHtml(new Date().toLocaleString())}</p></header>
<section><h2>Overview</h2><dl>${fields([
    ["Status", statuses[item.status]], ["Lead investigator", memberName(members, item.lead_id)],
    ["Reviewer", memberName(members, item.reviewer_id)], ["Target date", displayDate(item.due_date)],
    ["Incident type", item.incident.type || "—"], ["Location", item.incident.location || "—"],
    ["Occurred", displayDate(item.incident.timestamp)], ["Incident description", item.incident.description || "—"],
    ["Findings", item.findings || "No findings recorded."],
  ])}</dl></section>${sections}<section><h2>Audit trail</h2><ol>${audit.map(row =>
    `<li>${escapeHtml(`${displayDate(row.created_at)} · ${memberName(members, row.actor_id)} · ${row.event}${row.note ? `\n${row.note}` : ""}`)}</li>`).join("")}</ol></section></body></html>`;
  const url = URL.createObjectURL(new Blob([report], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `IN-${item.number}-report.html`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
