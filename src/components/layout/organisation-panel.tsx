"use client";

import Link from "next/link";
import { useState } from "react";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useOrganisationBranding } from "@/hooks/use-organisation-branding";
import { useWorkspaceAgenda } from "@/hooks/use-workspace-agenda";
import { useWorkspaceActions } from "@/hooks/use-workspace-actions";
import { HubActionQueue } from "@/components/layout/hub-action-queue";
import { Alert, Avatar, Box, Button, Chip, Divider, Skeleton, Stack, TextField, Typography } from "@mui/material";
import { BusinessOutlined, CalendarMonthOutlined, GroupsOutlined } from "@mui/icons-material";
import { useAuth } from "@/contexts/auth-context";
import type { useWorkspacePresence } from "@/hooks/use-workspace-presence";
import { toIso } from "@/lib/supabase/serialization";

const wrap = { overflowWrap: "anywhere" } as const;
function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Typography component="h3" sx={{ fontWeight: 750, fontSize: 14, mb: 1.5 }}>{children}</Typography>;
}

export function OrganisationPanel({ presence, onNavigate }: { presence: ReturnType<typeof useWorkspacePresence>; onNavigate?: () => void }) {
  const { user, userProfile } = useAuth();
  const orgId = userProfile?.organizationId;
  const [filter, setFilter] = useState("");
  const { preferences } = useWorkspacePreferences();
  const organization = useOrganisationBranding();
  const actions = useWorkspaceActions(preferences.hub.actions);
  const agenda = useWorkspaceAgenda(preferences.hub.programmes);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const programs = (agenda.data?.programs ?? []).filter(p => ["Planned", "Ongoing"].includes(p.status))
    .sort((a, b) => Date.parse(toIso(a.startDate)) - Date.parse(toIso(b.startDate))).slice(0, 3);
  const meetings = (agenda.data?.meetings ?? []).filter(m => Date.parse(toIso(m.meetingDate)) >= today.getTime())
    .sort((a, b) => Date.parse(toIso(a.meetingDate)) - Date.parse(toIso(b.meetingDate))).slice(0, 3);
  const dateLabel = (value: string) => {
    const date = new Date(toIso(value));
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  };
  const members = (presence.data ?? []).filter(m => m.display_name.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => Number(b.online) - Number(a.online) || a.display_name.localeCompare(b.display_name));
  const actionItems = actions.data?.items ?? [];

  return <Stack spacing={2.5} sx={{ p: 2.5, minWidth: 0, ...wrap }}>
    <Box>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}><BusinessOutlined color="primary" /><Typography component="h2" fontWeight={800} fontSize={17}>Organisation hub</Typography></Stack>
      {organization.isPending ? <Skeleton height={48} /> : organization.isError ? <Alert severity="warning">Organisation details unavailable.</Alert> : <>
        <Stack direction="row" spacing={1.5} alignItems="center">{organization.data?.logo_data_uri && <Avatar variant="rounded" src={organization.data.logo_data_uri} alt="Organisation logo" sx={{ flexShrink: 0, "& img": { objectFit: "contain" } }} />}<Typography fontWeight={750}>{organization.data?.name}</Typography></Stack>
        {organization.data?.tagline && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{organization.data.tagline}</Typography>}
        <Typography variant="caption" color="text.secondary" component="p">Organisation ID: {orgId}</Typography>
        <Typography variant="caption" color="text.secondary">Your role: {userProfile?.role.replaceAll("_", " ")}</Typography>
      </>}
    </Box>
    {preferences.hub.actions && <><Divider />
    <HubActionQueue items={actionItems} isPending={actions.isPending} isError={actions.isError}
      warningCount={actions.data?.warningCount} onRetry={() => { void actions.refetch(); }} onNavigate={onNavigate} /></>}
    {preferences.hub.programmes && <><Divider />
    <Box component="section" aria-label="Programmes and events">
      <SectionTitle><CalendarMonthOutlined sx={{ fontSize: 18, verticalAlign: "middle", mr: 1 }} />Programmes & events</SectionTitle>
      {agenda.isPending ? <Skeleton height={110} /> : agenda.isError ? <Alert severity="warning">Programmes and events could not be loaded.</Alert> : <Stack spacing={1.25}>
        {programs.map(p => <Box key={p.id} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 2 }}>
          <Typography fontWeight={650} fontSize={13}>{p.programName}</Typography>
          <Typography variant="caption" color="text.secondary" component="p">{dateLabel(p.startDate)}</Typography>
          <Chip size="small" label={p.status} color={p.status === "Ongoing" ? "success" : "primary"} variant="outlined" sx={{ mt: 1 }} />
        </Box>)}
        {meetings.map(m => <Box key={m.id} sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 2 }}>
          <Typography fontWeight={650} fontSize={13}>{m.title}</Typography>
          <Typography variant="caption" color="text.secondary" component="p">{dateLabel(m.meetingDate)} | {m.meetingType}</Typography>
          <Typography variant="caption" color="text.secondary">{m.locationOrPlatform}</Typography>
        </Box>)}
        {!programs.length && !meetings.length && <Typography variant="body2" color="text.secondary">No active programmes or upcoming events available.</Typography>}
      </Stack>}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>Shows records you have permission to view.</Typography>
      <Button component={Link} href="/she-meetings" onClick={onNavigate} fullWidth sx={{ minHeight: 44, mt: 1 }}>View programmes & events</Button>
    </Box></>}
    {preferences.hub.users && <><Divider />
    <Box component="section" aria-label="Organisation members">
      <SectionTitle><GroupsOutlined sx={{ fontSize: 18, verticalAlign: "middle", mr: 1 }} />Organisation users</SectionTitle>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        {presence.available ? `${(presence.data ?? []).filter(m => m.online).length} online | ${(presence.data ?? []).filter(m => !m.online).length} offline` : "Presence unavailable"}
      </Typography>
      <TextField fullWidth value={filter} onChange={e => setFilter(e.target.value)} inputProps={{ "aria-label": "Filter organisation users" }} sx={{ mb: 1.5, "& input": { fontSize: 16 } }} />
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

