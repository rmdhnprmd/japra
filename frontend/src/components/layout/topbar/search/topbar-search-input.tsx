"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopbarSearchInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  className?: string;
}

export const TopbarSearchInput = React.forwardRef<
  HTMLInputElement,
  TopbarSearchInputProps
>(({ className, placeholder = "Search anything…", ...props }, ref) => {
  return (
    <>
      <Search
        aria-hidden="true"
        className="w-[13px] h-[13px] text-[#737373] dark:text-[#A3A3A3] shrink-0"
      />
      <input
        ref={ref}
        type="text"
        aria-label="Pencarian"
        placeholder={placeholder}
        className={cn(
          "w-full text-[12px]/[normal] font-sans font-normal text-[#0A0A0A] dark:text-[#FAFAFA] placeholder:text-[#737373] dark:placeholder:text-[#A3A3A3] bg-transparent outline-none min-w-0",
          className
        )}
        {...props}
      />
    </>
  );
});

TopbarSearchInput.displayName = "TopbarSearchInput";

