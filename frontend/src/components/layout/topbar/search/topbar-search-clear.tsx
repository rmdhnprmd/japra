"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopbarSearchClearProps {
  onClear: () => void;
  className?: string;
}

export function TopbarSearchClear({
  onClear,
  className,
}: TopbarSearchClearProps) {
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label="Bersihkan pencarian"
      className={cn(
        "text-[#737373] dark:text-[#A3A3A3] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] transition-colors p-0.5 rounded cursor-pointer shrink-0",
        className
      )}
    >
      <X className="w-3 h-3" />
    </button>
  );
}

