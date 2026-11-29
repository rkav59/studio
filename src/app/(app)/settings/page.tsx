"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Box, Button, Card, CardContent, Skeleton, Stack, Typography } from "@mui/material";
import { useAuth } from "@/contexts/auth-context";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { PreferencesForm } from "@/components/settings/preferences-form";
import { OrganisationBrandingForm } from "@/components/settings/organisation-branding-form";
import { isIndividualPlan, useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

type SettingsSection = "workspace" | "guide" | "notifications" | "accessibility" | "branding";
const sections: { id: SettingsSection; label: string; description: string }[] = [
  { id: "workspace", label: "My workspace", description: "Landing page, Quick Access, and dashboard cards." },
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
    {sectionView && <Button component={Link} href="/settings" variant="outlined" sx={{ mb: 2, minHeight: 44 }}>Back to Settings</Button>}
    <Typography component="h1" variant="h4">{title}</Typography>
    {!sectionView && <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>Make SHEiQpro work the way you do.</Typography>}
    {isLoading ? <Stack spacing={2}><Skeleton variant="rounded" height={180} /><Skeleton variant="rounded" height={160} /></Stack> :
      error ? <Alert severity="error" action={<Button onClick={reload}>Retry</Button>}>Your saved preferences could not be loaded. Retry before making changes.</Alert> :
      sectionView === "branding" ? (canBrand ? <OrganisationBrandingForm /> : <Alert severity="warning">Organisation branding is available to eligible administrators.</Alert>) :
      sectionView ? <PreferencesForm initial={preferences} section={sectionView} /> :
      !preferences.setupCompleted ? <PreferencesForm initial={preferences} /> :
      <Stack spacing={2} sx={{ mt: 2 }}>{visible.map(section => <Card key={section.id} sx={{ borderRadius: 3 }}><CardContent sx={{ p: { xs: 2, sm: 3 }, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 180 }}><Typography component="h2" variant="h6">{section.label}</Typography><Typography color="text.secondary" variant="body2">{section.description}</Typography></Box>
        <Button component={Link} href={`/settings/${section.id}`} variant="outlined" sx={{ minHeight: 44 }}>Open {section.label}</Button>
      </CardContent></Card>)}</Stack>}
  </Box>;
}

