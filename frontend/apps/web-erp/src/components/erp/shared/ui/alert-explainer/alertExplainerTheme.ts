import type { ErpAlertTone } from "../ErpAlertScene.types";

export interface AlertExplainerPalette {
  primary: string;
  soft: string;
  ink: string;
  glow: string;
}

export interface SharedSvgProps {
  uid: string;
  palette: AlertExplainerPalette;
  leftLabel: string;
  rightLabel: string;
  centerLabel?: string;
}

export const TONE_VARS: Record<ErpAlertTone, AlertExplainerPalette> = {
  warning: {
    primary: "var(--warning)",
    soft: "var(--tint-peach)",
    ink: "var(--tint-ink-peach)",
    glow: "color-mix(in srgb, var(--warning) 24%, transparent)",
  },
  danger: {
    primary: "var(--danger)",
    soft: "var(--danger-soft)",
    ink: "var(--danger-ink)",
    glow: "color-mix(in srgb, var(--danger) 24%, transparent)",
  },
  lavender: {
    primary: "var(--accent)",
    soft: "var(--tint-lavender)",
    ink: "var(--tint-ink-lavender)",
    glow: "color-mix(in srgb, var(--accent) 26%, transparent)",
  },
  sky: {
    primary: "var(--erp-sky, #56a8ee)",
    soft: "var(--tint-sky)",
    ink: "var(--tint-ink-sky)",
    glow: "color-mix(in srgb, var(--erp-sky, #56a8ee) 24%, transparent)",
  },
};

export function subscribeReducedMotion(onStoreChange: () => void): () => void {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

export function getReducedMotionSnapshot(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function getReducedMotionServerSnapshot(): boolean {
  return false;
}
