"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
export function LibraryRetrievalSettings() {
  const { user, userProfile } = useAuth();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const manager = ["admin", "she_officer"].includes(userProfile?.role ?? "");
  const [canSyncAll,setCanSyncAll]=useState(false);
  useEffect(()=>{
    let active=true;setCanSyncAll(false);
    if(userProfile?.role==="admin")void getSupabase().auth.getSession().then(async({data})=>{
      if(!data.session)return;
      const response=await fetch("/api/mimo/admin-sync",{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
      if(response.ok&&active)setCanSyncAll((await response.json()).canSyncAll===true);
    }).catch(()=>{});
    return()=>{active=false;};
  },[user?.uid,userProfile?.organizationId,userProfile?.role]);
  async function sync(all=false) {
    if (busy) return; setBusy(true); setMessage(""); setError("");
    try {
      const { data } = await getSupabase().auth.getSession();
      if (!data.session) throw Error("Sign in again to sync workspace records.");
      const headers = { Authorization: "Bearer " + data.session.access_token };
      const path=all?"/api/mimo/admin-sync":"/api/mimo/library-sync";
      const result = await fetch(path, { method: "POST", headers, cache: "no-store" });
      const body = await result.json(); if (!result.ok) throw Error(body.error);
      const state = await fetch(path, { headers, cache: "no-store" });
      const status = await state.json(); if (!state.ok) throw Error(status.error);
      setMessage(status.pending ? status.pending + " documents or records are queued or still syncing. You can continue syncing shortly." : all ? "All workspaces are synced. New search results may take a short time to appear." : "Workspace sync is up to date. New search results may take a short time to appear.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Sync is temporarily unavailable."); }
    finally { setBusy(false); }
  }
  return <Card><CardHeader><CardTitle>Mimo’s workspace knowledge</CardTitle><CardDescription>Mimo can search your Library and operational records, including incidents, risks, audits, meetings, training, PPE, maintenance and investigations.</CardDescription></CardHeader>
    <CardContent className="space-y-3"><p className="text-sm text-muted-foreground">Record changes are queued automatically and synced before Mimo searches. Only records you can currently access are used. Use Sync workspace to process pending records and Library documents now. Credentials, billing controls and restricted clinical records are excluded.</p>
    <div className="grid min-w-0 gap-5 pt-2 sm:grid-cols-2">
      {manager && <div className="min-w-0 space-y-2">
        <p className="font-medium">Current workspace</p>
        <p id="sync-workspace-help" className="text-sm text-muted-foreground">Update Mimo’s knowledge using pending records and Library documents from this organisation only.</p>
        <Button type="button" className="w-full sm:w-auto" aria-describedby="sync-workspace-help" disabled={busy} loading={busy} onClick={() => void sync()}>Sync this workspace</Button>
      </div>}
      {canSyncAll && <div className="min-w-0 space-y-2">
        <p className="font-medium">Platform maintenance · developer only</p>
        <p id="sync-all-help" className="text-sm text-muted-foreground">Process pending records across all organisations. Record access and workspace separation remain unchanged.</p>
        <Button type="button" className="w-full sm:w-auto" variant="outline" aria-describedby="sync-all-help" disabled={busy} onClick={()=>void sync(true)}>Sync all workspaces</Button>
      </div>}
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</CardContent></Card>;
}
