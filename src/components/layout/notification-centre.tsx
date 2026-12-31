"use client";
import { listDeletionRequests } from "@/lib/documents/library";
import { canDeleteLibraryItems } from "@/lib/documents/categories";
import { noticeHref } from "@/lib/resource-links";
import { useCallback, useEffect, useMemo, useRef, useState, useId } from "react";
import Link from "next/link";
import { Alert, Badge, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Snackbar, Stack, Typography } from "@mui/material";
import { CloseRounded, NotificationsActiveRounded, NotificationsNoneRounded } from "@mui/icons-material";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useWorkspaceAgenda } from "@/hooks/use-workspace-agenda";
import { eventReminders } from "@/lib/event-reminders";
import { isQuietTime } from "@/lib/workspace-preferences";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { noticeCategories, recentNotices, sheNoticePath } from "@/lib/supabase/she-notices";
import { StatusBadge } from "@/components/ui/status-badge";
import { WorkspaceState } from "@/components/ui/workspace-state";
import { mergeSeenNoticeIds, noticeSeenStorageKey, parseSeenNoticeIds, unreadNoticeCount } from "@/lib/notification-read-state";

const priorityGroups = [
  { priority: "urgent", label: "Urgent", tone: "critical" },
  { priority: "important", label: "Important", tone: "warning" },
  { priority: "routine", label: "Routine", tone: "info" },
] as const;

function storedSeenNoticeIds(key: string) {
  try { return parseSeenNoticeIds(window.localStorage.getItem(key)); } catch { return []; }
}

