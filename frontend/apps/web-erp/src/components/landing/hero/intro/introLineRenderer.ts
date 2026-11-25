import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  subProgress,
} from "../core/math/heroCoreMath";
import type { HeroIntroMetrics } from "./introLineMetrics";
import { type IntroLineElements, setCrosshair, setLine } from "./introSvgPrimitives";

export type { IntroLineElements };

type IntroFrameBounds = {
  curLeft: number;
  curRight: number;
  curTop: number;
  curBottom: number;
  hStart: number;
  hEnd: number;
  vStart: number;
  vEnd: number;
  expandT: number;
  splitT: number;
  dockFadeOut: number;
  entryOpacity: number;
};

type IntroLineStyle = {
  lineStroke: string;
  dotFill: string;
  dashAttr: string | null;
  jointGap: number;
};

function computeFrameBounds(
  m: HeroIntroMetrics,
  p: number,
  r: number,
): IntroFrameBounds {
  const convT = easeOutCubic(subProgress(p, 0.0, 0.18));
  const expandT = easeInOutCubic(subProgress(r, 0.04, 0.86));
  const splitT = easeOutCubic(subProgress(r, 0.12, 0.84));
  const dockFadeOut = 1 - subProgress(r, 0.88, 1.0);
  // Fade corner nodes and converging hairlines in together so nodes never pop onto empty corners at p=0
  const entryOpacity = easeOutCubic(subProgress(p, 0.0, 0.08));

  // Micro harmonic breathing during centered bust inspection, tapering out before post-100% expand
  const breathMask =
    subProgress(p, 0.18, 0.26) *
    (1 - subProgress(p, 0.88, 0.98)) *
    (1 - subProgress(r, 0.0, 0.12));
  const breath = Math.sin(p * Math.PI * 14) * 1.8 * breathMask;

  const inset = 16;
  const convLeft = lerp(inset, m.sqLeft, convT) - breath;
  const convRight = lerp(m.vw - inset, m.sqRight, convT) + breath;
  const convTop = lerp(inset, m.sqTop, convT) - breath;
  const convBottom = lerp(m.vh - inset, m.sqBottom, convT) + breath;

  const curLeft = lerp(convLeft, m.heroLeft, expandT);
  const curRight = lerp(convRight, m.heroRight, expandT);
  const curTop = lerp(convTop, m.heroTop, expandT);
  const curBottom = lerp(convBottom, m.heroBottom, expandT);

  // During Loopsii framing (`convT` -> post-100% `splitT`), hairlines extend full-viewport
  // and smoothly trim back to the Hero container perimeter as `splitT` completes.
  const fullExtMask = clamp01(
    subProgress(p, 0.04, 0.18) * (1 - subProgress(r, 0.12, 0.84)),
  );

  return {
    curLeft,
    curRight,
    curTop,
    curBottom,
    hStart: lerp(curLeft, 0, fullExtMask),
    hEnd: lerp(curRight, m.vw, fullExtMask),
    vStart: lerp(curTop, 0, fullExtMask),
    vEnd: lerp(curBottom, m.vh, fullExtMask),
    expandT,
    splitT,
    dockFadeOut,
    entryOpacity,
  };
}

function mixRgba(
  a: [number, number, number, number],
  b: [number, number, number, number],
  t: number,
): string {
  const k = clamp01(t);
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  const al = a[3] + (b[3] - a[3]) * k;
  return `rgba(${r}, ${g}, ${bl}, ${al.toFixed(3)})`;
}

function resolveLineStyle(r: number): IntroLineStyle {
  // Color transition: Alabaster solid hairlines/crosshairs -> Obsidian Hero --nc-border & --nc-crosshair
  const colorT = subProgress(r, 0.04, 0.56);
  const lineStroke =
    colorT <= 0
      ? "rgba(18, 22, 30, 0.24)"
      : colorT >= 1
        ? "rgba(175, 184, 194, 0.22)"
        : mixRgba([18, 22, 30, 0.24], [175, 184, 194, 0.22], colorT);
  const dotFill =
    colorT <= 0
      ? "rgba(24, 29, 38, 0.78)"
      : colorT >= 1
        ? "rgba(248, 252, 253, 0.6)"
        : mixRgba([24, 29, 38, 0.78], [248, 252, 253, 0.6], colorT);

  return {
    lineStroke,
    dotFill,
    dashAttr: null,
    jointGap: 0,
  };
}

function renderOuterFrame(
  els: IntroLineElements,
  b: IntroFrameBounds,
  style: IntroLineStyle,
): void {
  const { curLeft, curRight, curTop, curBottom, hStart, hEnd, vStart, vEnd } = b;
  const lineOpacity = b.entryOpacity * b.dockFadeOut;

  setLine(els.lineTop, hStart, curTop, hEnd, curTop, 0, style.dashAttr, style.lineStroke, lineOpacity);
  setLine(els.lineBottom, hStart, curBottom, hEnd, curBottom, 0, style.dashAttr, style.lineStroke, lineOpacity);
  setLine(els.lineLeft, curLeft, vStart, curLeft, vEnd, 0, style.dashAttr, style.lineStroke, lineOpacity);
  setLine(els.lineRight, curRight, vStart, curRight, vEnd, 0, style.dashAttr, style.lineStroke, lineOpacity);

  const outerDotOpacity = b.entryOpacity * b.dockFadeOut;
  const half = 5.5;
  const extLeft = Math.min(half, Math.max(0, curLeft - hStart));
  const extRight = Math.min(half, Math.max(0, hEnd - curRight));
  const extUp = Math.min(half, Math.max(0, curTop - vStart));
  const extDown = Math.min(half, Math.max(0, vEnd - curBottom));

  setCrosshair(els.dotOuterTL, curLeft, curTop, style.dotFill, outerDotOpacity, 1, {
    left: extLeft,
    right: half,
    up: extUp,
    down: half,
  });
  setCrosshair(els.dotOuterTR, curRight, curTop, style.dotFill, outerDotOpacity, 1, {
    left: half,
    right: extRight,
    up: extUp,
    down: half,
  });
  setCrosshair(els.dotOuterBL, curLeft, curBottom, style.dotFill, outerDotOpacity, 1, {
    left: extLeft,
    right: half,
    up: half,
    down: extDown,
  });
  setCrosshair(els.dotOuterBR, curRight, curBottom, style.dotFill, outerDotOpacity, 1, {
    left: half,
    right: extRight,
    up: half,
    down: extDown,
  });
}

function hideInternalDividers(
  els: IntroLineElements,
  style: IntroLineStyle,
): void {
  const { lineStroke, dotFill } = style;
  setLine(els.lineHeadline, 0, 0, 0, 0, 0, null, lineStroke, 0);
  setCrosshair(els.dotHbL, 0, 0, dotFill, 0);
  setCrosshair(els.dotHbR, 0, 0, dotFill, 0);
  setLine(els.lineSplit, 0, 0, 0, 0, 0, null, lineStroke, 0);
  setCrosshair(els.dotSpA, 0, 0, dotFill, 0);
  setCrosshair(els.dotSpB, 0, 0, dotFill, 0);
}

/** Imperatively updates the Act 1 SVG crosshair/split-dock lines & corner nodes on each GSAP tick. */
export function updateIntroLines(
  els: IntroLineElements,
  m: HeroIntroMetrics,
  loadProgress: number,
  revealProgress: number,
): void {
  const p = clamp01(loadProgress);
  const r = clamp01(revealProgress);
  const bounds = computeFrameBounds(m, p, r);
  const style = resolveLineStyle(r);

  renderOuterFrame(els, bounds, style);
  hideInternalDividers(els, style);
}
