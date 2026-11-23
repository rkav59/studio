"use client";

import { cn } from "@/lib/utils";

type ThinkingBarProps = { label?: string; className?: string };

export function ThinkingBar({ label = "SHEiQpro is thinking…", className }: ThinkingBarProps) {
  return (
    <div className={cn("w-full space-y-2", className)} role="status" aria-label={label} aria-live="polite">
      <div className="flex items-center gap-2 text-sm font-medium text-primary">
        <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
        <span>{label}</span>
      </div>
      <div aria-hidden="true" className="relative h-1.5 w-full overflow-hidden rounded-full bg-primary/15">
        <span className="thinking-bar-indicator absolute inset-y-0 w-2/5 rounded-full bg-primary" />
      </div>
      <style jsx>{`
        @keyframes thinking-bar-slide {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(260%); }
        }
        .thinking-bar-indicator { animation: thinking-bar-slide 1.35s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .thinking-bar-indicator { animation: none; left: 0; width: 100%; opacity: .45; }
        }
      `}</style>
    </div>
  );
}
