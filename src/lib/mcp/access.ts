import "server-only";
import { verifiedClient } from "@/lib/supabase/server";
import { MCP_RESOURCE, MCP_COLLECTIONS, validMcpClaims, type McpAccess } from "./protocol";

export async function mcpAccess(token: string): Promise<McpAccess> {
  const { client, user } = await verifiedClient(token);
  // getUser validated this exact token with Supabase before claims are inspected.
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  if (!validMcpClaims(claims, user.id) || claims.iss !== process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1" || user.is_anonymous || !user.email_confirmed_at) throw Error("Invalid MCP session");
  const { data: active, error: sessionError } = await client.rpc("mcp_session_active");
  if (sessionError || active !== true) throw Error("Connection revoked or expired");
  const { data: profile, error } = await client.from("profiles").select("organization_id,role,active").eq("id", user.id).single();
  if (error || !profile?.active || !profile.organization_id || !["admin", "she_officer", "she_rep"].includes(profile.role)) throw Error("Workspace access required");
  return {
    async search(query) {
      const { data, error } = await client.rpc("mcp_search_records", { search_term: query });
      if (error) throw error;
      return { results: (data ?? []).map((r: { id: string; category: string; title: string }) => ({ id: r.category + ":" + r.id, title: r.title, url: "https://sheiqpro.com/records/" + encodeURIComponent(r.category) + "/" + encodeURIComponent(r.id) })) };
    },
    async fetch(id) {
      const [category, recordId] = id.split(":");
      if (!(MCP_COLLECTIONS as readonly string[]).includes(category)) throw Error("Collection not available");
      const { data, error } = await client.from("app_records").select("id,collection,data").eq("collection", category).eq("id", recordId).eq("owner_id", user.id).eq("organization_id", profile.organization_id).maybeSingle();
      if (error || !data) throw Error("Record unavailable");
      const text = JSON.stringify(data.data, (key, value) => /attachment|evidence|email|phone|medical|nationalid|password|token|secret/i.test(key) ? undefined : value);
      if (Buffer.byteLength(text, "utf8") > 60000) throw Error("Record too large; open it in SHEiQpro");
      return { id, title: data.data.title ?? data.data.name ?? category, text, url: "https://sheiqpro.com/records/" + encodeURIComponent(category) + "/" + encodeURIComponent(recordId), metadata: { source: MCP_RESOURCE, access: "read-only" } };
    },
  };
}
