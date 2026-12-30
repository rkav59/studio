"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import { WorkspaceState } from "@/components/ui/workspace-state";
import { OrganisationIdentity } from "@/components/layout/organisation-identity";
import { useOrganisationBranding } from "@/hooks/use-organisation-branding";
import { getSupabase } from "@/lib/supabase/client";
import { brandingSchema, type OrganisationBranding } from "@/lib/workspace-preferences";

function Editor({ initial }: { initial: OrganisationBranding }) {
  const [name, setName] = useState(initial.name), [tagline, setTagline] = useState(initial.tagline);
  const [logo, setLogo] = useState(initial.logo_data_uri);
  const [busy, setBusy] = useState(false), [reading, setReading] = useState(false);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const cache = useQueryClient();
  async function readLogo(file?: File) {
    if (!file) return;
    setError(""); setMessage("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 200 * 1024) { setError("Choose a PNG, JPEG or WebP image no larger than 200 KB."); return; }
    setReading(true);
    try {
      const uri = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error()); reader.readAsDataURL(file); });
      const image = new Image(); image.src = uri; await image.decode();
      if (image.naturalWidth * image.naturalHeight > 16_000_000) throw new Error();
      setLogo(uri);
    } catch { setError("This image could not be read. Your existing logo is unchanged."); }
    finally { setReading(false); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(""); setMessage("");
    const parsed = brandingSchema.safeParse({ name, tagline, logo_data_uri: logo });
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    setBusy(true);
    try {
      const { data, error } = await getSupabase().from("organizations").update(parsed.data).eq("id", initial.id).select("id").single();
      if (error || !data) throw error ?? new Error();
      await cache.invalidateQueries({ queryKey: ["organisation-branding"] });
      setMessage("Organisation branding saved.");
    } catch { setError("Check your administrator access and try saving again."); }
    finally { setBusy(false); }
  }
  return <Box component="form" aria-label="Organisation branding" onSubmit={submit}>
    <fieldset disabled={busy || reading} style={{ border: 0, minWidth: 0, padding: 0, margin: 0 }}>
      <Stack spacing={2}>
        <TextField label="Organisation name" fullWidth required value={name} inputProps={{ maxLength: 140 }} onChange={e => { setName(e.target.value); setMessage(""); }} />
        <TextField label="Organisation tagline" fullWidth multiline maxRows={3} value={tagline} inputProps={{ maxLength: 160 }} helperText={`${tagline.length}/160 characters`} onChange={e => { setTagline(e.target.value); setMessage(""); }} />
        <TextField type="file" label="Organisation logo" InputLabelProps={{ shrink: true }} inputProps={{ accept: "image/png,image/jpeg,image/webp", "aria-label": "Upload organisation logo" }} helperText="PNG, JPEG or WebP, up to 200 KB. The logo appears in your organisation hub." onChange={e => { const input = e.target as HTMLInputElement; void readLogo(input.files?.[0]); input.value = ""; }} />
        <Box sx={{ p: 2, bgcolor: "action.hover", borderRadius: 2 }}>
          <Typography component="h3" variant="subtitle2" sx={{ mb: 1 }}>Organisation hub preview</Typography>
          <OrganisationIdentity name={name || "Organisation name"} tagline={tagline} logo={logo} />
        </Box>
        {logo && <Button variant="text" onClick={() => { setLogo(""); setMessage(""); }} sx={{ alignSelf: { sm: "flex-start" } }}>Remove logo</Button>}
        {error && <WorkspaceState tone="error" title="Branding could not be updated" description={error} />}
        {message && <WorkspaceState tone="success" title={message} description="The updated identity is visible in the organisation hub." />}
        <div className="form-actions"><Button type="submit" variant="contained" disabled={busy || reading}>{reading ? "Reading image..." : busy ? "Saving branding..." : "Save organisation branding"}</Button></div>
      </Stack>
    </fieldset>
  </Box>;
}
export function OrganisationBrandingForm() {
  const query = useOrganisationBranding();
  return <Box component="section" id="branding" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 2, mt: 3, scrollMarginTop: 100 }}>
    <Typography component="h2" className="type-title">Organisation branding</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 3, mt: 0.5 }}>Administrator changes apply to everyone in this organisation.</Typography>
    {query.isPending ? <Typography role="status">Loading branding...</Typography> : query.isError ? <WorkspaceState tone="error" title="Organisation branding unavailable" description="Try loading your organisation settings again." action={<Button onClick={() => void query.refetch()}>Retry</Button>} /> : <Editor key={query.data.id} initial={query.data} />}
  </Box>;
}

