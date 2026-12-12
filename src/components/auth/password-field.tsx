"use client";

import { Eye, EyeOff } from "lucide-react";
import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";

type PasswordFieldProps = ComponentProps<typeof Input> & {
  visible: boolean;
  onToggle: () => void;
};

export function PasswordField({ visible, onToggle, ...props }: PasswordFieldProps) {
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="h-12 pr-12" />
      <button type="button" aria-label={visible ? "Hide password" : "Show password"}
        onClick={onToggle} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-md text-muted-foreground focus-visible:ring-2">
        <Icon aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
