"use client";

import { Search, X } from "lucide-react";
import type { KeyboardEvent, RefObject } from "react";

interface CatalogSearchBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  placeholder: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onClear: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
}

export function CatalogSearchBar({
  inputRef,
  value,
  placeholder,
  autoFocus = true,
  onChange,
  onClear,
  onKeyDown,
}: CatalogSearchBarProps) {
  return (
    <div className="relative flex items-center">
      <label htmlFor="pos-barcode-search" className="sr-only">
        {placeholder}
      </label>
      <Search className="pointer-events-none absolute left-3.5 size-4 text-muted" aria-hidden />
      <input
        id="pos-barcode-search"
        ref={inputRef}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        className="min-h-12 w-full rounded-xl border border-line-strong bg-surface pr-11 pl-10 text-sm text-ink shadow-[var(--shadow-card)] transition placeholder:text-muted/80 focus:border-accent focus:ring-2 focus:ring-accent-soft focus:outline-none sm:pr-20"
      />
      <div className="absolute right-3 flex items-center gap-1.5">
        {value ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Bersihkan pencarian"
            className="inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        ) : null}
        <kbd className="hidden rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-muted sm:inline">
          F2
        </kbd>
      </div>
    </div>
  );
}
