"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Box, Button, Card, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import { CloseRounded, NavigateBeforeRounded, NavigateNextRounded, OpenInNewRounded } from "@mui/icons-material";
import { usePathname } from "next/navigation";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useAuth } from "@/contexts/auth-context";
import { guideForPath } from "@/lib/guide-content";
import { useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";
import { organisationFeaturesVisible } from "@/lib/plan-visibility";

export function GuideMode() {
  const pathname = usePathname();
  const { userProfile } = useAuth();
  const billing = useBillingStatus();
  const showOrganisation = organisationFeaturesVisible({ billingEnabled: BILLING_ENABLED, isPending: billing.isPending, isError: billing.isError, plan: billing.data?.plan });
  const role = userProfile?.role;
  const { preferences, save, isSaving } = useWorkspacePreferences();
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState("");
  const guide = role ? guideForPath(pathname, role, showOrganisation) : null;
  useEffect(() => { setStepIndex(0); }, [pathname, role]);
  if (!preferences.guide.enabled || !guide) return null;
  const index = Math.min(stepIndex, guide.steps.length - 1);
  const step = guide.steps[index];
  const close = async () => {
    setError("");
    try { await save({ ...preferences, guide: { ...preferences.guide, enabled: false } }); }
    catch { setError("Guide Mode could not be turned off. Try again."); }
  };
  return (
    <Card component="section" aria-label="Guide Mode" sx={{ mb: 3, borderRadius: 3, border: 1, borderColor: "divider", boxShadow: "0 8px 24px rgba(33,57,93,0.06)" }}>
      <CardContent sx={{ p: { xs: 2, sm: 3 }, "&:last-child": { pb: { xs: 2, sm: 3 } } }}>
        <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ minWidth: 0 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
              <Chip label="Guide Mode" size="small" color="primary" variant="outlined" />
              <Chip label={`For your role: ${role?.replaceAll("_", " ") ?? "member"}`} size="small" variant="outlined" />
            </Stack>
            <Typography component="h2" variant="h6" sx={{ mt: 1 }}>{guide.title}</Typography>
            <Typography variant="body2" color="text.secondary">{guide.intro}</Typography>
          </Box>
          <Button type="button" aria-label="Turn off Guide Mode" onClick={() => void close()} disabled={isSaving} startIcon={<CloseRounded />} sx={{ minHeight: 44, flexShrink: 0 }}>Exit</Button>
        </Stack>
        <Box sx={{ mt: 2 }} aria-live="polite">
          <Typography variant="caption" color="text.secondary">Step {index + 1} of {guide.steps.length}</Typography>
          <LinearProgress variant="determinate" value={((index + 1) / guide.steps.length) * 100} aria-label="Guide step position" sx={{ mt: 0.5, mb: 2, borderRadius: 2 }} />
          <Typography component="h3" fontWeight={700}>{step.title}</Typography>
          <Typography variant="body2" sx={{ mt: 0.5, maxWidth: 760 }}>{step.detail}</Typography>
          <Typography variant="body2" sx={{ mt: 1, maxWidth: 760 }}><strong>Check before moving on:</strong> {step.check}</Typography>
          {step.action && <Button component={Link} href={step.action.href} endIcon={<OpenInNewRounded />} sx={{ mt: 1, minHeight: 44 }}>{step.action.label}</Button>}
        </Box>
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mt: 2 }}>
          <Button type="button" variant="outlined" startIcon={<NavigateBeforeRounded />} disabled={index === 0} onClick={() => setStepIndex(index - 1)} sx={{ minHeight: 44 }}>Previous</Button>
          <Button type="button" variant="contained" endIcon={<NavigateNextRounded />} disabled={index === guide.steps.length - 1} onClick={() => setStepIndex(index + 1)} sx={{ minHeight: 44 }}>Next step</Button>
        </Stack>
        {error && <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>{error}</Typography>}
      </CardContent>
    </Card>
  );
}
