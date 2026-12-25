import React, { type ReactNode } from "react";
import { SheiqproLogo } from "@/components/icons/sheiqpro-logo";

export function DocumentHeading({ category, title, children }: { category: string; title: string; children?: ReactNode }) {
  return <header className="space-y-3 border-b border-border pb-4 sm:pb-5">
    <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
      <SheiqproLogo alt="" className="size-5 shrink-0 object-contain" />
      <span className="text-foreground">SHEiQpro</span>
      <span aria-hidden="true">·</span>
      <span>{category}</span>
    </p>
    <h2 className="type-title whitespace-pre-wrap [overflow-wrap:anywhere]">{title}</h2>
    {children && <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">{children}</dl>}
  </header>;
}
