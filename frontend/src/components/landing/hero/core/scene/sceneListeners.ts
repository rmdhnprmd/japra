import { createViewportResizeFilter } from "../../../motion/viewport";
import { subscribeTabVisibility } from "../../../motion/visibility";
import type { HeroPoseState, KnotUniforms, PointsUniforms } from "../pose/heroPoseTypes";
import {
  subscribeHeroBridgeProgress,
  subscribeHeroMorphProgress,
} from "../state/bridgeProgressStore";
import {
  type HeroIntroProgress,
  subscribeHeroIntroProgress,
} from "../state/introProgressStore";
import type { SceneViewportController } from "./sceneViewport";

export type HeroSceneListenersDeps = {
  mount: HTMLDivElement;
  wrapper: HTMLDivElement;
  canvas: HTMLCanvasElement;
  stageTarget: HTMLElement | null;
  heroSection: HTMLElement | null;
  bridgeHeadline: HTMLElement | null;
  viewport: SceneViewportController;
  poseState: HeroPoseState;
  knotUniforms: KnotUniforms;
  pointsUniforms: PointsUniforms;
  reduceMotionQuery: MediaQueryList;
  isDisposed: () => boolean;
  canAnimate: () => boolean;
  isTickerAttached: () => boolean;
  getState: () => {
    isIntroActive: boolean;
    isHeroRevealed: boolean;
    isInView: boolean;
    isTabVisible: boolean;
    isCurtainHidden: boolean;
  };
  setIntroProgress: (next: HeroIntroProgress) => void;
  setCurtainHidden: (hidden: boolean) => void;
  setInView: (inView: boolean) => void;
  setTabVisible: (visible: boolean) => void;
  setContextLost: (lost: boolean) => void;
  onHeroReveal: () => void;
  onIntroComplete: () => void;
  syncLoop: () => void;
  detachTicker: () => void;
  renderZeroDt: () => void;
};

/**
 * Attaches all store subscriptions, WebGL context loss handlers, passive pointer/resize
 * listeners, ResizeObserver, IntersectionObserver, tab visibility, and reduced-motion listeners.
 * Returns a deterministic cleanup function.
 */
export function bindHeroSceneListeners(deps: HeroSceneListenersDeps): () => void {
  const {
    mount,
    wrapper,
    canvas,
    stageTarget,
    heroSection,
    bridgeHeadline,
    viewport,
    poseState,
    knotUniforms,
    pointsUniforms,
    reduceMotionQuery,
    isDisposed,
    canAnimate,
    isTickerAttached,
    getState,
    setIntroProgress,
    setCurtainHidden,
    setInView,
    setTabVisible,
    setContextLost,
    onHeroReveal,
    onIntroComplete,
    syncLoop,
    detachTicker,
    renderZeroDt,
  } = deps;

  const unsubscribeIntroProgress = subscribeHeroIntroProgress((nextProgress) => {
    setIntroProgress(nextProgress);
    if (getState().isIntroActive && !isTickerAttached() && canAnimate()) {
      renderZeroDt();
    }
  });

  const unsubscribeBridgeProgress = subscribeHeroBridgeProgress((progress) => {
    knotUniforms.uProgress.value = progress;
    pointsUniforms.uProgress.value = progress;

    const wasCurtainHidden = getState().isCurtainHidden;
    const nextHidden = progress >= 0.998;
    setCurtainHidden(nextHidden);

    if (nextHidden) {
      detachTicker();
      return;
    }

    if (wasCurtainHidden) {
      syncLoop();
      if (canAnimate()) renderZeroDt();
    }
  });

  const unsubscribeMorphProgress = subscribeHeroMorphProgress((morph) => {
    pointsUniforms.uMorph.value = morph;
  });

  const onPointerMove = (e: PointerEvent) => {
    if (!canAnimate()) return;
    poseState.pointerX = (e.clientX / viewport.getViewportWidth() - 0.5) * 2;
    poseState.pointerY = (e.clientY / viewport.getViewportHeight() - 0.5) * 2;
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    setContextLost(true);
    mount.removeAttribute("data-webgl-ready");
    syncLoop();
  };

  const onContextRestored = () => {
    setContextLost(false);
    viewport.updateSize(true);
    mount.setAttribute("data-webgl-ready", "true");
    renderZeroDt();
    syncLoop();
  };

  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  const shouldHandleWindowResize = createViewportResizeFilter();
  let resizeRafId: number | null = null;
  const onResize = () => {
    if (resizeRafId !== null) return;
    resizeRafId = window.requestAnimationFrame(() => {
      resizeRafId = null;
      if (isDisposed()) return;
      viewport.updateSize(false);
      const { isInView, isTabVisible, isCurtainHidden, isHeroRevealed } = getState();
      if (isInView && isTabVisible && !isCurtainHidden && (!isHeroRevealed || !isTickerAttached())) {
        renderZeroDt();
      }
    });
  };
  const onWindowResize = () => {
    if (shouldHandleWindowResize()) {
      onResize();
    }
  };

  const ro = new ResizeObserver(onResize);
  ro.observe(mount);
  if (bridgeHeadline) {
    ro.observe(bridgeHeadline);
  }

  if (document.fonts?.ready && document.fonts.status !== "loaded") {
    void document.fonts.ready.then(() => {
      if (!isDisposed()) {
        onResize();
      }
    });
  }

  const ioTarget = stageTarget ?? heroSection ?? wrapper;
  const io = new IntersectionObserver(
    (entries) => {
      const nextInView = entries.some((entry) => entry.isIntersecting);
      if (nextInView !== getState().isInView) {
        setInView(nextInView);
        syncLoop();
      }
    },
    { threshold: 0.01 },
  );
  io.observe(ioTarget);

  const unsubscribeVisibility = subscribeTabVisibility((visible) => {
    if (visible !== getState().isTabVisible) {
      setTabVisible(visible);
      syncLoop();
    }
  });

  const onReduceMotionChange = () => {
    if (reduceMotionQuery.matches) {
      detachTicker();
    } else {
      syncLoop();
    }
  };
  reduceMotionQuery.addEventListener("change", onReduceMotionChange);

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("resize", onWindowResize, { passive: true });
  window.addEventListener("japra:hero-reveal", onHeroReveal);
  window.addEventListener("japra:intro-complete", onIntroComplete);

  return () => {
    if (resizeRafId !== null) {
      window.cancelAnimationFrame(resizeRafId);
      resizeRafId = null;
    }
    unsubscribeIntroProgress();
    unsubscribeBridgeProgress();
    unsubscribeMorphProgress();
    ro.disconnect();
    io.disconnect();
    unsubscribeVisibility();
    reduceMotionQuery.removeEventListener("change", onReduceMotionChange);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("resize", onWindowResize);
    window.removeEventListener("japra:hero-reveal", onHeroReveal);
    window.removeEventListener("japra:intro-complete", onIntroComplete);
  };
}
