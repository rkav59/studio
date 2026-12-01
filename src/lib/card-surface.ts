// Shared by MUI cards and dashboard surfaces; CSS variables also style legacy .ui-card/.app-card panels.
export const cardSurfaceSx = {
  border: 0,
  boxShadow: "var(--app-card-shadow)",
  transition: "transform 160ms ease, box-shadow 160ms ease",
  "@media (hover: hover) and (pointer: fine)": {
    "&:hover": { transform: "translateY(-3px)", boxShadow: "var(--app-card-shadow-hover)" },
  },
  "@media (prefers-reduced-motion: reduce)": {
    transition: "none", "&:hover": { transform: "none" },
  },
};
