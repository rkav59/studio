import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { Input } from "./input";
import { cn } from "@/lib/utils";

type SearchFieldProps = Omit<ComponentProps<typeof Input>, "type"> & { containerClassName?: string };

export function SearchField({ containerClassName, className, ...props }: SearchFieldProps) {
  return (
    <div className={cn("relative min-w-0", containerClassName)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-[1] size-4 -translate-y-1/2 text-muted-foreground" />
      <Input {...props} type="search" className={cn("pl-9", className)} />
    </div>
  );
}
