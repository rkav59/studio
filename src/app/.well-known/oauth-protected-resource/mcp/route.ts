import { MCP_RESOURCE } from "@/lib/mcp/protocol";
export function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return Response.json({ error: "Authentication is not configured." }, { status: 503 });
  return Response.json({ resource: MCP_RESOURCE, resource_name: "SHEiQpro operational records", authorization_servers: [url + "/auth/v1"], bearer_methods_supported: ["header"], scopes_supported: ["openid", "email", "profile"] }, { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
}
