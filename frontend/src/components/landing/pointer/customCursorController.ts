import {
  BRIDGE_CURTAIN_SELECTOR,
  clamp,
  computeBridgeLavenderFactor,
  formatCursorInkCss,
  lerpInkChannel,
  resolveLavenderTargetFactor,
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
  let mode: CursorMode = "default";
  let morphTarget: HTMLElement | null = null;
  let morphBorderRadius = 4;
  let overBridgeZone = false;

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
  let lastInkStr = "";

  let rafId: number | null = null;
  let lastTickAt = 0;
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
    blobEl.style.width = "";
    blobEl.style.height = "";
    blobEl.style.marginLeft = "";
    blobEl.style.marginTop = "";
    blobEl.style.borderRadius = "";
  }

  function releaseMorphTarget() {
    morphTarget = null;
    clearMorphStyles();
    applyModeClass("default");
  }

  function setCursorVisibility(visible: boolean) {
    if (visible === cursorVisible) return;
    cursorVisible = visible;
    rootEl.classList.toggle("japra-cursor--visible", visible);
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
    releaseMorphTarget();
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
    const resolved = resolveModeAndTarget(target);
    overBridgeZone = Boolean(resolved.targetEl?.closest(BRIDGE_CURTAIN_SELECTOR));

    if (resolved.mode === "morph" && resolved.morphEl) {
      if (morphTarget !== resolved.morphEl) {
        morphTarget = resolved.morphEl;
        const rawRadius = Number.parseFloat(
          window.getComputedStyle(morphTarget).borderTopLeftRadius,
        );
        morphBorderRadius = (Number.isFinite(rawRadius) ? rawRadius : 0) + 2;
      }
    } else if (morphTarget) {
      morphTarget = null;
      clearMorphStyles();
    }

    applyModeClass(resolved.mode);
    targetInkFactor = resolveLavenderTargetFactor(
      resolved.targetEl,
      pointerY,
      getHeroBridgeProgress(),
    );
  }

  function syncMorphLockedTarget(): boolean {
    if (mode !== "morph" || !morphTarget) return false;
    if (!morphTarget.isConnected) {
      releaseMorphTarget();
      return false;
    }

    const rect = morphTarget.getBoundingClientRect();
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
    blobEl.style.width = `${w}px`;
    blobEl.style.height = `${h}px`;
    blobEl.style.marginLeft = `${-w / 2}px`;
    blobEl.style.marginTop = `${-h / 2}px`;
    blobEl.style.borderRadius = `${morphBorderRadius}px`;

    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    targetX = cx + clamp((pointerX - cx) * 0.14, -8, 8);
    targetY = cy + clamp((pointerY - cy) * 0.14, -8, 8);
    return true;
  }

  function ensureLoop() {
    if (destroyed || !mouseConfirmed || rafId !== null) return;
    lastTickAt = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function tick(now: number) {
    rafId = null;
    if (destroyed || !mouseConfirmed) return;

    const rawDt = lastTickAt > 0 ? now - lastTickAt : 16.667;
    lastTickAt = now;
    const step = clamp(rawDt / 16.667, 0.25, 2.5);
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

    if (isMorphLocked) {
      stretch += (0 - stretch) * stretchAlpha;
      const s = pressScale;
      blobEl.style.transform = `translate3d(${blobX}px, ${blobY}px, 0) scale(${s}, ${s})`;
    } else if (mode === "ignore") {
      stretch = 0;
      blobEl.style.transform = `translate3d(${blobX}px, ${blobY}px, 0) scale(0.5)`;
    } else {
      const moveX = blobX - prevX;
      const moveY = blobY - prevY;
      const velocity = Math.hypot(moveX, moveY) / step;
      const stretchTarget = Math.min(velocity * 0.022, 0.45);
      stretch += (stretchTarget - stretch) * stretchAlpha;
      if (velocity > 0.3) {
        angle = Math.atan2(moveY, moveX);
      }
      const scaleX = (1 + stretch) * pressScale;
      const scaleY = pressScale / (1 + stretch);
      blobEl.style.transform = `translate3d(${blobX}px, ${blobY}px, 0) rotate(${angle}rad) scale(${scaleX}, ${scaleY})`;
    }

    const settled =
      !isMorphLocked &&
      Math.abs(targetX - blobX) + Math.abs(targetY - blobY) <= 0.1 &&
      stretch <= 0.002 &&
      Math.abs(targetPress - pressScale) <= 0.002 &&
      Math.abs(targetInkFactor - inkFactor) <= 0.004;

    if (!settled) {
      rafId = window.requestAnimationFrame(tick);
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
    dotEl.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0)`;

    if (firstConfirm || !cursorVisible) {
      blobX = pointerX;
      blobY = pointerY;
      targetX = pointerX;
      targetY = pointerY;
      setCursorVisibility(true);
    }

    syncModeFromTarget(event.target);

    if (firstConfirm) {
      inkFactor = targetInkFactor;
      updateCursorInkCss(true);
    }

    if (fluidEngine) {
      const splatEnabled = mode !== "native" && mode !== "ignore";
      const tr = lerpInkChannel(0, targetInkFactor) / 255;
      const tg = lerpInkChannel(1, targetInkFactor) / 255;
      const tb = lerpInkChannel(2, targetInkFactor) / 255;
      fluidEngine.onPointerMove(pointerX, pointerY, splatEnabled, tr, tg, tb);
    }

    ensureLoop();
  }

  function handlePointerDown(event: PointerEvent) {
    if (destroyed || event.pointerType !== "mouse") return;
    confirmMouseMode();
    isPointerDown = true;
    ensureLoop();
  }

  function handlePointerUp(event: PointerEvent) {
    if (destroyed || event.pointerType !== "mouse") return;
    isPointerDown = false;
    ensureLoop();
  }

  function handlePointerLeave(event: MouseEvent) {
    if (destroyed || event.relatedTarget !== null) return;
    isPointerDown = false;
    setCursorVisibility(false);
    fluidEngine?.resetPointer();
  }

  function handleWindowBlur() {
    isPointerDown = false;
    setCursorVisibility(false);
    fluidEngine?.resetPointer();
  }

  function handleScroll() {
    if (destroyed || !mouseConfirmed) return;
    if (cursorVisible) {
      const el = document.elementFromPoint(pointerX, pointerY);
      overBridgeZone = Boolean(el?.closest(BRIDGE_CURTAIN_SELECTOR));
      const nextInkFactor = resolveLavenderTargetFactor(
        el,
        pointerY,
        getHeroBridgeProgress(),
      );
      if (nextInkFactor !== targetInkFactor || morphTarget) {
        targetInkFactor = nextInkFactor;
        ensureLoop();
      }
    } else if (morphTarget) {
      ensureLoop();
    }
  }

  function handleIntroComplete() {
    if (destroyed || !mouseConfirmed || !cursorVisible) return;
    const el = document.elementFromPoint(pointerX, pointerY);
    syncModeFromTarget(el);
    ensureLoop();
  }

  const unsubscribeBridge = subscribeHeroBridgeProgress((progress) => {
    if (!mouseConfirmed || !cursorVisible) return;
    if (!overBridgeZone && progress > 0.25 && progress < 1) {
      const el = document.elementFromPoint(pointerX, pointerY);
      overBridgeZone = Boolean(el?.closest(BRIDGE_CURTAIN_SELECTOR));
    }
    if (!overBridgeZone) return;
    targetInkFactor = computeBridgeLavenderFactor(progress, pointerY);
    ensureLoop();
  });

  updateCursorInkCss(true);

  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerdown", handlePointerDown, { passive: true });
  window.addEventListener("pointerup", handlePointerUp, { passive: true });
  window.addEventListener("blur", handleWindowBlur, { passive: true });
  window.addEventListener("scroll", handleScroll, { passive: true });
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
      targetInkFactor = 0;
      releaseMorphTarget();
      fluidEngine?.resetPointer();
      ensureLoop();
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribeBridge();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("japra:intro-complete", handleIntroComplete);
      document.documentElement.removeEventListener("mouseleave", handlePointerLeave);
      htmlEl.classList.remove("has-custom-cursor");
      setCursorVisibility(false);
      releaseMorphTarget();
      fluidEngine?.destroy();
      fluidEngine = null;
    },
  };
}
