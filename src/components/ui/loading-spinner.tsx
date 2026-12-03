import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type LoadingSpinnerProps = Omit<ComponentProps<"span">, "children"> & {
  size?: number;
  label?: string;
};

/** The supplied animation, shared by page and action loading states. */
export function LoadingSpinner({ className, size = 48, label = "Loading", style, ...props }: LoadingSpinnerProps) {
  const decorative = props["aria-hidden"] === true || props["aria-hidden"] === "true";
  return (
    <span
      role={decorative ? undefined : "status"}
      aria-label={decorative ? undefined : label}
      className={cn("app-loading-spinner", className)}
      style={{ width: size, height: size, ...style }}
      {...props}
    >
      {/* Native images preserve SVG animation without JavaScript or layout shifts. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/loading.svg" width={size} height={size} alt="" aria-hidden="true" className="app-loading-spinner-animated" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/loading-static.svg" width={size} height={size} alt="" aria-hidden="true" className="app-loading-spinner-static" />
    </span>
  );
}
