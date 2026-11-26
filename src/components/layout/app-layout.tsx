"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AppBar, Avatar, Box, Breadcrumbs, Button, Collapse, Divider, Drawer, IconButton,
  List, ListItemButton, ListItemIcon, ListItemText, Toolbar, Tooltip,
  Typography,
} from "@mui/material";
import {
  AutoAwesomeOutlined, ConstructionOutlined,
  CalendarMonthOutlined, ChecklistRtlOutlined, DashboardRounded, FactCheckOutlined, CreditCardOutlined,
  FavoriteBorderRounded, GroupsOutlined, HealthAndSafetyOutlined, LibraryBooksOutlined,
  LogoutRounded, MenuRounded, NotificationsNoneRounded,
  ShieldOutlined, WorkspacePremiumOutlined, CloseRounded, SettingsOutlined, ChevronRightRounded, ExpandLessRounded, ExpandMoreRounded,
  BuildOutlined, DescriptionOutlined,
} from "@mui/icons-material";
import type { SvgIconComponent } from "@mui/icons-material";
import NatureOutlined from "@mui/icons-material/NatureOutlined";
import type { UserProfile } from "@/lib/types";
import { SheiqproLogo } from "@/components/icons/sheiqpro-logo";
import { GenerateReportButton } from "@/components/layout/generate-report-button";
import { useAuth } from "@/contexts/auth-context";
import { useToast } from "@/hooks/use-toast";

import { OrganisationPanel } from "@/components/layout/organisation-panel";
import { RecommendationGenerator } from "@/components/ai-recommendations/recommendation-generator";
import { useWorkspacePresence } from "@/hooks/use-workspace-presence";

