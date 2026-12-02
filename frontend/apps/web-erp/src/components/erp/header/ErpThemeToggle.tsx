"use client";

import { useErpTheme } from "@/components/erp/ErpThemeProvider";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";

interface ErpThemeToggleProps {
  variant?: "bordered" | "ghost";
}

export function ErpThemeToggle({ variant = "bordered" }: ErpThemeToggleProps) {
  const { theme, toggleTheme } = useErpTheme();
  const isDark = theme === "dark";

  const variantClass =
    variant === "ghost"
      ? "text-ink/80 hover:bg-surface hover:text-ink"
      : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink";

  return (
    <ErpButton
      variant={variant === "ghost" ? "ghost" : "secondary"}
      rounded="xl"
      onClick={toggleTheme}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className={`size-8 p-0 ${variantClass}`}
    >
      <ErpSolidIcon name={isDark ? "sun" : "moon"} solid className="size-3.5" />
    </ErpButton>
  );
}
