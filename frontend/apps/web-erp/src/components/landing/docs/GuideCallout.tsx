import type { ReactNode } from "react";

import type { CalloutVariant } from "@/lib/docs/types";

import { CalloutBadgeIcon } from "./GuideIcons";

interface GuideCalloutProps {
  variant: CalloutVariant;
  title: string;
  children: ReactNode;
}

const VARIANT_STYLES: Record<
  CalloutVariant,
  { container: string; badge: string }
> = {
  tip: {
    container: "border-[#121314]/30 bg-[#f8fcfd]/45",
    badge: "bg-[#121314] text-[#f8fcfd]",
  },
  important: {
    container: "border-[#121314]/45 bg-[#d591fe]/18",
    badge: "bg-[#121314] text-[#d591fe]",
  },
  warning: {
    container: "border-[#121314]/45 bg-[#121314]/[0.07]",
    badge: "bg-[#121314] text-[#f8fcfd]",
  },
  note: {
    container: "border-[#121314]/25 bg-[#121314]/[0.035]",
    badge: "border border-[#121314]/30 bg-[#f8fcfd]/60 text-[#121314]",
  },
  quote: {
    container: "border-[#121314]/22 bg-[#121314]/[0.03]",
    badge: "border border-[#121314]/25 bg-transparent text-[#2c3239]",
  },
};

export function GuideCallout({ variant, title, children }: GuideCalloutProps) {
  const styles = VARIANT_STYLES[variant];

  return (
    <aside
      aria-label={title}
      className={`my-6 border ${styles.container} px-5 py-4 text-[#121314]`}
    >
      <div className="mb-2.5 flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.08em] uppercase ${styles.badge}`}
        >
          <CalloutBadgeIcon variant={variant} className="h-3 w-3" />
          {title}
        </span>
      </div>
      <div className="space-y-2.5 text-[15px] leading-[1.68] text-[#121314]/90">
        {children}
      </div>
    </aside>
  );
}
