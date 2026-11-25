import type { HeroGridMetrics } from "../../hero/core/layout/heroGridMetrics";
import { getOverlayElements } from "./bridge-overlay.dom";
import { computeBridgeOverlayFrame } from "./bridge-overlay.frame";
import {
  updateDockAndSideLines,
  updateExtrudeCorners,
  updateSlideJunctionDots,
} from "./bridge-overlay.layers";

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
  const nextViewBox = `0 0 ${metrics.svgWidth} ${metrics.svgHeight}`;
  if (svgEl.getAttribute("viewBox") !== nextViewBox) {
    svgEl.setAttribute("viewBox", nextViewBox);
  }

  const frame = computeBridgeOverlayFrame(metrics, morphProgress);
  const split = updateDockAndSideLines(els, metrics, frame);
  updateSlideJunctionDots(els, metrics, frame, split);
  updateExtrudeCorners(els, metrics, frame);
}
