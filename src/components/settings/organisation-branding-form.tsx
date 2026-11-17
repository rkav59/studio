"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Avatar, Box, Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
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
    } catch { setError("Branding could not be saved. Check your administrator access and try again."); }
    finally { setBusy(false); }
  }
  return <Box component="form" onSubmit={submit}>
    <fieldset disabled={busy || reading} style={{ border: 0, minWidth: 0, padding: 0, margin: 0 }}>
      <Stack spacing={2}>
        <TextField label="Organisation name" fullWidth required value={name} inputProps={{ maxLength: 140 }} onChange={e => { setName(e.target.value); setMessage(""); }} />
        <TextField label="Organisation tagline" fullWidth multiline maxRows={3} value={tagline} inputProps={{ maxLength: 160 }} helperText={`${tagline.length}/160 characters`} onChange={e => { setTagline(e.target.value); setMessage(""); }} />
        <TextField type="file" label="Organisation logo" InputLabelProps={{ shrink: true }} inputProps={{ accept: "image/png,image/jpeg,image/webp", "aria-label": "Upload organisation logo" }} helperText="PNG, JPEG or WebP, up to 200 KB. The logo appears in your organisation hub." onChange={e => { const input = e.target as HTMLInputElement; void readLogo(input.files?.[0]); input.value = ""; }} />
        <Stack direction="row" spacing={2} alignItems="center" sx={{ minWidth: 0, p: 2, border: 1, borderColor: "divider", borderRadius: 2 }}>
          <Avatar variant="rounded" src={logo || undefined} alt="Organisation logo preview" sx={{ width: 56, height: 56, flexShrink: 0, "& img": { objectFit: "contain" } }}>{name.charAt(0)}</Avatar>
          <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}><Typography fontWeight={750}>{name || "Organisation name"}</Typography><Typography variant="body2" color="text.secondary">{tagline || "Your organisation tagline"}</Typography></Box>
        </Stack>
        {logo && <Button variant="outlined" onClick={() => { setLogo(""); setMessage(""); }} sx={{ alignSelf: { sm: "flex-start" } }}>Remove logo</Button>}
        <Box aria-live="polite">{error && <Alert severity="error">{error}</Alert>}{message && <Alert severity="success">{message}</Alert>}</Box>
        <Button type="submit" variant="contained" sx={{ alignSelf: { sm: "flex-start" } }} disabled={busy || reading}>{reading ? "Reading image..." : busy ? "Saving branding..." : "Save organisation branding"}</Button>
      </Stack>
    </fieldset>
  </Box>;
}
export function OrganisationBrandingForm() {
  const query = useOrganisationBranding();
  return <Card component="section" id="branding" sx={{ mt: 3, scrollMarginTop: 100 }}><CardContent sx={{ p: { xs: 2, sm: 3 } }}>
    <Typography component="h2" variant="h6">Organisation branding</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 3, mt: 0.5 }}>Administrator changes apply to everyone in this organisation.</Typography>
    {query.isPending ? <Typography role="status">Loading branding...</Typography> : query.isError ? <Alert severity="error" action={<Button onClick={() => query.refetch()}>Retry</Button>}>Organisation branding could not be loaded.</Alert> : <Editor key={query.data.id} initial={query.data} />}
  </CardContent></Card>;
}
