import type { BridgeFrameLayout } from "./bridgeLayoutTypes";

type CssVarEntry = readonly [name: string, value: string];

const lastAppliedLayoutSig = new WeakMap<HTMLElement, string>();

/**
 * Reads root rem scale once per layout pass. Call BEFORE any DOM writes to avoid layout thrashing.
 */
export function readRootRemScale(): number {
  if (typeof document === "undefined") return 1;
  return (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
}

function applyCachedCssVars(el: HTMLElement, entries: readonly CssVarEntry[]): void {
  const sig = entries.map(([, value]) => value).join("|");
  if (lastAppliedLayoutSig.get(el) === sig) return;
  lastAppliedLayoutSig.set(el, sig);
  for (const [name, value] of entries) {
    el.style.setProperty(name, value);
  }
}

function formatPx(value: number): string {
  return `${value.toFixed(2)}px`;
}

/** Writes shared center & frame boundary CSS variables onto the Bridge DOM nodes (cached to skip unchanged writes). */
export function applyBridgeLayoutCssVars(
  bridgeSectionEl: HTMLElement | null,
  frameEl: HTMLElement | null,
  layout: BridgeFrameLayout,
): void {
  if (bridgeSectionEl) {
    applyCachedCssVars(bridgeSectionEl, [
      ["--bridge-center-x", layout.centerXPercent],
      ["--bridge-center-y", layout.centerYPercent],
      ["--frame-expanded-left", formatPx(layout.frameLeftPx)],
      ["--frame-expanded-top", formatPx(layout.frameTopPx)],
      ["--frame-expanded-w", formatPx(layout.expandedW)],
      ["--frame-expanded-h", formatPx(layout.expandedH)],
    ]);
  }
  if (frameEl) {
    applyCachedCssVars(frameEl, [
      ["--frame-dx-left", formatPx(layout.dxLeft)],
      ["--frame-dx-right", formatPx(layout.dxRight)],
      ["--frame-dx-mid", formatPx(layout.dxMid)],
      ["--frame-dy-top", formatPx(layout.dyTop)],
      ["--frame-dy-bottom", formatPx(layout.dyBottom)],
      ["--frame-dy-mid", formatPx(layout.dyMid)],
      ["--frame-sx", layout.sx.toFixed(4)],
      ["--frame-sy", layout.sy.toFixed(4)],
      ["--frame-origin-x", layout.originXPercent],
      ["--frame-origin-y", layout.originYPercent],
    ]);
  }
}

