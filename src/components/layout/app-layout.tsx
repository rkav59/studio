"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AppBar, Avatar, Box, Breadcrumbs, Button, Collapse, Divider, Drawer, IconButton,
  List, ListItemButton, ListItemIcon, ListItemText, Toolbar, Tooltip,
  Typography, useMediaQuery, useTheme,
} from "@mui/material";
import {
  AutoAwesomeOutlined, ConstructionOutlined,
  CalendarMonthOutlined, ChecklistRtlOutlined, DashboardRounded, FactCheckOutlined, CreditCardOutlined,
  FavoriteBorderRounded, GroupsOutlined, HealthAndSafetyOutlined, LibraryBooksOutlined,
  LogoutRounded, MenuRounded, NotificationsNoneRounded, PushPinOutlined, PushPinRounded,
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

import { SidebarIconRail } from "@/components/layout/sidebar-icon-rail";

import { Mimo } from "@/components/layout/mimo";
import { mimoWorkflowForPath, mimoWorkflows } from "@/lib/mimo/workflow-context";

import { useWorkspacePresence } from "@/hooks/use-workspace-presence";

import { useWorkspacePreferences } from "@/contexts/workspace-preferences-context";
import { useOrganisationBranding } from "@/hooks/use-organisation-branding";
import { NotificationCentre } from "@/components/layout/notification-centre";
import { GuideMode } from "@/components/layout/guide-mode";
import { OfflineIncidentStatus } from "@/components/layout/offline-incident-status";
import { navigationAllowed, moduleFor, navigationTasks, navigationTrail, recentDestinations, registerDestinations } from "@/lib/workspace-navigation";
import { quickAccessPages } from "@/lib/workspace-preferences";
import { RegisterNavigationProvider } from "@/contexts/register-navigation";
import { GlobalSearch } from "@/components/layout/global-search";
import { useBillingStatus } from "@/lib/billing/use-billing-status";
import { organisationFeaturesVisible } from "@/lib/plan-visibility";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";

const width = 256;
const railWidth = 72;
type NavItem = { href: string; label: string; icon: SvgIconComponent; adminOnly?: boolean };
const groups: { label: string; items: NavItem[] }[] = [
  { label: "OVERVIEW", items: [
    { href: "/dashboard", label: "Dashboard", icon: DashboardRounded },
    { href: "/she-notifications", label: "SHE Notifications", icon: NotificationsNoneRounded },
  ] },
  { label: "PLANNING & ASSURANCE", items: [
    { href: "/risk-management", label: "Risk Management", icon: ShieldOutlined },
    { href: "/sheq-audit", label: "SHEQ Audits", icon: FactCheckOutlined },
    { href: "/she-meetings", label: "SHE Meetings & Programs", icon: CalendarMonthOutlined },
    { href: "/checklist-templates", label: "Checklist Templates", icon: ChecklistRtlOutlined },
  ] },
  { label: "FIELD OPERATIONS", items: [
    { href: "/laboratory-safety", label: "Laboratory Safety", icon: HealthAndSafetyOutlined },
    { href: "/crane-hoist-safety", label: "Crane and Hoist Safety", icon: BuildOutlined },
    { href: "/contractor-safety", label: "Contractor Safety", icon: ConstructionOutlined },
    { href: "/permit-to-work", label: "Permit to Work", icon: FactCheckOutlined },
    { href: "/job-cards", label: "Job Cards", icon: BuildOutlined },
    { href: "/emergency-preparedness", label: "Emergency Preparedness", icon: HealthAndSafetyOutlined },
    { href: "/ppe-management", label: "PPE Management", icon: WorkspacePremiumOutlined },
  ] },
  { label: "PEOPLE & RESOURCES", items: [
    { href: "/training-competence", label: "Training & Competence", icon: LibraryBooksOutlined },
    { href: "/maintenance", label: "Asset Maintenance", icon: BuildOutlined },
    { href: "/health-monitoring", label: "Health Monitoring", icon: FavoriteBorderRounded },
    { href: "/environmental-monitoring", label: "Environmental Monitoring", icon: NatureOutlined },
  ] },
  { label: "TOOLS & INSIGHTS", items: [
    { href: "/ai-recommendations", label: "Ask Mimo", icon: AutoAwesomeOutlined },
    { href: "/library", label: "Library", icon: DescriptionOutlined },
  ] },
  { label: "ADMINISTRATION", items: [
    { href: "/user-management", label: "User Management", icon: GroupsOutlined, adminOnly: true },
    { href: "/settings", label: "Settings", icon: SettingsOutlined },
    { href: "/billing", label: "Billing", icon: CreditCardOutlined },
  ] },
];

function SideNav({ currentPath, recent, userProfile, userName, showGuideShortcut, guideEnabled, guideDisabled, toggleGuide, close, signOut, signingOut, collapsed = false, onToggleSidebar }: {
  collapsed?: boolean; onToggleSidebar: () => void;
  recent: NavItem[]; currentPath: string; userProfile: UserProfile | null; userName: string; showGuideShortcut: boolean; guideEnabled: boolean;
  guideDisabled: boolean; toggleGuide: () => void; close: () => void; signOut: () => void; signingOut: boolean;
}) {
  const { preferences } = useWorkspacePreferences();
  const navId = useId();
  const branding = useOrganisationBranding();
  const billing = useBillingStatus();
  const showOrganisation = organisationFeaturesVisible({ billingEnabled: BILLING_ENABLED, isPending: billing.isPending, isError: billing.isError, plan: billing.data?.plan });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map(group => [group.label,
      group.items.some(item => currentPath === item.href || currentPath.startsWith(item.href + "/"))]))
  );
  useEffect(() => {
    const activeGroup = groups.find(group =>
      group.items.some(item => currentPath === item.href || currentPath.startsWith(item.href + "/")));
    if (activeGroup) setOpenGroups(previous => ({ ...previous, [activeGroup.label]: true }));
  }, [currentPath]);
  const favourites: NavItem[] = preferences.favourites.flatMap(href => {
    const page = quickAccessPages.find(item => item.href === href);
    const parent = groups.flatMap(group => group.items).find(item => href === item.href || href.startsWith(item.href + "/"));
    return page && parent && navigationAllowed(href, userProfile?.role) ? [{ ...parent, ...page }] : [];
  });
  const navGroups = [{ label: "QUICK ACCESS", items: favourites }, { label: "RECENT PAGES", items: recent }, ...groups];
  if (collapsed) return <SidebarIconRail groups={navGroups.map(group => ({ ...group, items: group.items.filter(item => navigationAllowed(item.href, userProfile?.role) && (!item.adminOnly || (showOrganisation && userProfile?.role === "admin"))) }))} currentPath={currentPath} userName={userName} onExpand={onToggleSidebar} guideVisible={showGuideShortcut} guideEnabled={guideEnabled} guideDisabled={guideDisabled} onToggleGuide={toggleGuide} onSignOut={signOut} signingOut={signingOut} />;
  return <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden", bgcolor: "background.paper", px: 1.5, pt: 2, pb: 1.5 }}>
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 2, flexShrink: 0, "@media (max-height: 720px)": { mb: 1 } }}>
    <Box component={Link} href="/dashboard" onClick={close} sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 1, flex: 1, minWidth: 0, textDecoration: "none", color: "text.primary" }}>
      <SheiqproLogo alt="" className="h-9 w-9 shrink-0 object-contain" />
      <Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 500, fontSize: 20, lineHeight: 1.1, letterSpacing: "-0.035em" }}>SHEiQpro</Typography><Typography variant="caption" sx={{ fontSize: 12, fontWeight: 400, color: "text.secondary", display: "block", overflowWrap: "anywhere", wordBreak: "normal", hyphens: "none" }}>{showOrganisation ? (branding.data?.name || "Safety intelligence") : "Personal workspace"}</Typography></Box>
    </Box>
      <Tooltip title="Collapse sidebar"><IconButton aria-label="Collapse sidebar" aria-expanded={true} onClick={onToggleSidebar} sx={{ display: { xs: "none", md: "inline-flex" }, width: 44, height: 44, flexShrink: 0 }}><MenuRounded /></IconButton></Tooltip>
    </Box>
    <Box component="div" role="group" aria-label="Application pages" tabIndex={0} sx={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", scrollbarWidth: "none", msOverflowStyle: "none", "&::-webkit-scrollbar": { display: "none" }, "&:focus-visible": { outline: "2px solid hsl(var(--ring))", outlineOffset: -2, borderRadius: 2 } }}>
      {navGroups.map(group => {
        const items = group.items.filter(i => navigationAllowed(i.href, userProfile?.role) && (!i.adminOnly || (showOrganisation && userProfile?.role === "admin")));
        if (!items.length && group.label !== "QUICK ACCESS") return null;
        const isFavourite = group.label === "QUICK ACCESS";
        const expanded = isFavourite || !!openGroups[group.label];
        const groupLabel = group.label.charAt(0) + group.label.slice(1).toLowerCase();
        const listId = `${navId}-sidebar-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        return <Box key={group.label} sx={{ mb: 1.5, "@media (max-height: 720px)": { mb: 0.5 } }}>
          {isFavourite
            ? <Typography sx={{ px: 1.5, mb: 0.5, color: "text.secondary", fontSize: "var(--type-label-size)", fontWeight: 500, letterSpacing: 0 }}>{groupLabel}</Typography>
            : <ListItemButton onClick={() => setOpenGroups(previous => ({ ...previous, [group.label]: !previous[group.label] }))}
                aria-expanded={expanded} aria-controls={expanded ? listId : undefined} aria-label={`${groupLabel} navigation`}
                sx={{ borderRadius: 2, minHeight: 44, px: 1.5, color: "text.secondary" }}>
                <ListItemText primary={groupLabel} primaryTypographyProps={{ fontSize: "var(--type-label-size)", fontWeight: 500, letterSpacing: 0 }} />
                {expanded ? <ExpandLessRounded fontSize="small" /> : <ExpandMoreRounded fontSize="small" />}
              </ListItemButton>}
          <Collapse in={expanded} unmountOnExit={!isFavourite}>
          {isFavourite && !items.length && <Typography sx={{ px: 1.5, py: 0.5, color: "text.secondary", fontSize: 12 }}><Link href="/settings/workspace" className="ui-text-link" onClick={close}>Choose pages in Settings</Link></Typography>}
          <List id={listId} disablePadding sx={{ display: "grid", gap: 0.15 }}>
            {items.map(item => {
              const active = currentPath === item.href || currentPath.startsWith(item.href + "/");
              const Icon = item.icon;
              return <li key={item.href}><ListItemButton component={Link} href={item.href} onClick={close} selected={active} aria-current={active ? (currentPath === item.href ? "page" : "location") : undefined}
                sx={{ borderRadius: "9999px", px: 1.25, py: 0.35, minHeight: 44, color: active ? "hsl(var(--sidebar-accent-foreground))" : "text.secondary", "@media (max-height: 720px)": { minHeight: 44, py: 0.1 },
                  "&.Mui-selected": { bgcolor: "action.selected", color: "hsl(var(--sidebar-accent-foreground))" },
                  "&.Mui-selected:hover": { bgcolor: "action.selected" }, "&:hover": { bgcolor: "action.hover" } }}>
                <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}><Icon sx={{ fontSize: 19 }} /></ListItemIcon>
                <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: "var(--type-label-size)", fontWeight: active ? 500 : 400, noWrap: false, sx: { overflowWrap: "anywhere", wordBreak: "normal", hyphens: "none", lineHeight: 1.35 } }} />
              </ListItemButton></li>;
            })}
            {group.label === "ADMINISTRATION" && <li><Button onClick={() => { close(); window.dispatchEvent(new Event("sheiqpro:generate-report")); }}>Prepare management report</Button></li>}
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
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.5 }}>
        <Box component={Link} href="/user-profile" onClick={close}
          sx={{ display: "flex", alignItems: "center", gap: 1.25, flex: 1, minWidth: 0, px: 1.25, py: 0.75, minHeight: 48, textDecoration: "none", color: "inherit", borderRadius: 2, "&:hover": { bgcolor: "action.hover" } }}>
          <Avatar sx={{ bgcolor: "info.light", color: "secondary.main", width: 34, height: 34, fontSize: 13, fontWeight: 500, flexShrink: 0 }}>
            {userName.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 500, lineHeight: 1.3 }}>{userName}</Typography>
          </Box>
        </Box>
        <Tooltip title={signingOut ? "Signing out…" : "Sign out"}>
          <span><IconButton aria-label="Sign out" aria-busy={signingOut} disabled={signingOut} onClick={signOut}
            sx={{ width: 48, height: 48, flexShrink: 0, color: "text.secondary", "&:hover": { color: "text.primary" } }}>
            <LogoutRounded fontSize="small" />
          </IconButton></span>
        </Tooltip>
      </Box>
      <Typography noWrap sx={{ pl: 6.75, pr: 6.5, fontSize: 11, fontWeight: 400, lineHeight: 1.4, color: "text.secondary" }}>
        {showOrganisation ? (branding.data?.name || "Workspace") : "Personal workspace"}
      </Typography>
    </Box>
  </Box>;
}

function Shell({ children, userProfile }: { children: ReactNode; userProfile: UserProfile | null }) {
  const { user, signOutUser } = useAuth();
  const { toast } = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const signOutPending = useRef(false);
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeNavigationRef = useRef<HTMLButtonElement>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    try { setSidebarCollapsed(localStorage.getItem(`sheiq-sidebar-hidden:${user?.uid ?? "guest"}`) === "true"); } catch { setSidebarCollapsed(false); }
  }, [user?.uid]);
  function toggleSidebar() {
    const hidden = !sidebarCollapsed;
    setSidebarCollapsed(hidden);
    try { localStorage.setItem(`sheiq-sidebar-hidden:${user?.uid ?? "guest"}`, String(hidden)); } catch { /* Session state still works when storage is unavailable. */ }
  }
  const [hubOpen, setHubOpen] = useState(false);
  const mimoWorkflow = mimoWorkflowForPath(pathname);
  const mimoLabel = mimoWorkflow ? "Ask Mimo about " + mimoWorkflows[mimoWorkflow].label : "Open Mimo sidebar";
  const mimoToggle = useRef<HTMLButtonElement>(null);
  const closeMimo = () => { setHubOpen(false); mimoToggle.current?.focus(); };
  const theme = useTheme();
  const wideScreen = useMediaQuery(theme.breakpoints.up("lg"));
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--workspace-header-height", `${header.offsetHeight}px`);
    });
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--workspace-header-height");
    };
  }, []);


  const billing = useBillingStatus();
  const showOrganisation = organisationFeaturesVisible({ billingEnabled: BILLING_ENABLED, isPending: billing.isPending, isError: billing.isError, plan: billing.data?.plan });
  useWorkspacePresence(user?.uid, showOrganisation ? userProfile?.organizationId : undefined);
  const { preferences, save, isSaving, isLoading, error: preferencesError } = useWorkspacePreferences();
  const nav = useMemo(() => groups.flatMap(group => group.items).filter(item =>
    navigationAllowed(item.href, userProfile?.role) && (!item.adminOnly || (showOrganisation && userProfile?.role === "admin"))), [showOrganisation, userProfile?.role]);
  const catalog = useMemo(() => [...nav, ...navigationTasks(nav, userProfile?.role), ...registerDestinations(nav, userProfile?.role)], [nav, userProfile?.role]);
  const scope = JSON.stringify([user?.uid, userProfile?.organizationId, userProfile?.role]);
  const [history, setHistory] = useState<{ scope: string; paths: string[] } | null>(null);
  useEffect(() => {
    if (!user?.uid || !userProfile?.role) return;
    const key = "sheiqpro:recent:" + scope;
    let stored: unknown = [];
    try { stored = JSON.parse(sessionStorage.getItem(key) ?? "[]"); } catch {}
    const paths = recentDestinations(stored, pathname, catalog);
    try { sessionStorage.setItem(key, JSON.stringify(paths)); } catch {}
    setHistory({ scope, paths });
  }, [pathname, scope, catalog, user?.uid, userProfile?.role]);
  const recent = (history?.scope === scope ? history.paths : []).flatMap(href => {
    const page = catalog.find(item => item.href === href);
    return page ? [{ ...page, icon: nav.find(item => item.href === moduleFor(href, nav)?.href)?.icon ?? DescriptionOutlined }] : [];
  });
  const guideStampRef = useRef<string | null>(null);
  useEffect(() => {
    if (isLoading || preferencesError || !user?.lastSignInAt || preferences.guide.firstSignInAt || guideStampRef.current === user.lastSignInAt) return;
    guideStampRef.current = user.lastSignInAt;
    void save({ ...preferences, guide: { ...preferences.guide, firstSignInAt: user.lastSignInAt } }).catch(() => { guideStampRef.current = null; });
  }, [isLoading, preferencesError, user?.lastSignInAt, preferences, save]);
  const showGuideShortcut = !preferences.guide.firstSignInAt || preferences.guide.firstSignInAt === user?.lastSignInAt;
  const current = moduleFor(pathname, nav);
  const pin = quickAccessPages.find(item => item.href === pathname && navigationAllowed(item.href, userProfile?.role));
  const trail = navigationTrail(pathname, nav, userProfile?.role);
  async function toggleGuide() {
    if (isLoading || preferencesError || isSaving) return;
    try { await save({ ...preferences, guide: { ...preferences.guide, enabled: !preferences.guide.enabled } }); }
    catch { toast({ title: "Guide Mode unavailable", description: "Your preference could not be saved. Try again.", variant: "destructive" }); }
  }
  async function logout() {
    if (signOutPending.current) return;
    signOutPending.current = true;
    setSigningOut(true);
    try { await signOutUser(); router.replace("/sign-in"); }
    catch (error) { toast({ title: "Unable to sign out", description: (error as Error).message, variant: "destructive" }); }
    finally { signOutPending.current = false; setSigningOut(false); }
  }
  const userName = userProfile?.displayName || user?.displayName || user?.email || "User";
  const contents = (close: () => void, collapsed = false) => <SideNav collapsed={collapsed} onToggleSidebar={toggleSidebar} recent={recent} currentPath={pathname.startsWith("/records/") ? current?.href ?? pathname : pathname} userProfile={userProfile}
    userName={userName} showGuideShortcut={showGuideShortcut} guideEnabled={preferences.guide.enabled}
    guideDisabled={isSaving || isLoading || !!preferencesError} toggleGuide={() => void toggleGuide()}
    close={close} signOut={logout} signingOut={signingOut} />;

  return <Box className="workspace-shell" sx={{ display: "flex", minHeight: "100svh", bgcolor: "background.default", color: "text.primary" }}>
    <a href="#main-content" className="workspace-skip-link">Skip to main content</a>
    <GenerateReportButton hideTrigger />
    <Box sx={{ width: { md: sidebarCollapsed ? railWidth : width }, flexShrink: { md: 0 } }}>
      <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }}
        PaperProps={{ role: "dialog", "aria-label": "Workspace navigation", "aria-modal": true }}
        SlideProps={{ onEntered: () => {
          const close = closeNavigationRef.current;
          const dialog = close?.closest('[role="dialog"]');
          if (close && dialog && (document.activeElement === dialog || !dialog.contains(document.activeElement))) close.focus();
        } }}
        sx={{ display: { xs: "block", md: "none" }, "& .MuiDrawer-paper": { boxSizing: "border-box", width, borderRight: "1px solid var(--hairline)", bgcolor: "hsl(var(--sidebar-background))", boxShadow: "var(--app-menu-shadow)" } }}>
        <Box sx={{ display: "flex", justifyContent: "flex-end", pr: 1, pt: 1 }}>
          <IconButton ref={closeNavigationRef} aria-label="Close navigation" onClick={() => setMobileOpen(false)}><CloseRounded /></IconButton>
        </Box>
        <Box component="nav" aria-label="Primary navigation" sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {contents(() => setMobileOpen(false))}
        </Box>
      </Drawer>
      <Drawer variant="permanent" open sx={{ display: { xs: "none", md: "block" }, "& .MuiDrawer-paper": { boxSizing: "border-box", width: sidebarCollapsed ? railWidth : width, borderRight: "1px solid var(--hairline)", bgcolor: "hsl(var(--sidebar-background))", boxShadow: "var(--app-menu-shadow)" } }}>
        <Box component="nav" aria-label="Primary navigation" sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {contents(() => {}, sidebarCollapsed)}
        </Box>
      </Drawer>
    </Box>
    <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", mr: { lg: hubOpen ? "440px" : 0 } }}>
      <AppBar className="workspace-toolbar" ref={headerRef} position="sticky" color="transparent" elevation={0} sx={{ zIndex: theme => theme.zIndex.appBar, borderBottom: 1, borderColor: "divider" }}>
        <Toolbar sx={{ gap: { xs: 0.5, sm: 1.5 }, flexWrap: "wrap", py: 1, minHeight: { xs: 68, sm: 76 }, px: { xs: 2, md: 3, lg: 4 }, "& .MuiIconButton-root": { minWidth: 44, minHeight: 44 } }}>
          <IconButton edge="start" aria-label="Open navigation" aria-haspopup="dialog" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} sx={{ display: { md: "none" } }}><MenuRounded /></IconButton>
          <Box sx={{ flex: 1, minWidth: 80, flexBasis: { xs: "calc(100% - 52px)", sm: "auto" } }}>
            <Breadcrumbs aria-label="Breadcrumb" separator="/" sx={{ "& ol": { flexWrap: "wrap" }, "& li": { minWidth: 0 }, fontSize: 13 }}>
              {trail.map((entry, index) => index === trail.length - 1
                ? <Typography key={entry.href} aria-current="page" variant="body2" sx={{ color: "text.primary", overflowWrap: "anywhere", fontWeight: 600 }}>{entry.label}</Typography>
                : <Link key={entry.href} href={entry.href} className="ui-text-link ui-breadcrumb-link">{entry.label}</Link>)}
            </Breadcrumbs>
          </Box>
          {pin && <Tooltip title={preferences.favourites.includes(pin.href) ? "Unpin page" : "Pin page"}><span><IconButton aria-label={preferences.favourites.includes(pin.href) ? "Unpin page" : "Pin page"} color={preferences.favourites.includes(pin.href) ? "primary" : "default"} disabled={isSaving || isLoading || !!preferencesError || (!preferences.favourites.includes(pin.href) && preferences.favourites.length >= 6)} onClick={async () => { try { await save({ ...preferences, favourites: preferences.favourites.includes(pin.href) ? preferences.favourites.filter(href => href !== pin.href) : [...preferences.favourites, pin.href] }); } catch { toast({ title: "Quick Access could not be updated", variant: "destructive" }); } }} aria-pressed={preferences.favourites.includes(pin.href)}>{preferences.favourites.includes(pin.href) ? <PushPinRounded /> : <PushPinOutlined />}</IconButton></span></Tooltip>}
          <GlobalSearch key={scope} pages={nav} />
          <NotificationCentre />
          <Tooltip title={mimoLabel}><IconButton ref={mimoToggle} aria-label={hubOpen ? "Collapse Mimo sidebar" : mimoLabel} aria-expanded={hubOpen} aria-controls={hubOpen ? "mimo-sidebar" : undefined} onClick={() => setHubOpen(previous => !previous)} sx={{ color: "text.secondary" }}><AutoAwesomeOutlined /></IconButton></Tooltip>
          <Tooltip title="Profile"><IconButton aria-label="Open profile" component={Link} href="/user-profile">
            <Avatar sx={{ bgcolor: "info.light", color: "secondary.main", height: 36, width: 36, fontSize: 14, fontWeight: 800 }}>
              {(user?.displayName || user?.email || "U").charAt(0).toUpperCase()}
            </Avatar>
          </IconButton></Tooltip>
        </Toolbar>
      </AppBar>
      <Box component="main" id="main-content" tabIndex={-1} sx={{ flex: 1, minWidth: 0, px: { xs: 2, sm: 3, lg: 4 }, pt: { xs: 3, md: 4 }, pb: 6 }}>
        <Box className="workspace-content" sx={{ width: "100%", maxWidth: 1700, mx: "auto", minWidth: 0 }}>
          <OfflineIncidentStatus />
          <GuideMode />
          <RegisterNavigationProvider key={scope} path={pathname}>
          <Box key={pathname} className="workspace-view-transition" sx={{ minWidth: 0 }}>
            {children}
          </Box>
          </RegisterNavigationProvider>
        </Box>
      </Box>
    </Box>
    <Drawer anchor="right" variant={wideScreen ? "persistent" : "temporary"} ModalProps={{ keepMounted: true }} open={hubOpen} onClose={closeMimo}
      PaperProps={{ id: "mimo-sidebar", component: "aside", "aria-label": "Mimo", onKeyDown: (event: KeyboardEvent) => { if(event.key === "Escape"){event.stopPropagation();closeMimo();} } }}
      sx={{ "& .MuiDrawer-paper": { width: 440, maxWidth: "100vw", boxSizing: "border-box", top: 0, bottom: 0, height: "100dvh", borderRadius: 0, boxShadow: "var(--app-menu-shadow)", borderLeft: 1, borderColor: "divider", overflow: "hidden", display: "flex", flexDirection: "column" } }}>
      <Mimo key={user?.uid + ":" + userProfile?.organizationId} name={user?.displayName} onClose={closeMimo} workflow={mimoWorkflow} />
    </Drawer>
  </Box>;
}

export default function AppLayoutInternal({ children, userProfile }: { children: ReactNode; userProfile: UserProfile | null }) {
  return <Shell userProfile={userProfile}>{children}</Shell>;
}
