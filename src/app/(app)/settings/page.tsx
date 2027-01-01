"use client";
import { WorkspaceState } from "@/components/ui/workspace-state";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";
import { BackButton } from "@/components/ui/back-button";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Box, Button, Skeleton, Stack } from "@mui/material";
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
  return <Box className="space-y-5" sx={{ maxWidth: 960, mx: "auto", minWidth: 0 }}>
    {sectionView && <BackButton href="/settings" label="Back to Settings" />}
    <PageHeading>{title}</PageHeading>
    {!sectionView && (isLoading || error || !preferences.setupCompleted) && <Link href="/settings/ai-assistant" className="ui-text-link">AI assistant</Link>}
    {(!sectionView || sectionView === "accessibility") && <Box sx={{ my: 3 }}><AppearanceSettings /></Box>}
    {isLoading ? <Stack spacing={2}><Skeleton variant="rounded" height={180} /><Skeleton variant="rounded" height={160} /></Stack> :
      error ? <WorkspaceState tone="error" title="Saved preferences unavailable" description="Reload your preferences before making changes." action={<Button onClick={reload}>Retry</Button>} /> :
      sectionView === "branding" ? (canBrand ? <OrganisationBrandingForm /> : <Alert severity="warning">Organisation branding is available to eligible administrators.</Alert>) :
      sectionView ? <PreferencesForm role={userProfile?.role} initial={preferences} section={sectionView} /> :
      !preferences.setupCompleted ? <PreferencesForm role={userProfile?.role} initial={preferences} /> :
      <ModuleSections title="Settings sections" groups={[
        { title: "Workspace preferences", links: visible.filter(section => section.id !== "branding").map(section => ({
          href: `/settings/${section.id}`, label: section.label, description: section.description,
        })) },
        { title: "Organisation and AI", links: [
          ...visible.filter(section => section.id === "branding").map(section => ({
            href: `/settings/${section.id}`, label: section.label, description: section.description,
          })),
          { href: "/settings/ai-assistant", label: "AI assistant", description: "Assistant availability and Library retrieval." },
        ] },
      ]} />}
  </Box>;
}
