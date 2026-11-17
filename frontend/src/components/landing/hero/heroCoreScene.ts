import {
  FrontSide,
  Group,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { BRIDGE_HEART_3D, bridgeParams } from "../content/bridgeContent";
import { loadGsap } from "../motion/load-gsap";
import { MQ } from "../motion/tokens";
import { subscribeTabVisibility } from "../motion/visibility";
import { createAdaptiveQualityController } from "./core/adaptiveQuality";
import type { Bridge3DSubsystem } from "./core/bridge3DModule";
import {
  applyBridgeLayoutCssVars,
  type BridgeLayoutMetrics,
  computeBridgeFrameLayout,
  measureBridgeLayoutMetrics,
  readRootRemScale,
} from "./core/bridgeLayout";
import {
  getHeroBridgeProgress,
  getHeroMorphProgress,
  setHeroBridgeProgress,
  setHeroMorphProgress,
  subscribeHeroBridgeProgress,
  subscribeHeroMorphProgress,
} from "./core/bridgeProgressStore";
import { FOV_DEG, KNOT_BASE_EULER, MOBILE_BREAKPOINT_PX, TWO_PI } from "./core/heroCoreMath";
import { registerHeroDebugBridge } from "./core/heroDebugState";
import { KNOT_FRAGMENT_SHADER, KNOT_VERTEX_SHADER } from "./core/knotShaders";
import {
  createHeartPaletteVectors,
  evaluateHeroCorePose,
  type HeroPoseState,
  type KnotUniforms,
  type PointsUniforms,
  type PulseUniforms,
} from "./core/poseEvaluator";
import { buildRibbonParameterGeometry } from "./core/ribbonGeometry";

export {
  getHeroBridgeProgress,
  getHeroMorphProgress,
  setHeroBridgeProgress,
  setHeroMorphProgress,
};

const MIN_FRAME_INTERVAL_MS = 1000 / 60 - 5.0; // Caps 120Hz+ ProMotion displays cleanly at 60fps.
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
      powerPreference: "high-performance",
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

  const knotUniforms: KnotUniforms = {
    uKnotAnimTime: { value: 0 },
    uProgress: { value: initialProgress },
    uSettleT: { value: 0 },
    uMeshFade: { value: 1 },
    uDuotone: { value: 0 },
    uScanDrift: { value: 0 },
    uScanFreq: { value: 0.9 },
    uAaWidth: { value: 0.252 },
    uCamDist: { value: 6.2 },
    uGroundRgb: { value: new Vector3(0.0706, 0.0745, 0.0784) },
    uHeroMaxRgb: { value: new Vector3(0.7, 0.75, 0.82) },
    uHeartShadow: { value: palette.shadow },
    uHeartBase: { value: palette.base },
    uHeartHighlight: { value: palette.highlight },
  };

  const pointsUniforms: PointsUniforms = {
    uMorph: { value: initialMorph },
    uMorphScaled: { value: initialMorph * 1.4 },
    uIsFullMorph: { value: initialMorph >= 1 ? 1 : 0 },
    uScanTime: { value: 0 },
    uBeatB1Amt: { value: 0 },
    uBeatTotal: { value: 0 },
    uBeatAmt: { value: 0 },
    uRestingBreath: { value: 0 },
    uRippleTime: { value: 0 },
    uEmberTime: { value: 0 },
    uEmberWobbleTime: { value: 0 },
    uSweepCoord: { value: -1.5 },
    uBgMorph: { value: 0 },
    uCamDist: { value: 6.2 },
    uPixelRatio: { value: 1 },
    uPointSizeKnot: { value: initialWidth < MOBILE_BREAKPOINT_PX ? 3.5 : 3.2 },
    uPointSizeHeart: { value: initialWidth < MOBILE_BREAKPOINT_PX ? 4.9 : 4.6 },
    uScanFreq: { value: 0.9 },
    uAaWidth: { value: 0.252 },
    uProgress: { value: initialProgress },
    uPointsFade: { value: 0 },
    uSoftenEnabled: { value: 0 },
    uSoftenDesat: { value: 0 },
    uSoftenLift: { value: 0 },
    uIsFullHeartColor: { value: initialMorph >= 1 ? 1 : 0 },
    uHeartBase: { value: palette.base },
    uHeartHighlight: { value: palette.highlight },
    uHeartShadow: { value: palette.shadow },
    uHeartGlow: { value: palette.glow },
    uHeartGlowBase: { value: new Vector3().copy(palette.highlight) },
    uHeartScanLit: { value: palette.scanLit },
  };

  const pulseUniforms: PulseUniforms = {
    uRingColor: { value: palette.ring },
    uRingRadius: { value: 0.28 },
    uRingThickness: { value: 0.024 },
    uEchoRadius: { value: 0.15 },
    uEchoWeight: { value: 0 },
    uRingAlphaScale: { value: 0 },
    uMaxRingAlpha: { value: bridgeParams.ringOpacity },
    uMaxDistSq: { value: 0.1 },
  };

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

  let disposed = false;
  let isContextLost = false;
  let bridge3D: Bridge3DSubsystem | null = null;
  let bridge3DPromise: Promise<void> | null = null;
  let bridgeIdleHandle: { kind: "idle" | "timeout"; id: number } | null = null;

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
    bridge3DPromise = import("./core/bridge3DModule")
      .then(({ createBridge3DSubsystem }) => {
        if (disposed) return;
        bridge3D = createBridge3DSubsystem({
          initialWidth: viewportWidth,
          initialPointRatio: adaptive.getPointRatio(),
          assembly,
          pointsUniforms,
          pulseUniforms,
          scene,
          camera,
          renderer,
          isContextLost: () => isContextLost,
        });
        bridge3D.morphLoader.syncPointTier(viewportWidth);
        if (pointsUniforms.uPointsFade.value > 0.01) {
          bridge3D.morphLoader.ensureReadyForMorph(pointsUniforms.uPointsFade.value);
          renderPose(0);
        }
      })
      .catch(() => {
        bridge3DPromise = null;
      });
  };

  const ensureReadyForMorph = (pointsFade: number) => {
    if (pointsFade > 0.01) {
      if (!bridge3D) {
        loadBridge3D();
      } else {
        bridge3D.morphLoader.ensureReadyForMorph(pointsFade);
      }
    }
  };

  const syncPointsVisibility = (pointsFade: number): boolean => {
    if (!bridge3D) return false;
    return bridge3D.morphLoader.syncVisibility(pointsFade);
  };

  const stageTarget = wrapper.closest<HTMLElement>("[data-bridge-pin]");
  const heroSection = wrapper.closest<HTMLElement>("#hero-section");
  const bridgeRoot = stageTarget ?? wrapper.parentElement;
  const bridgeSection = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-section]") ?? null;
  const bridgeHeadline = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-headline]") ?? null;
  const bridgeFrame = bridgeRoot?.querySelector<HTMLElement>("[data-bridge-frame]") ?? null;

  let viewportWidth = initialWidth;
  let viewportHeight = 800;
  let lastWidth = 0;
  let lastHeight = 0;
  let lastAppliedWidth = 0;
  let lastAppliedHeight = 0;
  let lastAppliedDpr = 0;
  let layoutMetrics: BridgeLayoutMetrics = measureBridgeLayoutMetrics(
    viewportWidth,
    viewportHeight,
    bridgeHeadline,
  );

  const syncLayoutMetrics = () => {
    // Batch all DOM reads BEFORE writing CSS custom properties to avoid layout thrashing.
    const liveW = document.documentElement.clientWidth || window.innerWidth || viewportWidth;
    const liveH = window.innerHeight || viewportHeight;
    const remScale = readRootRemScale();
    const headlineHeightPx = bridgeHeadline ? bridgeHeadline.offsetHeight : 0;

    const frameLayout = computeBridgeFrameLayout(liveW, liveH, remScale);
    applyBridgeLayoutCssVars(bridgeSection, bridgeFrame, frameLayout);

    layoutMetrics = {
      viewportWidth: frameLayout.viewportWidth,
      viewportHeight: frameLayout.viewportHeight,
      headlineHeightPx,
      frameLeftPx: frameLayout.frameLeftPx,
      frameRightPx: frameLayout.frameRightPx,
      frameTopPx: frameLayout.frameTopPx,
      frameBottomPx: frameLayout.frameBottomPx,
    };
  };

  const applyRendererResolution = (width: number, height: number, force = false) => {
    const isMobile = width < MOBILE_BREAKPOINT_PX;
    const effectiveDpr = adaptive.getEffectiveDpr();
    if (
      !force &&
      width === lastAppliedWidth &&
      height === lastAppliedHeight &&
      effectiveDpr === lastAppliedDpr
    ) {
      return;
    }

    lastAppliedWidth = width;
    lastAppliedHeight = height;
    lastAppliedDpr = effectiveDpr;
    renderer.setPixelRatio(effectiveDpr);
    renderer.setSize(width, height, false);

    pointsUniforms.uPixelRatio.value = effectiveDpr;
    pointsUniforms.uPointSizeKnot.value = isMobile ? 3.5 : 3.2;
    pointsUniforms.uPointSizeHeart.value = isMobile ? 4.9 : 4.6;

    const scanPitchCssPx = Math.min(7.2, Math.max(4.4, Math.min(width, height) * 0.0074));
    const scanPitchBufferPx = scanPitchCssPx * effectiveDpr;
    const scanFreq = TWO_PI / Math.max(2.6, scanPitchBufferPx);
    const aaWidth = Math.max(0.08, Math.min(0.34, 0.28 * scanFreq));
    knotUniforms.uScanFreq.value = scanFreq;
    knotUniforms.uAaWidth.value = aaWidth;
    pointsUniforms.uScanFreq.value = scanFreq;
    pointsUniforms.uAaWidth.value = aaWidth;
  };

  const updateSize = (force = false) => {
    const width = Math.max(
      300,
      Math.floor(mount.clientWidth || mount.getBoundingClientRect().width),
    );
    const height = Math.max(
      300,
      Math.floor(mount.clientHeight || mount.getBoundingClientRect().height),
    );
    const dprChanged = adaptive.setBaseDpr(window.devicePixelRatio || 1);
    const sizeChanged = width !== lastWidth || height !== lastHeight;
    if (!force && !sizeChanged && !dprChanged) {
      syncLayoutMetrics();
      return;
    }

    lastWidth = width;
    lastHeight = height;
    viewportWidth = width;
    viewportHeight = height;

    bridge3D?.morphLoader.syncPointTier(width);
    applyRendererResolution(width, height, force || sizeChanged || dprChanged);

    if (sizeChanged || force) {
      const aspect = width / height;
      const camZ = aspect < 1 ? 6.2 + (1 - aspect) * 2.6 : 6.2;
      camera.aspect = aspect;
      camera.position.z = camZ;
      knotUniforms.uCamDist.value = camZ;
      pointsUniforms.uCamDist.value = camZ;
      camera.updateProjectionMatrix();
    }
    syncLayoutMetrics();
  };

  updateSize(true);
  mount.replaceChildren(canvas);
  mount.setAttribute("data-webgl-ready", "true");
  window.dispatchEvent(new CustomEvent("japra:hero-webgl-ready"));

  const poseState: HeroPoseState = {
    pointerX: 0,
    pointerY: 0,
    smoothPtrX: 0,
    smoothPtrY: 0,
    elapsed: 0,
    scanElapsed: 0,
    currentBeatAmt: 0,
    cachedHeartFraction: 0.28,
    cachedHeartSig: "",
  };

  let isInView = true;
  let isTabVisible = !document.hidden;
  let isCurtainHidden = initialProgress >= 0.998;
  let isTickerAttached = false;
  let skipNextDt = true;
  let lastRenderMs = performance.now();
  let lastDebugFrameMs = 16.67;
  let gsapInstance: typeof import("gsap")["gsap"] | null = null;
  const reduceMotionQuery = window.matchMedia(MQ.reduce);

  const introRoot =
    wrapper.closest("[data-intro-state]") ?? document.querySelector("[data-intro-state]");
  const initialIntroState = introRoot?.getAttribute("data-intro-state");
  let isHeroRevealed = !initialIntroState || initialIntroState === "done";

  const canAnimate = () =>
    isInView &&
    isTabVisible &&
    isHeroRevealed &&
    !isCurtainHidden &&
    !isContextLost &&
    !reduceMotionQuery.matches;

  const renderPose = (dt: number) => {
    if (isContextLost) return;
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
      getKnotHeight: () => bridge3D?.morphLoader.getKnotHeight() ?? 3.8,
      ensureReadyForMorph,
      syncPointsVisibility,
    });
    renderer.render(scene, camera);
  };

  // Warm up Knot shader program once while preloader curtain covers the hero.
  renderPose(0);

  // Lazy-load and pre-warm Bridge 3D particles & shaders during idle before user scrolls to Bridge.
  if (initialProgress > 0.05 || initialMorph > 0.002) {
    loadBridge3D();
  } else if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(() => {
      bridgeIdleHandle = null;
      loadBridge3D();
    }, { timeout: 250 });
    bridgeIdleHandle = { kind: "idle", id };
  } else {
    const id = window.setTimeout(() => {
      bridgeIdleHandle = null;
      loadBridge3D();
    }, 150);
    bridgeIdleHandle = { kind: "timeout", id };
  }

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
      const qualityChanged = adaptive.recordFrame(rawFrameMs);
      if (qualityChanged && lastWidth > 0 && lastHeight > 0) {
        applyRendererResolution(lastWidth, lastHeight);
        bridge3D?.morphLoader.setPointRatio(adaptive.getPointRatio());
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

  if (process.env.NODE_ENV === "development") {
    registerHeroDebugBridge({
      getSnapshot: () => {
        const snap = adaptive.getSnapshot();
        const ptStats = bridge3D?.morphLoader.getPointStats() ?? {
          defaultPoints: viewportWidth < MOBILE_BREAKPOINT_PX
            ? BRIDGE_HEART_3D.mobilePointCount
            : BRIDGE_HEART_3D.desktopPointCount,
          activePoints: 0,
          isAttached: false,
        };
        const p = knotUniforms.uProgress.value;
        const m = pointsUniforms.uMorph.value;
        const phase = isCurtainHidden
          ? "hidden"
          : m >= 0.85
            ? "heart"
            : p > 0.2 || m > 0.01
              ? "morph"
              : "hero";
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
          effectiveDpr: lastAppliedDpr,
          baseDpr: snap.baseDpr,
          phase,
          isPaused: !canAnimate(),
          adaptive: snap,
        };
      },
      setAdaptiveEnabled: (enabled: boolean) => {
        const changed = adaptive.setEnabled(enabled);
        if (changed && lastWidth > 0 && lastHeight > 0) {
          applyRendererResolution(lastWidth, lastHeight);
          bridge3D?.morphLoader.setPointRatio(adaptive.getPointRatio());
        }
      },
    });
  }

  const unsubscribeBridgeProgress = subscribeHeroBridgeProgress((progress) => {
    knotUniforms.uProgress.value = progress;
    pointsUniforms.uProgress.value = progress;

    const wasCurtainHidden = isCurtainHidden;
    isCurtainHidden = progress >= 0.998;

    if (isCurtainHidden) {
      detachTicker();
      return;
    }

    if (wasCurtainHidden) {
      syncLoop();
      if (canAnimate()) renderPose(0);
    }
  });

  const unsubscribeMorphProgress = subscribeHeroMorphProgress((morph) => {
    pointsUniforms.uMorph.value = morph;
  });

  const onPointerMove = (e: PointerEvent) => {
    if (!canAnimate()) return;
    poseState.pointerX = (e.clientX / viewportWidth - 0.5) * 2;
    poseState.pointerY = (e.clientY / viewportHeight - 0.5) * 2;
  };

  const onHeroReveal = () => {
    if (isHeroRevealed) return;
    isHeroRevealed = true;
    syncLoop();
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    isContextLost = true;
    mount.removeAttribute("data-webgl-ready");
    syncLoop();
  };

  const onContextRestored = () => {
    isContextLost = false;
    updateSize(true);
    mount.setAttribute("data-webgl-ready", "true");
    renderPose(0);
    syncLoop();
  };

  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  let resizeRafId: number | null = null;
  const onResize = () => {
    if (resizeRafId !== null) return;
    resizeRafId = window.requestAnimationFrame(() => {
      resizeRafId = null;
      if (disposed) return;
      updateSize(false);
      if (isInView && isTabVisible && !isCurtainHidden && (!isHeroRevealed || !isTickerAttached)) {
        renderPose(0);
      }
    });
  };

  const ro = new ResizeObserver(onResize);
  ro.observe(mount);
  if (bridgeHeadline) {
    ro.observe(bridgeHeadline);
  }

  if (document.fonts?.ready && document.fonts.status !== "loaded") {
    void document.fonts.ready.then(() => {
      if (!disposed) {
        onResize();
      }
    });
  }

  const ioTarget = stageTarget ?? heroSection ?? wrapper;
  const io = new IntersectionObserver(
    (entries) => {
      const nextInView = entries.some((entry) => entry.isIntersecting);
      if (nextInView !== isInView) {
        isInView = nextInView;
        syncLoop();
      }
    },
    { threshold: 0.01 },
  );
  io.observe(ioTarget);

  const unsubscribeVisibility = subscribeTabVisibility((visible) => {
    if (visible !== isTabVisible) {
      isTabVisible = visible;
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
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("japra:hero-reveal", onHeroReveal);
  window.addEventListener("japra:intro-complete", onHeroReveal);

  syncLoop();

  return () => {
    disposed = true;
    if (process.env.NODE_ENV === "development") {
      registerHeroDebugBridge(null);
    }
    cancelBridgeIdleLoad();
    if (resizeRafId !== null) {
      window.cancelAnimationFrame(resizeRafId);
      resizeRafId = null;
    }
    detachTicker();
    unsubscribeBridgeProgress();
    unsubscribeMorphProgress();
    ro.disconnect();
    io.disconnect();
    unsubscribeVisibility();
    reduceMotionQuery.removeEventListener("change", onReduceMotionChange);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("japra:hero-reveal", onHeroReveal);
    window.removeEventListener("japra:intro-complete", onHeroReveal);
    bridge3D?.dispose();
    bridge3D = null;
    knotGeometry.dispose();
    knotMaterial.dispose();
    renderer.dispose();
    canvas.remove();
    mount.removeAttribute("data-webgl-ready");
  };
}