export function NotificationCentre() {
  const { userProfile: profile } = useAuth();
  const { preferences, error } = useWorkspacePreferences();
  const [open, setOpen] = useState(false), [now, setNow] = useState(() => new Date());
  const [popup, setPopup] = useState<{ id: string; title: string; href: string; urgent: boolean; noticeId?: string } | null>(null);
  const [expandedNotice, setExpandedNotice] = useState<string | null>(null);
  const messageId = useId();
  const shown = useRef<{ identity: string | null; ids: Set<string> }>({ identity: null, ids: new Set() });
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
  const libraryRequests = useQuery({
    queryKey:["library-deletion-requests",profile?.organizationId,profile?.id,profile?.role,"notification-count"],
    queryFn:()=>listDeletionRequests(0,"pending"),
    enabled:!!profile&&canDeleteLibraryItems(profile.role),
    staleTime:5000,refetchInterval:5000,
  });
  const pendingLibraryRequests=libraryRequests.data?.count??0;
  const inductionRequests=useQuery({queryKey:["she-induction-attention",profile?.organizationId,profile?.id],enabled:!!profile&&profile.role==="she_officer",queryFn:async()=>{
    const {count,error}=await db.client.from("she_induction_bookings").select("id",{count:"exact",head:true}).eq("organization_id",profile!.organizationId).eq("officer_id",profile!.id).in("status",["Requested","Acknowledged"]);
    if(error)throw new Error("Induction requests could not be loaded.");return count??0;
  },staleTime:30000,refetchInterval:30000});
  const pendingInductions=inductionRequests.data??0;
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

  const markNoticesSeen = useCallback((selectedIds?: string[]) => {
    if (!seenStorageKey || !notices.data?.length) return;
    setSeenState(current => {
      const currentIds = current.key === seenStorageKey ? current.ids : storedSeenNoticeIds(seenStorageKey);
      const ids = mergeSeenNoticeIds(currentIds, selectedIds ? notices.data.filter(n => selectedIds.includes(n.id)) : notices.data);
      try { window.localStorage.setItem(seenStorageKey, JSON.stringify(ids)); } catch { /* Keep session state if storage is unavailable. */ }
      return { key: seenStorageKey, ids };
    });
  }, [notices.data, seenStorageKey]);


  useEffect(() => {
    const identity = profile ? profile.organizationId + ":" + profile.id : null;
    if (shown.current.identity !== identity) {
      shown.current = { identity, ids: new Set() };
      setPopup(null);
      setExpandedNotice(null);
    }
    const loadedNotices = notices.data;
    if (!identity || !preferences.notifications.popups || quiet || open || popup || !loadedNotices || seenState.key !== seenStorageKey) return;
    const fresh = priorityGroups.flatMap(({ priority }) => loadedNotices.filter(notice => notice.priority === priority)).find(notice => {
      const id = "notice:" + notice.id;
      if (shown.current.ids.has(id)) return false;
      shown.current.ids.add(id);
      return !seenState.ids.includes(notice.id) && Date.now() - new Date(notice.published_at).getTime() < 5 * 60_000;
    });
    if (fresh) {
      setPopup({ id: "notice:" + fresh.id, title: fresh.title, href: noticeHref(fresh.id), noticeId: fresh.id, urgent: fresh.priority === "urgent" });
      return;
    }
    if (!agenda.isSuccess || error) return;
    const upcoming = events.find(event => {
      const id = "event:" + event.id;
      if (shown.current.ids.has(id)) return false;
      shown.current.ids.add(id);
      const date = new Date(event.date).getTime();
      return date >= Date.now() && date <= Date.now() + 24 * 60 * 60_000;
    });
    if (upcoming) setPopup({ id: "event:" + upcoming.id, title: upcoming.title, href: upcoming.href, urgent: false });
  }, [profile, preferences.notifications.popups, quiet, open, notices.data, seenState, seenStorageKey, agenda.isSuccess, events, error, popup]);

  const unreadNotices = useMemo(
    () => seenStorageKey && seenState.key === seenStorageKey ? unreadNoticeCount(notices.data, seenState.ids) : 0,
    [notices.data, seenState, seenStorageKey],
  );
  const eventCount = error ? 0 : events.length;
  const notificationCount = unreadNotices + pendingLibraryRequests + pendingInductions;
  const hasUnread = notificationCount > 0;
  const badgeCount = hasUnread ? (notificationCount > 99 ? "99+" : notificationCount) : null;

  function openNotice(id: string) {
    markNoticesSeen([id]);
    setExpandedNotice(id);
  }
  function closeCentre() {
    setExpandedNotice(null);
    setOpen(false);
  }

  return <>
    <Snackbar open={!!popup} autoHideDuration={8000} onClose={(_, reason) => { if (reason !== "clickaway") setPopup(null); }} anchorOrigin={{ vertical: "top", horizontal: "right" }} sx={{ maxWidth: "calc(100vw - 32px)", mt: 7, zIndex: theme => theme.zIndex.snackbar }}>
      <Alert severity={popup?.urgent ? "warning" : "info"} onClose={() => setPopup(null)} sx={{ width: "100%", boxShadow: "var(--app-menu-shadow)" }}
        action={popup?.noticeId
          ? <Button size="small" color="inherit" onClick={() => {
            openNotice(popup.noticeId!);
            setPopup(null);
            setOpen(true);
          }}>Read notice</Button>
          : <Button component={Link} href={popup?.href ?? sheNoticePath} onClick={() => setPopup(null)} size="small" color="inherit">View event</Button>}
      >
        <Typography fontWeight={650} variant="body2">{popup?.urgent ? "Urgent SHE notice" : popup?.noticeId ? "New SHE notice" : "Upcoming event"}</Typography>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{popup?.title}</Typography>
      </Alert>
    </Snackbar>
    <IconButton
      aria-label={hasUnread ? "Open notifications, " + badgeCount + " unread" : "Open notifications"}
      aria-haspopup="dialog"
      onClick={() => { setNow(new Date()); setOpen(true); }}
      sx={{ minWidth: 44, minHeight: 44, color: hasUnread ? "primary.main" : "text.secondary" }}
    >
      <Badge aria-hidden="true" badgeContent={badgeCount} color="primary">
        {hasUnread ? <NotificationsActiveRounded /> : <NotificationsNoneRounded />}
      </Badge>
    </IconButton>
    <Dialog
      open={open}
      onClose={closeCentre}
      fullWidth
      maxWidth="sm"
      aria-labelledby="notification-centre-title"
      PaperProps={{
        sx: {
          m: { xs: 1, sm: 3 },
          width: { xs: "calc(100% - 16px)", sm: "100%" },
          maxHeight: { xs: "calc(100dvh - 16px)", sm: "min(85dvh, 48rem)" },
          bgcolor: "background.paper",
          color: "text.primary",
        },
      }}
    >
      <DialogTitle id="notification-centre-title" sx={{ py: 1.5, pl: { xs: 2, sm: 3 }, pr: 8 }}>Notifications</DialogTitle>
      <IconButton aria-label="Close notifications" onClick={closeCentre} sx={{ position: "absolute", right: 8, top: 4, minWidth: 44, minHeight: 44 }}>
        <CloseRounded />
      </IconButton>
      <DialogContent dividers sx={{ minHeight: 0, p: { xs: 1.5, sm: 3 } }}>
        <Stack spacing={3}>
          {(pendingLibraryRequests > 0 || pendingInductions > 0) && <Box component="section" aria-labelledby="notifications-attention">
            <Typography id="notifications-attention" component="h3" variant="subtitle1" fontWeight={650}>Requires attention</Typography>
            <Stack spacing={0.5} sx={{ mt: 0.5 }}>
              {pendingLibraryRequests > 0 && <Link className="ui-text-link self-start" href="/library?view=requests" onClick={closeCentre}>Review Library deletion requests ({pendingLibraryRequests})</Link>}
              {pendingInductions > 0 && <Link className="ui-text-link self-start" href="/training-competence/she-induction" onClick={closeCentre}>Review induction bookings ({pendingInductions})</Link>}
            </Stack>
          </Box>}
          <Box component="section" aria-labelledby="she-notices-heading">
            <Stack direction="row" flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={0.5}>
              <Typography id="she-notices-heading" component="h3" variant="subtitle1" fontWeight={600} className="tabular-nums">SHE notices ({unreadNotices} unread)</Typography>
              <Button onClick={() => markNoticesSeen()} disabled={!unreadNotices} sx={{ minHeight: 44 }}>Mark all as read</Button>
            </Stack>
            {notices.isLoading ? <Typography role="status" variant="body2">Loading SHE notices.</Typography>
              : notices.isError ? <WorkspaceState tone="error" title="Recent notices unavailable" action={<Button onClick={() => void notices.refetch()}>Retry</Button>} />
              : notices.data?.length ? priorityGroups.map(({ priority, label, tone }) => {
                const group = notices.data.filter(notice => notice.priority === priority);
                if (!group.length) return null;
                return <Box key={priority} sx={{ mt: 1 }}>
                  <Typography component="h4" variant="body2" fontWeight={650} color="text.secondary">{label}</Typography>
                  {group.map(notice => {
                    const seen = seenState.key === seenStorageKey && seenState.ids.includes(notice.id);
                    const expanded = expandedNotice === notice.id;
                    const id = `${messageId}-${notice.id}`;
                    return <Box key={notice.id} component="article" aria-label={notice.title} sx={{ mt: 0.5, borderBottom: 1, borderColor: "divider", overflowWrap: "anywhere" }}>
                      <button
                        type="button"
                        className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-muted aria-expanded:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                        aria-expanded={expanded}
                        aria-controls={id}
                        onClick={() => expanded ? setExpandedNotice(null) : openNotice(notice.id)}
                      >
                        <span className="min-w-0 text-sm font-semibold">{notice.title}</span>
                        {!seen && <StatusBadge tone={tone}>Unread</StatusBadge>}
                      </button>
                      <Typography component="p" variant="caption" color="text.secondary" sx={{ pb: 0.75 }}>
                        {noticeCategories[notice.category]} · <time className="tabular-nums" dateTime={notice.published_at}>{new Date(notice.published_at).toLocaleString()}</time>
                      </Typography>
                      <Typography id={id} hidden={!expanded} component="p" variant="body2" sx={{ my: 1, px: 1.5, py: 1, borderInlineStart: "2px solid", borderColor: "divider", whiteSpace: "pre-wrap", lineHeight: 1.65 }}>{notice.message}</Typography>
                    </Box>;
                  })}
                </Box>;
              }) : <WorkspaceState title="No published SHE notices" description="Workspace notices will appear here when published." />}
          </Box>

          <Box component="section" aria-labelledby="event-reminders-heading">
            <Typography id="event-reminders-heading" component="h3" variant="subtitle1" fontWeight={600} className="tabular-nums" sx={{ mb: 1 }}>Upcoming reminders ({eventCount})</Typography>
            {error ? <WorkspaceState tone="error" title="Reminder preferences unavailable" action={<Link className="ui-text-link" href="/settings/notifications" onClick={closeCentre}>Open notification settings</Link>} />
              : !preferences.notifications.enabled ? <WorkspaceState title="In-app reminders are off" action={<Link className="ui-text-link" href="/settings/notifications" onClick={closeCentre}>Change reminder settings</Link>} />
              : <>
                {quiet && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Quiet hours are active. Reminder popups are paused.</Typography>}
                {agenda.isLoading ? <Typography role="status" variant="body2">Loading reminders.</Typography>
                  : agenda.isError ? <WorkspaceState tone="error" title="Upcoming reminders unavailable" action={<Button onClick={() => void agenda.refetch()}>Retry</Button>} />
                  : events.length ? events.map(event => (
                    <Box key={event.id} component="article" sx={{ py: 0.5, borderBottom: 1, borderColor: "divider", overflowWrap: "anywhere" }}>
                      <Link className="ui-text-link ui-record-link" href={event.href} onClick={closeCentre}>{event.title}</Link>
                      <Typography color="text.secondary" variant="body2" sx={{ pb: 0.5 }}>{event.kind} · {new Date(event.date).toLocaleDateString()}</Typography>
                    </Box>
                  )) : <WorkspaceState title="No upcoming reminders" description="No events fall within your selected reminder window." />}
              </>}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", justifyContent: "space-between", gap: 0.5, px: { xs: 1.5, sm: 3 }, py: 0.5 }}>
        <Button component={Link} href={sheNoticePath} onClick={closeCentre} sx={{ minHeight: 44 }}>All SHE notices</Button>
        <Button component={Link} href="/settings/notifications" onClick={closeCentre} sx={{ minHeight: 44 }}>Notification settings</Button>
      </DialogActions>
    </Dialog>
  </>;
}
