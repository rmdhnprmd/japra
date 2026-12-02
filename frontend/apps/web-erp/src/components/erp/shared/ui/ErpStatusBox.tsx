import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ErpStatusBoxProps {
  message: ReactNode;
  variant?: "card" | "dashed";
  className?: string;
}

export function ErpStatusBox({
  message,
  variant = "card",
  className,
}: ErpStatusBoxProps) {
  const variantClass =
    variant === "dashed"
      ? "rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted"
      : "rounded-[20px] border border-line bg-surface p-8 text-center text-xs text-muted shadow-[var(--shadow-card)]";
  return <div className={cn(variantClass, className)}>{message}</div>;
}
