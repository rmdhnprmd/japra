"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Sparkles,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

export type ErpBannerTone =
  | "success"
  | "danger"
  | "warning"
  | "info"
  | "accent"
  | "neutral";

export type ErpBannerVariant = "inline" | "flush" | "strip";

export interface ErpBannerProps {
  tone?: ErpBannerTone;
  variant?: ErpBannerVariant;
  icon?: ReactNode;
  title?: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  animate?: boolean;
  role?: "alert" | "status";
  className?: string;
  children?: ReactNode;
}

interface BannerToneStyle {
  inline: string;
  flush: string;
  iconWell: string;
}

const BANNER_TONES: Record<ErpBannerTone, BannerToneStyle> = {
  success: {
    inline:
      "border-positive/25 bg-surface-2/55 bg-gradient-to-r from-positive/[0.07] via-transparent to-transparent",
    flush:
      "border-line bg-bg/45 bg-gradient-to-r from-positive/[0.06] via-transparent to-transparent",
    iconWell: "border-positive/25 bg-positive/12 text-positive",
  },
  danger: {
    inline:
      "border-danger/30 bg-surface-2/55 bg-gradient-to-r from-danger/[0.08] via-transparent to-transparent",
    flush:
      "border-line bg-bg/45 bg-gradient-to-r from-danger/[0.07] via-transparent to-transparent",
    iconWell: "border-danger/25 bg-danger/12 text-danger",
  },
  warning: {
    inline:
      "border-warning/30 bg-surface-2/55 bg-gradient-to-r from-warning/[0.08] via-transparent to-transparent",
    flush:
      "border-line bg-bg/45 bg-gradient-to-r from-warning/[0.07] via-transparent to-transparent",
    iconWell: "border-warning/25 bg-warning/12 text-warning",
  },
  info: {
    inline:
      "border-line bg-surface-2/55 bg-gradient-to-r from-tint-sky/45 via-transparent to-transparent",
    flush:
      "border-line bg-bg/45 bg-gradient-to-r from-tint-sky/35 via-transparent to-transparent",
    iconWell: "border-line bg-tint-sky text-[var(--tint-ink-sky)]",
  },
  accent: {
    inline:
      "border-accent/25 bg-surface-2/55 bg-gradient-to-r from-accent/[0.08] via-transparent to-transparent",
    flush:
      "border-line bg-bg/45 bg-gradient-to-r from-accent/[0.07] via-transparent to-transparent",
    iconWell: "border-accent/25 bg-accent/12 text-accent",
  },
  neutral: {
    inline: "border-line bg-surface-2/55",
    flush: "border-line bg-bg/45",
    iconWell: "border-line bg-surface text-muted",
  },
};

const VARIANT_CLASSES: Record<ErpBannerVariant, string> = {
  inline: "rounded-xl border px-3.5 py-2.5 sm:px-4",
  flush: "rounded-none border-b px-5 py-3 sm:px-7 lg:px-9",
  strip: "rounded-none border-b px-4 py-2",
};

function DefaultBannerIcon({ tone }: { tone: ErpBannerTone }) {
  switch (tone) {
    case "success":
      return <CheckCircle2 className="size-3.5" aria-hidden />;
    case "danger":
      return <AlertCircle className="size-3.5" aria-hidden />;
    case "warning":
      return <AlertTriangle className="size-3.5" aria-hidden />;
    case "accent":
      return <Sparkles className="size-3.5" aria-hidden />;
    case "info":
    case "neutral":
      return <Info className="size-3.5" aria-hidden />;
  }
}

/**
 * Reusable Quiet Luxury banner surface for feedback notices, governance blocks,
 * operational warnings, and top system strips across light and dark ERP themes.
 */
export function ErpBanner({
  tone = "neutral",
  variant = "inline",
  icon,
  title,
  badge,
  meta,
  actions,
  onDismiss,
  dismissLabel = "Dismiss notification",
  animate = true,
  role,
  className,
  children,
}: ErpBannerProps) {
  const [exiting, setExiting] = useState(false);
  const dismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  const handleDismiss = useCallback(() => {
    if (!onDismiss || exiting) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!animate || prefersReducedMotion) {
      onDismiss();
      return;
    }

    setExiting(true);
    dismissTimerRef.current = window.setTimeout(() => {
      dismissTimerRef.current = null;
      onDismiss();
    }, 190);
  }, [animate, exiting, onDismiss]);

  const toneStyle = BANNER_TONES[tone];
  const isStructured = Boolean(title || badge || meta);
  const resolvedRole =
    role ??
    (tone === "danger"
      ? "alert"
      : tone === "neutral"
        ? undefined
        : "status");
  const showIconWell = icon !== null;
  const resolvedIcon =
    icon === undefined ? <DefaultBannerIcon tone={tone} /> : icon;

  return (
    <div
      role={resolvedRole}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        exiting
          ? "pointer-events-none grid-rows-[0fr] opacity-0"
          : "grid-rows-[1fr] opacity-100",
        animate && !exiting && "erp-banner-enter",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={cn(
            "flex gap-3",
            isStructured ? "items-start" : "items-center",
            VARIANT_CLASSES[variant],
            variant === "inline" ? toneStyle.inline : toneStyle.flush,
            className,
          )}
        >
          {showIconWell ? (
            <span
              className={cn(
                "flex shrink-0 items-center justify-center border",
                variant === "strip"
                  ? "size-6 rounded-md"
                  : "size-7 rounded-lg",
                isStructured && "mt-0.5",
                toneStyle.iconWell,
              )}
            >
              {resolvedIcon}
            </span>
          ) : null}

          <div className="min-w-0 flex-1">
            {isStructured ? (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {title ? (
                    <p className="text-[13px] leading-snug font-semibold tracking-[-0.01em] text-ink tabular-nums">
                      {title}
                    </p>
                  ) : null}
                  {badge}
                  {meta ? (
                    <span className="text-[11px] text-muted tabular-nums">
                      {meta}
                    </span>
                  ) : null}
                </div>
                {children ? (
                  <div className="mt-1 text-xs leading-relaxed text-muted tabular-nums">
                    {children}
                  </div>
                ) : null}
              </>
            ) : (
              <div
                className={cn(
                  "leading-snug font-medium text-ink tabular-nums",
                  variant === "strip" ? "text-xs" : "text-[13px]",
                )}
              >
                {children}
              </div>
            )}
          </div>

          {actions || onDismiss ? (
            <div
              className={cn(
                "flex shrink-0 items-center gap-1.5",
                isStructured && "mt-0.5",
              )}
            >
              {actions}
              {onDismiss ? (
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label={dismissLabel}
                  title={dismissLabel}
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-3/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
