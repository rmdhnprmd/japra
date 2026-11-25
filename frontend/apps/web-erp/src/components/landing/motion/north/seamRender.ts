import type { ChromePainter } from "./seamChrome";
import {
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
  syncStickyFreeze: (frozen: boolean) => void;
};

function setLayerState(
  el: HTMLElement,
  visible: boolean,
  pointerEvents: string,
  frameOwned = false,
): void {
  el.style.opacity = visible ? "1" : "0";
  el.style.visibility = visible ? "" : "hidden";
  el.style.pointerEvents = pointerEvents;
  el.toggleAttribute("data-seam-frame-owned", frameOwned);
  if (el.style.clipPath) {
    el.style.clipPath = "";
  }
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
  syncStickyFreeze,
}: RenderSeamParams): void {
  const {
    pinW,
    vh,
    bpLeft,
    bpRight,
    bpBottom,
    mod1AnchorTop,
    mod1UnstuckTopAtPin,
    modulesFrameTop,
    archFrameTop,
    archFrameBottom,
    leadDist,
  } = metrics;

  const isActive =
    (leadProgress > 0 && leadProgress < 1) || (pinProgress > 0 && pinProgress < 1);
  syncAnimLatch(isActive);
  // Freeze sticky MOD_01..MOD_05 during transform pinning so they never double-translate
  // downward inside `[data-seam-pin]` and detach from `edgeTop`.
  syncStickyFreeze(pinProgress > 0);

  // Phase 1: unpinned lead-in while user scrolls the final ~leadDist of #modules
  if (pinProgress <= 0) {
    setLayerState(archClipEl, false, "none");

    if (leadProgress <= 0) {
      setLayerState(modulesClipEl, true, "");
      paintChrome(
        { top: 0, right: bpRight, bottom: bpBottom, left: bpLeft },
        pinW,
        vh,
        { visible: false },
      );
      return;
    }

    const t = easeInOutCubic(Math.min(1, Math.max(0, leadProgress)));
    const remainingPx = (1 - leadProgress) * leadDist;
    const chromeTopVp = remainingPx;
    const mod1TopNow = Math.min(mod1AnchorTop, mod1UnstuckTopAtPin + remainingPx);
    const clipTopVp = lerp(0, Math.max(0, mod1TopNow), t);
    const clipTopLocal = clipTopVp - chromeTopVp;

    setLayerState(modulesClipEl, true, "");

    // Keep seam overlay edges hidden during Phase 1 so no extra cutoff line appears;
    // the top shutter simply clears the sticky upper banner down to MOD_01's existing top border.
    const frameTopLocal = mod1TopNow - chromeTopVp;
    paintChrome(
      { top: frameTopLocal, right: bpRight, bottom: bpBottom, left: bpLeft },
      pinW,
      vh,
      { visible: true, opacity: 0, maskMode: "top-only", topCut: clipTopLocal },
    );
    return;
  }

  // Phase 2-4: pinned handover
  const cx = (bpLeft + bpRight) * 0.5;
  const cy = Math.round(lerp(modulesFrameTop, bpBottom, 0.5));
  const reticle: FrameRect = {
    top: cy - RETICLE_HALF_PX,
    right: cx + RETICLE_HALF_PX,
    bottom: cy + RETICLE_HALF_PX,
    left: cx - RETICLE_HALF_PX,
  };

  if (pinProgress < PHASE_2_END) {
    // Phase 2: 4 corners shrink synchronously from MOD_01..MOD_06 bounds to center reticle
    const t = easeInOutCubic(pinProgress / PHASE_2_END);
    const rect: FrameRect = {
      top: lerp(modulesFrameTop, reticle.top, t),
      right: lerp(bpRight, reticle.right, t),
      bottom: lerp(bpBottom, reticle.bottom, t),
      left: lerp(bpLeft, reticle.left, t),
    };

    setLayerState(modulesClipEl, true, "", true);
    setLayerState(archClipEl, false, "none", false);
    paintChrome(rect, pinW, vh, { visible: true, maskMode: "frame" });
    return;
  }

  if (pinProgress < PHASE_3_END) {
    // Phase 3: seamless handover at center reticle
    const showArch = pinProgress >= PHASE_3_HANDOVER;

    setLayerState(modulesClipEl, !showArch, "none", !showArch);
    setLayerState(archClipEl, showArch, showArch ? "auto" : "none", showArch);
    paintChrome(reticle, pinW, vh, { visible: true, maskMode: "frame" });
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

    setLayerState(modulesClipEl, false, "none", false);
    setLayerState(archClipEl, true, "auto", true);
    paintChrome(rect, pinW, vh, { visible: true, maskMode: "frame" });
    return;
  }

  // Settled at 100%: unmasked #architecture
  setLayerState(modulesClipEl, false, "none", false);
  setLayerState(archClipEl, true, "auto", false);
  paintChrome(
    { top: archFrameTop, right: bpRight, bottom: bpBottom, left: bpLeft },
    pinW,
    vh,
    { visible: false },
  );
}

