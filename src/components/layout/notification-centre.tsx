"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Badge, Button, Dialog, DialogContent, DialogTitle, IconButton, Stack, Typography } from "@mui/material";
import { CloseRounded, NotificationsNoneRounded } from "@mui/icons-material";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useWorkspaceAgenda } from "@/hooks/use-workspace-agenda";
import { eventReminders } from "@/lib/event-reminders";
import { isQuietTime } from "@/lib/workspace-preferences";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { noticeCategories, noticePriorities, recentNotices, sheNoticePath } from "@/lib/supabase/she-notices";

export function NotificationCentre() {
  const { userProfile: profile } = useAuth();
  const { preferences, error } = useWorkspacePreferences();
  const [open, setOpen] = useState(false), [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 60_000); return () => window.clearInterval(timer); }, []);
  const quiet = isQuietTime(preferences.notifications, now);
  const agenda = useWorkspaceAgenda(preferences.notifications.enabled && (!quiet || open));
  const events = eventReminders(agenda.data, preferences.notifications, now);
  const notices = useQuery({
    queryKey: ["she-notices", profile?.organizationId, profile?.id, profile?.role, "recent"],
    queryFn: () => recentNotices(profile!.organizationId),
    enabled: open && !!profile,
  });
  return <>
    <IconButton aria-label="Open notifications" aria-haspopup="dialog" onClick={() => { setNow(new Date()); setOpen(true); }}>
      <Badge badgeContent={error || quiet ? 0 : events.length} color="primary" max={99}><NotificationsNoneRounded /></Badge>
    </IconButton>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm" aria-labelledby="notification-centre-title">
      <DialogTitle id="notification-centre-title" sx={{ pr: 8 }}>Notifications</DialogTitle>
      <IconButton aria-label="Close notifications" onClick={() => setOpen(false)} sx={{ position: "absolute", right: 8, top: 8 }}><CloseRounded /></IconButton>
      <DialogContent><Stack spacing={2}>
        <Stack spacing={1}>
          <Typography component="h3" fontWeight={700}>SHE notices</Typography>
          {notices.isLoading ? <Typography role="status" variant="body2">Loading SHE notices…</Typography>
            : notices.isError ? <Alert severity="warning">Recent SHE notices could not be loaded.</Alert>
            : notices.data?.length ? notices.data.map(notice => (
              <Stack key={notice.id} spacing={0.5} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 2, overflowWrap: "anywhere" }}>
                <Typography fontWeight={600}>{notice.title}</Typography>
                <Typography color="text.secondary" variant="body2">
                  {noticeCategories[notice.category]}{notice.priority !== "routine" && ` · ${noticePriorities[notice.priority]}`}
                </Typography>
              </Stack>
            )) : <Typography color="text.secondary" variant="body2">No published SHE notices.</Typography>}
          <Button component={Link} href={sheNoticePath} onClick={() => setOpen(false)} variant="outlined">Open SHE notifications</Button>
        </Stack>
        <Typography component="h3" fontWeight={700}>Event reminders</Typography>
        {error ? <Alert severity="warning">Your preferences could not be loaded. Check Settings before changing your reminders.</Alert> : !preferences.notifications.enabled ? <Alert severity="info">In-app event reminders are turned off.</Alert> : <>
          {quiet && <Alert severity="info">Quiet hours are active. The reminder badge is muted; you can still view your upcoming events here.</Alert>}
          {agenda.isLoading ? <Typography role="status">Loading reminders...</Typography> : agenda.isError ? <Alert severity="warning">Your upcoming events could not be loaded.</Alert> : events.length ? events.map(event => <Stack key={event.id} spacing={0.5} sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2, overflowWrap: "anywhere" }}>
            <Typography fontWeight={700}>{event.title}</Typography><Typography color="text.secondary" variant="body2">{event.kind} | {new Date(event.date).toLocaleDateString()}</Typography>
            <Button component={Link} href="/she-meetings" onClick={() => setOpen(false)} sx={{ alignSelf: "flex-start" }}>View programmes and events</Button>
          </Stack>) : <Typography color="text.secondary">No reminders in your selected time window.</Typography>}
        </>}
        <Button component={Link} href="/settings#notifications" onClick={() => setOpen(false)} variant="outlined">Notification settings</Button>
      </Stack></DialogContent>
    </Dialog>
  </>;
}
