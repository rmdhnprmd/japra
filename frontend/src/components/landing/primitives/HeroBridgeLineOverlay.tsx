"use client";

import type { RefObject } from "react";
import type { HeroGridMetrics } from "../hero/core/bridgeLayout";

type CornerKey = "tl" | "tr" | "bl" | "br";

const CORNERS: readonly CornerKey[] = ["tl", "tr", "bl", "br"];

const CORNER_SIGNS: Record<CornerKey, { sx: 1 | -1; sy: 1 | -1 }> = {
  tl: { sx: 1, sy: 1 },
  tr: { sx: -1, sy: 1 },
  bl: { sx: 1, sy: -1 },
  br: { sx: -1, sy: -1 },
};

const DOCK_LINE_KEYS = ["top", "bottom", "hTop", "hBot", "botSplit"] as const;
const SIDE_SEG_KEYS = ["0", "1", "2", "3"] as const;
const SLIDE_DOT_KEYS = [
  "hTopLeft",
  "hTopRight",
  "hBotLeft",
  "hBotRight",
  "splitA",
  "splitB",
] as const;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutQuad(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x);
}

function subProgress(progress: number, start: number, end: number): number {
  if (end <= start) return progress >= end ? 1 : 0;
  return clamp01((progress - start) / (end - start));
}

function setLineSegment(
  lineEl: SVGLineElement | null,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  gap: number,
  dashAttr: string | null,
  strokeColor: string,
): void {
  if (!lineEl) return;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);

  if (length <= 0.25) {
    lineEl.style.visibility = "hidden";
    return;
  }

  lineEl.style.visibility = "";
  const safeGap = Math.min(gap, length * 0.45);
  const ux = dx / length;
  const uy = dy / length;

  lineEl.setAttribute("x1", (x1 + ux * safeGap).toFixed(2));
  lineEl.setAttribute("y1", (y1 + uy * safeGap).toFixed(2));
  lineEl.setAttribute("x2", (x2 - ux * safeGap).toFixed(2));
  lineEl.setAttribute("y2", (y2 - uy * safeGap).toFixed(2));
  lineEl.setAttribute("stroke", strokeColor);

  if (dashAttr) {
    lineEl.setAttribute("stroke-dasharray", dashAttr);
  } else {
    lineEl.removeAttribute("stroke-dasharray");
  }
}

function setSquareRect(
  rectEl: SVGRectElement | null,
  cx: number,
  cy: number,
  size: number,
  fillColor: string,
): void {
  if (!rectEl) return;
  if (size <= 0.15) {
    rectEl.style.visibility = "hidden";
    return;
  }

  const half = size * 0.5;
  rectEl.style.visibility = "";
  rectEl.setAttribute("x", (cx - half).toFixed(2));
  rectEl.setAttribute("y", (cy - half).toFixed(2));
  rectEl.setAttribute("width", size.toFixed(2));
  rectEl.setAttribute("height", size.toFixed(2));
  rectEl.setAttribute("fill", fillColor);
}

type OverlayElements = {
  lines: Record<(typeof DOCK_LINE_KEYS)[number], SVGLineElement | null>;
  leftSegs: readonly (SVGLineElement | null)[];
  rightSegs: readonly (SVGLineElement | null)[];
  slideDots: Record<(typeof SLIDE_DOT_KEYS)[number], SVGRectElement | null>;
  brackets: Record<CornerKey, SVGPathElement | null>;
  cornerDots: Record<CornerKey, SVGRectElement | null>;
};

const overlayElementsCache = new WeakMap<SVGSVGElement, OverlayElements>();

