import { BRIDGE_HEART_3D } from "../../../content/bridgeContent";
import { evaluateHeroCorePose } from "../pose/heroPoseEvaluator";
import { createHeartPaletteVectors } from "../pose/heroPoseTypes";
import { evaluateIntroCorePose } from "../pose/introPoseEvaluator";
import {
  createAdaptiveQualityController,
  setHeroAdaptiveDegraded,
} from "../state/adaptiveQuality";
import {
  getHeroBridgeProgress,
  getHeroMorphProgress,
  setHeroBridgeProgress,
  setHeroMorphProgress,
} from "../state/bridgeProgressStore";
import { attachHeroSceneDebugBridge } from "./sceneDebugBridge";
import { bindHeroSceneListeners } from "./sceneListeners";
import {
  createHeroKnotGraph,
  createHeroSceneRuntimeState,
  createHeroWebGLRenderer,
  queryHeroStageElements,
} from "./sceneSetup";
import { createSceneSubsystemsController } from "./sceneSubsystems";
import { createSceneTickerController } from "./sceneTicker";
import { createHeroSceneUniforms, createInitialHeroPoseState } from "./sceneUniforms";
import { createSceneViewportController } from "./sceneViewport";

export {
  getHeroBridgeProgress,
  getHeroMorphProgress,
  setHeroBridgeProgress,
  setHeroMorphProgress,
};

/**
 * Mounts the shared single-canvas Hero ribbon knot -> morphing particle heart -> beating 72 BPM
 * scene. Reuses one WebGLRenderer, runs inside the single GSAP ticker rAF loop, lazy-loads &
 * pre-warms Bridge 3D resources on idle, adapts quality only when sustained FPS < 45, and pauses
 * cleanly when hidden or off-screen.
 */
