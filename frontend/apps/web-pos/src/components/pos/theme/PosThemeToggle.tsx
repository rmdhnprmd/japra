"use client";

import { cn } from "@japra/ui";
import { Moon, Sun } from "lucide-react";
import { usePosTheme } from "./PosThemeProvider";

interface PosThemeToggleProps {
  variant?: "icon" | "segmented";
  className?: string;
}

export function PosThemeToggle({ variant = "icon", className }: PosThemeToggleProps) {
  const { theme, setTheme, toggleTheme } = usePosTheme();
  const isDark = theme === "dark";

  if (variant === "segmented") {
    return (
      <div
        role="group"
        aria-label="Pilih tema layar"
        className={cn(
          "grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1 text-xs",
          className,
        )}
      >
        <button
          type="button"
          onClick={() => setTheme("light")}
          aria-pressed={!isDark}
          className={cn(
            "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium transition active:scale-[0.98]",
            !isDark
              ? "bg-surface text-ink shadow-xs ring-1 ring-line"
              : "text-muted hover:text-ink",
          )}
        >
          <Sun className="size-3.5 shrink-0" aria-hidden />
          <span>Terang</span>
        </button>
        <button
          type="button"
          onClick={() => setTheme("dark")}
          aria-pressed={isDark}
          className={cn(
            "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium transition active:scale-[0.98]",
            isDark
              ? "bg-surface text-ink shadow-xs ring-1 ring-line"
              : "text-muted hover:text-ink",
          )}
        >
          <Moon className="size-3.5 shrink-0" aria-hidden />
          <span>Gelap</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Aktifkan Mode Terang" : "Aktifkan Mode Gelap"}
      aria-label={isDark ? "Aktifkan Mode Terang" : "Aktifkan Mode Gelap"}
      className={cn(
        "inline-flex size-11 items-center justify-center rounded-xl border border-line bg-surface-2/75 text-muted transition hover:border-line-strong hover:bg-surface-2 hover:text-ink active:scale-[0.97]",
        className,
      )}
    >
      {isDark ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </button>
  );
}
