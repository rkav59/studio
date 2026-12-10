"use client";
import { BackButton } from "@/components/ui/back-button";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Box, Button, Skeleton, Stack, Typography } from "@mui/material";
import { useAuth } from "@/contexts/auth-context";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { PreferencesForm } from "@/components/settings/preferences-form";
import { OrganisationBrandingForm } from "@/components/settings/organisation-branding-form";
import { isIndividualPlan, useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

type SettingsSection = "workspace" | "guide" | "notifications" | "accessibility" | "branding";
const sections: { id: SettingsSection; label: string; description: string }[] = [
  { id: "workspace", label: "My workspace", description: "Landing page, Quick Access, and dashboard indicators." },
  { id: "guide", label: "Guide Mode", description: "Choose when contextual guidance appears." },
  { id: "notifications", label: "Notifications", description: "Reminders and quiet hours." },
  { id: "accessibility", label: "Accessibility", description: "Text size, spacing, and motion." },
  { id: "branding", label: "Branding", description: "Organisation identity and logo." },
];

export default function SettingsPage({ sectionView }: { sectionView?: SettingsSection }) {
  const router = useRouter();
  const { userProfile } = useAuth();
  const billing = useBillingStatus();
  const canBrand = userProfile?.role === "admin" && (!BILLING_ENABLED || (!billing.isPending && !billing.isError && !isIndividualPlan(billing.data?.plan)));
  const { preferences, isLoading, error, reload } = useWorkspacePreferences();
  useEffect(() => {
    if (sectionView || isLoading || !preferences.setupCompleted) return;
    const hash = window.location.hash.slice(1);
    if (sections.some(section => section.id === hash)) router.replace(`/settings/${hash}`);
  }, [router, sectionView, isLoading, preferences.setupCompleted]);
  const visible = sections.filter(section => section.id !== "branding" || canBrand);
  const title = sections.find(section => section.id === sectionView)?.label ?? "Settings";
  return <Box sx={{ maxWidth: 960, mx: "auto", minWidth: 0 }}>
    {sectionView && <BackButton href="/settings" label="Back to Settings" />}
    <Typography component="h1" variant="h4">{title}</Typography>
    {!sectionView && <Button component={Link} href="/settings/ai-assistant" variant="outlined" sx={{ mt: 2 }}>AI assistant</Button>}
    {(!sectionView || sectionView === "accessibility") && <Box sx={{ my: 3 }}><AppearanceSettings /></Box>}
    {isLoading ? <Stack spacing={2}><Skeleton variant="rounded" height={180} /><Skeleton variant="rounded" height={160} /></Stack> :
      error ? <Alert severity="error" action={<Button onClick={reload}>Retry</Button>}>Your saved preferences could not be loaded. Retry before making changes.</Alert> :
      sectionView === "branding" ? (canBrand ? <OrganisationBrandingForm /> : <Alert severity="warning">Organisation branding is available to eligible administrators.</Alert>) :
      sectionView ? <PreferencesForm initial={preferences} section={sectionView} /> :
      !preferences.setupCompleted ? <PreferencesForm initial={preferences} /> :
      <Stack component="nav" aria-label="Settings sections" divider={<Box sx={{ borderBottom: "1px solid", borderColor: "divider" }} />} sx={{ mt: 3 }}>{visible.map(section => <Stack key={section.id} direction={{ xs: "column", sm: "row" }} alignItems={{ xs: "stretch", sm: "center" }} gap={1.5} sx={{ py: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}><Typography component="h2" variant="h6">{section.label}</Typography><Typography color="text.secondary" variant="body2" sx={{ mt: 1 }}>{section.description}</Typography></Box>
        <Button component={Link} href={`/settings/${section.id}`} variant="outlined" sx={{ width: { xs: "100%", sm: "auto" } }}>Open {section.label}</Button>
      </Stack>)}</Stack>}
  </Box>;
}
