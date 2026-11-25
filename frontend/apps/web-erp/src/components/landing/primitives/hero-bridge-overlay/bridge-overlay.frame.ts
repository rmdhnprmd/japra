import type { HeroGridMetrics } from "../../hero/core/layout/heroGridMetrics";
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  easeOutQuad,
  lerp,
  subProgress,
} from "./bridge-overlay.math";

export type BridgeOverlayFrame = {
  innerDockT: number;
  splitSlideT: number;
  cornerT: number;
  curLeft: number;
  curRight: number;
  curTop: number;
  curBottom: number;
  hBotY: number;
  dashAttr: string | null;
  jointGap: number;
  lineStroke: string;
  cornerColor: string;
};

/** Mixes two CSS color tokens using sRGB interpolation, clamping at exact 0/100 endpoints. */
export function mixSrgbToken(toToken: string, fromToken: string, pct: number): string {
  if (pct >= 100) return toToken;
  if (pct <= 0) return fromToken;
  return `color-mix(in srgb, ${toToken} ${pct}%, ${fromToken})`;
}

/** Computes interpolated bounds, easing sub-phases, dash geometry, and token colors for one frame. */
export function computeBridgeOverlayFrame(
  metrics: HeroGridMetrics,
  morphProgress: number,
): BridgeOverlayFrame {
  const morph = clamp01(morphProgress);

  // Sub-phases within 0 -> 1 morph span (timeline 0.18 -> 0.40, strictly after Hero exit)
  const dockT = easeInOutCubic(subProgress(morph, 0.02, 0.92));
  const innerDockT = easeInOutCubic(subProgress(morph, 0, 0.84));
  const splitSlideT = easeInOutCubic(subProgress(morph, 0.04, 0.86));
  const fuseT = easeOutQuad(subProgress(morph, 0.04, 0.9));
  const cornerT = easeOutCubic(subProgress(morph, 0.4, 1));

  const endLeftLine = metrics.compactLeft + 0.5;
  const endRightLine = metrics.compactRight - 0.5;
  const endTopLine = metrics.compactTop + 0.5;
  const endBottomLine = metrics.compactBottom - 0.5;

  const curLeft = lerp(metrics.heroLeft, endLeftLine, dockT);
  const curRight = lerp(metrics.heroRight, endRightLine, dockT);
  const curTop = lerp(metrics.heroTop, endTopLine, dockT);
  const curBottom = lerp(metrics.heroBottom, endBottomLine, dockT);

  const rawBotY =
    curBottom - (1 - innerDockT) * Math.max(0, metrics.heroBottom - metrics.yBotDiv);
  const hBotY = Math.max(rawBotY, curTop);

  // Continuous solid hairlines from Hero (--nc-border) into Bridge (--bridge-frame)
  const dashAttr: string | null = null;
  const jointGap = 0;

  // Color progression with zero opacity fade (Hero tokens -> Bridge frame & ink tokens)
  const fusePct = Math.round(fuseT * 100);
  const lineStroke = mixSrgbToken(
    "var(--bridge-frame)",
    "var(--nc-border, rgba(175, 184, 194, 0.22))",
    fusePct,
  );

  const cornerPct = Math.round(cornerT * 100);
  const cornerColor = mixSrgbToken(
    "var(--bridge-ink)",
    "var(--nc-crosshair, var(--nc-fg, #afb8c2))",
    cornerPct,
  );

  return {
    innerDockT,
    splitSlideT,
    cornerT,
    curLeft,
    curRight,
    curTop,
    curBottom,
    hBotY,
    dashAttr,
    jointGap,
    lineStroke,
    cornerColor,
  };
}

