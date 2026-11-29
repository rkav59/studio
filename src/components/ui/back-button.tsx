"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type BackButtonProps = Omit<ButtonProps, "asChild" | "children" | "variant" | "size"> & {
  href?: string;
  label?: string;
};

/** A real button everywhere; explicit handlers preserve form cancellation guards. */
export function BackButton({ href, label = "Back", onClick, className, ...props }: BackButtonProps) {
  const router = useRouter();
  return <Button {...props} type="button" variant="outline"
    className={cn("max-w-full whitespace-normal", className)}
    onClick={event => { if (onClick) onClick(event); else if (href) router.push(href); }}>
    <ArrowLeft aria-hidden="true" /><span>{label}</span>
  </Button>;
}
