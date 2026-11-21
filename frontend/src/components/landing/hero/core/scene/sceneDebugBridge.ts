import type { WebGLRenderer } from "three";
import { BRIDGE_HEART_3D } from "../../../content/bridgeContent";
import { MOBILE_BREAKPOINT_PX } from "../math/heroCoreMath";
import type { KnotUniforms, PointsUniforms } from "../pose/heroPoseTypes";
import type { AdaptiveQualityController } from "../state/adaptiveQuality";
import { registerHeroDebugBridge } from "../state/heroDebugState";
import type { Bridge3DSubsystem } from "./bridge3DModule";

export type HeroSceneDebugDeps = {
  renderer: WebGLRenderer;
  adaptive: AdaptiveQualityController;
  knotUniforms: KnotUniforms;
  pointsUniforms: PointsUniforms;
  getViewportWidth: () => number;
  getLastAppliedDpr: () => number;
  getLastDebugFrameMs: () => number;
  getBridge3D: () => Bridge3DSubsystem | null;
  isCurtainHidden: () => boolean;
  canAnimate: () => boolean;
  onAdaptiveQualityChange: () => void;
};

/** Registers the dev-only `window.__JAPRA_3D_DEBUG__` telemetry bridge. */
export function attachHeroSceneDebugBridge(deps: HeroSceneDebugDeps): () => void {
  if (process.env.NODE_ENV !== "development") {
    return () => {};
  }

  const {
    renderer,
    adaptive,
    knotUniforms,
    pointsUniforms,
    getViewportWidth,
    getLastAppliedDpr,
    getLastDebugFrameMs,
    getBridge3D,
    isCurtainHidden,
    canAnimate,
    onAdaptiveQualityChange,
  } = deps;

  registerHeroDebugBridge({
    getSnapshot: () => {
      const snap = adaptive.getSnapshot();
      const viewportWidth = getViewportWidth();
      const ptStats = getBridge3D()?.morphLoader.getPointStats() ?? {
        defaultPoints:
          viewportWidth < MOBILE_BREAKPOINT_PX
            ? BRIDGE_HEART_3D.mobilePointCount
            : BRIDGE_HEART_3D.desktopPointCount,
        activePoints: 0,
        isAttached: false,
      };
      const p = knotUniforms.uProgress.value;
      const m = pointsUniforms.uMorph.value;
      const phase = isCurtainHidden()
        ? "hidden"
        : m >= 0.85
          ? "heart"
          : p > 0.2 || m > 0.01
            ? "morph"
            : "hero";
      const lastDebugFrameMs = getLastDebugFrameMs();
      return {
        fps: lastDebugFrameMs > 0 ? Number((1000 / lastDebugFrameMs).toFixed(1)) : 60,
        frameMs: Number(lastDebugFrameMs.toFixed(2)),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        points: renderer.info.render.points,
        defaultPoints: ptStats.defaultPoints,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length ?? 0,
        effectiveDpr: getLastAppliedDpr(),
        baseDpr: snap.baseDpr,
        phase,
        isPaused: !canAnimate(),
        adaptive: snap,
      };
    },
    setAdaptiveEnabled: (enabled: boolean) => {
      if (adaptive.setEnabled(enabled)) {
        onAdaptiveQualityChange();
      }
    },
  });

  return () => {
    registerHeroDebugBridge(null);
  };
}

