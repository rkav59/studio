"use client";
import { listDeletionRequests } from "@/lib/documents/library";
import { canDeleteLibraryItems } from "@/lib/documents/categories";
import { noticeHref } from "@/lib/resource-links";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Alert, Badge, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, Snackbar, Stack, Typography } from "@mui/material";
import { CloseRounded, NotificationsActiveRounded, NotificationsNoneRounded } from "@mui/icons-material";
import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useWorkspaceAgenda } from "@/hooks/use-workspace-agenda";
import { eventReminders } from "@/lib/event-reminders";
import { isQuietTime } from "@/lib/workspace-preferences";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { noticeCategories, noticePriorities, recentNotices, sheNoticePath } from "@/lib/supabase/she-notices";
import { mergeSeenNoticeIds, noticeSeenStorageKey, parseSeenNoticeIds, unreadNoticeCount } from "@/lib/notification-read-state";

function storedSeenNoticeIds(key: string) {
  try { return parseSeenNoticeIds(window.localStorage.getItem(key)); } catch { return []; }
}

export function NotificationCentre() {
  const { userProfile: profile } = useAuth();
  const { preferences, error } = useWorkspacePreferences();
  const [open, setOpen] = useState(false), [now, setNow] = useState(() => new Date());
  const [popup, setPopup] = useState<{ id: string; title: string; href: string; urgent: boolean } | null>(null);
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
    }
    if (!identity || !preferences.notifications.popups || quiet || open || popup || !notices.data || seenState.key !== seenStorageKey) return;
    const fresh = notices.data.find(notice => {
      const id = "notice:" + notice.id;
      if (shown.current.ids.has(id)) return false;
      shown.current.ids.add(id);
      return !seenState.ids.includes(notice.id) && Date.now() - new Date(notice.published_at).getTime() < 5 * 60_000;
    });
    if (fresh) {
      setPopup({ id: "notice:" + fresh.id, title: fresh.title, href: noticeHref(fresh.id), urgent: fresh.priority === "urgent" });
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
  const eventCount = error || quiet ? 0 : events.length;
  const notificationCount = unreadNotices + pendingLibraryRequests + pendingInductions;
  const hasUnread = notificationCount > 0;

  return <>
    <Snackbar open={!!popup} autoHideDuration={8000} onClose={(_, reason) => { if (reason !== "clickaway") setPopup(null); }} anchorOrigin={{ vertical: "top", horizontal: "right" }} sx={{ maxWidth: "calc(100vw - 32px)", mt: 7, zIndex: theme => theme.zIndex.snackbar }}>
      <Alert severity={popup?.urgent ? "warning" : "info"} onClose={() => setPopup(null)} sx={{ width: "100%", boxShadow: 3 }} action={<Button component={Link} href={popup?.href ?? sheNoticePath} onClick={() => { setPopup(null); setOpen(false); }} size="small" color="inherit">View</Button>}>
        <Typography fontWeight={700} variant="body2">New SHEiQpro notification</Typography>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{popup?.title}</Typography>
      </Alert>
    </Snackbar>
    <IconButton
      aria-label={hasUnread ? "Open notifications, " + notificationCount + " unread" : "Open notifications"}
      aria-haspopup="dialog"
      onClick={() => { setNow(new Date()); setOpen(true); }}
      sx={hasUnread ? {
        color: "#2563EB",
        bgcolor: "#DBEAFE",
        boxShadow: "0 0 0 3px rgba(37, 99, 235, 0.12)",
        "&:hover": { bgcolor: "#BFDBFE" },
      } : undefined}
    >
      <Badge badgeContent={notificationCount} color="error" max={99}>
        {hasUnread ? <NotificationsActiveRounded /> : <NotificationsNoneRounded />}
      </Badge>
    </IconButton>
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      fullWidth
      maxWidth="md"
      aria-labelledby="notification-centre-title"
      PaperProps={{ sx: { height: "calc(100dvh - 2rem)", maxHeight: "52rem", display: "flex", flexDirection: "column", overflow: "hidden", bgcolor: "#FFFFFF", color: "#0F172A", border: "1px solid #E2E8F0", boxShadow: "0 20px 40px rgb(15 23 42 / 0.16)" } }}
    >
      <DialogTitle id="notification-centre-title" sx={{ flexShrink: 0, borderBottom: "1px solid #E2E8F0", bgcolor: "#FFFFFF", color: "#0F172A", px: { xs: 2, sm: 3 }, py: 2, pr: 7 }}>
        <Typography component="div" variant="h6" fontWeight={700}>Notifications</Typography>
        <Typography component="div" variant="body2" sx={{ color: "#475569" }}>Read recent SHE notices and event reminders here.</Typography>
      </DialogTitle>
      <IconButton aria-label="Close notifications" onClick={() => setOpen(false)} sx={{ position: "absolute", right: 8, top: 8, zIndex: 1 }}>
        <CloseRounded />
      </IconButton>
      <DialogContent dividers sx={{ minHeight: 0, flex: 1, overflowY: "auto", bgcolor: "#F8FAFC", color: "#0F172A", p: { xs: 1.5, sm: 3 } }}>
        <Stack spacing={2}>
          {pendingLibraryRequests>0&&<Box component="section" className="app-card" sx={{p:2,bgcolor:"background.paper",borderRadius:2}}><Typography component="h3" fontWeight={500}>Library deletion requests � {pendingLibraryRequests} pending</Typography><Typography variant="body2">A user has requested removal of a Library document.</Typography><Button component={Link} href="/library?view=requests" onClick={()=>setOpen(false)}>Review deletion requests</Button></Box>}
          <Box component="section" aria-labelledby="she-notices-heading">
            {pendingInductions>0&&<Box component="section" className="app-card" sx={{p:2,mb:2,bgcolor:"background.paper",borderRadius:2}}><Typography component="h3" fontWeight={500}>SHE Induction � {pendingInductions} awaiting confirmation</Typography><Typography variant="body2">Review bookings for your scheduled induction sessions.</Typography><Button component={Link} href="/training-competence/she-induction" onClick={()=>setOpen(false)}>Review induction bookings</Button></Box>}
            <Typography id="she-notices-heading" component="h3" fontWeight={700} sx={{ mb: 1.25 }}>SHE notices � {unreadNotices} unread on this device</Typography><Button onClick={() => markNoticesSeen()} disabled={!unreadNotices}>Mark all as read</Button>
            <Stack spacing={1.5}>
              {notices.isLoading ? <Typography role="status" variant="body2">Loading SHE notices.</Typography>
                : notices.isError ? <Alert severity="warning">Recent SHE notices could not be loaded.</Alert>
                : notices.data?.length ? notices.data.map(notice => (
                  <Box key={notice.id} component="article" aria-label={notice.title} sx={{
                    p: { xs: 1.5, sm: 2 }, bgcolor: "#FFFFFF", border: "1px solid #E2E8F0",
                    borderTop: "4px solid " + (notice.priority === "urgent" ? "#DC2626" : notice.priority === "important" ? "#D97706" : "#0284C7"),
                    borderRadius: 2, overflowWrap: "anywhere", color: "#0F172A", boxShadow: "0 1px 2px 0 rgb(15 23 42 / 0.05)",
                  }}>
                    <Stack spacing={1.25}>
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} justifyContent="space-between">
                        <Typography component="h4" variant="h6" fontWeight={700} sx={{ lineHeight: 1.3 }}>{notice.title}</Typography>
                        <Chip size="small" label={noticePriorities[notice.priority]} sx={notice.priority === "urgent" ? { color: "#DC2626", bgcolor: "#FEE2E2", border: "1px solid #FECACA", fontWeight: 600 } : notice.priority === "important" ? { color: "#D97706", bgcolor: "#FEF3C7", border: "1px solid #FDE68A", fontWeight: 600 } : { color: "#0284C7", bgcolor: "#E0F2FE", border: "1px solid #BAE6FD", fontWeight: 600 }} />
                      </Stack>
                      <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center">
                        <Typography variant="body2" sx={{ color: "#475569" }}>{noticeCategories[notice.category]}</Typography>
                        <Typography aria-hidden="true" variant="body2" sx={{ color: "#475569" }}>�</Typography>
                        <Typography variant="body2" sx={{ color: "#475569" }}>{new Date(notice.published_at).toLocaleString()}</Typography>
                      </Stack>
                      <Button aria-expanded={seenState.ids.includes(notice.id)} onClick={() => markNoticesSeen([notice.id])}>{seenState.ids.includes(notice.id) ? "Read notice" : "Open notice"}</Button>
                      {seenState.ids.includes(notice.id) && <><Divider />
                      <Typography component="p" sx={{ color: "#0F172A", whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.65 }}>
                        {notice.message}
                      </Typography></>}
                    </Stack>
                  </Box>
                )) : <Typography color="text.secondary" variant="body2">No published SHE notices.</Typography>}
            </Stack>
          </Box>

          <Box component="section" aria-labelledby="event-reminders-heading">
            <Typography id="event-reminders-heading" component="h3" fontWeight={700} sx={{ mb: 1.25 }}>Upcoming reminders � {eventCount}</Typography>
            <Stack spacing={1.5}>
              {error ? <Alert severity="warning">Your preferences could not be loaded. Check Settings before changing your reminders.</Alert>
                : !preferences.notifications.enabled ? <Alert severity="info">In-app event reminders are turned off.</Alert>
                : <>
                  {quiet && <Alert severity="info">Quiet hours are active. The reminder badge is muted; you can still view your upcoming events here.</Alert>}
                  {agenda.isLoading ? <Typography role="status">Loading reminders.</Typography>
                    : agenda.isError ? <Alert severity="warning">Your upcoming events could not be loaded.</Alert>
                    : events.length ? events.map(event => (
                      <Box key={event.id} component="article" sx={{ p: { xs: 1.5, sm: 2 }, bgcolor: "#FFFFFF", border: "1px solid #BAE6FD", borderTop: "4px solid #0284C7", borderRadius: 2, overflowWrap: "anywhere", color: "#0F172A", boxShadow: "0 1px 2px 0 rgb(15 23 42 / 0.05)" }}>
                        <Stack spacing={1}>
                          <Typography component="h4" variant="h6" fontWeight={700}>{event.title}</Typography>
                          <Typography color="text.secondary" variant="body2">{event.kind} � {new Date(event.date).toLocaleDateString()}</Typography>
                          <Button component={Link} href={event.href} onClick={() => setOpen(false)} sx={{ alignSelf: "flex-start", color: "#2563EB", fontWeight: 600, "&:hover": { color: "#1D4ED8", bgcolor: "#EFF6FF" } }}>Open event</Button>
                        </Stack>
                      </Box>
                    )) : <Typography color="text.secondary">No reminders in your selected time window.</Typography>}
                </>}
            </Stack>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexShrink: 0, justifyContent: "space-between", gap: 1, borderTop: "1px solid #E2E8F0", bgcolor: "#FFFFFF", p: { xs: 1.5, sm: 2 } }}>
        <Button component={Link} href={sheNoticePath} onClick={() => setOpen(false)} variant="outlined" sx={{ color: "#2563EB", borderColor: "#2563EB", "&:hover": { color: "#1D4ED8", borderColor: "#1D4ED8", bgcolor: "#EFF6FF" } }}>All SHE notifications</Button>
        <Button component={Link} href="/settings#notifications" onClick={() => setOpen(false)} variant="text" sx={{ color: "#2563EB", "&:hover": { color: "#1D4ED8", bgcolor: "#EFF6FF" } }}>Notification settings</Button>
      </DialogActions>
    </Dialog>
  </>;
}

