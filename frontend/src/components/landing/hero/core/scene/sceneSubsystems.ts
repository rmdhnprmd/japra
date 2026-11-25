import type { Group, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import {
  getCachedIntroPoses,
  preloadIntroMorphBinary,
  type UnpackedIntroPoses,
} from "../geometry/introMorphBinary";
import {
  createIntroMorphSubsystem,
  type IntroMorphSubsystem,
  type IntroPointsUniforms,
} from "../geometry/introMorphSubsystem";
import type { PointsUniforms, PulseUniforms } from "../pose/heroPoseTypes";
import type { AdaptiveQualityController } from "../state/adaptiveQuality";
import type { Bridge3DSubsystem } from "./bridge3DModule";

export type SceneSubsystemsDeps = {
  assembly: Group;
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  adaptive: AdaptiveQualityController;
  pointsUniforms: PointsUniforms;
  pulseUniforms: PulseUniforms;
  introPointsUniforms: IntroPointsUniforms;
  getViewportWidth: () => number;
  isContextLost: () => boolean;
  isIntroActive: () => boolean;
  canAnimate: () => boolean;
  renderZeroDt: () => void;
};

export type SceneSubsystemsController = {
  getBridge3D: () => Bridge3DSubsystem | null;
  getIntroSubsystem: () => IntroMorphSubsystem | null;
  getKnotHeight: () => number;
  getPointDrawRatio: () => number;
  loadBridge3D: () => void;
  scheduleBridgeIdleLoad: (initialProgress: number, initialMorph: number) => void;
  ensureReadyForMorph: (pointsFade: number) => void;
  syncPointsVisibility: (pointsFade: number) => boolean;
  syncPointTiers: (viewportWidth: number) => void;
  setPointRatio: (ratio: number) => void;
  setScaleDrawRatio: (ratio: number) => void;
  startIntroPoses: () => void;
  disposeIntro: () => void;
  disposeAll: () => void;
};

/**
 * Manages lazy-loaded Bridge 3D particle/pulse resources and Act 1 Intro bust poses.
 * Keeps `bridge3DModule` behind a dynamic import so Act 1 stays isolated and 60fps.
 */
export function createSceneSubsystemsController(
  deps: SceneSubsystemsDeps,
): SceneSubsystemsController {
  const {
    assembly,
    scene,
    camera,
    renderer,
    adaptive,
    pointsUniforms,
    pulseUniforms,
    introPointsUniforms,
    getViewportWidth,
    isContextLost,
    isIntroActive,
    canAnimate,
    renderZeroDt,
  } = deps;

  let disposed = false;
  let bridge3D: Bridge3DSubsystem | null = null;
  let bridge3DPromise: Promise<void> | null = null;
  let bridgeIdleHandle: { kind: "idle" | "timeout"; id: number } | null = null;
  let introSubsystem: IntroMorphSubsystem | null = null;
  let scaleDrawRatio = 1;

  const cancelBridgeIdleLoad = () => {
    if (!bridgeIdleHandle) return;
    if (bridgeIdleHandle.kind === "idle" && typeof window.cancelIdleCallback === "function") {
      window.cancelIdleCallback(bridgeIdleHandle.id);
    } else {
      window.clearTimeout(bridgeIdleHandle.id);
    }
    bridgeIdleHandle = null;
  };

  const loadBridge3D = () => {
    if (bridge3D || bridge3DPromise || disposed) return;
    cancelBridgeIdleLoad();
    bridge3DPromise = import("./bridge3DModule")
      .then(({ createBridge3DSubsystem }) => {
        if (disposed) return;
        const currentWidth = getViewportWidth();
        bridge3D = createBridge3DSubsystem({
          initialWidth: currentWidth,
          initialPointRatio: adaptive.getPointRatio(),
          assembly,
          pointsUniforms,
          pulseUniforms,
          scene,
          camera,
          renderer,
          isContextLost,
        });
        bridge3D.morphLoader.syncPointTier(currentWidth);
        bridge3D.morphLoader.setScaleDrawRatio(scaleDrawRatio);
        if (pointsUniforms.uPointsFade.value > 0.01) {
          bridge3D.morphLoader.ensureReadyForMorph(pointsUniforms.uPointsFade.value);
          renderZeroDt();
        }
      })
      .catch(() => {
        bridge3DPromise = null;
      });
  };

  const scheduleBridgeIdleLoad = (initialProgress: number, initialMorph: number) => {
    if (disposed || bridge3D || bridge3DPromise || bridgeIdleHandle) return;
    if (initialProgress > 0.05 || initialMorph > 0.002) {
      loadBridge3D();
    } else if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(
        () => {
          bridgeIdleHandle = null;
          loadBridge3D();
        },
        { timeout: 250 },
      );
      bridgeIdleHandle = { kind: "idle", id };
    } else {
      const id = window.setTimeout(() => {
        bridgeIdleHandle = null;
        loadBridge3D();
      }, 150);
      bridgeIdleHandle = { kind: "timeout", id };
    }
  };

  const attachIntroPoses = (poses: UnpackedIntroPoses) => {
    if (disposed || !isIntroActive() || introSubsystem) return;
    introSubsystem = createIntroMorphSubsystem({
      poses,
      assembly,
      initialWidth: getViewportWidth(),
      initialPointRatio: adaptive.getPointRatio(),
      uniforms: introPointsUniforms,
    });
    if (canAnimate()) renderZeroDt();
  };

  const startIntroPoses = () => {
    const cachedIntro = getCachedIntroPoses();
    if (cachedIntro) {
      attachIntroPoses(cachedIntro);
    } else {
      void preloadIntroMorphBinary().then((poses) => {
        if (poses) attachIntroPoses(poses);
      });
    }
  };

  const disposeIntro = () => {
    if (!introSubsystem) return;
    introSubsystem.dispose();
    introSubsystem = null;
  };

  return {
    getBridge3D: () => bridge3D,
    getIntroSubsystem: () => introSubsystem,
    getKnotHeight: () => bridge3D?.morphLoader.getKnotHeight() ?? 3.8,
    getPointDrawRatio: () => bridge3D?.morphLoader.getActiveDrawRatio() ?? 1,
    loadBridge3D,
    scheduleBridgeIdleLoad,
    ensureReadyForMorph: (pointsFade: number) => {
      if (pointsFade > 0.01) {
        if (!bridge3D) {
          loadBridge3D();
        } else {
          bridge3D.morphLoader.ensureReadyForMorph(pointsFade);
        }
      }
    },
    syncPointsVisibility: (pointsFade: number) => {
      if (!bridge3D) return false;
      return bridge3D.morphLoader.syncVisibility(pointsFade);
    },
    syncPointTiers: (viewportWidth: number) => {
      bridge3D?.morphLoader.syncPointTier(viewportWidth);
      introSubsystem?.syncPointTier(viewportWidth);
    },
    setPointRatio: (ratio: number) => {
      bridge3D?.morphLoader.setPointRatio(ratio);
      introSubsystem?.setPointRatio(ratio);
    },
    setScaleDrawRatio: (ratio: number) => {
      scaleDrawRatio = ratio;
      bridge3D?.morphLoader.setScaleDrawRatio(ratio);
    },
    startIntroPoses,
    disposeIntro,
    disposeAll: () => {
      disposed = true;
      cancelBridgeIdleLoad();
      disposeIntro();
      bridge3D?.dispose();
      bridge3D = null;
    },
  };
}

