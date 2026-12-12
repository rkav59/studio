import type { ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function RecordMenuButton({ label, disabled }: { label: string; disabled?: boolean }) {
  return (
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} disabled={disabled}>
        <MoreHorizontal aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
  );
}

export function RecordMenu({ label, children, disabled }: { label: string; children: ReactNode; disabled?: boolean }) {
  return (
    <DropdownMenu>
      <RecordMenuButton label={label} disabled={disabled} />
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
