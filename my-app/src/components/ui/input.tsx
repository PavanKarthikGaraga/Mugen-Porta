import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full px-3 py-2 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground rounded-lg border border-gray-200 bg-white text-gray-900 text-base transition-[border-color,box-shadow] placeholder:text-gray-400 hover:border-gray-300 focus-visible:outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 aria-invalid:border-red-500 aria-invalid:ring-2 aria-invalid:ring-red-500/15 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 md:text-sm",
          className
        )}
        ref={ref}
        {...props} />
    );
  })
Input.displayName = "Input"

export { Input }
