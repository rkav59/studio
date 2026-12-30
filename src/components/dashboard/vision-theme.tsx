"use client";

import type { ReactNode } from "react";
import { cardSurfaceSx } from "@/lib/card-surface";
import { useMemo } from "react";
import { createTheme, ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import { useTheme as useColorScheme } from "next-themes";

// MUI derives colour variants from literal palette values. Keep these accents
// aligned with --primary and use the shared CSS roles for surface styles.
const palettes = {
  light: { primary: "#0071E3", onPrimary: "#FFFFFF", canvas: "#F5F5F7", paper: "#FFFFFF", label: "#1D1D1F", secondaryLabel: "#6E6E73", hairline: "rgba(0, 0, 0, 0.08)", positive: "#1C612C", warning: "#7A4100", negative: "#9E2119", info: "#0059B5" },
  dark: { primary: "#70B5FF", onPrimary: "#151517", canvas: "#151517", paper: "#222225", label: "#F5F5F7", secondaryLabel: "#B5B5BE", hairline: "rgba(255, 255, 255, 0.12)", positive: "#A6E9B7", warning: "#FFD39A", negative: "#FFB5AF", info: "#B5DAFF" },
} as const;

const containedAction = {
  backgroundColor: "hsl(var(--primary))", color: "hsl(var(--primary-foreground))",
  "&:hover": { backgroundColor: "hsl(var(--action-hover))" },
  "&:active": { backgroundColor: "hsl(var(--action-active))" },
};

function createAppTheme(mode: "light" | "dark") {
  const colors = palettes[mode];
  return createTheme({
    palette: {
      mode,
      primary: { main: colors.primary, contrastText: colors.onPrimary },
      secondary: { main: colors.primary, contrastText: colors.onPrimary },
      background: { default: colors.canvas, paper: colors.paper },
      text: { primary: colors.label, secondary: colors.secondaryLabel },
      success: { main: colors.positive, light: mode === "dark" ? "#14532D" : "#DCFCE7", dark: mode === "dark" ? "#86EFAC" : "#15803D", contrastText: colors.onPrimary },
      warning: { main: colors.warning, light: mode === "dark" ? "#713F12" : "#FEF3C7", dark: mode === "dark" ? "#FDE68A" : "#B45309", contrastText: colors.onPrimary },
      error: { main: colors.negative, light: mode === "dark" ? "#7F1D1D" : "#FEE2E2", dark: mode === "dark" ? "#FCA5A5" : "#B91C1C", contrastText: colors.onPrimary },
      info: { main: colors.info, light: mode === "dark" ? "#172554" : "#E0F2FE", dark: mode === "dark" ? "#7DD3FC" : "#0369A1", contrastText: colors.onPrimary },
      divider: colors.hairline,
      action: {
        selected: "hsl(var(--sidebar-accent))",
        hover: "hsl(var(--muted))",
        focus: "hsl(var(--ring) / 0.35)",
      },
    },
    typography: {
      fontFamily: "var(--font-app)",
      h1: { fontSize: "var(--type-display-size)", fontWeight: 700, lineHeight: 1.2, letterSpacing: "var(--type-display-tracking)" },
      h2: { fontSize: "var(--type-display-size)", fontWeight: 700, lineHeight: 1.2, letterSpacing: "var(--type-display-tracking)" },
      h3: { fontSize: "var(--type-title-size)", fontWeight: 600, lineHeight: 1.35, letterSpacing: "var(--type-title-tracking)" },
      h4: { fontSize: "var(--type-title-size)", fontWeight: 600, lineHeight: 1.35, letterSpacing: "var(--type-title-tracking)" },
      h5: { fontSize: "var(--type-title-size)", fontWeight: 600, lineHeight: 1.35, letterSpacing: "var(--type-title-tracking)" },
      h6: { fontSize: "var(--type-title-size)", fontWeight: 600, lineHeight: 1.35, letterSpacing: "var(--type-title-tracking)" },
      body1: { fontSize: "var(--type-body-size)", fontWeight: 400, lineHeight: 1.5 },
      body2: { fontSize: "var(--type-body-size)", fontWeight: 400, lineHeight: 1.5 },
      subtitle1: { fontSize: "var(--type-label-size)", fontWeight: 600, lineHeight: 1.4 },
      subtitle2: { fontSize: "var(--type-label-size)", fontWeight: 600, lineHeight: 1.4 },
      caption: { fontSize: "var(--type-metadata-size)", fontWeight: 500, lineHeight: 1.4 },
      button: { fontSize: "var(--type-label-size)", textTransform: "none", fontWeight: 600 },
    },
    shape: { borderRadius: 10 },
    components: {
      MuiDivider: { styleOverrides: { root: { borderColor: "var(--hairline)" } } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: "hsl(var(--foreground))", color: "hsl(var(--background))" }, arrow: { color: "hsl(var(--foreground))" } } },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { ...cardSurfaceSx, backgroundColor: "hsl(var(--card))" } },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 10, boxShadow: "none", minHeight: 48, padding: "12px 24px", fontWeight: 600,
            "&:active": { transform: "translateY(1px)", boxShadow: "none" },
            "&[aria-busy=\"true\"]": { pointerEvents: "none", opacity: 0.8 },
            "&[data-state=\"done\"]": { outline: "2px solid var(--status-success-ink)", outlineOffset: 2 },
            "&.Mui-focusVisible": { outline: "2px solid hsl(var(--ring))", outlineOffset: 2 },
          },
          containedPrimary: containedAction,
          containedSecondary: containedAction,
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
        styleOverrides: { root: { minHeight: 44, borderRadius: 10, backgroundColor: "hsl(var(--card))", "& .MuiOutlinedInput-notchedOutline": { borderColor: "hsl(var(--input))" }, "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "hsl(var(--ring))" }, "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "hsl(var(--ring))", borderWidth: 2 } } },
      },
      MuiIconButton: { styleOverrides: { root: {
        minWidth: 48, minHeight: 48,
        "&:active": { transform: "translateY(1px)" },
        "&.Mui-focusVisible": { outline: "2px solid hsl(var(--ring))", outlineOffset: 2 },
      } } },
      MuiListItemButton: { styleOverrides: { root: {
        minHeight: 44,
        "&.Mui-focusVisible": { outline: "2px solid hsl(var(--ring))", outlineOffset: 2 },
      } } },
      MuiMenu: { styleOverrides: { paper: { borderRadius: 12, border: 0, boxShadow: "var(--app-menu-shadow)", marginTop: 6 }, list: { padding: 8 } } },
      MuiSelect: { styleOverrides: { icon: { color: "hsl(var(--muted-foreground))" } } },
      MuiMenuItem: { styleOverrides: { root: {
        minHeight: 44, borderRadius: 8, marginBottom: 2, fontSize: 14,
        "&.Mui-selected": { backgroundColor: mode === "dark" ? "#1E3A5F" : "#EFF6FF", color: mode === "dark" ? "#DBEAFE" : "#1E3A8A", fontWeight: 650 },
        "&.Mui-selected::after": { content: '"✓"', marginLeft: "auto", paddingLeft: 12, color: colors.primary, fontWeight: 700 },
        "&.Mui-selected:hover, &.Mui-selected.Mui-focusVisible": { backgroundColor: mode === "dark" ? "#1E40AF" : "#DBEAFE" },
        "&.Mui-focusVisible": { outline: "2px solid hsl(var(--ring))", outlineOffset: -2 },
      } } },
      MuiAutocomplete: { styleOverrides: {
        paper: { borderRadius: 12, border: 0, boxShadow: "var(--app-menu-shadow)" },
        option: { "&[aria-selected='true']": { backgroundColor: mode === "dark" ? "#1E3A5F" : "#EFF6FF", color: mode === "dark" ? "#DBEAFE" : "#1E3A8A", fontWeight: 650 } },
      } },
      MuiDialog: { styleOverrides: { paper: { margin: 16, maxWidth: "calc(100% - 32px)", maxHeight: "calc(100dvh - 32px)", backgroundColor: "hsl(var(--card))", border: "1px solid var(--hairline)", borderRadius: "var(--radius-sheet)", boxShadow: "var(--app-menu-shadow)" } } },
      MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
      MuiTableCell: { styleOverrides: {
        root: { borderColor: "var(--hairline)", color: "hsl(var(--foreground))", fontVariantNumeric: "tabular-nums" },
        head: { color: "hsl(var(--muted-foreground))", fontSize: "var(--type-metadata-size)", fontWeight: 500 },
        stickyHeader: { backgroundColor: "hsl(var(--card))" },
      } },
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
