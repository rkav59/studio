"use client";
import * as React from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { MCP_RESOURCE } from "@/lib/mcp/protocol";

type Grant = { client: { id: string; name: string }; scopes: string[] };
export function AiConnections() {
  const serverUrlId = React.useId();
  const [copied, setCopied] = React.useState(false);
  const [grants, setGrants] = React.useState<Grant[]>([]);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [ready, setReady] = React.useState<boolean | null>(null);
  const reload = React.useCallback(async () => {
    const { data: { session } } = await getSupabase().auth.getSession();
    if (!session) return;
    const { data, error } = await getSupabase().auth.oauth.listGrants();
    if (error) setError("Connections could not be loaded. OAuth server setup may still be pending."); else { setGrants(data ?? []); setError(""); }
  }, []);
  React.useEffect(() => { void reload(); let active = true; fetch("/api/mcp/status").then(r => r.json()).then(d => { if (active) setReady(d.oauthReady === true); }).catch(() => { if (active) setReady(false); }); return () => { active = false; }; }, [reload]);
  return <div className="space-y-6">
    <Card><CardHeader><CardTitle>Connect SHEiQpro to your AI</CardTitle></CardHeader><CardContent className="space-y-5">
      <p>Use ChatGPT, Claude or another MCP-compatible assistant with your permitted SHEiQpro records and drafting prompts.</p>
      <div className="space-y-2"><Label htmlFor={serverUrlId}>Server URL</Label><div className="flex min-w-0 flex-col gap-2 sm:flex-row"><Input id={serverUrlId} readOnly value={MCP_RESOURCE} /><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(MCP_RESOURCE); setCopied(true); } catch { setError("Select and copy the server URL manually."); } }}>{copied ? "Copied" : "Copy URL"}</Button></div></div>
      <p role="status" className="text-sm text-muted-foreground">{ready === null ? "Checking connection service." : ready ? "OAuth discovery is available. Sign in to approve a connection." : "The connection service is awaiting OAuth configuration. You can still copy task prompts and import reviewed drafts."}</p>
      <ol className="list-decimal space-y-3 pl-5"><li>Open your assistant’s MCP or connector settings.</li><li>Add a remote MCP server using the URL above.</li><li>Sign in with your SHEiQpro account and review the access request.</li><li>Ask your assistant to search records or prepare a SHE draft. Import and review its response before saving it.</li></ol>
      <p className="text-sm text-muted-foreground">Your assistant uses its own AI service. Connections can read your permitted operational records, including incident descriptions which may contain personal information. Clinical records, billing details, attachments and write operations are excluded. Copies already retrieved by an assistant are subject to that service’s data controls.</p>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Connected assistants</CardTitle></CardHeader><CardContent className="space-y-4">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!error && grants.length === 0 && <p className="text-muted-foreground">No assistants connected.</p>}
      {grants.map(grant => <div key={grant.client.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border p-4"><p className="min-w-0 break-words font-medium">{grant.client.name || "External assistant"}</p><Button variant="outline" disabled={busy !== null} loading={busy === grant.client.id} onClick={async () => { setBusy(grant.client.id); const { error } = await getSupabase().auth.oauth.revokeGrant({ clientId: grant.client.id }); if (error) setError("Could not disconnect this assistant. Retry."); else await reload(); setBusy(null); }}>Disconnect</Button></div>)}
      <Button variant="outline" onClick={() => void reload()}>Refresh connections</Button>
    </CardContent></Card>
  </div>;
}
