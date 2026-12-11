"use client";

import type { ReactNode } from "react";
import { cardSurfaceSx } from "@/lib/card-surface";
import { useMemo } from "react";
import { createTheme, ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import { useTheme as useColorScheme } from "next-themes";

export const visionColors = {
  background: "#FFFFFF",
  paper: "#FFFFFF",
  primary: "#2563EB",
  secondary: "#2563EB",
  heading: "#0F172A",
  muted: "#475569",
  subtle: "#475569",
  border: "#E2E8F0",
  positive: "#15803D",
  warning: "#B45309",
  negative: "#DC2626",
  info: "#0369A1",
} as const;

const darkColors = {
  background: "#0F172A",
  paper: "#1E293B",
  primary: "#2563EB",
  secondary: "#2563EB",
  heading: "#F8FAFC",
  muted: "#CBD5E1",
  subtle: "#94A3B8",
  border: "#334155",
  positive: "#22C55E",
  warning: "#F59E0B",
  negative: "#EF4444",
  info: "#38BDF8",
} as const;

function createAppTheme(mode: "light" | "dark") {
  const colors = mode === "dark" ? darkColors : visionColors;
  return createTheme({
    palette: {
      mode,
      primary: { main: mode === "dark" ? "#93C5FD" : "#1D4ED8", contrastText: mode === "dark" ? "#0F172A" : "#FFFFFF" },
      secondary: { main: mode === "dark" ? "#93C5FD" : "#1D4ED8", contrastText: mode === "dark" ? "#0F172A" : "#FFFFFF" },
      background: { default: colors.background, paper: colors.paper },
      text: { primary: colors.heading, secondary: colors.muted },
      success: { main: colors.positive, light: mode === "dark" ? "#14532D" : "#DCFCE7", dark: mode === "dark" ? "#86EFAC" : "#15803D", contrastText: mode === "dark" ? "#F0FDF4" : "#14532D" },
      warning: { main: colors.warning, light: mode === "dark" ? "#713F12" : "#FEF3C7", dark: mode === "dark" ? "#FDE68A" : "#B45309", contrastText: mode === "dark" ? "#FFFBEB" : "#78350F" },
      error: { main: colors.negative, light: mode === "dark" ? "#7F1D1D" : "#FEE2E2", dark: mode === "dark" ? "#FCA5A5" : "#B91C1C", contrastText: mode === "dark" ? "#FEF2F2" : "#7F1D1D" },
      info: { main: colors.info, light: mode === "dark" ? "#172554" : "#E0F2FE", dark: mode === "dark" ? "#7DD3FC" : "#0369A1", contrastText: mode === "dark" ? "#F0F9FF" : "#075985" },
      divider: colors.border,
      action: {
        selected: mode === "dark" ? "rgba(37, 99, 235, 0.24)" : "#DBEAFE",
        hover: mode === "dark" ? "rgba(248, 250, 252, 0.08)" : "#F1F5F9",
        focus: "rgba(37, 99, 235, 0.18)",
      },
    },
    typography: {
      fontFamily: "var(--font-app)",
      h1: { fontSize: "var(--type-display-size)", fontWeight: 750, lineHeight: 1.2, letterSpacing: "-0.035em" },
      h2: { fontSize: "var(--type-display-size)", fontWeight: 750, lineHeight: 1.2, letterSpacing: "-0.035em" },
      h3: { fontSize: "var(--type-title-size)", fontWeight: 700, lineHeight: 1.35, letterSpacing: "-0.025em" },
      h4: { fontSize: "var(--type-title-size)", fontWeight: 700, lineHeight: 1.35, letterSpacing: "-0.025em" },
      h5: { fontSize: "var(--type-title-size)", fontWeight: 700, lineHeight: 1.35, letterSpacing: "-0.025em" },
      h6: { fontSize: "var(--type-title-size)", fontWeight: 700, lineHeight: 1.35, letterSpacing: "-0.025em" },
      body1: { fontSize: "var(--type-body-size)", fontWeight: 400, lineHeight: 1.5 },
      body2: { fontSize: "var(--type-body-size)", fontWeight: 400, lineHeight: 1.5 },
      subtitle1: { fontSize: "var(--type-label-size)", fontWeight: 600, lineHeight: 1.4 },
      subtitle2: { fontSize: "var(--type-label-size)", fontWeight: 600, lineHeight: 1.4 },
      caption: { fontSize: "var(--type-label-size)", fontWeight: 600, lineHeight: 1.4 },
      button: { fontSize: "var(--type-label-size)", textTransform: "none", fontWeight: 600 },
    },
    shape: { borderRadius: 12 },
    components: {
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: mode === "dark" ? "#E2E8F0" : "#0F172A", color: mode === "dark" ? "#0F172A" : "#F8FAFC" }, arrow: { color: mode === "dark" ? "#E2E8F0" : "#0F172A" } } },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { ...cardSurfaceSx, borderRadius: 12, backgroundColor: colors.paper } },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 10, boxShadow: "none", minHeight: 48, padding: "12px 24px", fontWeight: 600,
            "&:hover": { boxShadow: "0 2px 8px rgba(15, 23, 42, 0.14)" },
            "&:active": { transform: "translateY(1px)", boxShadow: "none" },
            "&[aria-busy=\"true\"]": { pointerEvents: "none", opacity: 0.8 },
            "&[data-state=\"done\"]": { outline: "2px solid #166534", outlineOffset: 2 },
            "&.Mui-focusVisible": { outline: "3px solid rgba(37, 99, 235, 0.5)", outlineOffset: 2 },
          },
          containedPrimary: { color: "#FFFFFF", backgroundColor: "#1D4ED8", "&:hover": { backgroundColor: "#1E40AF" }, "&:active": { backgroundColor: "#1E3A8A" } },
          containedSecondary: { color: "#FFFFFF", backgroundColor: "#1D4ED8", "&:hover": { backgroundColor: "#1E40AF" }, "&:active": { backgroundColor: "#1E3A8A" } },
        },
      },
      MuiSkeleton: {
        defaultProps: { animation: "wave" },
        styleOverrides: {
          root: {
            backgroundColor: mode === "dark" ? "#334155" : "#E2E8F0",
            "&::after": {
              backgroundImage: `linear-gradient(90deg, transparent, ${mode === "dark" ? "rgba(248, 250, 252, 0.16)" : "rgba(255, 255, 255, 0.8)"}, transparent)`,
            },
          },
        },
      },
      MuiTextField: { defaultProps: { size: "small" } },
      MuiInputBase: { styleOverrides: { root: { minWidth: 0, fontSize: 16, "@media (min-width: 600px)": { fontSize: 14 } } } },
      MuiOutlinedInput: {
        styleOverrides: { root: { minHeight: 44, borderRadius: 10, backgroundColor: colors.paper, "& .MuiOutlinedInput-notchedOutline": { borderColor: colors.border }, "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.secondary }, "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.secondary, borderWidth: 2 } } },
      },
      MuiIconButton: { styleOverrides: { root: {
        minWidth: 48, minHeight: 48,
        "&:active": { transform: "translateY(1px)" },
        "&.Mui-focusVisible": { outline: "3px solid rgba(37, 99, 235, 0.5)", outlineOffset: 2 },
      } } },
      MuiListItemButton: { styleOverrides: { root: {
        minHeight: 44,
        "&.Mui-focusVisible": { outline: "3px solid rgba(37, 99, 235, 0.5)", outlineOffset: 2 },
      } } },
      MuiMenu: { styleOverrides: { paper: { borderRadius: 12, border: 0, boxShadow: "var(--app-menu-shadow)", marginTop: 6 }, list: { padding: 8 } } },
      MuiSelect: { styleOverrides: { icon: { color: colors.muted } } },
      MuiMenuItem: { styleOverrides: { root: {
        minHeight: 40, borderRadius: 8, marginBottom: 2, fontSize: 14,
        "&.Mui-selected": { backgroundColor: mode === "dark" ? "#1E3A5F" : "#EFF6FF", color: mode === "dark" ? "#DBEAFE" : "#1E3A8A", fontWeight: 650 },
        "&.Mui-selected::after": { content: '"✓"', marginLeft: "auto", paddingLeft: 12, color: colors.primary, fontWeight: 700 },
        "&.Mui-selected:hover, &.Mui-selected.Mui-focusVisible": { backgroundColor: mode === "dark" ? "#1E40AF" : "#DBEAFE" },
        "&.Mui-focusVisible": { outline: "2px solid rgba(37, 99, 235, 0.5)", outlineOffset: -2 },
      } } },
      MuiAutocomplete: { styleOverrides: {
        paper: { borderRadius: 12, border: 0, boxShadow: "var(--app-menu-shadow)" },
        option: { "&[aria-selected='true']": { backgroundColor: mode === "dark" ? "#1E3A5F" : "#EFF6FF", color: mode === "dark" ? "#DBEAFE" : "#1E3A8A", fontWeight: 650 } },
      } },
      MuiDialog: { styleOverrides: { paper: { margin: 16, maxWidth: "calc(100% - 32px)", maxHeight: "calc(100dvh - 32px)", backgroundColor: colors.paper, border: "1px solid " + colors.border } } },
      MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
      MuiTableCell: { styleOverrides: { root: { borderColor: colors.border, color: colors.muted } } },
      MuiAlert: {
        styleOverrides: {
          standardSuccess: { color: mode === "dark" ? "#BBF7D0" : "#166534", backgroundColor: mode === "dark" ? "#14532D" : "#DCFCE7", border: "1px solid " + (mode === "dark" ? "#166534" : "#BBF7D0") },
          standardWarning: { color: mode === "dark" ? "#FDE68A" : "#92400E", backgroundColor: mode === "dark" ? "#713F12" : "#FEF3C7", border: "1px solid " + (mode === "dark" ? "#A16207" : "#FDE68A") },
          standardError: { color: mode === "dark" ? "#FECACA" : "#991B1B", backgroundColor: mode === "dark" ? "#7F1D1D" : "#FEE2E2", border: "1px solid " + (mode === "dark" ? "#991B1B" : "#FECACA") },
          standardInfo: { color: mode === "dark" ? "#BAE6FD" : "#075985", backgroundColor: mode === "dark" ? "#172554" : "#E0F2FE", border: "1px solid " + (mode === "dark" ? "#1E40AF" : "#BAE6FD") },
        },
      },
    },
  });
}

export function VisionThemeProvider({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useColorScheme();
  const mode = resolvedTheme === "dark" ? "dark" : "light";
  const theme = useMemo(() => createAppTheme(mode), [mode]);
  return <MuiThemeProvider theme={theme}>{children}</MuiThemeProvider>;
}
