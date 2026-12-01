import type { Theme } from "@mui/material/styles";

// Use the strongest dashboard-card state so sidebars remain distinct during card hover.
export function sidebarShadow(theme: Theme, side: "left" | "right") {
  const opacity = Math.max(theme.palette.mode === "dark" ? 0.3 : 0.09, 0.16) * 1.2;
  const offset = side === "left" ? 4 : -4;
  return theme.palette.mode === "dark"
    ? offset + "px 0 24px rgba(0,0,0," + opacity + "), 0 0 3px rgba(255,255,255,0.12)"
    : offset + "px 0 24px rgba(15,23,42," + opacity + ")";
}
