"use client";

import gsap from "gsap";
import {
  AlertTriangle,
  Blocks,
  FileSearch,
  KeyRound,
  PauseOctagon,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErpAlertMotionExplainer } from "./ErpAlertMotionExplainer";
import {
  ERP_ALERT_PRESETS,
  type ErpAlertDetailItem,
  type ErpAlertExplainerStep,
  type ErpAlertTone,
  type ErpAlertVariant,
} from "./ErpAlertScene.types";

const VARIANT_ICON: Record<ErpAlertVariant, LucideIcon> = {
  "sod-policy": ShieldAlert,
  "tenant-admin": ShieldCheck,
  permission: KeyRound,
  module: Blocks,
  "not-found": FileSearch,
  conflict: AlertTriangle,
  "session-unavailable": WifiOff,
  suspended: PauseOctagon,
};

const TONE_STYLES: Record<
  ErpAlertTone,
  {
    iconWrap: string;
    topLine: string;
  }
> = {
  warning: {
    iconWrap: "bg-tint-peach text-[var(--tint-ink-peach)] ring-1 ring-warning/25",
    topLine: "from-transparent via-warning/75 to-transparent",
  },
  danger: {
    iconWrap: "bg-danger-soft text-danger-ink ring-1 ring-danger-border",
    topLine: "from-transparent via-danger/80 to-transparent",
  },
  lavender: {
    iconWrap: "bg-tint-lavender text-[var(--tint-ink-lavender)] ring-1 ring-accent/30",
    topLine: "from-transparent via-accent/80 to-transparent",
  },
  sky: {
    iconWrap: "bg-tint-sky text-[var(--tint-ink-sky)] ring-1 ring-[var(--erp-sky)]/30",
    topLine: "from-transparent via-[var(--erp-sky)]/80 to-transparent",
  },
};

export type ErpAlertPlacement = "page" | "section" | "viewport";

export interface ErpAlertSceneProps {
  variant: ErpAlertVariant;
  tone?: ErpAlertTone;
  title?: string;
  description?: string;
  details?: readonly ErpAlertDetailItem[];
  steps?: readonly [ErpAlertExplainerStep, ErpAlertExplainerStep, ErpAlertExplainerStep];
  actions?: ReactNode;
  children?: ReactNode;
  /**
   * Controls centering & vertical spacing:
   * - `"page"` (default): optically centered inside the ERP workspace main area.
   * - `"section"`: centered below an existing page header (e.g. document not-found).
   * - `"viewport"`: full-viewport centered outside the ERP shell (same as `fullViewport`).
   */
  placement?: ErpAlertPlacement;
  fullViewport?: boolean;
  className?: string;
}

/**
 * Reusable ERP warning, access-guard, not-found, and session-status surface
 * paired with a GSAP-choreographed geometric motion explainer.
 */
export function ErpAlertScene({
  variant,
  tone,
  title,
  description,
  details,
  steps,
  actions,
  children,
  placement,
  fullViewport = false,
  className,
}: ErpAlertSceneProps) {
  const preset = ERP_ALERT_PRESETS[variant];
  const resolvedTone = tone ?? preset.tone;
  const toneStyle = TONE_STYLES[resolvedTone];
  const Icon = VARIANT_ICON[variant];
  const resolvedPlacement: ErpAlertPlacement = fullViewport ? "viewport" : (placement ?? "page");
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.from(".erp-alert-reveal", {
        y: 12,
        opacity: 0,
        duration: 0.55,
        stagger: 0.06,
        ease: "expo.out",
        clearProps: "transform,opacity",
      });
    }, el);

    return () => ctx.revert();
  }, [variant]);

  const card = (
    <section
      ref={rootRef}
      role="status"
      aria-live="polite"
      className={cn(
        "relative w-full max-w-[980px] overflow-hidden rounded-[22px] border border-line bg-surface shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {/* Precision semantic top hairline */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r",
          toneStyle.topLine,
        )}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Editorial Copy, Live Diagnostics & Recovery Actions */}
        <div className="flex flex-col justify-between gap-6 p-5 sm:gap-7 sm:p-8 lg:col-span-6 lg:p-10">
          <div className="space-y-5">
            <div
              className={cn(
                "erp-alert-reveal inline-flex size-11 items-center justify-center rounded-[13px]",
                toneStyle.iconWrap,
              )}
            >
              <Icon className="size-5" aria-hidden />
            </div>

            <div className="erp-alert-reveal space-y-2.5">
              <h1 className="font-display text-[21px] font-semibold leading-[1.2] tracking-[-0.025em] text-ink text-balance sm:text-[26px]">
                {title ?? preset.defaultTitle}
              </h1>
              <p className="max-w-[52ch] text-[13.5px] leading-relaxed text-muted">
                {description ?? preset.defaultDescription}
              </p>
            </div>

            {children ? <div className="erp-alert-reveal">{children}</div> : null}

            {details && details.length > 0 ? (
              <dl className="erp-alert-reveal divide-y divide-line border-y border-line">
                {details.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-baseline justify-between gap-4 py-2.5 text-xs"
                  >
                    <dt className="shrink-0 font-medium text-muted">{item.label}</dt>
                    <dd
                      className={cn(
                        "min-w-0 truncate text-right font-medium text-ink",
                        item.mono && "font-mono text-[11.5px]",
                      )}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>

          {actions ? (
            <div className="erp-alert-reveal flex flex-wrap items-center gap-2.5 pt-1">
              {actions}
            </div>
          ) : null}
        </div>

        {/* Right: GSAP Motion Explainer Stage */}
        <div
          className="erp-alert-reveal border-t border-line bg-surface-2/65 lg:col-span-6 lg:border-t-0 lg:border-l"
          style={{ contain: "layout style paint" }}
        >
          <ErpAlertMotionExplainer variant={variant} tone={resolvedTone} steps={steps} />
        </div>
      </div>
    </section>
  );

  if (resolvedPlacement === "viewport") {
    return (
      <div className="flex min-h-svh w-full items-center justify-center bg-bg px-4 py-8 text-ink sm:px-6 sm:py-10">
        {card}
      </div>
    );
  }

  if (resolvedPlacement === "section") {
    return (
      <div className="flex min-h-[calc(100svh-17rem)] w-full items-center justify-center py-4 sm:py-8">
        {card}
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100svh-11rem)] w-full items-center justify-center py-6 sm:py-10 lg:min-h-[calc(100svh-8.5rem)] lg:pt-6 lg:pb-12">
      {card}
    </div>
  );
}
