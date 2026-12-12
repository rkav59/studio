import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "ui-button relative inline-flex min-w-0 max-w-full shrink-0 items-center justify-center gap-2 whitespace-normal rounded-[10px] text-center text-sm font-semibold leading-5 ring-offset-background transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[hsl(var(--action-hover))] active:bg-[hsl(var(--action-active))]",
        destructive: "bg-red-700 text-white hover:bg-red-800 active:bg-red-900",
        outline: "border border-slate-400 bg-card text-foreground hover:bg-blue-50 hover:text-blue-900 active:bg-blue-100 dark:hover:bg-slate-700 dark:hover:text-white",
        secondary: "bg-blue-100 text-blue-900 hover:bg-blue-200 active:bg-blue-300 dark:bg-blue-900 dark:text-white dark:hover:bg-blue-800",
        ghost: "text-foreground hover:bg-blue-100 hover:text-blue-900 active:bg-blue-200 dark:hover:bg-slate-700 dark:hover:text-white",
        link: "text-primary underline underline-offset-4 hover:decoration-2",
      },
      size: {
        default: "min-h-12 px-6 py-3",
        sm: "min-h-12 px-6 py-3",
        lg: "min-h-12 px-6 py-3",
        icon: "h-12 w-12 shrink-0 p-0",
        xs: "min-h-12 px-6 py-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  done?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, done = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        data-state={loading ? "loading" : done ? "done" : undefined}
        {...props}
      >
        {asChild ? children : (
          <>
            {loading && <span className="skeleton-shimmer h-4 w-4 shrink-0 rounded-sm" aria-hidden="true" />}
            {children}
            {done && <span className="inline-flex items-center gap-1" role="status"><span aria-hidden="true">✓</span> Done</span>}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
