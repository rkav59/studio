import { fieldControlClass } from "./field-styles";
import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        inputMode={type === "number" && props.min !== undefined && Number(props.min) >= 0 ? "decimal" : undefined}
        className={cn(
          fieldControlClass,
          "h-11 file:border-0 file:bg-transparent file:text-sm file:font-medium",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