function getOverlayElements(svgEl: SVGSVGElement): OverlayElements {
  const cached = overlayElementsCache.get(svgEl);
  if (cached) return cached;

  const elements: OverlayElements = {
    lines: {
      top: svgEl.querySelector<SVGLineElement>('[data-hb-line="top"]'),
      bottom: svgEl.querySelector<SVGLineElement>('[data-hb-line="bottom"]'),
      hTop: svgEl.querySelector<SVGLineElement>('[data-hb-line="hTop"]'),
      hBot: svgEl.querySelector<SVGLineElement>('[data-hb-line="hBot"]'),
      botSplit: svgEl.querySelector<SVGLineElement>('[data-hb-line="botSplit"]'),
    },
    leftSegs: SIDE_SEG_KEYS.map((k) =>
      svgEl.querySelector<SVGLineElement>(`[data-hb-side="l-${k}"]`),
    ),
    rightSegs: SIDE_SEG_KEYS.map((k) =>
      svgEl.querySelector<SVGLineElement>(`[data-hb-side="r-${k}"]`),
    ),
    slideDots: {
      hTopLeft: svgEl.querySelector<SVGRectElement>('[data-hb-sdot="hTopLeft"]'),
      hTopRight: svgEl.querySelector<SVGRectElement>('[data-hb-sdot="hTopRight"]'),
      hBotLeft: svgEl.querySelector<SVGRectElement>('[data-hb-sdot="hBotLeft"]'),
      hBotRight: svgEl.querySelector<SVGRectElement>('[data-hb-sdot="hBotRight"]'),
      splitA: svgEl.querySelector<SVGRectElement>('[data-hb-sdot="splitA"]'),
      splitB: svgEl.querySelector<SVGRectElement>('[data-hb-sdot="splitB"]'),
    },
    brackets: {
      tl: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="tl"]'),
      tr: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="tr"]'),
      bl: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="bl"]'),
      br: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="br"]'),
    },
    cornerDots: {
      tl: svgEl.querySelector<SVGRectElement>('[data-hb-corner-dot="tl"]'),
      tr: svgEl.querySelector<SVGRectElement>('[data-hb-corner-dot="tr"]'),
      bl: svgEl.querySelector<SVGRectElement>('[data-hb-corner-dot="bl"]'),
      br: svgEl.querySelector<SVGRectElement>('[data-hb-corner-dot="br"]'),
    },
  };

  overlayElementsCache.set(svgEl, elements);
  return elements;
}

/**
 * Updates the pre-allocated SVG overlay deterministically across `morphProgress` (`0 -> 1`,
 * mapped after the Hero text/CTA exit completes across `0.18 -> 0.40`):
 * - `Slide-Dock`: outer edges contract to `CornerFrame` compact 4:3 bounds while internal rows
 *   and bottom split dividers dock flush without fade.
 * - `Dot-Fuse`: dotted lines elongate and close gaps into crisp `1px` hairlines while corner halos close.
 * - `Split-Extrude`: 4 outer `7x7` Hero squares extrude into `CornerCropMark` `11x11` brackets and `2x2` inner dots.
 */
