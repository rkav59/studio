"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
type Consent = { authorization_id: string; client: { name: string }; redirect_uri: string; scope: string };
function ConsentForm() {
  const id = useSearchParams().get("authorization_id") ?? "";
  const [details, setDetails] = React.useState<Consent | null>(null);
  const [error, setError] = React.useState("");
  const [signin, setSignin] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { let active = true; void (async () => {
    if (!/^[a-zA-Z0-9_-]{1,200}$/.test(id)) throw Error("Invalid authorization request. Restart the connection in your assistant.");
    const { data: { session } } = await getSupabase().auth.getSession();
    if (!session) { if (active) setSignin(true); return; }
    const { data, error } = await getSupabase().auth.oauth.getAuthorizationDetails(id);
    if (error || !data) throw Error("This request is unavailable or expired. Restart the connection in your assistant.");
    if (!active) return;
    if ("redirect_url" in data) window.location.assign(data.redirect_url); else setDetails(data);
  })().catch(e => { if (active) setError(e.message); }); return () => { active = false; }; }, [id]);
  async function decide(approve: boolean) { setBusy(true); setError(""); try {
    const oauth = getSupabase().auth.oauth;
    const { data, error } = approve ? await oauth.approveAuthorization(id) : await oauth.denyAuthorization(id);
    if (error || !data) throw Error("Your decision could not be saved. Retry or restart the connection.");
    window.location.assign(data.redirect_url);
  } catch (e) { setError((e as Error).message); setBusy(false); } }
  return <main className="mx-auto w-full max-w-2xl p-4 sm:p-8"><Card><CardHeader><CardTitle>Connect an assistant to SHEiQpro</CardTitle></CardHeader><CardContent className="space-y-4">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {signin ? <><p>Sign in to review this request.</p><Button onClick={() => { sessionStorage.setItem("sheiq-oauth-return", "/oauth/consent?authorization_id=" + encodeURIComponent(id)); window.location.assign("/sign-in"); }}>Sign in to SHEiQpro</Button></> : !details && !error ? <p role="status">Loading connection request.</p> : null}
    {details && <><p><strong>{details.client.name || "External assistant"}</strong> is requesting access to your SHEiQpro account.</p><p className="break-all text-sm text-muted-foreground">Return address: {details.redirect_uri}</p><p className="text-sm">Account scopes: {details.scope}</p><ul className="list-disc space-y-2 pl-5"><li>Search and read your own permitted operational SHE records in your current workspace.</li><li>Use drafting instructions for reports, hazards, audits, drills and other SHE tasks.</li><li>No record changes, approvals, clinical records, billing details or attachments.</li></ul><p className="text-sm text-muted-foreground">Incident descriptions may include personal information. Only connect an assistant you trust. You can disconnect it in Settings → AI connections.</p></>}
  </CardContent>{details && <CardFooter className="justify-end"><Button variant="outline" disabled={busy} onClick={() => void decide(false)}>Deny access</Button><Button disabled={busy} loading={busy} onClick={() => void decide(true)}>Allow read access</Button></CardFooter>}</Card></main>;
}
export default function ConsentPage() { return <React.Suspense fallback={<p role="status">Loading connection request.</p>}><ConsentForm /></React.Suspense>; }
