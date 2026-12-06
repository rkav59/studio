import { NextRequest, NextResponse } from "next/server";
import { callbackUrl, digest, graph, roles, seal, teamsCookie, teamsDb, tokenRequest, unseal } from "@/lib/teams/server";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const result = new URL("/settings?teams=error", new URL(callbackUrl()).origin);
  try {
    const state = request.nextUrl.searchParams.get("state");
    const code = request.nextUrl.searchParams.get("code");
    if (!state || state !== request.cookies.get(teamsCookie)?.value) throw new Error("Invalid state");
    const db = teamsDb();
    // DELETE ... RETURNING makes this state single use, including concurrent callbacks.
    const consumed = await db.from("microsoft_teams_oauth_states").delete().eq("state_hash",digest(state)).gt("expires_at",new Date().toISOString()).select("user_id,organization_id,verifier").maybeSingle();
    if (consumed.error || !consumed.data || !code || request.nextUrl.searchParams.has("error")) throw new Error("Authorization incomplete");
    const pending = consumed.data;
    const profile = await db.from("profiles").select("active,role,organization_id").eq("id",pending.user_id).single();
    if (profile.error || !profile.data?.active || !roles.includes(profile.data.role) || profile.data.organization_id !== pending.organization_id) throw new Error("Membership changed");
    const token = await tokenRequest({ grant_type:"authorization_code",code,redirect_uri:callbackUrl(),code_verifier:unseal(pending.verifier) });
    if (!token.refresh_token) throw new Error("Offline authorization missing");
    const account = await graph(token.access_token,"/me?$select=id,displayName");
    if (typeof account?.id !== "string") throw new Error("Microsoft account unavailable");
    const saved = await db.from("microsoft_teams_connections").upsert({ user_id:pending.user_id,organization_id:pending.organization_id,account_id:account.id,
      display_name:String(account.displayName ?? "Microsoft Teams").slice(0,160),refresh_token:seal(token.refresh_token) }, { onConflict:"user_id,organization_id" });
    if (saved.error) throw saved.error;
    result.search = "?teams=connected";
  } catch { /* Never expose provider tokens or authorization errors in the return URL. */ }
  const response = NextResponse.redirect(result);
  response.headers.set("Cache-Control","no-store");
  response.headers.set("Referrer-Policy","no-referrer");
  response.cookies.delete({ name:teamsCookie,path:"/api/integrations/microsoft-teams" });
  return response;
}
