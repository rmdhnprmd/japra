import type { CSSProperties } from "react";
import type { ToastTone, ToastToneTokens } from "./types";

export const DEFAULT_TOASTER_Z_INDEX = 80;
export const DEFAULT_MAX_VISIBLE_TOASTS = 3;
export const DEFAULT_TOAST_GUTTER = 8;

export const TOAST_TONE_CLASSES = {
  warning: "japra-toast--warning",
  info: "japra-toast--info",
} as const;

export const TOAST_DURATIONS: Record<Exclude<ToastTone, "loading">, number> = {
  default: 3500,
  success: 3200,
  info: 3800,
  warning: 4500,
  error: 5000,
};

/**
 * Semantic token mappings backed by shared Tailwind theme tokens and CSS custom
 * properties defined in both `web-erp` and `web-pos` `tokens.css`.
 */
export const TOAST_TONE_TOKENS: Record<ToastTone, ToastToneTokens> = {
  default: {
    iconSurfaceClass: "bg-surface-2 text-muted ring-line",
  },
  success: {
    iconSurfaceClass:
      "bg-[color-mix(in_srgb,var(--positive)_12%,transparent)] text-positive ring-[color-mix(in_srgb,var(--positive)_26%,transparent)]",
  },
  error: {
    iconSurfaceClass: "bg-danger-soft text-danger ring-danger-border",
  },
  warning: {
    iconSurfaceClass:
      "bg-[color-mix(in_srgb,var(--warning)_13%,transparent)] text-warning ring-[color-mix(in_srgb,var(--warning)_28%,transparent)]",
  },
  info: {
    iconSurfaceClass:
      "bg-[var(--timezone-bg)] text-[var(--timezone-ink)] ring-[var(--timezone-border)]",
  },
  loading: {
    iconSurfaceClass:
      "bg-accent-soft text-accent ring-[color-mix(in_srgb,var(--accent)_28%,transparent)]",
  },
};

export const TOAST_BAR_RESET_STYLE: CSSProperties = {
  background: "transparent",
  boxShadow: "none",
  border: "none",
  borderRadius: 0,
  padding: 0,
  margin: 0,
  maxWidth: "min(380px, calc(100vw - 24px))",
  width: "100%",
  color: "inherit",
};
