"use client";
import { Alert, Box, Button, Chip, Skeleton, Stack, Typography } from "@mui/material";
import { useAuth } from "@/contexts/auth-context";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { PreferencesForm } from "@/components/settings/preferences-form";
import { OrganisationBrandingForm } from "@/components/settings/organisation-branding-form";

export default function SettingsPage() {
  const { userProfile } = useAuth();
  const { preferences, isLoading, error, reload } = useWorkspacePreferences();
  return <Box sx={{ maxWidth: 960, mx: "auto", minWidth: 0 }}>
    <Typography component="h1" variant="h4">Settings</Typography>
    <Typography color="text.secondary" sx={{ mt: 1, mb: 2 }}>Make SHEiQpro work the way you do.</Typography>
    <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ mb: 3 }}>
      {[["workspace", "My workspace"],["guide", "Guide Mode"],["hub", "Organisation hub"],["notifications", "Notifications"],["accessibility", "Accessibility"], ...(userProfile?.role === "admin" ? [["branding", "Branding"]] : [])].map(([id,label]) => <Chip key={id} component="a" href={`#${id}`} clickable label={label} sx={{ minHeight: 44, height: "auto", py: 1, "& .MuiChip-label": { whiteSpace: "normal" } }} />)}
    </Stack>
    {isLoading ? <Stack spacing={2}><Skeleton variant="rounded" height={250} /><Skeleton variant="rounded" height={200} /></Stack> : error ? <Alert severity="error" action={<Button onClick={reload}>Retry</Button>}>Your saved preferences could not be loaded. Retry before making changes.</Alert> : <PreferencesForm initial={preferences} />}
    {userProfile?.role === "admin" && <OrganisationBrandingForm />}
  </Box>;
}