import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useOrganisationBranding } from "@/hooks/use-organisation-branding";
import { NotificationCentre } from "@/components/layout/notification-centre";
import { GuideMode } from "@/components/layout/guide-mode";
import { OfflineIncidentStatus } from "@/components/layout/offline-incident-status";
import { GlobalSearch } from "@/components/layout/global-search";
import { isIndividualPlan, useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

const width = 264;
type NavItem = { href: string; label: string; icon: SvgIconComponent; adminOnly?: boolean };
const groups: { label: string; items: NavItem[] }[] = [
  { label: "OVERVIEW", items: [
    { href: "/dashboard", label: "Dashboard", icon: DashboardRounded },
    { href: "/she-notifications", label: "SHE Notifications", icon: NotificationsNoneRounded },
  ] },
  { label: "PLAN & ASSURE", items: [
    { href: "/risk-management", label: "Risk Management", icon: ShieldOutlined },
    { href: "/sheq-audit", label: "SHEQ Audits", icon: FactCheckOutlined },
    { href: "/she-meetings", label: "SHE Meetings & Programs", icon: CalendarMonthOutlined },
    { href: "/checklist-templates", label: "Checklist Templates", icon: ChecklistRtlOutlined },
  ] },
  { label: "OPERATIONS", items: [
    { href: "/contractor-safety", label: "Contractor Safety", icon: ConstructionOutlined },
    { href: "/emergency-preparedness", label: "Emergency Preparedness", icon: HealthAndSafetyOutlined },
    { href: "/ppe-management", label: "PPE Management", icon: WorkspacePremiumOutlined },
    { href: "/training-competence", label: "Training & Competence", icon: LibraryBooksOutlined },
    { href: "/maintenance", label: "Asset Maintenance", icon: BuildOutlined },
    { href: "/health-monitoring", label: "Health Monitoring", icon: FavoriteBorderRounded },
    { href: "/environmental-monitoring", label: "Environmental Monitoring", icon: NatureOutlined },
  ] },
  { label: "TOOLS & INSIGHTS", items: [
    { href: "/ai-recommendations", label: "AI Safety Hub", icon: AutoAwesomeOutlined },
    { href: "/document-ai", label: "Document AI", icon: DescriptionOutlined },
  ] },
  { label: "ADMINISTRATION", items: [
    { href: "/user-management", label: "User Management", icon: GroupsOutlined, adminOnly: true },
    { href: "/settings", label: "Settings", icon: SettingsOutlined },
  ] },
];

function SideNav({ currentPath, userProfile, userName, showGuideShortcut, guideEnabled, guideDisabled, toggleGuide, close, signOut }: {
  currentPath: string; userProfile: UserProfile | null; userName: string; showGuideShortcut: boolean; guideEnabled: boolean;
  guideDisabled: boolean; toggleGuide: () => void; close: () => void; signOut: () => void;
}) {
  const { preferences } = useWorkspacePreferences();
  const branding = useOrganisationBranding();
  const billing = useBillingStatus();
  const showOrganisation = !BILLING_ENABLED || (!billing.isPending && !billing.isError && !isIndividualPlan(billing.data?.plan));
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map(group => [group.label,
      group.items.some(item => currentPath === item.href || currentPath.startsWith(item.href + "/"))]))
  );
  useEffect(() => {
    const activeGroup = groups.find(group =>
      group.items.some(item => currentPath === item.href || currentPath.startsWith(item.href + "/")));
    if (activeGroup) setOpenGroups(previous => ({ ...previous, [activeGroup.label]: true }));
  }, [currentPath]);
  const favourites = preferences.favourites.map(href => groups.flatMap(g => g.items).find(i => i.href === href)).filter((i): i is NavItem => !!i);
  const navGroups = [{ label: "QUICK ACCESS", items: favourites }, ...groups];
  return <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden", bgcolor: "background.paper", px: 1.5, pt: 2, pb: 1.5 }}>
    <Box component={Link} href="/dashboard" onClick={close} sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 1, mb: 2, flexShrink: 0, textDecoration: "none", color: "text.primary", "@media (max-height: 720px)": { mb: 1 } }}>
      <SheiqproLogo className="h-9 w-9 text-primary" />
      <Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 800, fontSize: 20, lineHeight: 1.1, letterSpacing: "-0.035em" }}>SHEiQpro</Typography><Typography variant="caption" sx={{ color: "text.secondary", display: "block", overflowWrap: "anywhere" }}>{showOrganisation ? (branding.data?.name || "Safety intelligence") : "Personal workspace"}</Typography></Box>
    </Box>
    <Box component="div" role="group" aria-label="Application pages" tabIndex={0} sx={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", scrollbarWidth: "none", msOverflowStyle: "none", "&::-webkit-scrollbar": { display: "none" }, "&:focus-visible": { outline: "2px solid #2563EB", outlineOffset: -2, borderRadius: 2 } }}>
      {navGroups.map(group => {
        const items = group.items.filter(i => !i.adminOnly || (showOrganisation && userProfile?.role === "admin"));
        if (!items.length && group.label !== "QUICK ACCESS") return null;
        const isFavourite = group.label === "QUICK ACCESS";
        const expanded = isFavourite || !!openGroups[group.label];
        const listId = `sidebar-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        return <Box key={group.label} sx={{ mb: 1.5, "@media (max-height: 720px)": { mb: 0.5 } }}>
          {isFavourite
            ? <Typography sx={{ px: 1.5, mb: 0.5, color: "text.secondary", fontSize: 10, fontWeight: 800, letterSpacing: 1.1 }}>{group.label}</Typography>
            : <ListItemButton onClick={() => setOpenGroups(previous => ({ ...previous, [group.label]: !previous[group.label] }))}
                aria-expanded={expanded} aria-controls={listId} aria-label={`${group.label} navigation`}
                sx={{ borderRadius: 2, minHeight: 44, px: 1.5, color: "text.secondary" }}>
                <ListItemText primary={group.label} primaryTypographyProps={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.1 }} />
                {expanded ? <ExpandLessRounded fontSize="small" /> : <ExpandMoreRounded fontSize="small" />}
              </ListItemButton>}
          <Collapse in={expanded} unmountOnExit={!isFavourite}>
          {isFavourite && !items.length && <Typography sx={{ px: 1.5, py: 0.5, color: "text.secondary", fontSize: 12 }}>Add pages in Settings for quick access</Typography>}
          <List id={listId} disablePadding sx={{ display: "grid", gap: 0.15 }}>
            {items.map(item => {
              const active = currentPath === item.href || currentPath.startsWith(item.href + "/");
              const Icon = item.icon;
              return <ListItemButton key={item.href} component={Link} href={item.href} onClick={close} selected={active}
                sx={{ borderRadius: 2.5, px: 1.25, py: 0.35, minHeight: 44, color: theme => active ? theme.palette.primary.main : theme.palette.text.secondary, "@media (max-height: 720px)": { minHeight: 44, py: 0.1 },
                  "&.Mui-selected": { bgcolor: "action.selected", color: "primary.main" },
                  "&.Mui-selected:hover": { bgcolor: "action.selected" }, "&:hover": { bgcolor: "action.hover" } }}>
                <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}><Icon sx={{ fontSize: 19 }} /></ListItemIcon>
                <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 12.75, fontWeight: active ? 750 : 550, noWrap: false, sx: { overflowWrap: "anywhere", lineHeight: 1.35 } }} />
              </ListItemButton>;
            })}
            {group.label === "ADMINISTRATION" && <GenerateReportButton onOpen={close} />}
          </List>
          </Collapse>
        </Box>;
      })}
    </Box>
    <Box sx={{ flexShrink: 0, mt: "auto", pt: 1, bgcolor: "background.paper" }}>
      <Divider sx={{ mb: 1 }} />
      {showGuideShortcut && <Box sx={{ px: 0.5, mb: 0.75 }}>
        <Button type="button" fullWidth size="small" variant={guideEnabled ? "contained" : "outlined"}
          aria-label="Toggle Guide Mode" aria-pressed={guideEnabled}
          onClick={toggleGuide} disabled={guideDisabled} sx={{ minHeight: 44, whiteSpace: "nowrap" }}>
          Guide Mode
        </Button>
      </Box>}
      <Box component={Link} href="/user-profile" onClick={close}
        sx={{ display: "flex", alignItems: "center", gap: 1.25, px: 1.25, py: 0.75, mb: 0.5, textDecoration: "none", color: "inherit", borderRadius: 2, "&:hover": { bgcolor: "action.hover" } }}>
        <Avatar sx={{ bgcolor: "info.light", color: "secondary.main", width: 34, height: 34, fontSize: 13, fontWeight: 800 }}>
          {userName.charAt(0).toUpperCase()}
        </Avatar>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.3 }}>{userName}</Typography>
          <Typography noWrap sx={{ fontSize: 10.5, color: "text.secondary" }}>
            {showOrganisation ? (branding.data?.name || "Workspace") : "Personal workspace"}
          </Typography>
        </Box>
      </Box>
      <ListItemButton component={Link} href="/billing" onClick={close} selected={currentPath === "/billing" || currentPath.startsWith("/billing/")}
        sx={{ borderRadius: 2.5, minHeight: 44, px: 1.25, mb: 0.5, color: theme => currentPath === "/billing" || currentPath.startsWith("/billing/") ? theme.palette.primary.main : theme.palette.text.secondary,
          "&.Mui-selected": { bgcolor: "action.selected" }, "&.Mui-selected:hover": { bgcolor: "action.selected" }, "&:hover": { bgcolor: "action.hover" } }}>
        <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}><CreditCardOutlined sx={{ fontSize: 19 }} /></ListItemIcon>
        <ListItemText primary="Billing" primaryTypographyProps={{ fontSize: 12.75, fontWeight: 650 }} />
      </ListItemButton>
      <ListItemButton onClick={signOut} sx={{ borderRadius: 2.5, minHeight: 40, px: 1.25, color: "text.secondary" }}>
        <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}><LogoutRounded sx={{ fontSize: 19 }} /></ListItemIcon>
        <ListItemText primary="Sign out" primaryTypographyProps={{ fontSize: 12.75, fontWeight: 650 }} />
      </ListItemButton>
    </Box>
  </Box>;
}

function Shell({ children, userProfile }: { children: ReactNode; userProfile: UserProfile | null }) {
  const { user, signOutUser } = useAuth();
  const { toast } = useToast();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const billing = useBillingStatus();
  const showOrganisation = !BILLING_ENABLED || (!billing.isPending && !billing.isError && !isIndividualPlan(billing.data?.plan));
  const presence = useWorkspacePresence(user?.uid, showOrganisation ? userProfile?.organizationId : undefined);
  const { preferences, save, isSaving, isLoading, error: preferencesError } = useWorkspacePreferences();
  const nav = groups.flatMap(g => g.items).filter(i => !i.adminOnly || (showOrganisation && userProfile?.role === "admin"));
  const guideStampRef = useRef<string | null>(null);
  useEffect(() => {
    if (isLoading || preferencesError || !user?.lastSignInAt || preferences.guide.firstSignInAt || guideStampRef.current === user.lastSignInAt) return;
    guideStampRef.current = user.lastSignInAt;
    void save({ ...preferences, guide: { ...preferences.guide, firstSignInAt: user.lastSignInAt } }).catch(() => { guideStampRef.current = null; });
  }, [isLoading, preferencesError, user?.lastSignInAt, preferences, save]);
  const showGuideShortcut = !preferences.guide.firstSignInAt || preferences.guide.firstSignInAt === user?.lastSignInAt;
  const current = nav.find(n => pathname === n.href || pathname.startsWith(n.href + "/"));
  const title = current?.label ?? "Workspace";
  async function toggleGuide() {
    if (isLoading || preferencesError || isSaving) return;
    try { await save({ ...preferences, guide: { ...preferences.guide, enabled: !preferences.guide.enabled } }); }
    catch { toast({ title: "Guide Mode unavailable", description: "Your preference could not be saved. Try again.", variant: "destructive" }); }
  }
  async function logout() {
    try { await signOutUser(); router.replace("/sign-in"); }
    catch (error) { toast({ title: "Unable to sign out", description: (error as Error).message, variant: "destructive" }); }
  }
  const userName = userProfile?.displayName || user?.displayName || user?.email || "User";
  const contents = (close: () => void) => <SideNav currentPath={pathname} userProfile={userProfile}
    userName={userName} showGuideShortcut={showGuideShortcut} guideEnabled={preferences.guide.enabled}
    guideDisabled={isSaving || isLoading || !!preferencesError} toggleGuide={() => void toggleGuide()}
    close={close} signOut={logout} />;

  return <Box className="workspace-shell" sx={{ display: "flex", minHeight: "100svh", bgcolor: "background.default", color: "text.primary" }}>
    <Box component="nav" aria-label="Primary navigation" sx={{ width: { md: width }, flexShrink: { md: 0 } }}>
      <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }}
        sx={{ display: { xs: "block", md: "none" }, "& .MuiDrawer-paper": { boxSizing: "border-box", width, border: 0 } }}>
        <Box sx={{ display: "flex", justifyContent: "flex-end", pr: 1, pt: 1 }}>
          <IconButton aria-label="Close navigation" onClick={() => setMobileOpen(false)}><CloseRounded /></IconButton>
        </Box>{contents(() => setMobileOpen(false))}
      </Drawer>
      <Drawer variant="permanent" open sx={{ display: { xs: "none", md: "block" }, "& .MuiDrawer-paper": { boxSizing: "border-box", width, border: 0, boxShadow: "4px 0 24px rgba(33,57,93,0.025)" } }}>
        {contents(() => {})}
      </Drawer>
    </Box>
    <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
      <AppBar position="sticky" color="transparent" elevation={0} sx={{ bgcolor: "background.default", backdropFilter: "blur(12px)", zIndex: theme => theme.zIndex.appBar, borderBottom: 1, borderColor: "divider" }}>
        <Toolbar sx={{ gap: { xs: 0.5, sm: 1.5 }, flexWrap: "wrap", py: 1, minHeight: { xs: 68, sm: 76 }, px: { xs: 2, md: 3, lg: 4 }, "& .MuiIconButton-root": { minWidth: 44, minHeight: 44 } }}>
          <IconButton edge="start" aria-label="Open navigation" onClick={() => setMobileOpen(true)} sx={{ display: { md: "none" } }}><MenuRounded /></IconButton>
          <Box sx={{ flex: 1, minWidth: 80, flexBasis: { xs: "calc(100% - 52px)", sm: "auto" } }}>
            <Breadcrumbs separator="/" sx={{ "& .MuiTypography-root": { fontSize: 11, color: "text.secondary" } }}>
              <Typography>Workspace</Typography><Typography>{title}</Typography>
            </Breadcrumbs>
            <Typography fontWeight={750} fontSize={{ xs: 14, sm: 17 }} noWrap>{title}</Typography>
          </Box>
          <GlobalSearch pages={nav} />
          <NotificationCentre />
          <Tooltip title="Workspace hub"><IconButton aria-label="Open workspace hub" aria-expanded={hubOpen} aria-controls={hubOpen ? "organisation-hub" : undefined} onClick={() => setHubOpen(true)} sx={{ color: "text.secondary" }}><GroupsOutlined /></IconButton></Tooltip>
          <Tooltip title="Profile"><IconButton aria-label="Open profile" component={Link} href="/user-profile">
            <Avatar sx={{ bgcolor: "info.light", color: "secondary.main", height: 36, width: 36, fontSize: 14, fontWeight: 800 }}>
              {(user?.displayName || user?.email || "U").charAt(0).toUpperCase()}
            </Avatar>
          </IconButton></Tooltip>
        </Toolbar>
      </AppBar>
      <Box component="main" id="main-content" sx={{ flex: 1, minWidth: 0, px: { xs: 2, sm: 3, lg: 4 }, pt: { xs: 3, md: 4 }, pb: 6 }}>
        <Box className="workspace-content" sx={{ width: "100%", maxWidth: 1700, mx: "auto", minWidth: 0 }}>
          <OfflineIncidentStatus />
          <GuideMode />
          <Box key={pathname} className="workspace-view-transition" sx={{ minWidth: 0 }}>
            {children}
          </Box>
        </Box>
      </Box>
    </Box>
    <Drawer anchor="right" variant="temporary" open={hubOpen} onClose={() => setHubOpen(false)}
      PaperProps={{ id: "organisation-hub", component: "aside", "aria-label": "Workspace hub" }}
      sx={{ "& .MuiDrawer-paper": { width: assistantOpen ? 520 : preferences.hub.width, maxWidth: "calc(100vw - 16px)", boxSizing: "border-box", top: { xs: 0, sm: 16 }, bottom: { xs: 0, sm: 16 }, height: { xs: "100dvh", sm: "calc(100dvh - 32px)" }, borderRadius: { xs: 0, sm: 3 }, boxShadow: 8, border: 1, borderColor: "divider", overflowY: "auto" } }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", px: 2, pt: 1 }}><Button onClick={() => setAssistantOpen(open => !open)} size="small" startIcon={<AutoAwesomeOutlined />}>{assistantOpen ? "Back to workspace hub" : "AI Assistant"}</Button><IconButton aria-label="Close workspace hub" onClick={() => setHubOpen(false)} sx={{ minHeight: 44, minWidth: 44 }}><CloseRounded /></IconButton></Box>
      {hubOpen && (assistantOpen ? <Box component="section" aria-label="AI Assistant" sx={{ px: 2, pb: 3, pt: 1, overflowY: "auto" }}><Typography component="h2" variant="h6" sx={{ mb: 1 }}>AI Assistant</Typography><Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Share incident and inspection summaries to generate safety recommendations.</Typography><RecommendationGenerator /></Box> : <OrganisationPanel presence={presence} onNavigate={() => setHubOpen(false)} />)}
    </Drawer>
  </Box>;
}

export default function AppLayoutInternal({ children, userProfile }: { children: ReactNode; userProfile: UserProfile | null }) {
  return <Shell userProfile={userProfile}>{children}</Shell>;
}