export function updateHeroBridgeOverlay(
  svgEl: SVGSVGElement | null,
  metrics: HeroGridMetrics,
  morphProgress: number,
): void {
  if (!svgEl) return;

  const els = getOverlayElements(svgEl);
  const morph = clamp01(morphProgress);
  const nextViewBox = `0 0 ${metrics.svgWidth} ${metrics.svgHeight}`;
  if (svgEl.getAttribute("viewBox") !== nextViewBox) {
    svgEl.setAttribute("viewBox", nextViewBox);
  }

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

  const rawTopY =
    curTop + (1 - innerDockT) * Math.max(0, metrics.yTopDiv - metrics.heroTop);
  const rawBotY =
    curBottom - (1 - innerDockT) * Math.max(0, metrics.heroBottom - metrics.yBotDiv);
  const hTopY = Math.min(rawTopY, (curTop + curBottom) * 0.5);
  const hBotY = Math.max(rawBotY, hTopY);

  // Dot-Fuse stroke dash & joint halo gap
  const dashGap = 3.2 * (1 - fuseT);
  const dashOn = 1.5 + fuseT * 8.5;
  const dashAttr = dashGap > 0.12 ? `${dashOn.toFixed(2)} ${dashGap.toFixed(2)}` : null;
  const jointGap = 5.5 * (1 - clamp01(fuseT * 1.45));

  // Color progression with zero opacity fade (Hero tokens -> Bridge frame & ink tokens)
  const fusePct = Math.round(fuseT * 100);
  const lineStroke =
    fusePct >= 100
      ? "var(--bridge-frame)"
      : fusePct <= 0
        ? "var(--nc-border, rgba(175, 184, 194, 0.38))"
        : `color-mix(in srgb, var(--bridge-frame) ${fusePct}%, var(--nc-border, rgba(175, 184, 194, 0.38)))`;

  const cornerPct = Math.round(cornerT * 100);
  const cornerColor =
    cornerPct >= 100
      ? "var(--bridge-ink)"
      : cornerPct <= 0
        ? "var(--nc-fg, #afb8c2)"
        : `color-mix(in srgb, var(--bridge-ink) ${cornerPct}%, var(--nc-fg, #afb8c2))`;

  // Horizontal outer perimeter + docking lines
  setLineSegment(
    els.lines.top,
    curLeft - 0.5,
    curTop,
    curRight + 0.5,
    curTop,
    jointGap,
    dashAttr,
    lineStroke,
  );
  setLineSegment(
    els.lines.bottom,
    curLeft - 0.5,
    curBottom,
    curRight + 0.5,
    curBottom,
    jointGap,
    dashAttr,
    lineStroke,
  );

  const hasSeg0 = hTopY - curTop > 0.25;
  if (els.lines.hTop) {
    if (!hasSeg0) {
      els.lines.hTop.style.visibility = "hidden";
    } else {
      setLineSegment(els.lines.hTop, curLeft, hTopY, curRight, hTopY, jointGap, dashAttr, lineStroke);
    }
  }

  const hasSeg2 = curBottom - hBotY > 0.25;
  if (els.lines.hBot) {
    if (!hasSeg2) {
      els.lines.hBot.style.visibility = "hidden";
    } else {
      setLineSegment(els.lines.hBot, curLeft, hBotY, curRight, hBotY, jointGap, dashAttr, lineStroke);
    }
  }

  // Bottom split divider & outer vertical segmented rails
  let hSplitY = curBottom;
  let curSplitX = (curLeft + curRight) * 0.5;
  let hasSeg3 = false;

  if (metrics.bottomSplit.mode === "horizontal") {
    const rawSplitY =
      curBottom -
      (1 - innerDockT) * Math.max(0, metrics.heroBottom - metrics.bottomSplit.splitY);
    hSplitY = Math.max(hBotY, Math.min(curBottom, rawSplitY));
    hasSeg3 = curBottom - hSplitY > 0.25;
    if (els.lines.botSplit) {
      if (!hasSeg3) {
        els.lines.botSplit.style.visibility = "hidden";
      } else {
        setLineSegment(
          els.lines.botSplit,
          curLeft,
          hSplitY,
          curRight,
          hSplitY,
          jointGap,
          dashAttr,
          lineStroke,
        );
      }
    }
  } else {
    const heroSpanW = Math.max(1, metrics.heroRight - metrics.heroLeft);
    const splitRatio = clamp01((metrics.bottomSplit.splitX - metrics.heroLeft) / heroSpanW);
    curSplitX = curLeft + splitRatio * (curRight - curLeft);
    setLineSegment(
      els.lines.botSplit,
      curSplitX,
      hBotY,
      curSplitX,
      curBottom,
      jointGap,
      dashAttr,
      lineStroke,
    );
  }

  const sideStops: readonly [boolean, number, number][] = [
    [hasSeg0, curTop - 0.5, hTopY],
    [true, hasSeg0 ? hTopY : curTop - 0.5, hasSeg2 || hasSeg3 ? hBotY : curBottom + 0.5],
    [hasSeg2, hBotY, hasSeg3 ? hSplitY : curBottom + 0.5],
    [hasSeg3, hSplitY, curBottom + 0.5],
  ];

  sideStops.forEach(([visible, yStart, yEnd], idx) => {
    const lEl = els.leftSegs[idx];
    const rEl = els.rightSegs[idx];
    if (!visible) {
      if (lEl) lEl.style.visibility = "hidden";
      if (rEl) rEl.style.visibility = "hidden";
      return;
    }
    setLineSegment(lEl, curLeft, yStart, curLeft, yEnd, jointGap, dashAttr, lineStroke);
    setLineSegment(rEl, curRight, yStart, curRight, yEnd, jointGap, dashAttr, lineStroke);
  });

  // Sliding internal junction blocks (shrink cleanly into target vertex upon docking)
  const slideSize = 7 * (1 - subProgress(innerDockT, 0.48, 0.98));
  setSquareRect(els.slideDots.hTopLeft, curLeft, hTopY, slideSize, cornerColor);
  setSquareRect(els.slideDots.hTopRight, curRight, hTopY, slideSize, cornerColor);
  setSquareRect(els.slideDots.hBotLeft, curLeft, hBotY, slideSize, cornerColor);
  setSquareRect(els.slideDots.hBotRight, curRight, hBotY, slideSize, cornerColor);

  if (metrics.bottomSplit.mode === "vertical") {
    const splitSlideSize = 7 * (1 - subProgress(splitSlideT, 0.5, 0.98));
    setSquareRect(
      els.slideDots.splitA,
      lerp(curSplitX, curLeft, splitSlideT),
      hBotY,
      splitSlideSize,
      cornerColor,
    );
    setSquareRect(
      els.slideDots.splitB,
      lerp(curSplitX, curRight, splitSlideT),
      curBottom,
      splitSlideSize,
      cornerColor,
    );
  } else {
    setSquareRect(els.slideDots.splitA, curLeft, hSplitY, slideSize, cornerColor);
    setSquareRect(els.slideDots.splitB, curRight, hSplitY, slideSize, cornerColor);
  }

  // 4 outer Split-Extrude corners -> exact match with `CornerCropMark` (`11x11` L-bracket + `2x2` dot)
  const cornerVerts: Record<CornerKey, { vx: number; vy: number }> = {
    tl: { vx: curLeft - 0.5 * cornerT, vy: curTop - 0.5 * cornerT },
    tr: { vx: curRight + 0.5 * cornerT, vy: curTop - 0.5 * cornerT },
    bl: { vx: curLeft - 0.5 * cornerT, vy: curBottom + 0.5 * cornerT },
    br: { vx: curRight + 0.5 * cornerT, vy: curBottom + 0.5 * cornerT },
  };

  const armLen = cornerT <= 0.005 ? 0 : 3.2 + 7.8 * cornerT;
  const armStrokeW = cornerT <= 0.005 ? 0 : 1.35 + (1 - cornerT) * 1.4;

  for (const key of CORNERS) {
    const { vx, vy } = cornerVerts[key];
    const { sx, sy } = CORNER_SIGNS[key];

    const bracketEl = els.brackets[key];
    const dotEl = els.cornerDots[key];

    if (bracketEl) {
      if (armLen <= 0.1) {
        bracketEl.style.visibility = "hidden";
      } else {
        bracketEl.style.visibility = "";
        bracketEl.setAttribute(
          "d",
          `M ${vx.toFixed(2)} ${(vy + sy * armLen).toFixed(2)} L ${vx.toFixed(2)} ${vy.toFixed(2)} L ${(vx + sx * armLen).toFixed(2)} ${vy.toFixed(2)}`,
        );
        bracketEl.setAttribute("stroke", cornerColor);
        bracketEl.setAttribute("stroke-width", armStrokeW.toFixed(2));
      }
    }

    if (metrics.showCornerDots) {
      const dotSize = lerp(7, 2, cornerT);
      const cx = vx + sx * 4 * cornerT;
      const cy = vy + sy * 4 * cornerT;
      setSquareRect(dotEl, cx, cy, dotSize, cornerColor);
    } else {
      const dotSize = lerp(7, 0, clamp01(cornerT * 1.3));
      const cx = vx + sx * 1.5 * cornerT;
      const cy = vy + sy * 1.5 * cornerT;
      setSquareRect(dotEl, cx, cy, dotSize, cornerColor);
    }
  }
}

export function HeroBridgeLineOverlay({
  overlayRef,
}: {
  overlayRef: RefObject<SVGSVGElement | null>;
}) {
  return (
    <svg
      ref={overlayRef}
      data-hero-bridge-lines
      aria-hidden="true"
      preserveAspectRatio="none"
      className="hero-bridge-line-svg"
    >
      <g shapeRendering="crispEdges" fill="none">
        {DOCK_LINE_KEYS.map((key) => (
          <line key={key} data-hb-line={key} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {SIDE_SEG_KEYS.map((segKey) => (
          <line
            key={`l-${segKey}`}
            data-hb-side={`l-${segKey}`}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {SIDE_SEG_KEYS.map((segKey) => (
          <line
            key={`r-${segKey}`}
            data-hb-side={`r-${segKey}`}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>

      <g shapeRendering="crispEdges">
        {SLIDE_DOT_KEYS.map((key) => (
          <rect key={key} data-hb-sdot={key} />
        ))}
      </g>

      <g>
        {CORNERS.map((corner) => (
          <g key={corner}>
            <path
              data-hb-corner-bracket={corner}
              fill="none"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <rect data-hb-corner-dot={corner} shapeRendering="crispEdges" />
          </g>
        ))}
      </g>
    </svg>
  );
}
