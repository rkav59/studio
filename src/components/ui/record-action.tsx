import * as React from "react";
import { Download, Pencil, Trash2 } from "lucide-react";

import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const icons = { edit: Pencil, delete: Trash2, download: Download };

type RecordActionProps = Omit<ButtonProps, "asChild" | "children" | "size" | "variant"> & {
  action: keyof typeof icons;
  label: string;
};

/** The ref and event props also support Radix confirmation triggers. */
export const RecordAction = React.forwardRef<HTMLButtonElement, RecordActionProps>(
  ({ action, label, className, loading, ...props }, ref) => {
    const Icon = icons[action];
    return (
      <Button
        ref={ref}
        type="button"
        variant="ghost"
        size="icon"
        aria-label={label}
        title={label}
        className={cn(action === "delete" && "text-destructive", className)}
        loading={loading}
        {...props}
      >
        {!loading && <Icon aria-hidden="true" />}
      </Button>
    );
  },
);
RecordAction.displayName = "RecordAction";
