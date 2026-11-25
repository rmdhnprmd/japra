import { createViewportResizeFilter } from "../../../motion/viewport";
import { subscribeTabVisibility } from "../../../motion/visibility";
import type { HeroPoseState, KnotUniforms, PointsUniforms } from "../pose/heroPoseTypes";
import {
  subscribeHeroBridgeProgress,
  subscribeHeroMorphProgress,
} from "../state/bridgeProgressStore";
import { subscribeHeroIntroProgress } from "../state/introProgressStore";
import type { HeroSceneRuntimeState } from "./sceneSetup";
import type { SceneTickerController } from "./sceneTicker";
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
  runtime: HeroSceneRuntimeState;
  ticker: Pick<SceneTickerController, "sync" | "detach" | "isAttached">;
  onHeroReveal: () => void;
  onIntroComplete: () => void;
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
    runtime,
    ticker,
    onHeroReveal,
    onIntroComplete,
    renderZeroDt,
  } = deps;

  const unsubscribeIntroProgress = subscribeHeroIntroProgress((nextProgress) => {
    runtime.introProgress = nextProgress;
    if (runtime.isIntroActive && !ticker.isAttached() && runtime.canAnimate()) {
      renderZeroDt();
    }
  });

  const unsubscribeBridgeProgress = subscribeHeroBridgeProgress((progress) => {
    knotUniforms.uProgress.value = progress;
    pointsUniforms.uProgress.value = progress;

    const wasCurtainHidden = runtime.isCurtainHidden;
    const nextHidden = progress >= 0.998;
    runtime.isCurtainHidden = nextHidden;

    if (nextHidden) {
      ticker.detach();
      return;
    }

    if (wasCurtainHidden) {
      ticker.sync();
      if (runtime.canAnimate()) renderZeroDt();
    }
  });

  const unsubscribeMorphProgress = subscribeHeroMorphProgress((morph) => {
    pointsUniforms.uMorph.value = morph;
  });

  const onPointerMove = (e: PointerEvent) => {
    if (!runtime.canAnimate()) return;
    poseState.pointerX = (e.clientX / viewport.getViewportWidth() - 0.5) * 2;
    poseState.pointerY = (e.clientY / viewport.getViewportHeight() - 0.5) * 2;
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    runtime.isContextLost = true;
    mount.removeAttribute("data-webgl-ready");
    ticker.sync();
  };

  const onContextRestored = () => {
    runtime.isContextLost = false;
    viewport.updateSize(true);
    mount.setAttribute("data-webgl-ready", "true");
    renderZeroDt();
    ticker.sync();
  };

  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  const shouldHandleWindowResize = createViewportResizeFilter();
  let resizeRafId: number | null = null;
  const onResize = () => {
    if (resizeRafId !== null) return;
    resizeRafId = window.requestAnimationFrame(() => {
      resizeRafId = null;
      if (runtime.disposed) return;
      viewport.updateSize(false);
      if (
        runtime.isInView &&
        runtime.isTabVisible &&
        !runtime.isCurtainHidden &&
        (!runtime.isHeroRevealed || !ticker.isAttached())
      ) {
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
      if (!runtime.disposed) {
        onResize();
      }
    });
  }

  const ioTarget = stageTarget ?? heroSection ?? wrapper;
  const io = new IntersectionObserver(
    (entries) => {
      const nextInView = entries.some((entry) => entry.isIntersecting);
      if (nextInView !== runtime.isInView) {
        runtime.isInView = nextInView;
        ticker.sync();
      }
    },
    { threshold: 0.01 },
  );
  io.observe(ioTarget);

  const unsubscribeVisibility = subscribeTabVisibility((visible) => {
    if (visible !== runtime.isTabVisible) {
      runtime.isTabVisible = visible;
      ticker.sync();
    }
  });

  const onReduceMotionChange = () => {
    if (runtime.reduceMotionQuery.matches) {
      ticker.detach();
    } else {
      ticker.sync();
    }
  };
  runtime.reduceMotionQuery.addEventListener("change", onReduceMotionChange);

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
    runtime.reduceMotionQuery.removeEventListener("change", onReduceMotionChange);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("resize", onWindowResize);
    window.removeEventListener("japra:hero-reveal", onHeroReveal);
    window.removeEventListener("japra:intro-complete", onIntroComplete);
  };
}
