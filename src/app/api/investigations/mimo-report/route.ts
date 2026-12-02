import { handleOpenAiDraft } from "@/ai/openai-handler";
import { runOpenAiDraft } from "@/ai/openai-access";
import { SafetyRecommendationOutputSchema } from "@/ai/draft-schemas";
import { verifiedClient } from "@/lib/supabase/server";
import { billingDb } from "@/lib/billing/server";
import { MimoIncidentInput } from "@/lib/investigations/mimo-report";

export const runtime = "nodejs";
export const maxDuration = 120;
export const POST = (request: Request) => handleOpenAiDraft(request, async (token, task, input) => {
  if (task !== "generateSafetyRecommendation") throw Error("Choose incident analysis.");
  const source = MimoIncidentInput.parse(input);
  const { client, user } = await verifiedClient(token);
  const profileQuery = () => client.from("profiles").select("organization_id,country,active,role").eq("id", user.id).single();
  const { data: profile, error } = await profileQuery();
  if (error || !profile?.active || !["admin","she_officer","she_rep","authorizer"].includes(profile.role)) throw Error("Incident analysis access is required.");
  const country = profile.country?.trim() || "Not specified";
  const result = SafetyRecommendationOutputSchema.parse(await runOpenAiDraft(token, task, { ...source, country }));
  if (!result.recommendations.trim() || result.recommendations.length > 50000) throw Error("The generated report exceeds the report limit.");
  // Membership can change while the provider is running. Never save into a stale tenant.
  const { data: current, error: currentError } = await profileQuery();
  if (currentError || !current?.active || current.organization_id !== profile.organization_id || current.role !== profile.role) throw Error("Workspace access changed. Refresh before generating a report.");
  const { data: report, error: saveError } = await billingDb().from("mimo_incident_reports").insert({
    organization_id: profile.organization_id, created_by: user.id,
    title: ("Mimo incident analysis · " + source.siteLocation).slice(0,180),
    incident_details: source.incidentDetails, site_location: source.siteLocation,
    country, analysis: result.recommendations,
  }).select("*").single();
  if (saveError || !report) throw Error("Mimo report storage failed.");
  return report;
});
