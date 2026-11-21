import { setSeamArchEndResolver } from "../scroll-control";
import type { FrameRect, SeamTargets } from "./seamMetrics";

export const SEAM_READY_ATTR = "data-seam-ready";

export type ChromePainter = (
  rect: FrameRect,
  fullW: number,
  fullH: number,
  visible: boolean,
  opacity?: number,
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

function resetClipLayer(el: HTMLElement | null): void {
  if (!el) return;
  el.removeAttribute("data-seam-anim");
  el.style.clipPath = "";
  el.style.opacity = "";
  el.style.pointerEvents = "";
}

/**
 * Creates a GPU-transform painter for the 4 dotted edges and 4 corner reticle
 * nodes of `[data-seam-chrome]`.
 */
export function createChromePainter(chromeEl: HTMLElement): ChromePainter {
  const edgeTop = chromeEl.querySelector<HTMLElement>('[data-seam-edge="top"]');
  const edgeBottom = chromeEl.querySelector<HTMLElement>('[data-seam-edge="bottom"]');
  const edgeLeft = chromeEl.querySelector<HTMLElement>('[data-seam-edge="left"]');
  const edgeRight = chromeEl.querySelector<HTMLElement>('[data-seam-edge="right"]');
  const nodeTL = chromeEl.querySelector<HTMLElement>('[data-seam-node="tl"]');
  const nodeTR = chromeEl.querySelector<HTMLElement>('[data-seam-node="tr"]');
  const nodeBL = chromeEl.querySelector<HTMLElement>('[data-seam-node="bl"]');
  const nodeBR = chromeEl.querySelector<HTMLElement>('[data-seam-node="br"]');

  return (rect, fullW, fullH, visible, opacity = 1) => {
    if (!visible || opacity <= 0) {
      chromeEl.style.opacity = "0";
      return;
    }

    chromeEl.style.opacity = opacity >= 1 ? "1" : opacity.toFixed(3);

    const clipH = `inset(-1px ${Math.max(0, fullW - rect.right).toFixed(1)}px -1px ${Math.max(0, rect.left).toFixed(1)}px)`;
    // Vertical edges span [-fullH, +fullH] (200% height at -top-full) so rect.top < 0 stays unclipped.
    const clipV = `inset(${Math.max(0, fullH + rect.top).toFixed(1)}px -1px ${Math.max(0, fullH - rect.bottom).toFixed(1)}px -1px)`;

    positionEdge(edgeTop, `translate3d(0, ${rect.top.toFixed(1)}px, 0)`, clipH);
    positionEdge(edgeBottom, `translate3d(0, ${rect.bottom.toFixed(1)}px, 0)`, clipH);
    positionEdge(edgeLeft, `translate3d(${rect.left.toFixed(1)}px, 0, 0)`, clipV);
    positionEdge(edgeRight, `translate3d(${rect.right.toFixed(1)}px, 0, 0)`, clipV);

    positionNode(nodeTL, rect.left, rect.top);
    positionNode(nodeTR, rect.right, rect.top);
    positionNode(nodeBL, rect.left, rect.bottom);
    positionNode(nodeBR, rect.right, rect.bottom);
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
    chromeEl.style.opacity = "";
  }
}

