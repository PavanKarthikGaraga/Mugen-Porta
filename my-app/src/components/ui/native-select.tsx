import * as React from "react"
import { FiChevronDown } from "react-icons/fi"

import { cn } from "@/lib/utils"

/** A plain <select> styled like Input: best on phones and for long lists. */
const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select">>(
  ({ className, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        className={cn(
          "h-10 w-full cursor-pointer appearance-none truncate pl-3 pr-9 rounded-lg border border-gray-200 bg-white text-gray-900 text-base transition-[border-color,box-shadow] placeholder:text-gray-400 hover:border-gray-300 focus-visible:outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 aria-invalid:border-red-500 aria-invalid:ring-2 aria-invalid:ring-red-500/15 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 md:text-sm",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <FiChevronDown aria-hidden size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
    </div>
  )
)
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
