import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  subProgress,
} from "../core/math/heroCoreMath";
import type { HeroIntroMetrics } from "./introLineMetrics";
import { type IntroLineElements, setDot, setLine } from "./introSvgPrimitives";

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

function resolveLineStyle(r: number, splitT: number): IntroLineStyle {
  // Color & dash transition: Alabaster solid hairlines -> Obsidian Hero 1px dotted borders
  const colorT = subProgress(r, 0.04, 0.56);
  const mixPct = Math.round(colorT * 100);
  const lineStroke =
    mixPct <= 0
      ? "rgba(18, 22, 30, 0.24)"
      : mixPct >= 100
        ? "rgba(175, 184, 194, 0.38)"
        : `color-mix(in srgb, rgba(175, 184, 194, 0.38) ${mixPct}%, rgba(18, 22, 30, 0.24))`;
  const dotFill =
    mixPct <= 0
      ? "#181d26"
      : mixPct >= 100
        ? "#afb8c2"
        : `color-mix(in srgb, #afb8c2 ${mixPct}%, #181d26)`;

  const dashGap = 1 * splitT;
  const dashOn = 1 + (1 - splitT) * 14.5;
  const dashAttr =
    dashGap > 0.14 ? `${dashOn.toFixed(2)} ${dashGap.toFixed(2)}` : null;

  return {
    lineStroke,
    dotFill,
    dashAttr,
    jointGap: 5.5 * splitT,
  };
}

function renderOuterFrame(
  els: IntroLineElements,
  b: IntroFrameBounds,
  style: IntroLineStyle,
): void {
  const { curLeft, curRight, curTop, curBottom, hStart, hEnd, vStart, vEnd } = b;
  const outerGap = style.jointGap * b.expandT;
  const lineOpacity = b.entryOpacity * b.dockFadeOut;

  setLine(els.lineTop, hStart, curTop, hEnd, curTop, outerGap, style.dashAttr, style.lineStroke, lineOpacity);
  setLine(els.lineBottom, hStart, curBottom, hEnd, curBottom, outerGap, style.dashAttr, style.lineStroke, lineOpacity);
  setLine(els.lineLeft, curLeft, vStart, curLeft, vEnd, outerGap, style.dashAttr, style.lineStroke, lineOpacity);
  setLine(els.lineRight, curRight, vStart, curRight, vEnd, outerGap, style.dashAttr, style.lineStroke, lineOpacity);

  const outerDotOpacity = b.entryOpacity * b.dockFadeOut;
  setDot(els.dotOuterTL, curLeft, curTop, style.dotFill, outerDotOpacity);
  setDot(els.dotOuterTR, curRight, curTop, style.dotFill, outerDotOpacity);
  setDot(els.dotOuterBL, curLeft, curBottom, style.dotFill, outerDotOpacity);
  setDot(els.dotOuterBR, curRight, curBottom, style.dotFill, outerDotOpacity);
}

function renderInternalDividers(
  els: IntroLineElements,
  m: HeroIntroMetrics,
  b: IntroFrameBounds,
  style: IntroLineStyle,
  r: number,
): void {
  const { curLeft, curRight, curBottom, expandT, splitT, dockFadeOut } = b;
  const { lineStroke, dotFill, dashAttr, jointGap } = style;

  // Internal Hero cell dividers extruding smoothly from the outer box post-100% (`splitT`)
  const divOpacity = subProgress(r, 0.12, 0.42) * dockFadeOut;
  const divHalfW = ((curRight - curLeft) * 0.5) * splitT;
  const midX = (curLeft + curRight) * 0.5;
  const curHeadlineY = lerp(
    curBottom - (m.heroBottom - m.yHeadlineBot) * 0.5,
    m.yHeadlineBot,
    expandT,
  );

  setLine(
    els.lineHeadline,
    midX - divHalfW,
    curHeadlineY,
    midX + divHalfW,
    curHeadlineY,
    jointGap,
    dashAttr,
    lineStroke,
    divOpacity,
  );

  const dotScale = 0.5 + 0.5 * splitT;
  setDot(els.dotHbL, curLeft, curHeadlineY, dotFill, divOpacity, dotScale);
  setDot(els.dotHbR, curRight, curHeadlineY, dotFill, divOpacity, dotScale);

  if (m.xSubheadCtaSplit !== null) {
    const splitX = lerp(midX, m.xSubheadCtaSplit, expandT);
    const spanH = (curBottom - curHeadlineY) * splitT;
    setLine(els.lineSplit, splitX, curHeadlineY, splitX, curHeadlineY + spanH, jointGap, dashAttr, lineStroke, divOpacity);
    setDot(els.dotSpA, splitX, curHeadlineY, dotFill, divOpacity, dotScale);
    setDot(els.dotSpB, splitX, curBottom, dotFill, divOpacity, dotScale);
  } else if (m.yMobileStackSplit !== null) {
    const splitY = lerp((curHeadlineY + curBottom) * 0.5, m.yMobileStackSplit, expandT);
    setLine(els.lineSplit, midX - divHalfW, splitY, midX + divHalfW, splitY, jointGap, dashAttr, lineStroke, divOpacity);
    setDot(els.dotSpA, curLeft, splitY, dotFill, divOpacity, dotScale);
    setDot(els.dotSpB, curRight, splitY, dotFill, divOpacity, dotScale);
  } else {
    setLine(els.lineSplit, 0, 0, 0, 0, 0, null, lineStroke, 0);
    setDot(els.dotSpA, 0, 0, dotFill, 0);
    setDot(els.dotSpB, 0, 0, dotFill, 0);
  }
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
  const style = resolveLineStyle(r, bounds.splitT);

  renderOuterFrame(els, bounds, style);
  renderInternalDividers(els, m, bounds, style, r);
}
