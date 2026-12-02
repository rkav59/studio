"use client";
import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
export function LibraryRetrievalSettings() {
  const { userProfile } = useAuth();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const manager = ["admin", "she_officer"].includes(userProfile?.role ?? "");
  async function sync() {
    if (busy) return; setBusy(true); setMessage(""); setError("");
    try {
      const { data } = await getSupabase().auth.getSession();
      if (!data.session) throw Error("Sign in again to sync workspace records.");
      const headers = { Authorization: "Bearer " + data.session.access_token };
      const result = await fetch("/api/mimo/library-sync", { method: "POST", headers, cache: "no-store" });
      const body = await result.json(); if (!result.ok) throw Error(body.error);
      const state = await fetch("/api/mimo/library-sync", { headers, cache: "no-store" });
      const status = await state.json(); if (!state.ok) throw Error(status.error);
      setMessage(status.pending ? status.pending + " documents or records are queued or still syncing. You can continue syncing shortly." : "Workspace sync is up to date. New search results may take a short time to appear.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Sync is temporarily unavailable."); }
    finally { setBusy(false); }
  }
  return <Card><CardHeader><CardTitle>Mimo’s workspace knowledge</CardTitle><CardDescription>Mimo can search your Library and operational records, including incidents, risks, audits, meetings, training, PPE, maintenance and investigations.</CardDescription></CardHeader>
    <CardContent className="space-y-3"><p className="text-sm text-muted-foreground">Record changes are queued automatically and synced before Mimo searches. Only records you can currently access are used. Use Sync workspace to process pending records and Library documents now. Credentials, billing controls and restricted clinical records are excluded.</p>
    {manager && <Button type="button" disabled={busy} loading={busy} onClick={() => void sync()}>Sync workspace</Button>}
    {message && <p role="status" className="text-sm">{message}</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</CardContent></Card>;
}
