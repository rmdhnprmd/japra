"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const VARIANT_CLASSES = {
  default: "rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]",
  glass:
    "rounded-[22px] border border-line bg-[var(--glass-strong)] p-7 shadow-[var(--shadow-card)] backdrop-blur-xl",
} as const;

interface AuthCardProps {
  children: ReactNode;
  variant?: keyof typeof VARIANT_CLASSES;
  className?: string;
  role?: string;
  ariaLabel?: string;
}

/** Elevated surface card shared across MFA, handoff, routing, and console login views. */
export function AuthCard({
  children,
  variant = "default",
  className,
  role,
  ariaLabel,
}: AuthCardProps) {
  return (
    <div role={role} aria-label={ariaLabel} className={cn(VARIANT_CLASSES[variant], className)}>
      {children}
    </div>
  );
}
