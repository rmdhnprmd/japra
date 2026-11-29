import type { ReactNode } from "react";
import { Quote } from "lucide-react";
import "@/styles/auth.css";
import { DOT_GRID_STYLE } from "@/components/shared/surfaceStyles";
import { cn } from "@/lib/utils";

export interface ShowcaseQuote {
  quote: string;
  initials: string;
  name: string;
  role: string;
}

/** Animated green status pill shared across auth, signup, and onboarding showcases. */
export function LiveStatusPill({ text, className }: { text: string; className?: string }) {
  return (
    <div
      className={cn(
        "relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[12px] font-medium text-muted shadow-xs",
        className,
      )}
    >
      <span className="relative flex size-2 shrink-0" aria-hidden>
        <span className="ping-dot absolute inline-flex size-full animate-ping rounded-full bg-positive opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-positive" />
      </span>
      <span>{text}</span>
    </div>
  );
}

interface ShowcasePanelShellProps {
  ariaLabel: string;
  statusText?: string;
  statusSlot?: ReactNode;
  motionKey?: string;
  quote?: ShowcaseQuote;
  quoteSlot?: ReactNode;
  asideClassName?: string;
  contentClassName?: string;
  children: ReactNode;
}

/** Shared right-hand showcase column layout with dot grid, status pill, animated cards, and quote. */
export function ShowcasePanelShell({
  ariaLabel,
  statusText,
  statusSlot,
  motionKey,
  quote,
  quoteSlot,
  asideClassName,
  contentClassName,
  children,
}: ShowcasePanelShellProps) {
  return (
    <aside
      aria-label={ariaLabel}
      className={cn(
        "relative hidden min-w-0 overflow-hidden rounded-[14px] border border-line bg-[var(--band)] p-9 lg:flex lg:h-full lg:flex-col lg:justify-between",
        asideClassName,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={DOT_GRID_STYLE}
      />

      {statusSlot ?? (statusText ? <LiveStatusPill text={statusText} /> : null)}

      <div
        key={motionKey}
        className={cn(
          "relative z-10 mx-auto my-6 w-full max-w-[540px] space-y-4",
          contentClassName,
        )}
      >
        {children}
      </div>

      {quoteSlot ??
        (quote ? (
          <figure className="relative z-10 space-y-3">
            <Quote className="size-5 text-accent" aria-hidden />
            <blockquote className="text-[15.5px] leading-[1.45] font-medium text-ink">
              {quote.quote}
            </blockquote>
            <figcaption className="flex items-center gap-3 pt-1">
              <span className="flex size-8 items-center justify-center rounded-full border border-line bg-surface-2 font-mono text-[11px] font-semibold text-ink">
                {quote.initials}
              </span>
              <div className="text-left">
                <div className="text-[12.5px] font-semibold text-ink">{quote.name}</div>
                <div className="text-[11.5px] text-muted">{quote.role}</div>
              </div>
            </figcaption>
          </figure>
        ) : null)}
    </aside>
  );
}
