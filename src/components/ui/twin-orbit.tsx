import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function TwinOrbit({ className, ...props }: ComponentProps<"span">) {
  return (
    <>
      <style>{`
        @keyframes loading-ui-twin-orbit-rotate {
          100% { transform: rotate(360deg) translate(155%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .loading-ui-twin-orbit-dot { animation: none !important; }
        }
      `}</style>
      <span
        role="status"
        className={cn("relative inline-block aspect-square rounded-full bg-current", className)}
        {...props}
      >
        <span
          aria-hidden="true"
          className="loading-ui-twin-orbit-dot absolute inset-0 rounded-full bg-current"
          style={{
            transform: "rotate(0deg) translate(155%)",
            animation: "loading-ui-twin-orbit-rotate var(--duration, 1s) ease infinite",
          }}
        />
        <span
          aria-hidden="true"
          className="loading-ui-twin-orbit-dot absolute inset-0 rounded-full bg-current"
          style={{
            transform: "rotate(0deg) translate(155%)",
            animation: "loading-ui-twin-orbit-rotate var(--duration, 1s) ease infinite",
            animationDelay: "calc(var(--duration, 1s) / 2)",
          }}
        />
        <span className="sr-only">Loading</span>
      </span>
    </>
  );
}

export { TwinOrbit };
