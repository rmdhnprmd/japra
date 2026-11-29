"use client";

import { useErpTheme } from "@/components/erp/ErpThemeProvider";
import { ErpSolidIcon } from "@/components/erp/shared/ErpSolidIcon";

interface ErpThemeToggleProps {
  variant?: "bordered" | "ghost";
}

export function ErpThemeToggle({ variant = "bordered" }: ErpThemeToggleProps) {
  const { theme, toggleTheme } = useErpTheme();
  const isDark = theme === "dark";

  const variantClass =
    variant === "ghost"
      ? "text-ink/80 hover:bg-surface hover:text-ink"
      : "border border-line bg-surface text-muted hover:border-line-strong hover:text-ink";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className={`inline-flex size-8 items-center justify-center rounded-xl transition ${variantClass}`}
    >
      <ErpSolidIcon name={isDark ? "sun" : "moon"} solid className="size-3.5" />
    </button>
  );
}
