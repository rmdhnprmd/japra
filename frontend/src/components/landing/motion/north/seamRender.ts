import type { ChromePainter } from "./seamChrome";
import {
  computeClipPath,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  type FrameRect,
  type SeamMetrics,
} from "./seamMetrics";

const RETICLE_HALF_PX = 8;
const PHASE_2_END = 0.44;
const PHASE_3_HANDOVER = 0.46;
const PHASE_3_END = 0.48;
const PHASE_4_END = 0.99;

type RenderSeamParams = {
  metrics: SeamMetrics;
  leadProgress: number;
  pinProgress: number;
  modulesClipEl: HTMLElement;
  archClipEl: HTMLElement;
  paintChrome: ChromePainter;
  syncAnimLatch: (active: boolean) => void;
};

function setClipLayerState(
  el: HTMLElement,
  opacity: string,
  pointerEvents: string,
  clipPath: string,
): void {
  el.style.opacity = opacity;
  el.style.pointerEvents = pointerEvents;
  el.style.clipPath = clipPath;
}

/**
 * Applies the current Phase 1-4 or settled state to `#modules`, `#architecture`,
 * and `[data-seam-chrome]` for a given `(leadProgress, pinProgress)` pair.
 */
export function renderSeamFrame({
  metrics,
  leadProgress,
  pinProgress,
  modulesClipEl,
  archClipEl,
  paintChrome,
  syncAnimLatch,
}: RenderSeamParams): void {
  const {
    pinW,
    vh,
    modulesBounds,
    archBounds,
    bpLeft,
    bpRight,
    bpBottom,
    headerClearance,
    archFrameTop,
    archFrameBottom,
    leadDist,
  } = metrics;

  const isActive =
    (leadProgress > 0 && leadProgress < 1) || (pinProgress > 0 && pinProgress < 1);
  syncAnimLatch(isActive);

  // Phase 1: unpinned lead-in while user scrolls the final ~leadDist of #modules
  if (pinProgress <= 0) {
    setClipLayerState(archClipEl, "0", "none", "");

    if (leadProgress <= 0) {
      setClipLayerState(modulesClipEl, "1", "", "");
      paintChrome({ top: 0, right: bpRight, bottom: bpBottom, left: bpLeft }, pinW, vh, false);
      return;
    }

    const t = easeInOutCubic(Math.min(1, Math.max(0, leadProgress)));
    const chromeTopVp = (1 - leadProgress) * leadDist;
    const clipTopVp = lerp(0, headerClearance, t);
    const clipTopLocal = clipTopVp - chromeTopVp;

    const modulesTopInset = Math.max(0, clipTopLocal - modulesBounds.top);
    setClipLayerState(
      modulesClipEl,
      "1",
      "",
      `inset(${modulesTopInset.toFixed(1)}px 0px 0px 0px)`,
    );

    // Keep top edge & corner markers below navbar clearance so they never descend behind the glass header.
    const frameTopLocal = headerClearance - chromeTopVp;
    paintChrome(
      { top: frameTopLocal, right: bpRight, bottom: bpBottom, left: bpLeft },
      pinW,
      vh,
      true,
      t,
    );
    return;
  }

  // Phase 2-4: pinned handover
  const cx = (bpLeft + bpRight) * 0.5;
  const cy = Math.round(lerp(headerClearance, vh, 0.5));
  const reticle: FrameRect = {
    top: cy - RETICLE_HALF_PX,
    right: cx + RETICLE_HALF_PX,
    bottom: cy + RETICLE_HALF_PX,
    left: cx - RETICLE_HALF_PX,
  };

  if (pinProgress < PHASE_2_END) {
    // Phase 2: 4 corners shrink synchronously to center reticle
    const t = easeInOutCubic(pinProgress / PHASE_2_END);
    const rect: FrameRect = {
      top: lerp(headerClearance, reticle.top, t),
      right: lerp(bpRight, reticle.right, t),
      bottom: lerp(bpBottom, reticle.bottom, t),
      left: lerp(bpLeft, reticle.left, t),
    };

    setClipLayerState(modulesClipEl, "1", "", computeClipPath(rect, modulesBounds, pinW));
    setClipLayerState(archClipEl, "0", "none", "");
    paintChrome(rect, pinW, vh, true);
    return;
  }

  if (pinProgress < PHASE_3_END) {
    // Phase 3: seamless handover at center reticle
    const showArch = pinProgress >= PHASE_3_HANDOVER;

    setClipLayerState(
      modulesClipEl,
      showArch ? "0" : "1",
      "none",
      showArch ? "" : computeClipPath(reticle, modulesBounds, pinW),
    );
    setClipLayerState(
      archClipEl,
      showArch ? "1" : "0",
      showArch ? "auto" : "none",
      computeClipPath(reticle, archBounds, pinW),
    );
    paintChrome(reticle, pinW, vh, true);
    return;
  }

  if (pinProgress < PHASE_4_END) {
    // Phase 4: symmetric expansion into #architecture (100svh)
    const t = easeOutCubic((pinProgress - PHASE_3_END) / (1 - PHASE_3_END));
    const rect: FrameRect = {
      top: lerp(reticle.top, archFrameTop, t),
      right: lerp(reticle.right, bpRight, t),
      bottom: lerp(reticle.bottom, archFrameBottom, t),
      left: lerp(reticle.left, bpLeft, t),
    };

    setClipLayerState(modulesClipEl, "0", "none", "");
    setClipLayerState(archClipEl, "1", "auto", computeClipPath(rect, archBounds, pinW));
    paintChrome(rect, pinW, vh, true);
    return;
  }

  // Settled at 100%: unclipped #architecture
  setClipLayerState(modulesClipEl, "0", "none", "");
  setClipLayerState(archClipEl, "1", "auto", "");
  paintChrome(
    { top: archFrameTop, right: bpRight, bottom: archFrameBottom, left: bpLeft },
    pinW,
    vh,
    false,
  );
}

