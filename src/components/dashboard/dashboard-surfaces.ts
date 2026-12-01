import type { Theme } from "@mui/material/styles";

// Dashboard surfaces use elevation; focus outlines remain available for keyboard users.
export const dashboardCardSx = {
  height: "100%", minWidth: 0, borderRadius: 3, bgcolor: "background.paper", border: 0,
  boxShadow: (theme: Theme) => theme.palette.mode === "dark"
    ? "0 2px 12px rgba(0,0,0,0.3), 0 0 3px rgba(255,255,255,0.1)"
    : "0 2px 12px rgba(15,23,42,0.09)",
  transition: "transform 160ms ease, box-shadow 160ms ease",
  "@media (hover: hover) and (pointer: fine)": {
    "&:hover": { transform: "translateY(-3px)", boxShadow: "0 10px 28px rgba(15,23,42,0.16)" },
  },
  "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
};
