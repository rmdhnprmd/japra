import { setSeamArchEndResolver } from "../scroll-control";
import type { FrameRect, SeamTargets } from "./seamMetrics";

export const SEAM_READY_ATTR = "data-seam-ready";

export type ChromeMaskMode = "none" | "top-only" | "frame";

export type ChromePaintOptions = {
  visible: boolean;
  opacity?: number;
  maskMode?: ChromeMaskMode;
  topCut?: number;
};

export type ChromePainter = (
  rect: FrameRect,
  fullW: number,
  fullH: number,
  options: ChromePaintOptions,
) => void;

function positionEdge(
  el: HTMLElement | null,
  transform: string,
  clipPath: string,
): void {
  if (!el) return;
  el.style.transform = transform;
  el.style.clipPath = clipPath;
}

function positionNode(el: HTMLElement | null, x: number, y: number): void {
  if (!el) return;
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
}

function positionBlade(
  el: HTMLElement | null,
  visible: boolean,
  transform = "",
): void {
  if (!el) return;
  el.style.visibility = visible ? "visible" : "hidden";
  el.style.pointerEvents = visible ? "auto" : "";
  if (visible) {
    el.style.transform = transform;
  }
}

function resetClipLayer(el: HTMLElement | null): void {
  if (!el) return;
  el.removeAttribute("data-seam-anim");
  el.removeAttribute("data-seam-frame-owned");
  el.style.clipPath = "";
  el.style.opacity = "";
  el.style.visibility = "";
  el.style.pointerEvents = "";
  el.querySelectorAll<HTMLElement>("[data-seam-frozen]").forEach((item) => {
    item.removeAttribute("data-seam-frozen");
    item.style.position = "sticky";
    item.style.transform = "";
  });
}

/**
 * Creates a GPU-transform painter for the 4 shutter blades, 4 dotted edges,
 * and 4 corner reticle nodes of `[data-seam-chrome]`.
 */
export function createChromePainter(chromeEl: HTMLElement): ChromePainter {
  const bladeTop = chromeEl.querySelector<HTMLElement>('[data-seam-blade="top"]');
  const bladeBottom = chromeEl.querySelector<HTMLElement>('[data-seam-blade="bottom"]');
  const bladeLeft = chromeEl.querySelector<HTMLElement>('[data-seam-blade="left"]');
  const bladeRight = chromeEl.querySelector<HTMLElement>('[data-seam-blade="right"]');
  const linesEl = chromeEl.querySelector<HTMLElement>("[data-seam-lines]");
  const edgeTop = chromeEl.querySelector<HTMLElement>('[data-seam-edge="top"]');
  const edgeBottom = chromeEl.querySelector<HTMLElement>('[data-seam-edge="bottom"]');
  const edgeLeft = chromeEl.querySelector<HTMLElement>('[data-seam-edge="left"]');
  const edgeRight = chromeEl.querySelector<HTMLElement>('[data-seam-edge="right"]');
  const nodeTL = chromeEl.querySelector<HTMLElement>('[data-seam-node="tl"]');
  const nodeTR = chromeEl.querySelector<HTMLElement>('[data-seam-node="tr"]');
  const nodeBL = chromeEl.querySelector<HTMLElement>('[data-seam-node="bl"]');
  const nodeBR = chromeEl.querySelector<HTMLElement>('[data-seam-node="br"]');

  return (rect, fullW, fullH, { visible, opacity = 1, maskMode = "none", topCut }) => {
    if (!visible) {
      chromeEl.style.visibility = "hidden";
      if (linesEl) linesEl.style.opacity = "0";
      positionBlade(bladeTop, false);
      positionBlade(bladeBottom, false);
      positionBlade(bladeLeft, false);
      positionBlade(bladeRight, false);
      return;
    }

    chromeEl.style.visibility = "visible";

    if (maskMode === "top-only") {
      positionBlade(
        bladeTop,
        true,
        `translate3d(0, ${(topCut ?? rect.top).toFixed(1)}px, 0)`,
      );
      positionBlade(bladeBottom, false);
      positionBlade(bladeLeft, false);
      positionBlade(bladeRight, false);
    } else if (maskMode === "frame") {
      positionBlade(bladeTop, true, `translate3d(0, ${rect.top.toFixed(1)}px, 0)`);
      positionBlade(bladeBottom, true, `translate3d(0, ${rect.bottom.toFixed(1)}px, 0)`);
      positionBlade(bladeLeft, true, `translate3d(${rect.left.toFixed(1)}px, 0, 0)`);
      positionBlade(bladeRight, true, `translate3d(${rect.right.toFixed(1)}px, 0, 0)`);
    } else {
      positionBlade(bladeTop, false);
      positionBlade(bladeBottom, false);
      positionBlade(bladeLeft, false);
      positionBlade(bladeRight, false);
    }

    if (linesEl) {
      linesEl.style.opacity = opacity <= 0 ? "0" : opacity >= 1 ? "1" : opacity.toFixed(3);
    }
    if (opacity <= 0) return;

    const clipH = `inset(-1px ${Math.max(0, fullW - rect.right).toFixed(1)}px -1px ${Math.max(0, rect.left).toFixed(1)}px)`;
    // Vertical edges span [-fullH, +fullH] (200% height at -top-full) so rect.top < 0 stays unclipped.
    const clipV = `inset(${Math.max(0, fullH + rect.top).toFixed(1)}px -1px ${Math.max(0, fullH - (rect.bottom + 1)).toFixed(1)}px -1px)`;

    positionEdge(edgeTop, `translate3d(0, ${rect.top.toFixed(1)}px, 0)`, clipH);
    positionEdge(edgeBottom, `translate3d(0, ${rect.bottom.toFixed(1)}px, 0)`, clipH);
    positionEdge(edgeLeft, `translate3d(${rect.left.toFixed(1)}px, 0, 0)`, clipV);
    positionEdge(edgeRight, `translate3d(${(rect.right - 1).toFixed(1)}px, 0, 0)`, clipV);

    positionNode(nodeTL, rect.left + 0.5, rect.top + 0.5);
    positionNode(nodeTR, rect.right - 0.5, rect.top + 0.5);
    positionNode(nodeBL, rect.left + 0.5, rect.bottom + 0.5);
    positionNode(nodeBR, rect.right - 0.5, rect.bottom + 0.5);
  };
}

/**
 * Clears all inline seam styles, animation attributes, and anchor resolvers.
 */
export function clearSeamStyles(targets: SeamTargets): void {
  document.documentElement.removeAttribute(SEAM_READY_ATTR);
  setSeamArchEndResolver(null);

  resetClipLayer(targets.modulesClipEl);
  resetClipLayer(targets.archClipEl);

  const { chromeEl } = targets;
  if (chromeEl) {
    chromeEl.removeAttribute("data-seam-anim");
    chromeEl.style.top = "";
    chromeEl.style.height = "";
    chromeEl.style.visibility = "hidden";
    chromeEl.style.opacity = "";

    const linesEl = chromeEl.querySelector<HTMLElement>("[data-seam-lines]");
    if (linesEl) linesEl.style.opacity = "0";

    chromeEl.querySelectorAll<HTMLElement>("[data-seam-blade]").forEach((blade) => {
      blade.style.transform = "";
      blade.style.visibility = "";
      blade.style.pointerEvents = "";
    });
  }
}

