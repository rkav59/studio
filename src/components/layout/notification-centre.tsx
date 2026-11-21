"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Alert, Badge, Button, Dialog, DialogContent, DialogTitle, IconButton, Stack, Typography } from "@mui/material";
import { CloseRounded, NotificationsActiveRounded, NotificationsNoneRounded } from "@mui/icons-material";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useWorkspaceAgenda } from "@/hooks/use-workspace-agenda";
import { eventReminders } from "@/lib/event-reminders";
import { isQuietTime } from "@/lib/workspace-preferences";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { noticeCategories, noticePriorities, recentNotices, sheNoticePath } from "@/lib/supabase/she-notices";
import { mergeSeenNoticeIds, noticeSeenStorageKey, parseSeenNoticeIds, unreadNoticeCount } from "@/lib/notification-read-state";

function storedSeenNoticeIds(key: string) {
  try { return parseSeenNoticeIds(window.localStorage.getItem(key)); } catch { return []; }
}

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
    enabled: !!profile,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const seenStorageKey = profile ? noticeSeenStorageKey(profile.organizationId, profile.id) : null;
  const [seenState, setSeenState] = useState<{ key: string | null; ids: string[] }>({ key: null, ids: [] });

  useEffect(() => {
    if (!seenStorageKey) {
      setSeenState({ key: null, ids: [] });
      return;
    }
    setSeenState({ key: seenStorageKey, ids: storedSeenNoticeIds(seenStorageKey) });
  }, [seenStorageKey]);

  useEffect(() => {
    if (!seenStorageKey) return;
    const syncSeenNotices = (event: StorageEvent) => {
      if (event.key === seenStorageKey) setSeenState({ key: seenStorageKey, ids: parseSeenNoticeIds(event.newValue) });
    };
    window.addEventListener("storage", syncSeenNotices);
    return () => window.removeEventListener("storage", syncSeenNotices);
  }, [seenStorageKey]);

  const markLoadedNoticesSeen = useCallback(() => {
    if (!seenStorageKey || !notices.data?.length) return;
    setSeenState(current => {
      const currentIds = current.key === seenStorageKey
        ? current.ids
        : storedSeenNoticeIds(seenStorageKey);
      const ids = mergeSeenNoticeIds(currentIds, notices.data);
      try { window.localStorage.setItem(seenStorageKey, JSON.stringify(ids)); } catch { /* Keep session state if storage is unavailable. */ }
      return { key: seenStorageKey, ids };
    });
  }, [notices.data, seenStorageKey]);

  useEffect(() => {
    if (open) markLoadedNoticesSeen();
  }, [markLoadedNoticesSeen, open]);

  const unreadNotices = useMemo(
    () => seenStorageKey && seenState.key === seenStorageKey ? unreadNoticeCount(notices.data, seenState.ids) : 0,
    [notices.data, seenState, seenStorageKey],
  );
  const eventCount = error || quiet ? 0 : events.length;
  const notificationCount = unreadNotices + eventCount;
  const hasUnread = notificationCount > 0;

  return <>
    <IconButton
      aria-label={hasUnread ? `Open notifications, ${notificationCount} unread` : "Open notifications"}
      aria-haspopup="dialog"
      onClick={() => { setNow(new Date()); setOpen(true); }}
      sx={hasUnread ? {
        color: "primary.main",
        bgcolor: "rgba(0, 117, 255, 0.12)",
        boxShadow: "0 0 0 3px rgba(0, 117, 255, 0.08)",
        "&:hover": { bgcolor: "rgba(0, 117, 255, 0.18)" },
      } : undefined}
    >
      <Badge badgeContent={notificationCount} color="error" max={99}>
        {hasUnread ? <NotificationsActiveRounded /> : <NotificationsNoneRounded />}
      </Badge>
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
