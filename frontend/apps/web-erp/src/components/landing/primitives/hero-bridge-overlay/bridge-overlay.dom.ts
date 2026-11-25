import {
  buildJunctionPath,
  type JunctionArms,
} from "../../hero/intro/introSvgPrimitives";
import {
  DOCK_LINE_KEYS,
  SIDE_SEG_KEYS,
  SLIDE_DOT_KEYS,
  type CornerKey,
} from "./bridge-overlay.math";

export type OverlayElements = {
  lines: Record<(typeof DOCK_LINE_KEYS)[number], SVGLineElement | null>;
  leftSegs: readonly (SVGLineElement | null)[];
  rightSegs: readonly (SVGLineElement | null)[];
  slideDots: Record<(typeof SLIDE_DOT_KEYS)[number], SVGPathElement | null>;
  brackets: Record<CornerKey, SVGPathElement | null>;
  cornerCrosses: Record<CornerKey, SVGPathElement | null>;
  cornerDots: Record<CornerKey, SVGRectElement | null>;
};

const overlayElementsCache = new WeakMap<SVGSVGElement, OverlayElements>();

export function getOverlayElements(svgEl: SVGSVGElement): OverlayElements {
  const cached = overlayElementsCache.get(svgEl);
  if (cached) return cached;

  const elements: OverlayElements = {
    lines: {
      top: svgEl.querySelector<SVGLineElement>('[data-hb-line="top"]'),
      bottom: svgEl.querySelector<SVGLineElement>('[data-hb-line="bottom"]'),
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
      hBotLeft: svgEl.querySelector<SVGPathElement>('[data-hb-sdot="hBotLeft"]'),
      hBotRight: svgEl.querySelector<SVGPathElement>('[data-hb-sdot="hBotRight"]'),
      splitA: svgEl.querySelector<SVGPathElement>('[data-hb-sdot="splitA"]'),
      splitB: svgEl.querySelector<SVGPathElement>('[data-hb-sdot="splitB"]'),
    },
    brackets: {
      tl: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="tl"]'),
      tr: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="tr"]'),
      bl: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="bl"]'),
      br: svgEl.querySelector<SVGPathElement>('[data-hb-corner-bracket="br"]'),
    },
    cornerCrosses: {
      tl: svgEl.querySelector<SVGPathElement>('[data-hb-corner-cross="tl"]'),
      tr: svgEl.querySelector<SVGPathElement>('[data-hb-corner-cross="tr"]'),
      bl: svgEl.querySelector<SVGPathElement>('[data-hb-corner-cross="bl"]'),
      br: svgEl.querySelector<SVGPathElement>('[data-hb-corner-cross="br"]'),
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

export function setLineSegment(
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

export function setCrosshairPath(
  pathEl: SVGPathElement | null,
  cx: number,
  cy: number,
  span: number,
  strokeColor: string,
  arms?: JunctionArms,
): void {
  if (!pathEl) return;
  if (span <= 0.3) {
    pathEl.style.visibility = "hidden";
    return;
  }

  const half = span * 0.5;
  const d = buildJunctionPath(
    cx,
    cy,
    arms ?? { left: half, right: half, up: half, down: half },
  );
  if (!d) {
    pathEl.style.visibility = "hidden";
    return;
  }
  pathEl.style.visibility = "";
  pathEl.setAttribute("d", d);
  pathEl.setAttribute("stroke", strokeColor);
}

export function setSquareRect(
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

