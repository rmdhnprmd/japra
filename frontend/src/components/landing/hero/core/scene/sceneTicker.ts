import { loadGsap } from "../../../motion/load-gsap";
import type { AdaptiveQualityController } from "../state/adaptiveQuality";

const MIN_FRAME_INTERVAL_MS = 1000 / 60 - 3.5; // Caps 120Hz/240Hz displays cleanly at 60fps VSync.
const MAX_DELTA_SEC = 0.05; // Clamp frame delta to 50ms so animations never jump after tab resume.

export type SceneTickerDeps = {
  adaptive: AdaptiveQualityController;
  isDisposed: () => boolean;
  canAnimate: () => boolean;
  onFrame: (dt: number) => void;
  onAdaptiveQualityChange: () => void;
};

export type SceneTickerController = {
  loadAndSync: () => void;
  sync: () => void;
  detach: () => void;
  isAttached: () => boolean;
  getLastDebugFrameMs: () => number;
};

/**
 * Owns the single GSAP ticker rAF subscription, 60fps VSync cap for high-refresh displays,
 * delta-time clamping, smoothed frame-time telemetry, and adaptive quality sampling.
 */
export function createSceneTickerController(deps: SceneTickerDeps): SceneTickerController {
  const { adaptive, isDisposed, canAnimate, onFrame, onAdaptiveQualityChange } = deps;

  let isTickerAttached = false;
  let skipNextDt = true;
  let lastRenderMs = performance.now();
  let lastDebugFrameMs = 16.67;
  let gsapInstance: typeof import("gsap")["gsap"] | null = null;

  const detach = () => {
    if (!isTickerAttached) return;
    isTickerAttached = false;
    gsapInstance?.ticker.remove(onGsapTick);
  };

  const onGsapTick = () => {
    if (!canAnimate()) {
      detach();
      return;
    }

    const now = performance.now();
    const rawFrameMs = now - lastRenderMs;

    // Cap 120Hz+ ProMotion displays cleanly at ~60fps.
    if (!skipNextDt && rawFrameMs < MIN_FRAME_INTERVAL_MS) {
      return;
    }

    const dt = skipNextDt ? 0 : Math.min(MAX_DELTA_SEC, Math.max(0, rawFrameMs * 0.001));
    const wasSkipped = skipNextDt;
    skipNextDt = false;
    lastRenderMs = now;

    if (!wasSkipped && rawFrameMs > 0) {
      lastDebugFrameMs = lastDebugFrameMs * 0.85 + rawFrameMs * 0.15;
      if (adaptive.recordFrame(rawFrameMs)) {
        onAdaptiveQualityChange();
      }
    }

    onFrame(dt);
  };

  const attach = () => {
    if (isTickerAttached || !gsapInstance || isDisposed()) return;
    isTickerAttached = true;
    skipNextDt = true;
    lastRenderMs = performance.now();
    adaptive.resetWindow();
    // Prioritize = false so Three.js runs AFTER Lenis (prioritize: true) and GSAP scrub tweens.
    gsapInstance.ticker.add(onGsapTick, false, false);
  };

  const sync = () => {
    if (canAnimate()) {
      attach();
    } else {
      detach();
    }
  };

  const loadAndSync = () => {
    void loadGsap().then(({ gsap }) => {
      if (isDisposed()) return;
      gsapInstance = gsap;
      sync();
    });
  };

  return {
    loadAndSync,
    sync,
    detach,
    isAttached: () => isTickerAttached,
    getLastDebugFrameMs: () => lastDebugFrameMs,
  };
}
