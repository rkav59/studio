"use client";

import Link from "next/link";
import { useState } from "react";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useOrganisationBranding } from "@/hooks/use-organisation-branding";
import { Alert, Avatar, Box, Button, Divider, Skeleton, Stack, TextField, Typography } from "@mui/material";
import { BusinessOutlined, GroupsOutlined, PersonOutline, StarBorderRounded } from "@mui/icons-material";
import { useAuth } from "@/contexts/auth-context";
import type { useWorkspacePresence } from "@/hooks/use-workspace-presence";
import { workspacePages } from "@/lib/workspace-preferences";
import { isIndividualPlan, useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

const wrap = { overflowWrap: "anywhere" } as const;
function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Typography component="h3" sx={{ fontWeight: 750, fontSize: 14, mb: 1.5 }}>{children}</Typography>;
}

export function OrganisationPanel({ presence, onNavigate }: { presence: ReturnType<typeof useWorkspacePresence>; onNavigate?: () => void }) {
  const { user, userProfile } = useAuth();
  const [filter, setFilter] = useState("");
  const { preferences } = useWorkspacePreferences();
  const billing = useBillingStatus();
  const individual = isIndividualPlan(billing.data?.plan);
  const showOrganisation = !BILLING_ENABLED || (!billing.isPending && !billing.isError && !individual);
  const organization = useOrganisationBranding();
  const members = (presence.data ?? []).filter(m => m.display_name.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => Number(b.online) - Number(a.online) || a.display_name.localeCompare(b.display_name));

  return <Stack spacing={2.5} sx={{ p: 2.5, minWidth: 0, ...wrap }}>
    <Box>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}><BusinessOutlined color="primary" /><Typography component="h2" fontWeight={800} fontSize={17}>{showOrganisation ? "Organisation hub" : "My hub"}</Typography></Stack>
      {showOrganisation && (organization.isPending ? <Skeleton height={48} /> : organization.isError ? <Alert severity="warning">Organisation details unavailable.</Alert> : <>
        <Stack direction="row" spacing={1.5} alignItems="center">{organization.data?.logo_data_uri && <Avatar variant="rounded" src={organization.data.logo_data_uri} alt="Organisation logo" sx={{ flexShrink: 0, "& img": { objectFit: "contain" } }} />}<Typography fontWeight={750}>{organization.data?.name}</Typography></Stack>
        {organization.data?.tagline && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{organization.data.tagline}</Typography>}
      </>)}
    </Box>
    {preferences.hub.workspace && <><Divider />
    <Box component="section" aria-label="My workspace">
      <SectionTitle><PersonOutline sx={{ fontSize: 18, verticalAlign: "middle", mr: 1 }} />My workspace</SectionTitle>
      <Stack spacing={1.5}>
        <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 2 }}>
          <Typography fontWeight={700} sx={{ overflowWrap: "anywhere" }}>{user?.displayName || user?.email || "Your account"}</Typography>
          <Typography variant="body2" color="text.secondary">Role: {userProfile?.role?.replaceAll("_", " ") || "Loading"}</Typography>
          {showOrganisation && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>Organisation: {organization.data?.name || "Unavailable"}</Typography>}
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">Your starting page</Typography>
          <Button component={Link} href={preferences.landingPage} onClick={onNavigate} fullWidth variant="outlined" sx={{ justifyContent: "flex-start", minHeight: 44, mt: 0.5 }}>
            {workspacePages.find(([path]) => path === preferences.landingPage)?.[1] || "Dashboard"}
          </Button>
        </Box>
        <Box>
          <Typography component="h4" variant="subtitle2" sx={{ mb: 0.5 }}><StarBorderRounded sx={{ fontSize: 17, verticalAlign: "middle", mr: 0.5 }} />Quick Access</Typography>
          {preferences.favourites.length ? <Stack spacing={0.5}>{preferences.favourites.map(path =>
            <Button key={path} component={Link} href={path} onClick={onNavigate} fullWidth sx={{ justifyContent: "flex-start", minHeight: 44 }}>
              {workspacePages.find(([page]) => page === path)?.[1] || path}
            </Button>
          )}</Stack> : <Typography variant="body2" color="text.secondary">Add pages in Settings for quick access.</Typography>}
        </Box>
        <Button component={Link} href="/settings#workspace" onClick={onNavigate} size="small" sx={{ alignSelf: "flex-start", minHeight: 44 }}>Customize my workspace</Button>
      </Stack>
    </Box></>}
    {showOrganisation && preferences.hub.users && <><Divider />
    <Box component="section" aria-label="Organisation members">
      <SectionTitle><GroupsOutlined sx={{ fontSize: 18, verticalAlign: "middle", mr: 1 }} />Organisation users</SectionTitle>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        {presence.available ? `${(presence.data ?? []).filter(m => m.online).length} online | ${(presence.data ?? []).filter(m => !m.online).length} offline` : "Presence unavailable"}
      </Typography>
      <TextField placeholder="Search organisation users by name" type="search" fullWidth value={filter} onChange={e => setFilter(e.target.value)} inputProps={{ "aria-label": "Filter organisation users" }} sx={{ mb: 1.5, "& input": { fontSize: 16 } }} />
      {presence.isPending ? <Skeleton height={100} /> : presence.isError ? <Alert severity="info">The member directory is unavailable. Please try again later.</Alert> : <Box role="region" aria-label="Organisation user list" tabIndex={0} sx={{ maxHeight: 320, overflowY: "auto" }}>
        <Stack spacing={1.5}>{members.map(m => <Stack direction="row" spacing={1.25} key={m.id} alignItems="center">
          <Avatar sx={{ width: 34, height: 34, bgcolor: "action.selected", color: "primary.main", fontSize: 13 }}>{m.display_name.charAt(0).toUpperCase()}</Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}><Typography fontSize={13} fontWeight={650}>{m.display_name}{m.id === user?.uid ? " (you)" : ""}</Typography><Typography variant="caption" color="text.secondary">{m.role.replaceAll("_", " ")}</Typography></Box>
          <Typography variant="caption" sx={{ color: presence.available && m.online ? "success.main" : "text.secondary" }}>{presence.available ? m.online ? "Online" : "Offline" : "Unknown"}</Typography>
        </Stack>)}</Stack>
        {!members.length && <Typography variant="body2" color="text.secondary">{filter ? "No matching users." : "No members available."}</Typography>}
      </Box>}
    </Box></>}
  </Stack>;
}

