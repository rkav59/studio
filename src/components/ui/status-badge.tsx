import React, { type ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-primary/[0.12] text-[var(--status-info-ink)]",
  success: "bg-[color-mix(in_srgb,var(--status-success-tint)_12%,transparent)] text-[var(--status-success-ink)]",
  warning: "bg-[color-mix(in_srgb,var(--status-warning-tint)_12%,transparent)] text-[var(--status-warning-ink)]",
  critical: "bg-[color-mix(in_srgb,var(--status-critical-tint)_12%,transparent)] text-[var(--status-critical-ink)]",
};

const statusTones: ReadonlyMap<string, keyof typeof tones> = new Map([
  ["on target", "success"], ["above target", "warning"], ["below target", "warning"],
  ["gap", "critical"], ["deferred", "neutral"], ["complete", "success"], ["enabled", "success"],
  ["pending handover", "warning"], ["onboarding", "info"],
  ["open", "info"], ["planned", "info"], ["accepted", "info"],
  ["in progress", "warning"], ["awaiting review", "warning"], ["on hold", "warning"],
  ["under investigation", "warning"], ["actions pending", "warning"],
  ["ongoing", "info"], ["completed", "success"], ["closed", "neutral"],
  ["active", "success"], ["mitigated", "success"], ["overdue", "critical"],
  ["outside limit", "critical"], ["cancelled", "neutral"],
  ["valid", "success"], ["approved", "success"], ["available", "success"], ["operational", "success"],
  ["pass", "success"], ["satisfactory", "success"], ["compliant", "success"], ["issued", "info"],
  ["pending", "warning"], ["requested", "warning"], ["draft", "neutral"], ["requires review", "warning"],
  ["under inspection", "warning"], ["awaiting repair", "warning"], ["awaiting replacement", "warning"],
  ["requires repair", "critical"], ["requires maintenance", "warning"], ["requires refill", "warning"],
  ["action pending", "warning"], ["needs improvement", "warning"], ["expiring soon", "warning"],
  ["requires renewal", "warning"], ["expired", "critical"], ["discarded", "critical"],
  ["to be replaced", "critical"], ["out of service", "critical"], ["rejected", "critical"],
  ["fail", "critical"], ["unsatisfactory", "critical"], ["non-compliant", "critical"],
]);

export function StatusBadge({ children, icon, tone }: { children: string | undefined | null; icon?: ReactNode; tone?: keyof typeof tones }) {
  const label = children?.trim() || "Not recorded";
  const key = label.toLowerCase().replaceAll("_", " ");
  return <span className={cn("inline-flex max-w-full items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold break-words", tones[tone ?? statusTones.get(key) ?? "neutral"])}>
      {icon && <span aria-hidden="true">{icon}</span>}
      {label}
    </span>;
}
