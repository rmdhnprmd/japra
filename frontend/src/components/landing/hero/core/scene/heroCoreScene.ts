import {
  FrontSide,
  Group,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";
import { BRIDGE_HEART_3D } from "../../../content/bridgeContent";
import { loadGsap } from "../../../motion/load-gsap";
import { MQ } from "../../../motion/tokens";
import { buildRibbonParameterGeometry } from "../geometry/ribbonGeometry";
import { FOV_DEG } from "../math/heroCoreMath";
import { KNOT_BASE_EULER } from "../math/heroThreeMath";
import { evaluateHeroCorePose } from "../pose/heroPoseEvaluator";
import { createHeartPaletteVectors } from "../pose/heroPoseTypes";
import { evaluateIntroCorePose } from "../pose/introPoseEvaluator";
import { KNOT_FRAGMENT_SHADER, KNOT_VERTEX_SHADER } from "../shaders/knotShaders";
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
import { getHeroIntroProgress } from "../state/introProgressStore";
import { attachHeroSceneDebugBridge } from "./sceneDebugBridge";
import { bindHeroSceneListeners } from "./sceneListeners";
import { createSceneSubsystemsController } from "./sceneSubsystems";
import { createHeroSceneUniforms, createInitialHeroPoseState } from "./sceneUniforms";
import { createSceneViewportController } from "./sceneViewport";

export {
  getHeroBridgeProgress,
  getHeroMorphProgress,
  setHeroBridgeProgress,
  setHeroMorphProgress,
};

const MIN_FRAME_INTERVAL_MS = 1000 / 60 - 3.5; // Caps 120Hz/240Hz displays cleanly at 60fps VSync.
const MAX_DELTA_SEC = 0.05; // Clamp frame delta to 50ms so animations never jump after tab resume.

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
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      alpha: true,
      antialias: false,
      stencil: false,
      depth: true,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
  } catch {
    return undefined;
  }

  renderer.setClearColor(0x000000, 0);

  const canvas = renderer.domElement;
  canvas.className = "pointer-events-none block h-full w-full";

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV_DEG, 1, 0.1, 60);
  camera.position.set(0, 0, 6.2);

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

  const knotGeometry = buildRibbonParameterGeometry();
  const knotMaterial = new ShaderMaterial({
    vertexShader: KNOT_VERTEX_SHADER,
    fragmentShader: KNOT_FRAGMENT_SHADER,
    uniforms: knotUniforms,
    side: FrontSide,
    transparent: true,
    blending: NormalBlending,
    depthWrite: true,
    depthTest: true,
  });

  const knotMesh = new Mesh(knotGeometry, knotMaterial);
  knotMesh.frustumCulled = false;
  knotMesh.renderOrder = 1;

  const knotHolder = new Group();
  knotHolder.rotation.copy(KNOT_BASE_EULER);
  knotHolder.add(knotMesh);

  const assembly = new Group();
  assembly.add(knotHolder);
  scene.add(assembly);

  const stageTarget = wrapper.closest<HTMLElement>("[data-bridge-pin]");
  const heroSection = wrapper.closest<HTMLElement>("#hero-section");
  const bridgeRoot = stageTarget ?? wrapper.parentElement;
  const bridgeSection = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-section]") ?? null;
  const bridgeHeadline = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-headline]") ?? null;
  const bridgeFrame = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-frame]") ?? null;

  const introRoot =
    wrapper.closest("[data-intro-state]") ?? document.querySelector("[data-intro-state]");
  const initialIntroState = introRoot?.getAttribute("data-intro-state");

  let disposed = false;
  let isContextLost = false;
  let isIntroActive = Boolean(initialIntroState && initialIntroState !== "done");
  let isHeroRevealed = !isIntroActive;
  let introProgress = getHeroIntroProgress();
  let isInView = true;
  let isTabVisible = !document.hidden;
  let isCurtainHidden = initialProgress >= 0.998;
  let isTickerAttached = false;
  let skipNextDt = true;
  let lastRenderMs = performance.now();
  let lastDebugFrameMs = 16.67;
  let gsapInstance: typeof import("gsap")["gsap"] | null = null;
  const reduceMotionQuery = window.matchMedia(MQ.reduce);

  const canAnimate = () =>
    isInView &&
    isTabVisible &&
    (isHeroRevealed || isIntroActive) &&
    !isCurtainHidden &&
    !isContextLost &&
    !reduceMotionQuery.matches;

  const poseState = createInitialHeroPoseState();

  const viewport = createSceneViewportController({
    mount,
    initialWidth,
    bridgeSection,
    bridgeHeadline,
    bridgeFrame,
    renderer,
    camera,
    adaptive,
    knotUniforms,
    pointsUniforms,
    introPointsUniforms,
    onWidthSyncTiers: (width) => subsystems.syncPointTiers(width),
  });

  const renderPose = (dt: number) => {
    if (isContextLost) return;
    const layoutMetrics = viewport.getLayoutMetrics();

    if (isIntroActive) {
      evaluateIntroCorePose({
        dt,
        introProgress: introProgress.load,
        introReveal: introProgress.reveal,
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
      reduceMotion: reduceMotionQuery.matches,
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
    isContextLost: () => isContextLost,
    isIntroActive: () => isIntroActive,
    canAnimate,
    renderZeroDt: () => renderPose(0),
  });

  viewport.updateSize(true);
  mount.replaceChildren(canvas);
  mount.setAttribute("data-webgl-ready", "true");
  window.dispatchEvent(new CustomEvent("japra:hero-webgl-ready"));

  if (isIntroActive) {
    subsystems.startIntroPoses();
  }

  // Warm up current shader program cleanly on frame 1.
  renderPose(0);

  // Defer Bridge particle pre-warm until after Act 1 finishes so intro holds 60fps.
  if (!isIntroActive) {
    subsystems.scheduleBridgeIdleLoad(initialProgress, initialMorph);
  }

  const applyAdaptiveQuality = () => {
    viewport.reapplyResolution();
    subsystems.setPointRatio(adaptive.getPointRatio());
    setHeroAdaptiveDegraded(adaptive.getSnapshot().isDegraded);
  };

  const onGsapTick = () => {
    if (!canAnimate()) {
      detachTicker();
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
        applyAdaptiveQuality();
      }
    }

    renderPose(dt);
  };

  const attachTicker = () => {
    if (isTickerAttached || !gsapInstance || disposed) return;
    isTickerAttached = true;
    skipNextDt = true;
    lastRenderMs = performance.now();
    adaptive.resetWindow();
    // Prioritize = false so Three.js runs AFTER Lenis (prioritize: true) and GSAP scrub tweens.
    gsapInstance.ticker.add(onGsapTick, false, false);
  };

  const detachTicker = () => {
    if (!isTickerAttached) return;
    isTickerAttached = false;
    gsapInstance?.ticker.remove(onGsapTick);
  };

  const syncLoop = () => {
    if (canAnimate()) {
      attachTicker();
    } else {
      detachTicker();
    }
  };

  void loadGsap().then(({ gsap }) => {
    if (disposed) return;
    gsapInstance = gsap;
    syncLoop();
  });

  const detachDebugBridge = attachHeroSceneDebugBridge({
    renderer,
    adaptive,
    knotUniforms,
    pointsUniforms,
    getViewportWidth: viewport.getViewportWidth,
    getLastAppliedDpr: viewport.getLastAppliedDpr,
    getLastDebugFrameMs: () => lastDebugFrameMs,
    getBridge3D: subsystems.getBridge3D,
    isCurtainHidden: () => isCurtainHidden,
    canAnimate,
    onAdaptiveQualityChange: applyAdaptiveQuality,
  });

  const unbindListeners = bindHeroSceneListeners({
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
    isDisposed: () => disposed,
    canAnimate,
    isTickerAttached: () => isTickerAttached,
    getState: () => ({
      isIntroActive,
      isHeroRevealed,
      isInView,
      isTabVisible,
      isCurtainHidden,
    }),
    setIntroProgress: (next) => {
      introProgress = next;
    },
    setCurtainHidden: (hidden) => {
      isCurtainHidden = hidden;
    },
    setInView: (inView) => {
      isInView = inView;
    },
    setTabVisible: (visible) => {
      isTabVisible = visible;
    },
    setContextLost: (lost) => {
      isContextLost = lost;
    },
    onHeroReveal: () => {
      if (isIntroActive || isHeroRevealed) return;
      isHeroRevealed = true;
      syncLoop();
    },
    onIntroComplete: () => {
      if (!isIntroActive && isHeroRevealed) return;
      isIntroActive = false;
      isHeroRevealed = true;
      subsystems.disposeIntro();
      if (canAnimate()) renderPose(0);
      syncLoop();
      subsystems.scheduleBridgeIdleLoad(initialProgress, initialMorph);
    },
    syncLoop,
    detachTicker,
    renderZeroDt: () => renderPose(0),
  });

  syncLoop();

  return () => {
    disposed = true;
    setHeroAdaptiveDegraded(false);
    detachDebugBridge();
    detachTicker();
    unbindListeners();
    subsystems.disposeAll();
    knotGeometry.dispose();
    knotMaterial.dispose();
    renderer.dispose();
    canvas.remove();
    mount.removeAttribute("data-webgl-ready");
  };
}
