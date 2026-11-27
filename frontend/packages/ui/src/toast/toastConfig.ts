import type { CSSProperties } from "react";
import type { ToastTone, ToastToneTokens } from "./types";

export const DEFAULT_TOASTER_Z_INDEX = 80;
export const DEFAULT_MAX_VISIBLE_TOASTS = 3;
export const DEFAULT_TOAST_GUTTER = 10;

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
 * Semantic token mappings backed by shared CSS custom properties defined in both
 * `web-erp` and `web-pos` `tokens.css`, ensuring live dark/light theme adaptation.
 */
export const TOAST_TONE_TOKENS: Record<ToastTone, ToastToneTokens> = {
  default: {
    accentColor: "var(--border-strong)",
    badgeBg: "var(--surface-2)",
    badgeBorder: "var(--border)",
    badgeInk: "var(--text)",
  },
  success: {
    accentColor: "var(--positive)",
    badgeBg: "var(--tint-mint)",
    badgeBorder: "var(--positive-border, rgba(52, 211, 153, 0.34))",
    badgeInk: "var(--tint-ink-mint)",
  },
  error: {
    accentColor: "var(--danger)",
    badgeBg: "var(--danger-soft)",
    badgeBorder: "var(--danger-border)",
    badgeInk: "var(--danger-ink)",
  },
  warning: {
    accentColor: "var(--warning)",
    badgeBg: "var(--tint-peach)",
    badgeBorder: "var(--warning-border, rgba(251, 191, 36, 0.36))",
    badgeInk: "var(--tint-ink-peach)",
  },
  info: {
    accentColor: "var(--timezone-ink)",
    badgeBg: "var(--timezone-bg)",
    badgeBorder: "var(--timezone-border)",
    badgeInk: "var(--timezone-ink)",
  },
  loading: {
    accentColor: "var(--accent)",
    badgeBg: "var(--accent-soft)",
    badgeBorder: "var(--accent-border, var(--border-strong))",
    badgeInk: "var(--accent)",
  },
};

export const TOAST_BAR_BASE_STYLE: CSSProperties = {
  background: "var(--surface)",
  color: "var(--text)",
  border: "1px solid var(--border-strong)",
  borderRadius: "var(--r-md, 12px)",
  boxShadow: "var(--shadow-elevated, var(--shadow-glass))",
  padding: "10px 12px",
  maxWidth: "min(420px, calc(100vw - 24px))",
  width: "100%",
  fontFamily: 'var(--font-sans, "Switzer", ui-sans-serif, system-ui, sans-serif)',
  fontSize: "13px",
  lineHeight: 1.45,
};
