"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Box, Button, Chip, Skeleton, Stack, Typography } from "@mui/material";
import { AssignmentLateOutlined } from "@mui/icons-material";
import { alpha, type Theme } from "@mui/material/styles";
import { actionDueLabel, type HubActionItem, type HubActionUrgency } from "@/lib/hub-actions";

const wrap = { overflowWrap: "anywhere" } as const;
const urgencyLabel: Record<HubActionUrgency, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };
const urgencyColor = (urgency: HubActionUrgency): "error" | "warning" | "info" => urgency === "critical" ? "error" : urgency === "low" ? "info" : "warning";
const urgencyTone = (theme: Theme, urgency: HubActionUrgency) => urgency === "critical" ? theme.palette.error.main
  : urgency === "high" ? theme.palette.warning.dark
    : urgency === "medium" ? theme.palette.warning.main
      : theme.palette.info.main;
const urgencyFill = (urgency: HubActionUrgency) => urgency === "critical" ? 0.14 : urgency === "high" ? 0.1 : urgency === "medium" ? 0.06 : 0.05;

export function HubActionQueue({ items, isPending, isError, warningCount = 0, onRetry, onNavigate }: {
  items: HubActionItem[];
  isPending: boolean;
  isError: boolean;
  warningCount?: number;
  onRetry: () => void;
  onNavigate?: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const visibleItems = showAll ? items : items.slice(0, 5);

  return <Box component="section" aria-label="Items requiring your action or approval">
    <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
      <Typography component="h3" sx={{ fontWeight: 750, fontSize: 14 }}>
        <AssignmentLateOutlined sx={{ fontSize: 18, verticalAlign: "middle", mr: 1 }} />Your action queue
      </Typography>
      {items.length > 0 && <Chip size="small" label={items.length} aria-label={`${items.length} items require your attention`} />}
    </Stack>
    {isPending ? <Stack spacing={1}><Skeleton height={86} /><Skeleton height={86} /></Stack>
      : isError ? <Alert severity="warning" action={<Button color="inherit" size="small" onClick={onRetry}>Retry</Button>}>Your action queue could not be loaded.</Alert>
      : <Stack spacing={1.25}>
        {warningCount ? <Alert severity="info">Some action sources are temporarily unavailable. The available items are shown.</Alert> : null}
        {visibleItems.map(item => {
          const palette = urgencyColor(item.urgency);
          return <Box className="app-card" key={item.id} component={Link} href={item.href} onClick={onNavigate}
            aria-label={`${urgencyLabel[item.urgency]} urgency ${item.kind}: ${item.title}`}
            sx={theme => { const tone = urgencyTone(theme, item.urgency); return ({ display: "block", minHeight: 44, p: 1.5, color: "text.primary", textDecoration: "none",
              border: 1, borderLeft: 4, borderColor: tone, borderRadius: 2,
              bgcolor: alpha(tone, urgencyFill(item.urgency)),
              transition: theme.transitions.create(["background-color", "box-shadow"]),
              "&:hover": { bgcolor: alpha(tone, Math.min(urgencyFill(item.urgency) + 0.07, 0.2)), boxShadow: 1 },
              "&:focus-visible": { outline: `3px solid ${alpha(theme.palette.primary.main, 0.4)}`, outlineOffset: 2 },
            }); }}>
            <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mb: 0.75 }}>
              <Chip size="small" color={palette} variant={item.urgency === "critical" || item.urgency === "high" ? "filled" : "outlined"} label={urgencyLabel[item.urgency]} />
              <Chip size="small" variant="outlined" label={item.kind === "approval" ? "Approval" : "Action"} />
            </Stack>
            <Typography fontWeight={700} fontSize={13} sx={wrap}>{item.title}</Typography>
            <Typography variant="caption" color="text.secondary" component="p" sx={wrap}>{item.context}</Typography>
            <Typography variant="caption" component="p" sx={{ mt: 0.5, fontWeight: 650, color: `${palette}.dark`, ...wrap }}>
              {item.source} · {actionDueLabel(item.dueDate)}
            </Typography>
          </Box>;
        })}
        {!items.length && <Alert severity="success">You have no items awaiting action or approval.</Alert>}
        {items.length > 5 && <Button fullWidth sx={{ minHeight: 44 }} onClick={() => setShowAll(value => !value)} aria-expanded={showAll}>
          {showAll ? "Show fewer items" : `Show all ${items.length} items`}
        </Button>}
        {items.length > 0 && <Typography variant="caption" color="text.secondary">Urgency is based on due dates, issue severity and approval status.</Typography>}
      </Stack>}
  </Box>;
}
