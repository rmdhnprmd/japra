import type { ReactNode } from "react";
import { HoloCard } from "@/components/ui/HoloCard";
import { cn } from "@/lib/utils";

interface ShowcaseFeatureCardProps {
  eyebrow: string;
  headerRight?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Primary upper showcase HoloCard with standardized monospace eyebrow header. */
export function ShowcaseFeatureCard({
  eyebrow,
  headerRight,
  className = "w-[82%]",
  children,
}: ShowcaseFeatureCardProps) {
  return (
    <HoloCard className={cn("auth-card-enter", className)} surfaceClassName="shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] font-semibold tracking-wide text-muted">
          {eyebrow}
        </span>
        {headerRight}
      </div>
      {children}
    </HoloCard>
  );
}
