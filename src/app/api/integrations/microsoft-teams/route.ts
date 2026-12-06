import { NextRequest, NextResponse } from "next/server";
import { teamsConfigured, teamsIdentity, teamsDb, teamsScopes, teamsCookie, nonce, pkce, digest, seal, callbackUrl } from "@/lib/teams/server";
export const runtime = "nodejs";
const noStore = { "Cache-Control": "private, no-store" };
export async function GET(request: NextRequest) {
  try {
    const identity = await teamsIdentity(request.headers.get("authorization"));
    if (!teamsConfigured()) return NextResponse.json({ configured: false, connected: false }, { headers: noStore });
    const { data, error } = await teamsDb().from("microsoft_teams_connections").select("display_name").eq("user_id",identity.user.id).eq("organization_id",identity.organizationId).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ configured: true, connected: !!data, displayName: data?.display_name }, { headers: noStore });
  } catch { return NextResponse.json({ error: "Meeting connection unavailable." }, { status: 403, headers: noStore }); }
}
export async function POST(request: NextRequest) {
  try {
    const identity = await teamsIdentity(request.headers.get("authorization"));
    if (!teamsConfigured()) return NextResponse.json({ error: "Microsoft Teams account linking is not configured yet. You can attach an existing Teams meeting link." }, { status: 503 });
    const state = nonce(), verifier = nonce();
    const db = teamsDb();
    await db.from("microsoft_teams_oauth_states").delete().lt("expires_at", new Date().toISOString());
    const { error } = await db.from("microsoft_teams_oauth_states").insert({
      state_hash: digest(state), user_id: identity.user.id, organization_id: identity.organizationId,
      verifier: seal(verifier), expires_at: new Date(Date.now()+10*60000).toISOString(),
    });
    if (error) throw error;
    const url = new URL("https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize");
    url.search = new URLSearchParams({ client_id: process.env.MICROSOFT_TEAMS_CLIENT_ID!, response_type: "code", redirect_uri: callbackUrl(), response_mode: "query",
      scope: teamsScopes, state, code_challenge: pkce(verifier), code_challenge_method: "S256", prompt: "select_account" }).toString();
    const response = NextResponse.json({ url: url.toString() }, { headers: noStore });
    response.cookies.set(teamsCookie,state,{ httpOnly:true, secure:new URL(callbackUrl()).protocol==="https:", sameSite:"lax", path:"/api/integrations/microsoft-teams", maxAge:600 });
    return response;
  } catch { return NextResponse.json({ error: "Could not start the Teams connection." }, { status: 403 }); }
}
export async function DELETE(request: NextRequest) {
  try {
    const identity = await teamsIdentity(request.headers.get("authorization"));
    const { error } = await teamsDb().from("microsoft_teams_connections").delete().eq("user_id",identity.user.id).eq("organization_id",identity.organizationId);
    if (error) throw error;
    return NextResponse.json({ disconnected:true }, { headers:noStore });
  } catch { return NextResponse.json({ error:"Could not disconnect Teams." }, { status:403 }); }
}
