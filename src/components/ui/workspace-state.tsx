import React, { type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

const appearances = {
  empty: { icon: Inbox, iconClass: "text-muted-foreground" },
  error: { icon: AlertCircle, iconClass: "text-destructive" },
  success: { icon: CheckCircle2, iconClass: "text-green-700 dark:text-green-400" },
};

export function WorkspaceState({
  title, description, action, tone = "empty", className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  tone?: keyof typeof appearances;
  className?: string;
}) {
  const { icon: Icon, iconClass } = appearances[tone];
  return <div className={cn("flex min-w-0 items-start gap-3 rounded-lg bg-muted/50 px-3 py-3 sm:px-4", className)}>
    <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", iconClass)} />
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <div role={tone === "error" ? "alert" : tone === "success" ? "status" : undefined}>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-1.5 flex flex-wrap items-center gap-x-3">{action}</div>}
    </div>
  </div>;
}
