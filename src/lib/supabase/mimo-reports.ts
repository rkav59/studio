import { getSupabase } from "./client";
import { MimoIncidentInput, type MimoIncidentReport } from "@/lib/investigations/mimo-report";

export async function generateMimoIncidentReport(input: MimoIncidentInput): Promise<MimoIncidentReport> {
  const parsed = MimoIncidentInput.parse(input);
  const { data: { session } } = await getSupabase().auth.getSession();
  if (!session) throw Error("Sign in to create an incident report.");
  const response = await fetch("/api/investigations/mimo-report", {
    method: "POST", headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
    body: JSON.stringify({ task: "generateSafetyRecommendation", input: parsed }),
    signal: AbortSignal.timeout(65000),
  });
  const body = await response.json();
  if (!response.ok) throw Error(body.error || "The report could not be created. Check Investigations before retrying.");
  if (!body.draft?.id || !body.draft?.analysis) throw Error("The saved report response is incomplete. Check Investigations.");
  return body.draft as MimoIncidentReport;
}
export async function getMimoIncidentReport(id: string) {
  const { data, error } = await getSupabase().from("mimo_incident_reports").select("*").eq("id", id).maybeSingle();
  if (error) throw Error("The report could not be loaded. Retry shortly.");
  return data as MimoIncidentReport | null;
}
export async function listMimoIncidentReports(page = 0, search = "") {
  let query = getSupabase().from("mimo_incident_reports").select("id,title,site_location,created_at", { count: "exact" })
    .order("created_at", { ascending: false }).order("id").range(page * 20, page * 20 + 19);
  if (search.trim()) query = query.ilike("title", "%" + search.trim().replace(/[\\%_]/g, "\\$&") + "%");
  const { data, error, count } = await query;
  if (error) throw Error("Mimo reports could not be loaded. Retry shortly.");
  return { rows: data as Pick<MimoIncidentReport, "id" | "title" | "site_location" | "created_at">[], count: count ?? 0 };
}
