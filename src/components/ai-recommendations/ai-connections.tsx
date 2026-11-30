"use client";
import * as React from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase/client";
import { useAssistantConnections } from "@/ai/assistant-connections";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { MCP_RESOURCE } from "@/lib/mcp/protocol";

export function AiConnections({ compact = false }: { compact?: boolean }) {
  const [status, setStatus] = React.useState('Checking AI setup.');
  const [busy, setBusy] = React.useState(false);
  const reload = React.useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch('/api/ai/status', { cache: 'no-store' });
      if (!response.ok) throw new Error('Unavailable');
      const result = await response.json();
      setStatus(result.configured ? 'Mimo is configured to use OpenAI.' : 'OpenAI setup is pending. Contact your administrator.');
    } catch { setStatus('AI status could not be checked. Retry.'); }
    finally { setBusy(false); }
  }, []);
  React.useEffect(() => { void reload(); }, [reload]);
  return <div className="space-y-4">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <p role="status" className="min-w-0 break-words text-sm">{status}</p>
      <Button variant="outline" loading={busy} onClick={() => void reload()}>Check AI status</Button>
    </div>
    {!compact && <p className="text-sm text-muted-foreground">Mimo and the AI drafting tools work directly in SHEiQpro. Submitted context is sent to OpenAI to generate a draft. Review results before applying them.</p>}
    {!compact && <details className="rounded-xl border bg-card p-4"><summary className="cursor-pointer py-2 font-medium">External assistant connections</summary><div className="mt-4"><ExternalAssistantConnections /></div></details>}
  </div>;
}

function ExternalAssistantConnections() {
  const { connections, loading, error, reload } = useAssistantConnections();
  const [copied, setCopied] = React.useState(false);
  const [actionError, setActionError] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const id = React.useId();
  const status = loading ? "Checking your assistant." : error ? "Connection status unavailable" : connections.length ? `Connected to ${connections.map(g => g.client.name || "your assistant").join(", ")}` : "Connect your assistant once to get started";
  return <div className="space-y-6">
    <Card><CardHeader><CardTitle>Your AI assistant</CardTitle></CardHeader><CardContent className="space-y-4">
      <p role="status" className="break-words">{status}</p>
      {(error || actionError) && <p role="alert" className="text-sm text-destructive">{actionError || error}</p>}
      {connections.map(grant => <div key={grant.client.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border p-4"><p className="min-w-0 break-words font-medium">{grant.client.name || "External assistant"}</p><Button variant="outline" disabled={busy !== null} loading={busy === grant.client.id} onClick={async () => { setBusy(grant.client.id); setActionError(""); try { const { error } = await getSupabase().auth.oauth.revokeGrant({ clientId: grant.client.id }); if (error) throw error; await reload(); } catch { setActionError("Could not disconnect this assistant. Retry."); } finally { setBusy(null); } }}>Disconnect</Button></div>)}
      <Button variant="outline" loading={loading} onClick={() => void reload()}>Check connection</Button>
      {!loading && !error && connections.length > 0 && <p className="text-sm text-muted-foreground">Your connection is recognised. Ask your assistant to complete a pending SHEiQpro request; the result returns here for review.</p>}
    </CardContent></Card>
    <details className="rounded-xl border bg-card p-5" open={!loading && !error && connections.length === 0}>
      <summary className="cursor-pointer py-2 font-medium">{connections.length ? "Connect another assistant" : "Set up an assistant"}</summary>
      <div className="mt-4 space-y-4">
        <p>In your assistant's connector settings, add SHEiQpro using this address and sign in to approve access. You only need to do this once.</p>
        <div className="space-y-2"><Label htmlFor={id}>SHEiQpro connection address</Label><div className="flex min-w-0 flex-col gap-2 sm:flex-row"><Input id={id} readOnly value={MCP_RESOURCE} /><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(MCP_RESOURCE); setCopied(true); } catch { setActionError("Select and copy the address manually."); } }}>{copied ? "Copied" : "Copy address"}</Button></div></div>
        <p className="text-sm text-muted-foreground">The assistant can read your permitted operational records and return drafts for review. Clinical records, billing details and business record changes are excluded.</p>
      </div>
    </details>
  </div>;
}
