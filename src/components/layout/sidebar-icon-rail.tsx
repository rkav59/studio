"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, Box, Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Popover, Tooltip, Typography } from "@mui/material";
import { DescriptionOutlined, HelpOutlineRounded, HistoryRounded, LogoutRounded, MenuRounded, PushPinOutlined } from "@mui/icons-material";
import type { SvgIconComponent } from "@mui/icons-material";

type RailItem = { href: string; label: string; icon: SvgIconComponent };
type RailGroup = { label: string; items: RailItem[] };
export function SidebarIconRail({ groups, currentPath, userName, onExpand, guideVisible, guideEnabled, guideDisabled, onToggleGuide, onSignOut, signingOut }: {
  groups: RailGroup[]; currentPath: string; userName: string; onExpand: () => void;
  guideVisible: boolean; guideEnabled: boolean; guideDisabled: boolean; onToggleGuide: () => void; onSignOut: () => void; signingOut: boolean;
}) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; group: string } | null>(null);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => { setMenu(null); setProfileAnchor(null); }, [currentPath]);
  const selectedGroup = groups.find(group => group.label === menu?.group);
  const active = (item: RailItem) => currentPath === item.href || currentPath.startsWith(item.href + "/");
  const label = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();
  const iconSx = { width: 48, height: 48, borderRadius: 2, color: "text.secondary", flexShrink: 0 };
  const selectedSx = { bgcolor: "action.selected", color: "primary.main", "&:hover": { bgcolor: "action.selected" } };
  return <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, px: 1.5, py: 1, bgcolor: "background.paper" }}>
    <Tooltip title="Expand sidebar" placement="right"><IconButton aria-label="Expand sidebar" aria-expanded={false} onClick={onExpand} sx={{ ...iconSx, mb: 1 }}><MenuRounded /></IconButton></Tooltip>
    <Box role="group" aria-label="Application icon navigation" sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", scrollbarWidth: "thin" }}>
      {groups.filter(group => group.label === "OVERVIEW").flatMap(group => group.items).map(item => {
        const Icon = item.icon;
        return <Tooltip key={item.href} title={item.label} placement="right"><IconButton component={Link} href={item.href} aria-label={item.label} aria-current={active(item) ? (currentPath === item.href ? "page" : "location") : undefined} sx={{ ...iconSx, ...(active(item) ? selectedSx : {}) }}><Icon sx={{ fontSize: 22 }} /></IconButton></Tooltip>;
      })}
      <Divider flexItem sx={{ my: 0.5 }} />
      {groups.filter(group => group.label !== "OVERVIEW" && group.items.length > 0).map(group => {
        const Icon = group.label === "QUICK ACCESS" ? PushPinOutlined : group.label === "RECENT PAGES" ? HistoryRounded : group.items[0].icon;
        const selected = group.items.some(active);
        return <Tooltip key={group.label} title={label(group.label)} placement="right"><IconButton aria-label={label(group.label) + " navigation"} aria-haspopup="menu" aria-expanded={menu?.group === group.label} aria-controls={menu?.group === group.label ? "sidebar-rail-menu" : undefined} onClick={event => setMenu({ anchor: event.currentTarget, group: group.label })} sx={{ ...iconSx, ...(selected ? selectedSx : {}) }}><Icon sx={{ fontSize: 22 }} /></IconButton></Tooltip>;
      })}
    </Box>
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5, pt: 1, flexShrink: 0 }}>
      <Divider flexItem />
      {guideVisible && <Tooltip title="Guide Mode" placement="right"><span><IconButton aria-label="Toggle Guide Mode" aria-pressed={guideEnabled} disabled={guideDisabled} onClick={onToggleGuide} sx={{ ...iconSx, ...(guideEnabled ? selectedSx : {}) }}><HelpOutlineRounded /></IconButton></span></Tooltip>}
      <Tooltip title={userName + " - Profile"} placement="right"><IconButton aria-label="Open profile options" aria-haspopup="dialog" aria-expanded={Boolean(profileAnchor)} aria-controls={profileAnchor ? "sidebar-profile-options" : undefined} onClick={event=>setProfileAnchor(event.currentTarget)} sx={iconSx}><Avatar sx={{ width: 34, height: 34, bgcolor: "info.light", color: "secondary.main", fontSize: 14, fontWeight: 500 }}>{userName.charAt(0).toUpperCase()}</Avatar></IconButton></Tooltip>
    </Box>
    <Popover open={Boolean(profileAnchor)} anchorEl={profileAnchor} onClose={()=>setProfileAnchor(null)}
      anchorOrigin={{vertical:"bottom",horizontal:"right"}} transformOrigin={{vertical:"bottom",horizontal:"left"}}
      PaperProps={{sx:{ml:1,width:280,maxWidth:"calc(100vw - 96px)",p:1.5,borderRadius:3}}}>
      <Box id="sidebar-profile-options" role="dialog" aria-label="Profile options" sx={{minWidth:0}}>
        <Box sx={{display:"flex",alignItems:"center",gap:1}}>
          <Typography sx={{flex:1,minWidth:0,fontSize:14,fontWeight:500,overflowWrap:"anywhere"}}>{userName}</Typography>
          <Tooltip title={signingOut?"Signing out…":"Sign out"}><span><IconButton aria-label="Sign out" aria-busy={signingOut} disabled={signingOut} onClick={()=>{setProfileAnchor(null);onSignOut();}} sx={{...iconSx}}><LogoutRounded fontSize="small"/></IconButton></span></Tooltip>
        </Box>
        <MenuItem component={Link} href="/user-profile" onClick={()=>setProfileAnchor(null)} sx={{borderRadius:2,minHeight:48}}>Open profile</MenuItem>
      </Box>
    </Popover>
    <Menu id="sidebar-rail-menu" anchorEl={menu?.anchor ?? null} open={Boolean(menu)} onClose={() => setMenu(null)} anchorOrigin={{ vertical: "top", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "left" }} PaperProps={{ sx: { ml: 1, width: 280, maxWidth: "calc(100vw - 96px)", maxHeight: "70dvh" } }} MenuListProps={{ "aria-label": selectedGroup ? label(selectedGroup.label) : "Navigation" }}>
      {selectedGroup?.items.map(item => {
        const Icon = item.icon;
        return <MenuItem key={item.href} component={Link} href={item.href} onClick={() => setMenu(null)} selected={active(item)} aria-current={active(item) ? (currentPath === item.href ? "page" : "location") : undefined} sx={{ minHeight: 44, whiteSpace: "normal", wordBreak: "normal", overflowWrap: "normal", hyphens: "none" }}><ListItemIcon><Icon fontSize="small" /></ListItemIcon><ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: active(item) ? 500 : 400, sx: { overflowWrap: "normal", wordBreak: "normal" } }} /></MenuItem>;
      })}
      {selectedGroup?.label === "ADMINISTRATION" && <MenuItem onClick={() => { setMenu(null); window.dispatchEvent(new Event("sheiqpro:generate-report")); }} sx={{ minHeight: 44, whiteSpace: "normal" }}><ListItemIcon><DescriptionOutlined fontSize="small" /></ListItemIcon><ListItemText primary="Prepare management report" primaryTypographyProps={{ fontWeight: 400 }} /></MenuItem>}
    </Menu>
  </Box>;
}
