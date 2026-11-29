import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AuthHeroBackdropProps {
  as?: "div" | "main";
  className?: string;
  gradientClassName?: string;
  children: ReactNode;
}

/** Shared `.erp-theme` container and hero gradient layer across auth workspaces. */
export function AuthHeroBackdrop({
  as: Tag = "div",
  className,
  gradientClassName,
  children,
}: AuthHeroBackdropProps) {
  return (
    <Tag className={cn("erp-theme relative isolate bg-bg text-ink", className)}>
      <div
        aria-hidden
        className={cn("pointer-events-none absolute inset-0 -z-10", gradientClassName)}
        style={{ backgroundImage: "var(--erp-hero-gradient)" }}
      />
      {children}
    </Tag>
  );
}
