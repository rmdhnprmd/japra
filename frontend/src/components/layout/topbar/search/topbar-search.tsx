"use client";

import * as React from "react";
import { Search, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { TopbarSearchProps } from "./types";
import { TopbarSearchInput } from "./topbar-search-input";
import { TopbarSearchClear } from "./topbar-search-clear";
import { TopbarSearchShortcut } from "./topbar-search-shortcut";
import { useTopbarSearch } from "./use-topbar-search";

export function TopbarSearch({
  placeholder = "Search anything…",
  value,
  onChange,
  onSubmit,
  onOpenCommand,
  className,
}: TopbarSearchProps) {
  const [isMobileOpen, setIsMobileOpen] = React.useState(false);
  const {
    value: currentValue,
    searchInputRef,
    handleChange,
    handleClear,
    handleKeyDown,
  } = useTopbarSearch({
    value,
    onChange,
    onSubmit,
    onOpenCommand,
  });

  const handleMobileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSubmit) {
      onSubmit();
      setIsMobileOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Search Trigger Icon Button */}
      <button
        type="button"
        onClick={() => {
          setIsMobileOpen(true);
          setTimeout(() => searchInputRef.current?.focus(), 50);
        }}
        aria-label="Cari"
        title="Cari"
        className="flex md:hidden min-w-[36px] min-h-[36px] w-9 h-9 items-center justify-center rounded-[8px] text-[#737373] dark:text-[#A3A3A3] hover:text-foreground hover:bg-muted/70 active:scale-95 transition-all cursor-pointer touch-manipulation"
      >
        <Search className="w-[18px] h-[18px]" />
      </button>

      {/* Mobile Full-Width Search Overlay Bar */}
      {isMobileOpen && (
        <div className="fixed inset-x-0 top-0 h-14 z-50 bg-background/98 backdrop-blur-md px-3 flex md:hidden items-center gap-2 border-b border-[#E5E5E5] dark:border-[#FFFFFF1A] shadow-md">
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            aria-label="Tutup pencarian"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#737373] dark:text-[#A3A3A3] hover:text-foreground active:scale-95 transition-all cursor-pointer touch-manipulation"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <form onSubmit={handleMobileSubmit} className="flex-1 flex items-center gap-2">
            <TopbarSearchInput
              ref={searchInputRef}
              value={currentValue}
              onChange={handleChange}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsMobileOpen(false);
                } else {
                  handleKeyDown(e);
                }
              }}
              placeholder={placeholder}
              className="w-full text-[14px]"
            />
            {currentValue && <TopbarSearchClear onClear={handleClear} />}
          </form>
        </div>
      )}

      {/* Desktop & Tablet Search Bar */}
      <div
        className={cn(
          "hidden md:flex w-[160px] lg:w-[220px] focus-within:w-[200px] lg:focus-within:w-[240px] h-[32px] items-center gap-[8px] px-[10px] rounded-[8px] bg-background outline outline-1 outline-[#E5E5E5] dark:outline-[#FFFFFF1A] -outline-offset-[0.5px] focus-within:ring-1 focus-within:ring-foreground/20 transition-all",
          className
        )}
      >
        <TopbarSearchInput
          ref={searchInputRef}
          value={currentValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />

        {currentValue ? (
          <TopbarSearchClear onClear={handleClear} />
        ) : (
          <TopbarSearchShortcut onClick={onOpenCommand} />
        )}
      </div>
    </>
  );
}

