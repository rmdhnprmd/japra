import {
  clamp,
  computeBridgeLavenderFactor,
  formatCursorInkCss,
  lerpMistChannel,
  resolveLavenderState,
  resolveModeAndTarget,
  type CursorMode,
} from "./cursorTargetResolver";
import {
  getHeroBridgeProgress,
  subscribeHeroBridgeProgress,
} from "../hero/core/state/bridgeProgressStore";
import type { FluidMistController } from "./fluidMistEngine";

export type { CursorMode } from "./cursorTargetResolver";

export type CustomCursorController = {
  attachFluidEngine: (engine: FluidMistController | null) => void;
  resetRoute: () => void;
  destroy: () => void;
};

function quantizePx(value: number): number {
  return Math.round(value * 20) / 20;
}

/**
 * Imperative DOM/rAF controller for the custom dot + morphing/stretching blob cursor.
 * Zero React re-renders per frame; self-terminating rAF when settled.
 */
export function createCustomCursorController(
  rootEl: HTMLElement,
  blobEl: HTMLElement,
  dotEl: HTMLElement,
): CustomCursorController {
  let destroyed = false;
  let mouseConfirmed = false;
  let cursorVisible = false;
  let cursorMoving = false;
  let mode: CursorMode = "default";
  let morphTarget: HTMLElement | null = null;
  let morphNavCapsule: Element | null = null;
  let cachedMorphRect: DOMRect | null = null;
  let morphRectDirty = false;
  let morphAnimating = false;
  let morphBorderRadius = 4;
  let lastMorphW = -1;
  let lastMorphH = -1;
  let lastMorphRadius = -1;
  let lastMoveTarget: EventTarget | null = null;
  let overBridgeZone = false;
  let isStaticLavender = false;

  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;
  let blobX = 0;
  let blobY = 0;
  let stretch = 0;
  let angle = 0;
  let isPointerDown = false;
  let pressScale = 1;

  let inkFactor = 0;
  let targetInkFactor = 0;
  let targetMistDarkFactor = 0;
  let lastInkStr = "";

  let rafId: number | null = null;
  let scrollRafId: number | null = null;
  let lastTickAt = 0;
  let lastRootTransform = "";
  let lastDotTransform = "";
  let lastBlobTransform = "";
  let fluidEngine: FluidMistController | null = null;

  const htmlEl = document.documentElement;

  function applyModeClass(nextMode: CursorMode) {
    if (nextMode === mode) return;
    if (mode !== "default") {
      rootEl.classList.remove(`japra-cursor--${mode}`);
    }
    mode = nextMode;
    if (nextMode !== "default") {
      rootEl.classList.add(`japra-cursor--${nextMode}`);
    }
  }

  function clearMorphStyles() {
    lastMorphW = -1;
    lastMorphH = -1;
    lastMorphRadius = -1;
    blobEl.style.width = "";
    blobEl.style.height = "";
    blobEl.style.marginLeft = "";
    blobEl.style.marginTop = "";
    blobEl.style.borderRadius = "";
  }

  function releaseMorphTarget() {
    morphTarget = null;
    morphNavCapsule = null;
    cachedMorphRect = null;
    morphRectDirty = false;
    morphAnimating = false;
    lastMoveTarget = null;
    clearMorphStyles();
    applyModeClass("default");
  }

  function cancelScrollCheck() {
    if (scrollRafId !== null) {
      window.cancelAnimationFrame(scrollRafId);
      scrollRafId = null;
    }
  }

  function setCursorVisibility(visible: boolean) {
    if (visible === cursorVisible) return;
    cursorVisible = visible;
    rootEl.classList.toggle("japra-cursor--visible", visible);
  }

  function setCursorMoving(moving: boolean) {
    if (moving === cursorMoving) return;
    cursorMoving = moving;
    rootEl.classList.toggle("japra-cursor--moving", moving);
  }

  function setRootTransform(x: number, y: number) {
    const next = `translate3d(${quantizePx(x)}px, ${quantizePx(y)}px, 0)`;
    if (next !== lastRootTransform) {
      lastRootTransform = next;
      rootEl.style.transform = next;
    }
  }

  function setDotTransform(dx: number, dy: number) {
    const next = `translate3d(${quantizePx(dx)}px, ${quantizePx(dy)}px, 0)`;
    if (next !== lastDotTransform) {
      lastDotTransform = next;
      dotEl.style.transform = next;
    }
  }

  function setBlobTransform(next: string) {
    if (next !== lastBlobTransform) {
      lastBlobTransform = next;
      blobEl.style.transform = next;
    }
  }

  function confirmMouseMode() {
    if (mouseConfirmed) return;
    mouseConfirmed = true;
    htmlEl.classList.add("has-custom-cursor");
  }

  function yieldToNonMouseInput() {
    mouseConfirmed = false;
    htmlEl.classList.remove("has-custom-cursor");
    setCursorVisibility(false);
    setCursorMoving(false);
    releaseMorphTarget();
    cancelScrollCheck();
    fluidEngine?.pause();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function updateCursorInkCss(force = false) {
    const next = formatCursorInkCss(inkFactor);
    if (force || next !== lastInkStr) {
      lastInkStr = next;
      rootEl.style.setProperty("--cursor-ink", next);
    }
  }

  function syncModeFromTarget(target: EventTarget | null) {
    lastMoveTarget = target;
    const resolved = resolveModeAndTarget(target);
    const lavender = resolveLavenderState(
      resolved.targetEl,
      pointerY,
      getHeroBridgeProgress(),
    );
    overBridgeZone = lavender.overBridgeZone;
    isStaticLavender = lavender.isStaticLavender;

    if (resolved.mode === "morph" && resolved.morphEl) {
      if (morphTarget !== resolved.morphEl) {
        morphTarget = resolved.morphEl;
        morphNavCapsule = morphTarget.closest(".nav-capsule");
        cachedMorphRect = null;
        morphRectDirty = true;
        const rawRadius = Number.parseFloat(
          window.getComputedStyle(morphTarget).borderTopLeftRadius,
        );
        morphBorderRadius = (Number.isFinite(rawRadius) ? rawRadius : 0) + 2;
      }
    } else if (morphTarget) {
      morphTarget = null;
      morphNavCapsule = null;
      cachedMorphRect = null;
      morphRectDirty = false;
      morphAnimating = false;
      clearMorphStyles();
    }

    applyModeClass(resolved.mode);
    targetInkFactor = lavender.factor;
    targetMistDarkFactor = lavender.mistDarkFactor;
  }

  function syncMorphLockedTarget(): boolean {
    if (mode !== "morph" || !morphTarget) {
      morphAnimating = false;
      return false;
    }
    if (!morphTarget.isConnected) {
      releaseMorphTarget();
      return false;
    }

    morphAnimating = Boolean(morphNavCapsule?.hasAttribute("data-pill-anim"));
    if (morphRectDirty || !cachedMorphRect || morphAnimating) {
      cachedMorphRect = morphTarget.getBoundingClientRect();
      morphRectDirty = false;
    }

    const rect = cachedMorphRect;
    const outOfBounds =
      pointerX < rect.left - 8 ||
      pointerX > rect.right + 8 ||
      pointerY < rect.top - 8 ||
      pointerY > rect.bottom + 8;

    if (rect.width === 0 || rect.height === 0 || outOfBounds) {
      releaseMorphTarget();
      return false;
    }

    const w = rect.width + 8;
    const h = rect.height + 8;
    if (w !== lastMorphW) {
      lastMorphW = w;
      blobEl.style.width = `${w}px`;
      blobEl.style.marginLeft = `${-w / 2}px`;
    }
    if (h !== lastMorphH) {
      lastMorphH = h;
      blobEl.style.height = `${h}px`;
      blobEl.style.marginTop = `${-h / 2}px`;
    }
    if (morphBorderRadius !== lastMorphRadius) {
      lastMorphRadius = morphBorderRadius;
      blobEl.style.borderRadius = `${morphBorderRadius}px`;
    }

    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    targetX = cx + clamp((pointerX - cx) * 0.14, -8, 8);
    targetY = cy + clamp((pointerY - cy) * 0.14, -8, 8);
    return true;
  }

  function ensureLoop() {
    if (destroyed || !mouseConfirmed || rafId !== null) return;
    setCursorMoving(true);
    lastTickAt = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function tick(now: number) {
    rafId = null;
    if (destroyed || !mouseConfirmed) {
      setCursorMoving(false);
      return;
    }

    const rawDt = lastTickAt > 0 ? Math.max(0, now - lastTickAt) : 16.667;
    lastTickAt = now;
    const step = clamp(rawDt / 16.667, 0.05, 2.5);
    const posAlpha = 1 - Math.pow(1 - 0.2, step);
    const stretchAlpha = 1 - Math.pow(1 - 0.25, step);
    const pressAlpha = 1 - Math.pow(1 - 0.3, step);
    const inkAlpha = 1 - Math.pow(1 - 0.24, step);

    // Track morph target rect inside rAF (handles scroll & navbar capsule transitions)
    const isMorphLocked = syncMorphLockedTarget();
    if (!isMorphLocked) {
      targetX = pointerX;
      targetY = pointerY;
    }

    const prevX = blobX;
    const prevY = blobY;
    blobX += (targetX - blobX) * posAlpha;
    blobY += (targetY - blobY) * posAlpha;

    const targetPress = isPointerDown ? 0.82 : 1;
    pressScale += (targetPress - pressScale) * pressAlpha;

    inkFactor += (targetInkFactor - inkFactor) * inkAlpha;
    updateCursorInkCss();

    setRootTransform(blobX, blobY);
    setDotTransform(pointerX - blobX, pointerY - blobY);

    if (isMorphLocked) {
      stretch += (0 - stretch) * stretchAlpha;
      const s = pressScale.toFixed(3);
      setBlobTransform(`scale(${s}, ${s})`);
    } else if (mode === "ignore") {
      stretch = 0;
      setBlobTransform("scale(0.5)");
    } else {
      const moveX = blobX - prevX;
      const moveY = blobY - prevY;
      const velocity = Math.hypot(moveX, moveY) / step;
      const stretchTarget = Math.min(velocity * 0.022, 0.45);
      stretch += (stretchTarget - stretch) * stretchAlpha;
      if (velocity > 0.3) {
        angle = Math.atan2(moveY, moveX);
      }
      const scaleX = ((1 + stretch) * pressScale).toFixed(3);
      const scaleY = (pressScale / (1 + stretch)).toFixed(3);
      setBlobTransform(`rotate(${angle.toFixed(3)}rad) scale(${scaleX}, ${scaleY})`);
    }

    const settled =
      (!isMorphLocked || (!morphRectDirty && !morphAnimating)) &&
      Math.abs(targetX - blobX) + Math.abs(targetY - blobY) <= 0.1 &&
      stretch <= 0.002 &&
      Math.abs(targetPress - pressScale) <= 0.002 &&
      Math.abs(targetInkFactor - inkFactor) <= 0.004;

    if (!settled) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      setCursorMoving(false);
    }
  }

  function handlePointerMove(event: PointerEvent) {
    if (destroyed) return;
    if (event.pointerType !== "mouse") {
      if (mouseConfirmed) yieldToNonMouseInput();
      return;
    }

    const firstConfirm = !mouseConfirmed;
    confirmMouseMode();

    pointerX = event.clientX;
    pointerY = event.clientY;

    if (firstConfirm || !cursorVisible) {
      blobX = pointerX;
      blobY = pointerY;
      targetX = pointerX;
      targetY = pointerY;
      setRootTransform(blobX, blobY);
      setDotTransform(0, 0);
      setCursorVisibility(true);
    } else {
      setDotTransform(pointerX - blobX, pointerY - blobY);
    }

    if (event.target !== lastMoveTarget) {
      syncModeFromTarget(event.target);
    } else if (overBridgeZone && !isStaticLavender) {
      targetInkFactor = computeBridgeLavenderFactor(
        getHeroBridgeProgress(),
        pointerY,
      );
      targetMistDarkFactor = targetInkFactor;
    }

    if (firstConfirm) {
      inkFactor = targetInkFactor;
      updateCursorInkCss(true);
    }

    if (fluidEngine) {
      const ptxActive = htmlEl.getAttribute("data-ptx-active") === "true";
      const splatEnabled = !ptxActive && mode !== "native" && mode !== "ignore";
      const tr = lerpMistChannel(0, targetMistDarkFactor);
      const tg = lerpMistChannel(1, targetMistDarkFactor);
      const tb = lerpMistChannel(2, targetMistDarkFactor);
      fluidEngine.onPointerMove(pointerX, pointerY, splatEnabled, tr, tg, tb);
    }

    ensureLoop();
  }

  function handlePointerDown(event: PointerEvent) {
    if (destroyed || event.pointerType !== "mouse") return;
    confirmMouseMode();
    isPointerDown = true;
    lastMoveTarget = null;
    ensureLoop();
  }

  function handlePointerUp(event: PointerEvent) {
    if (destroyed || event.pointerType !== "mouse") return;
    isPointerDown = false;
    lastMoveTarget = null;
    ensureLoop();
  }

  function handlePointerLeave(event: MouseEvent) {
    if (destroyed || event.relatedTarget !== null) return;
    isPointerDown = false;
    lastMoveTarget = null;
    cancelScrollCheck();
    setCursorVisibility(false);
    setCursorMoving(false);
    fluidEngine?.resetPointer();
  }

  function handleWindowBlur() {
    isPointerDown = false;
    lastMoveTarget = null;
    cancelScrollCheck();
    setCursorVisibility(false);
    setCursorMoving(false);
    fluidEngine?.resetPointer();
  }

  function flushScrollCheck() {
    scrollRafId = null;
    if (destroyed || !mouseConfirmed || !cursorVisible) return;
    const el = document.elementFromPoint(pointerX, pointerY);
    if (el !== lastMoveTarget) {
      lastMoveTarget = null;
    }
    const lavender = resolveLavenderState(
      el,
      pointerY,
      getHeroBridgeProgress(),
    );
    overBridgeZone = lavender.overBridgeZone;
    isStaticLavender = lavender.isStaticLavender;
    targetMistDarkFactor = lavender.mistDarkFactor;
    if (lavender.factor !== targetInkFactor || morphTarget) {
      targetInkFactor = lavender.factor;
      ensureLoop();
    }
  }

  function handleScroll() {
    if (destroyed || !mouseConfirmed) return;
    if (morphTarget) {
      morphRectDirty = true;
      ensureLoop();
    }
    if (cursorVisible && scrollRafId === null) {
      scrollRafId = window.requestAnimationFrame(flushScrollCheck);
    }
  }

  function handleResize() {
    if (destroyed || !mouseConfirmed || !morphTarget) return;
    morphRectDirty = true;
    ensureLoop();
  }

  function handleIntroComplete() {
    if (destroyed || !mouseConfirmed || !cursorVisible) return;
    const el = document.elementFromPoint(pointerX, pointerY);
    syncModeFromTarget(el);
    ensureLoop();
  }

  const unsubscribeBridge = subscribeHeroBridgeProgress((progress) => {
    if (!mouseConfirmed || !cursorVisible) return;
    if (!overBridgeZone && !isStaticLavender && progress > 0.25 && progress < 1) {
      const el = document.elementFromPoint(pointerX, pointerY);
      const lavender = resolveLavenderState(el, pointerY, progress);
      overBridgeZone = lavender.overBridgeZone;
      isStaticLavender = lavender.isStaticLavender;
      if (isStaticLavender) {
        targetInkFactor = lavender.factor;
        targetMistDarkFactor = lavender.mistDarkFactor;
        ensureLoop();
        return;
      }
    }
    if (!overBridgeZone) return;
    targetInkFactor = computeBridgeLavenderFactor(progress, pointerY);
    targetMistDarkFactor = targetInkFactor;
    ensureLoop();
  });

  updateCursorInkCss(true);

  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerdown", handlePointerDown, { passive: true });
  window.addEventListener("pointerup", handlePointerUp, { passive: true });
  window.addEventListener("blur", handleWindowBlur, { passive: true });
  window.addEventListener("scroll", handleScroll, { passive: true });
  window.addEventListener("resize", handleResize, { passive: true });
  window.addEventListener("japra:intro-complete", handleIntroComplete);
  document.documentElement.addEventListener("mouseleave", handlePointerLeave);

  return {
    attachFluidEngine(engine: FluidMistController | null) {
      if (destroyed) {
        engine?.destroy();
        return;
      }
      fluidEngine = engine;
    },

    resetRoute() {
      overBridgeZone = false;
      isStaticLavender = false;
      targetInkFactor = 0;
      targetMistDarkFactor = 0;
      cancelScrollCheck();
      releaseMorphTarget();
      fluidEngine?.resetPointer();
      if (mouseConfirmed && cursorVisible) {
        window.requestAnimationFrame(() => {
          if (destroyed || !mouseConfirmed || !cursorVisible) return;
          const el = document.elementFromPoint(pointerX, pointerY);
          syncModeFromTarget(el);
          ensureLoop();
        });
      }
      ensureLoop();
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribeBridge();
      cancelScrollCheck();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("japra:intro-complete", handleIntroComplete);
      document.documentElement.removeEventListener("mouseleave", handlePointerLeave);
      htmlEl.classList.remove("has-custom-cursor");
      setCursorVisibility(false);
      setCursorMoving(false);
      releaseMorphTarget();
      lastRootTransform = "";
      lastDotTransform = "";
      lastBlobTransform = "";
      rootEl.style.transform = "";
      blobEl.style.transform = "";
      dotEl.style.transform = "";
      fluidEngine?.destroy();
      fluidEngine = null;
    },
  };
}
