import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
  success: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
  warning: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  critical: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
};

const statusTones: ReadonlyMap<string, keyof typeof tones> = new Map([
  ["open", "info"], ["planned", "info"], ["accepted", "info"],
  ["in progress", "warning"], ["awaiting review", "warning"], ["on hold", "warning"],
  ["under investigation", "warning"], ["actions pending", "warning"],
  ["ongoing", "info"], ["completed", "success"], ["closed", "neutral"],
  ["active", "success"], ["mitigated", "success"], ["overdue", "critical"],
  ["outside limit", "critical"], ["cancelled", "neutral"],
]);

export function StatusBadge({ children, tone }: { children: string; tone?: keyof typeof tones }) {
  const key = children.trim().toLowerCase().replaceAll("_", " ");
  return <span className={cn("inline-block max-w-full rounded-full px-2 py-1 text-xs font-semibold break-words", tones[tone ?? statusTones.get(key) ?? "neutral"])}>{children}</span>;
}
