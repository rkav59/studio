export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  let oauthReady = false;
  try {
    const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (origin) { const result = await fetch(origin + "/.well-known/oauth-authorization-server/auth/v1", { cache: "no-store", signal: AbortSignal.timeout(5000) }); const data = result.ok ? await result.json() : null; oauthReady = Boolean(data?.authorization_endpoint && data?.token_endpoint); }
  } catch { /* Status only; private configuration is never returned. */ }
  return Response.json({ mode: "mcp", oauthReady, serverUrl: "https://sheiqpro.com/mcp" }, { headers: { "Cache-Control": "no-store" } });
}
