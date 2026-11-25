import type { HeroGridMetrics } from "../../hero/core/layout/heroGridMetrics";
import {
  setCrosshairPath,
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

  const hasSeg2 = false;
  if (els.lines.hBot) {
    els.lines.hBot.style.visibility = "hidden";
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
  } else if (metrics.bottomSplit.mode === "vertical") {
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
  } else if (els.lines.botSplit) {
    els.lines.botSplit.style.visibility = "hidden";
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

/** Updates sliding internal junction crosshairs so they shrink cleanly into target vertices upon docking. */
export function updateSlideJunctionDots(
  els: OverlayElements,
  metrics: HeroGridMetrics,
  frame: BridgeOverlayFrame,
  split: SplitLinePositions,
): void {
  const { curLeft, curRight, curBottom, hBotY, cornerColor, innerDockT, splitSlideT } = frame;
  const slideSpan = 11 * (1 - subProgress(innerDockT, 0.48, 0.98));
  const slideHalf = slideSpan * 0.5;

  setCrosshairPath(els.slideDots.hBotLeft, 0, 0, 0, cornerColor);
  setCrosshairPath(els.slideDots.hBotRight, 0, 0, 0, cornerColor);

  if (metrics.bottomSplit.mode === "vertical") {
    const splitSlideSpan = 11 * (1 - subProgress(splitSlideT, 0.5, 0.98));
    const splitHalf = splitSlideSpan * 0.5;
    setCrosshairPath(
      els.slideDots.splitA,
      lerp(split.curSplitX, curLeft, splitSlideSpan > 0 ? splitSlideT : 1),
      hBotY,
      splitSlideSpan,
      cornerColor,
      { left: splitHalf, right: splitHalf, down: splitHalf },
    );
    setCrosshairPath(
      els.slideDots.splitB,
      lerp(split.curSplitX, curRight, splitSlideSpan > 0 ? splitSlideT : 1),
      curBottom,
      splitSlideSpan,
      cornerColor,
      { left: splitHalf, right: splitHalf, up: splitHalf },
    );
  } else if (metrics.bottomSplit.mode === "horizontal") {
    setCrosshairPath(els.slideDots.splitA, curLeft, split.hSplitY, slideSpan, cornerColor, {
      up: slideHalf,
      down: slideHalf,
      right: slideHalf,
    });
    setCrosshairPath(els.slideDots.splitB, curRight, split.hSplitY, slideSpan, cornerColor, {
      up: slideHalf,
      down: slideHalf,
      left: slideHalf,
    });
  } else {
    setCrosshairPath(els.slideDots.splitA, 0, 0, 0, cornerColor);
    setCrosshairPath(els.slideDots.splitB, 0, 0, 0, cornerColor);
  }
}

/** Transitions outer 11x11 corner brackets into CornerCropMark 11x11 L-brackets and optional 2x2 inner dots. */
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
  const crossSpan = 11 * (1 - clamp01(cornerT * 1.45));
  const crossHalf = crossSpan * 0.5;

  for (const key of CORNERS) {
    const { vx, vy } = cornerVerts[key];
    const { sx, sy } = CORNER_SIGNS[key];

    const bracketEl = els.brackets[key];
    const crossEl = els.cornerCrosses[key];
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

    setCrosshairPath(crossEl, vx, vy, crossSpan, cornerColor, {
      left: sx < 0 ? crossHalf : 0,
      right: sx > 0 ? crossHalf : 0,
      up: sy < 0 ? crossHalf : 0,
      down: sy > 0 ? crossHalf : 0,
    });

    if (metrics.showCornerDots) {
      const dotT = subProgress(cornerT, 0.3, 1);
      const dotSize = lerp(0, 2, dotT);
      const cx = vx + sx * 4 * cornerT;
      const cy = vy + sy * 4 * cornerT;
      setSquareRect(dotEl, cx, cy, dotSize, cornerColor);
    } else {
      setSquareRect(dotEl, vx, vy, 0, cornerColor);
    }
  }
}

