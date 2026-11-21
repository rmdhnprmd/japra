import type { HeroGridMetrics } from "../../hero/core/layout/heroGridMetrics";
import {
  setLineSegment,
  setSquareRect,
  type OverlayElements,
} from "./bridge-overlay.dom";
import type { BridgeOverlayFrame } from "./bridge-overlay.frame";
import {
  CORNERS,
  CORNER_SIGNS,
  clamp01,
  lerp,
  subProgress,
  type CornerKey,
} from "./bridge-overlay.math";

export type SplitLinePositions = {
  hSplitY: number;
  curSplitX: number;
};

/** Updates outer perimeter, docking dividers, and vertical segmented side rails. */
export function updateDockAndSideLines(
  els: OverlayElements,
  metrics: HeroGridMetrics,
  frame: BridgeOverlayFrame,
): SplitLinePositions {
  const { curLeft, curRight, curTop, curBottom, hBotY, jointGap, dashAttr, lineStroke } = frame;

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

  const hasSeg2 = curBottom - hBotY > 0.25;
  if (els.lines.hBot) {
    if (!hasSeg2) {
      els.lines.hBot.style.visibility = "hidden";
    } else {
      setLineSegment(els.lines.hBot, curLeft, hBotY, curRight, hBotY, jointGap, dashAttr, lineStroke);
    }
  }

  let hSplitY = curBottom;
  let curSplitX = (curLeft + curRight) * 0.5;
  let hasSeg3 = false;

  if (metrics.bottomSplit.mode === "horizontal") {
    const rawSplitY =
      curBottom -
      (1 - frame.innerDockT) * Math.max(0, metrics.heroBottom - metrics.bottomSplit.splitY);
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
    [true, curTop - 0.5, hasSeg2 || hasSeg3 ? hBotY : curBottom + 0.5],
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

  return { hSplitY, curSplitX };
}

/** Updates sliding internal junction blocks so they shrink cleanly into target vertices upon docking. */
export function updateSlideJunctionDots(
  els: OverlayElements,
  metrics: HeroGridMetrics,
  frame: BridgeOverlayFrame,
  split: SplitLinePositions,
): void {
  const { curLeft, curRight, curBottom, hBotY, cornerColor, innerDockT, splitSlideT } = frame;
  const slideSize = 7 * (1 - subProgress(innerDockT, 0.48, 0.98));

  setSquareRect(els.slideDots.hBotLeft, curLeft, hBotY, slideSize, cornerColor);
  setSquareRect(els.slideDots.hBotRight, curRight, hBotY, slideSize, cornerColor);

  if (metrics.bottomSplit.mode === "vertical") {
    const splitSlideSize = 7 * (1 - subProgress(splitSlideT, 0.5, 0.98));
    setSquareRect(
      els.slideDots.splitA,
      lerp(split.curSplitX, curLeft, splitSlideT),
      hBotY,
      splitSlideSize,
      cornerColor,
    );
    setSquareRect(
      els.slideDots.splitB,
      lerp(split.curSplitX, curRight, splitSlideT),
      curBottom,
      splitSlideSize,
      cornerColor,
    );
  } else {
    setSquareRect(els.slideDots.splitA, curLeft, split.hSplitY, slideSize, cornerColor);
    setSquareRect(els.slideDots.splitB, curRight, split.hSplitY, slideSize, cornerColor);
  }
}

/** Extrudes the 4 outer 7x7 squares into CornerCropMark 11x11 L-brackets and 2x2 inner dots. */
export function updateExtrudeCorners(
  els: OverlayElements,
  metrics: HeroGridMetrics,
  frame: BridgeOverlayFrame,
): void {
  const { curLeft, curRight, curTop, curBottom, cornerT, cornerColor } = frame;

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

