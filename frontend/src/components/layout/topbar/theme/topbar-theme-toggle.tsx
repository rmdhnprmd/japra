"use client";

import * as React from "react";
import { Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TopbarThemeToggleProps } from "./types";

export function TopbarThemeToggle({
  isDarkMode = false,
  onToggle,
  onToggleDarkMode,
  className,
}: TopbarThemeToggleProps) {
  const handleToggle = onToggle ?? onToggleDarkMode;
  if (!handleToggle) return null;

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDarkMode ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
      title={isDarkMode ? "Mode Terang" : "Mode Gelap"}
      className={cn(
        "w-[36px] h-[36px] sm:w-[32px] sm:h-[32px] rounded-[8px] flex items-center justify-center bg-background outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] text-[#737373] dark:text-[#A3A3A3] hover:bg-[#F5F5F5] dark:hover:bg-[#262626] active:scale-95 transition-all cursor-pointer touch-manipulation",
        className
      )}
    >
      {isDarkMode ? (
        <Sun className="w-[16px] h-[16px] sm:w-[14px] sm:h-[14px] text-amber-500 transition-transform duration-200 rotate-0 hover:rotate-45" />
      ) : (
        <Moon className="w-[16px] h-[16px] sm:w-[14px] sm:h-[14px] transition-transform duration-200 -rotate-12 hover:rotate-0" />
      )}
    </button>
  );
}

