export type CursorMode = "default" | "link" | "morph" | "ignore" | "native";

const NATIVE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], iframe, video[controls], [data-cursor-mode="native"]';
const IGNORE_SELECTOR = '[data-cursor-mode="ignore"]';
const MORPH_SELECTOR = '[data-cursor-mode="morph"]';
const LINK_SELECTOR =
  'a, button, [role="button"], label[for], summary, [data-cursor-mode="link"]';
const LAVENDER_SELECTOR =
  '[data-scroll-theme="nebula-light"], .bp-lavender-tile, [data-cursor-lavender="true"]';
export const BRIDGE_CURTAIN_SELECTOR =
  "[data-bridge-section], [data-bridge-curtain]";

// RGB ink endpoints: standard white (#ffffff) vs Nebula Lavender compensated (#c37eea)
export const WHITE_RGB = [255, 255, 255] as const;
export const LAVENDER_RGB = [195, 126, 234] as const;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function sineInOut(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function power2InOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function lerpInkChannel(channel: 0 | 1 | 2, factor: number): number {
  const t = clamp(factor, 0, 1);
  return WHITE_RGB[channel] + (LAVENDER_RGB[channel] - WHITE_RGB[channel]) * t;
}

export function formatCursorInkCss(factor: number): string {
  const r = Math.round(lerpInkChannel(0, factor));
  const g = Math.round(lerpInkChannel(1, factor));
  const b = Math.round(lerpInkChannel(2, factor));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Matches `bridgeTimeline.ts` background morph & upward clip-path wipe. */
export function computeBridgeLavenderFactor(
  progress: number,
  clientY: number,
): number {
  if (progress <= 0.25) return 0;
  if (progress < 0.52) {
    return sineInOut(clamp((progress - 0.25) / 0.27, 0, 1));
  }
  if (progress < 0.8) return 1;
  const exitProgress = clamp((progress - 0.8) / 0.2, 0, 1);
  const wipedFraction = power2InOut(exitProgress);
  const curtainBottomY = window.innerHeight * (1 - wipedFraction);
  return clientY <= curtainBottomY ? 1 : 0;
}

export function resolveModeAndTarget(target: EventTarget | null): {
  mode: CursorMode;
  morphEl: HTMLElement | null;
  targetEl: Element | null;
} {
  const targetEl =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  if (!targetEl) {
    return { mode: "default", morphEl: null, targetEl: null };
  }

  if (targetEl.closest(NATIVE_SELECTOR)) {
    return { mode: "native", morphEl: null, targetEl };
  }
  if (targetEl.closest(IGNORE_SELECTOR)) {
    return { mode: "ignore", morphEl: null, targetEl };
  }

  const morphEl = targetEl.closest<HTMLElement>(MORPH_SELECTOR);
  if (morphEl) {
    return { mode: "morph", morphEl, targetEl };
  }

  if (targetEl.closest(LINK_SELECTOR)) {
    return { mode: "link", morphEl: null, targetEl };
  }

  return { mode: "default", morphEl: null, targetEl };
}

export function resolveLavenderTargetFactor(
  targetEl: Element | null,
  clientY: number,
  bridgeProgress: number,
): number {
  if (!targetEl) return 0;
  if (targetEl.closest(LAVENDER_SELECTOR)) return 1;
  if (targetEl.closest(BRIDGE_CURTAIN_SELECTOR)) {
    return computeBridgeLavenderFactor(bridgeProgress, clientY);
  }
  return 0;
}

