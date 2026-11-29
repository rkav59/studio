import * as React from "react";
import { cn } from "@/lib/utils";

/** Shared page title for module, record and form screens. */
export function PageHeading({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h1 {...props} className={cn(className, "type-display min-w-0 [overflow-wrap:anywhere]")} />;
}
