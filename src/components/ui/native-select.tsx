import * as React from "react";
import { cn } from "@/lib/utils";

export const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select">>(
  ({ className, ...props }, ref) => (
    <select {...props} ref={ref} className={cn("form-select ui-select focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)} />
  ),
);
NativeSelect.displayName = "NativeSelect";