export function mountHeroCoreScene(
  mount: HTMLDivElement,
  wrapper: HTMLDivElement,
): (() => void) | undefined {
  const renderer = createHeroWebGLRenderer();
  if (!renderer) return undefined;

  const canvas = renderer.domElement;
  const beatPeriodSec = 60 / Math.max(1, BRIDGE_HEART_3D.bpm);
  const initialWidth = Math.max(
    300,
    Math.floor(mount.clientWidth || mount.getBoundingClientRect().width),
  );
  const initialProgress = getHeroBridgeProgress();
  const initialMorph = getHeroMorphProgress();

  const palette = createHeartPaletteVectors();
  const adaptive = createAdaptiveQualityController(window.devicePixelRatio || 1);
  const { knotUniforms, pointsUniforms, pulseUniforms, introPointsUniforms } =
    createHeroSceneUniforms({
      initialWidth,
      initialProgress,
      initialMorph,
      palette,
    });

  const { scene, camera, assembly, knotMesh, dispose: disposeKnot } =
    createHeroKnotGraph(knotUniforms);
  const stage = queryHeroStageElements(wrapper);
  const runtime = createHeroSceneRuntimeState(stage.isInitialIntroActive, initialProgress);
  const poseState = createInitialHeroPoseState();

  const viewport = createSceneViewportController({
    mount,
    initialWidth,
    bridgeSection: stage.bridgeSection,
    bridgeHeadline: stage.bridgeHeadline,
    bridgeFrame: stage.bridgeFrame,
    renderer,
    camera,
    adaptive,
    knotUniforms,
    pointsUniforms,
    introPointsUniforms,
    onWidthSyncTiers: (width) => subsystems.syncPointTiers(width),
  });

  const renderPose = (dt: number) => {
    if (runtime.isContextLost) return;
    const layoutMetrics = viewport.getLayoutMetrics();

    if (runtime.isIntroActive) {
      evaluateIntroCorePose({
        dt,
        introProgress: runtime.introProgress.load,
        introReveal: runtime.introProgress.reveal,
        state: poseState,
        layoutMetrics,
        camera,
        assembly,
        knotMesh,
        knotUniforms,
        introSubsystem: subsystems.getIntroSubsystem(),
      });
      renderer.render(scene, camera);
      return;
    }

    const bridge3D = subsystems.getBridge3D();
    evaluateHeroCorePose({
      dt,
      state: poseState,
      layoutMetrics,
      beatPeriodSec,
      reduceMotion: runtime.reduceMotionQuery.matches,
      camera,
      assembly,
      knotMesh,
      pulseRingMesh: bridge3D?.pulseRingMesh ?? null,
      pointsMaterial: bridge3D?.pointsMaterial ?? null,
      knotUniforms,
      pointsUniforms,
      pulseUniforms,
      palette,
      getKnotHeight: subsystems.getKnotHeight,
      getPointDrawRatio: subsystems.getPointDrawRatio,
      ensureReadyForMorph: subsystems.ensureReadyForMorph,
      syncPointsVisibility: subsystems.syncPointsVisibility,
      setScaleDrawRatio: subsystems.setScaleDrawRatio,
    });
    renderer.render(scene, camera);
  };

  const subsystems = createSceneSubsystemsController({
    assembly,
    scene,
    camera,
    renderer,
    adaptive,
    pointsUniforms,
    pulseUniforms,
    introPointsUniforms,
    getViewportWidth: viewport.getViewportWidth,
    isContextLost: () => runtime.isContextLost,
    isIntroActive: () => runtime.isIntroActive,
    canAnimate: runtime.canAnimate,
    renderZeroDt: () => renderPose(0),
  });

  viewport.updateSize(true);
  mount.replaceChildren(canvas);
  mount.setAttribute("data-webgl-ready", "true");
  window.dispatchEvent(new CustomEvent("japra:hero-webgl-ready"));

  if (runtime.isIntroActive) {
    subsystems.startIntroPoses();
    // Pre-compile knotMesh shader program on frame 1 so post-100% Hero Knot crossfade has zero compile hitch.
    knotMesh.visible = true;
    knotUniforms.uMeshFade.value = 0;
    renderer.compile(scene, camera);
  }

  // Warm up current shader program cleanly on frame 1.
  renderPose(0);

  // Defer Bridge particle pre-warm until after Act 1 finishes so intro holds 60fps.
  if (!runtime.isIntroActive) {
    subsystems.scheduleBridgeIdleLoad(initialProgress, initialMorph);
  }

  const applyAdaptiveQuality = () => {
    viewport.reapplyResolution();
    subsystems.setPointRatio(adaptive.getPointRatio());
    setHeroAdaptiveDegraded(adaptive.getSnapshot().isDegraded);
  };

  const ticker = createSceneTickerController({
    adaptive,
    isDisposed: () => runtime.disposed,
    canAnimate: runtime.canAnimate,
    onFrame: renderPose,
    onAdaptiveQualityChange: applyAdaptiveQuality,
  });
  ticker.loadAndSync();

  const detachDebugBridge = attachHeroSceneDebugBridge({
    renderer,
    adaptive,
    knotUniforms,
    pointsUniforms,
    getViewportWidth: viewport.getViewportWidth,
    getLastAppliedDpr: viewport.getLastAppliedDpr,
    getLastDebugFrameMs: ticker.getLastDebugFrameMs,
    getBridge3D: subsystems.getBridge3D,
    isCurtainHidden: () => runtime.isCurtainHidden,
    canAnimate: runtime.canAnimate,
    onAdaptiveQualityChange: applyAdaptiveQuality,
  });

  const unbindListeners = bindHeroSceneListeners({
    mount,
    wrapper,
    canvas,
    stageTarget: stage.stageTarget,
    heroSection: stage.heroSection,
    bridgeHeadline: stage.bridgeHeadline,
    viewport,
    poseState,
    knotUniforms,
    pointsUniforms,
    runtime,
    ticker,
    onHeroReveal: () => {
      if (runtime.isIntroActive || runtime.isHeroRevealed) return;
      runtime.isHeroRevealed = true;
      ticker.sync();
    },
    onIntroComplete: () => {
      if (!runtime.isIntroActive && runtime.isHeroRevealed) return;
      runtime.isIntroActive = false;
      runtime.isHeroRevealed = true;
      subsystems.disposeIntro();
      if (runtime.canAnimate()) renderPose(0);
      ticker.sync();
      subsystems.scheduleBridgeIdleLoad(initialProgress, initialMorph);
    },
    renderZeroDt: () => renderPose(0),
  });

  ticker.sync();

  return () => {
    runtime.disposed = true;
    setHeroAdaptiveDegraded(false);
    detachDebugBridge();
    ticker.detach();
    unbindListeners();
    subsystems.disposeAll();
    disposeKnot();
    renderer.dispose();
    canvas.remove();
    mount.removeAttribute("data-webgl-ready");
  };
}
