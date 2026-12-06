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
import {
  OversightCardHeader,
  OversightCardShell,
  OversightDetailList,
  OversightNoteBox,
} from "@/components/shared/OversightCardPrimitives";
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

export type ErpAlertPlacement = "page" | "section" | "viewport";

export interface ErpAlertSceneProps {
  variant: ErpAlertVariant;
  tone?: ErpAlertTone;
  badgeLabel?: string;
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
 * built on shared OversightCardPrimitives paired with a GSAP-choreographed motion explainer.
 */
export function ErpAlertScene({
  variant,
  tone,
  badgeLabel,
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
  const Icon = VARIANT_ICON[variant];
  const resolvedPlacement: ErpAlertPlacement = fullViewport ? "viewport" : (placement ?? "page");
  const rootRef = useRef<HTMLDivElement & HTMLElement>(null);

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
    <OversightCardShell
      as="section"
      cardRef={rootRef}
      role="status"
      aria-live="polite"
      tone={resolvedTone}
      frosted={false}
      className={cn(
        "max-w-[980px]",
        resolvedPlacement === "viewport" && "bg-[var(--glass-strong)]",
        className,
      )}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left column: Shared Oversight card anatomy (Header + Stacked Metadata + Note + Actions) */}
        <div className="flex min-w-0 flex-col justify-between p-6 sm:p-8 lg:col-span-6">
          <div>
            <OversightCardHeader
              icon={Icon}
              badgeLabel={badgeLabel ?? preset.badgeLabel}
              title={title ?? preset.defaultTitle}
              tone={resolvedTone}
              headingAs={resolvedPlacement === "section" ? "h2" : "h1"}
              className="erp-alert-reveal"
            />

            <div className="mt-5 space-y-4 text-xs">
              {details && details.length > 0 ? (
                <OversightDetailList
                  items={details}
                  columns={1}
                  className="erp-alert-reveal"
                />
              ) : null}

              <OversightNoteBox className="erp-alert-reveal">
                {description ?? preset.defaultDescription}
              </OversightNoteBox>

              {children ? <div className="erp-alert-reveal">{children}</div> : null}
            </div>
          </div>

          {actions ? (
            <div className="erp-alert-reveal mt-6 flex flex-wrap items-center gap-2.5 pt-1">
              {actions}
            </div>
          ) : null}
        </div>

        {/* Right column: GSAP Motion Explainer Stage */}
        <div
          className="erp-alert-reveal min-w-0 border-t border-line bg-surface-2/65 lg:col-span-6 lg:border-t-0 lg:border-l"
          style={{ contain: "layout style paint" }}
        >
          <ErpAlertMotionExplainer variant={variant} tone={resolvedTone} steps={steps} />
        </div>
      </div>
    </OversightCardShell>
  );

  if (resolvedPlacement === "viewport") {
    return (
      <div className="relative isolate flex min-h-svh w-full items-center justify-center overflow-hidden bg-bg px-4 py-10 text-ink sm:px-6">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10"
          style={{ backgroundImage: "var(--erp-hero-gradient)" }}
        />
        {card}
      </div>
    );
  }

  if (resolvedPlacement === "section") {
    return (
      <div className="flex min-h-[calc(100svh-17rem)] w-full items-center justify-center px-2 py-4 sm:py-8">
        {card}
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100svh-11rem)] w-full items-center justify-center px-2 py-6 sm:py-10 lg:min-h-[calc(100svh-8.5rem)] lg:pt-6 lg:pb-12">
      {card}
    </div>
  );
}
