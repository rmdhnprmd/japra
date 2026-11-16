import {
  FrontSide,
  Group,
  Mesh,
  NormalBlending,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";
import { BRIDGE_HEART_3D, bridgeParams } from "../content/bridgeContent";
import { MQ } from "../motion/tokens";
import { subscribeTabVisibility } from "../motion/visibility";
import {
  getHeroBridgeProgress,
  getHeroMorphProgress,
  setHeroBridgeProgress,
  setHeroMorphProgress,
  subscribeHeroBridgeProgress,
  subscribeHeroMorphProgress,
} from "./core/bridgeProgressStore";
import { FOV_DEG, KNOT_BASE_EULER, MOBILE_BREAKPOINT_PX, TWO_PI } from "./core/heroCoreMath";
import { KNOT_FRAGMENT_SHADER, KNOT_VERTEX_SHADER } from "./core/knotShaders";
import { createMorphTierLoader } from "./core/morphTierLoader";
import { POINTS_FRAGMENT_SHADER, POINTS_VERTEX_SHADER } from "./core/pointsShaders";
import {
  applyBridgeLayoutCssVars,
  type BridgeLayoutMetrics,
  computeBridgeFrameLayout,
  createHeartPaletteVectors,
  evaluateHeroCorePose,
  measureBridgeLayoutMetrics,
  type HeroPoseState,
  type KnotUniforms,
  type PointsUniforms,
  type PulseUniforms,
} from "./core/poseEvaluator";
import { PULSE_RING_FRAGMENT_SHADER, PULSE_RING_VERTEX_SHADER } from "./core/pulseShaders";
import { buildRibbonParameterGeometry } from "./core/ribbonGeometry";

export {
  getHeroBridgeProgress,
  getHeroMorphProgress,
  setHeroBridgeProgress,
  setHeroMorphProgress,
};

const DESKTOP_MAX_PIXELS = 1_850_000;
const MOBILE_MAX_PIXELS = 950_000;
const BEATING_FRAME_MS = 1000 / 60; // silky 60fps cardiac pulse, 3D sway, & scanline shimmer
const ACTIVE_FRAME_MS = 1000 / 34; // smooth pointer & scroll updates in Hero
const IDLE_FRAME_MS = 1000 / 18; // low-power ambient Hero drift at rest
const INPUT_ACTIVE_WINDOW_MS = 1250;

/**
 * Mounts the shared single-canvas Hero ribbon knot -> morphing particle heart -> beating 72 BPM
 * scene. Reuses one WebGLRenderer, caps DPR, caches procedural point buffers, and halts rendering
 * when Bridge is scrolled out of view or the tab is hidden.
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
  const initialRect = mount.getBoundingClientRect();
  const initialWidth = Math.max(300, Math.floor(initialRect.width));
  const initialProgress = getHeroBridgeProgress();
  const initialMorph = getHeroMorphProgress();

  const palette = createHeartPaletteVectors();

  const knotUniforms: KnotUniforms = {
    uTime: { value: 0 },
    uProgress: { value: initialProgress },
    uSettleT: { value: 0 },
    uMeshFade: { value: 1 },
    uScanFreq: { value: 0.9 },
    uCamDist: { value: 6.2 },
    uHeartShadow: { value: palette.shadow },
    uHeartBase: { value: palette.base },
    uHeartHighlight: { value: palette.highlight },
  };

  const pointsUniforms: PointsUniforms = {
    uMorph: { value: initialMorph },
    uTime: { value: 0 },
    uScanTime: { value: 0 },
    uBeatPeriod: { value: beatPeriodSec },
    uBeatAmt: { value: 0 },
    uCamDist: { value: 6.2 },
    uPixelRatio: { value: 1 },
    uPointSizeKnot: { value: initialWidth < MOBILE_BREAKPOINT_PX ? 3.5 : 3.2 },
    uPointSizeHeart: { value: initialWidth < MOBILE_BREAKPOINT_PX ? 4.9 : 4.6 },
    uScanFreq: { value: 0.9 },
    uProgress: { value: initialProgress },
    uPointsFade: { value: 0 },
    uSoftenDesat: { value: 0 },
    uSoftenLift: { value: 0 },
    uHeartBase: { value: palette.base },
    uHeartHighlight: { value: palette.highlight },
    uHeartShadow: { value: palette.shadow },
    uHeartGlow: { value: palette.glow },
  };

  const pulseUniforms: PulseUniforms = {
    uTime: { value: 0 },
    uBeatPeriod: { value: beatPeriodSec },
    uBeatAmt: { value: 0 },
    uRingColor: { value: palette.ring },
    uRingOpacity: { value: bridgeParams.ringOpacity },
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

  const pointsMaterial = new ShaderMaterial({
    vertexShader: POINTS_VERTEX_SHADER,
    fragmentShader: POINTS_FRAGMENT_SHADER,
    uniforms: pointsUniforms,
    transparent: true,
    blending: NormalBlending,
    depthWrite: false,
    depthTest: true,
  });

  const pulseRingGeometry = new PlaneGeometry(1, 1);
  const pulseRingMaterial = new ShaderMaterial({
    vertexShader: PULSE_RING_VERTEX_SHADER,
    fragmentShader: PULSE_RING_FRAGMENT_SHADER,
    uniforms: pulseUniforms,
    transparent: true,
    blending: NormalBlending,
    depthWrite: false,
    depthTest: false,
  });

  const pulseRingMesh = new Mesh(pulseRingGeometry, pulseRingMaterial);
  pulseRingMesh.frustumCulled = false;
  pulseRingMesh.position.set(0, 0, -0.05);
  pulseRingMesh.scale.setScalar(3.8 * 2.15);
  pulseRingMesh.visible = false;
  pulseRingMesh.renderOrder = 0;

  const assembly = new Group();
  assembly.add(pulseRingMesh);
  assembly.add(knotHolder);
  scene.add(assembly);

  let isContextLost = false;
  const morphLoader = createMorphTierLoader({
    initialWidth,
    assembly,
    pointsMaterial,
    pointsFadeUniform: pointsUniforms.uPointsFade,
    pointsMorphUniform: pointsUniforms.uMorph,
    pulseRingMesh,
    scene,
    camera,
    renderer,
    isContextLost: () => isContextLost,
  });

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
  let perfScaleMultiplier = 1;
  let layoutMetrics: BridgeLayoutMetrics = measureBridgeLayoutMetrics(
    viewportWidth,
    viewportHeight,
    bridgeHeadline,
  );

  const syncLayoutMetrics = () => {
    const liveW = document.documentElement.clientWidth || window.innerWidth || viewportWidth;
    const liveH = window.innerHeight || viewportHeight;
    const frameLayout = computeBridgeFrameLayout(liveW, liveH);
    applyBridgeLayoutCssVars(bridgeSection, bridgeFrame, frameLayout);
    layoutMetrics = measureBridgeLayoutMetrics(liveW, liveH, bridgeHeadline);
  };

  const applyRendererResolution = (width: number, height: number) => {
    const isMobile = width < MOBILE_BREAKPOINT_PX;
    const maxDpr = isMobile ? 1.5 : 2;
    const maxPixels = isMobile ? MOBILE_MAX_PIXELS : DESKTOP_MAX_PIXELS;
    const area = Math.max(1, width * height);
    const areaCapDpr = Math.sqrt((maxPixels * perfScaleMultiplier) / area);
    const effectiveDpr = Math.max(
      0.5,
      Math.min(window.devicePixelRatio || 1, maxDpr, areaCapDpr),
    );
    renderer.setPixelRatio(effectiveDpr);
    renderer.setSize(width, height, false);

    pointsUniforms.uPixelRatio.value = effectiveDpr;
    pointsUniforms.uPointSizeKnot.value = isMobile ? 3.5 : 3.2;
    pointsUniforms.uPointSizeHeart.value = isMobile ? 4.9 : 4.6;

    const scanPitchCssPx = Math.min(7.2, Math.max(4.4, Math.min(width, height) * 0.0074));
    const scanPitchBufferPx = scanPitchCssPx * effectiveDpr;
    const scanFreq = TWO_PI / Math.max(2.6, scanPitchBufferPx);
    knotUniforms.uScanFreq.value = scanFreq;
    pointsUniforms.uScanFreq.value = scanFreq;
  };

  const updateSize = (force = false) => {
    const rect = mount.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(300, Math.floor(rect.height));
    const sizeChanged = width !== lastWidth || height !== lastHeight;
    if (!force && !sizeChanged) {
      syncLayoutMetrics();
      return;
    }

    lastWidth = width;
    lastHeight = height;
    viewportWidth = width;
    viewportHeight = height;

    morphLoader.syncPointTier(width);
    applyRendererResolution(width, height);

    const aspect = width / height;
    const camZ = aspect < 1 ? 6.2 + (1 - aspect) * 2.6 : 6.2;
    camera.aspect = aspect;
    camera.position.z = camZ;
    knotUniforms.uCamDist.value = camZ;
    pointsUniforms.uCamDist.value = camZ;
    camera.updateProjectionMatrix();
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
  };

  let isInView = true;
  let isTabVisible = !document.hidden;
  let isCurtainHidden = initialProgress >= 0.998;
  let rafId: number | null = null;
  let paceTimerId: number | null = null;
  let lastRenderMs = performance.now();
  let lastInputMs = 0;
  let slowSampleCount = 0;
  let slowSampleSum = 0;
  const reduceMotionQuery = window.matchMedia(MQ.reduce);

  const introRoot =
    wrapper.closest("[data-intro-state]") ?? document.querySelector("[data-intro-state]");
  const initialIntroState = introRoot?.getAttribute("data-intro-state");
  let isHeroRevealed = !initialIntroState || initialIntroState === "done";

  const canAnimate = () =>
    isInView && isTabVisible && isHeroRevealed && !isCurtainHidden && !isContextLost;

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
      pulseRingMesh,
      pointsMaterial,
      knotUniforms,
      pointsUniforms,
      pulseUniforms,
      palette,
      getKnotHeight: morphLoader.getKnotHeight,
      ensureReadyForMorph: morphLoader.ensureReadyForMorph,
      syncPointsVisibility: morphLoader.syncVisibility,
    });
    renderer.render(scene, camera);
  };

  // Warm up shader programs once while preloader curtain covers the hero
  renderPose(0);

  const stopLoop = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (paceTimerId !== null) {
      window.clearTimeout(paceTimerId);
      paceTimerId = null;
    }
  };

  const getTargetInterval = (now: number): number => {
    const isInputActive = now - lastInputMs < INPUT_ACTIVE_WINDOW_MS;
    const isBeating = poseState.currentBeatAmt > 0.01 || pointsUniforms.uMorph.value > 0.01;
    return isBeating
      ? BEATING_FRAME_MS
      : isInputActive
        ? ACTIVE_FRAME_MS
        : IDLE_FRAME_MS;
  };

  const scheduleNextTick = (now: number) => {
    if (!canAnimate()) return;
    const targetInterval = getTargetInterval(now);

    if (targetInterval <= 22) {
      // Direct native rAF avoids allocating 60 setTimeout timers/sec & vsync jitter
      if (rafId === null) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
      return;
    }

    const waitMs = Math.max(0, targetInterval - (now - lastRenderMs));
    if (waitMs <= 8) {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    } else if (paceTimerId === null) {
      paceTimerId = window.setTimeout(() => {
        paceTimerId = null;
        if (canAnimate() && rafId === null) {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      }, waitMs);
    }
  };

  const renderFrame = (now: number) => {
    rafId = null;
    if (!canAnimate()) return;

    const rawFrameMs = now - lastRenderMs;
    const targetInterval = getTargetInterval(now);

    // Cap 120Hz+ ProMotion displays cleanly at ~60fps without timer jitter or 60Hz false skips
    if (targetInterval <= 22 && rawFrameMs < targetInterval - 5.0) {
      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }

    const dt = Math.min(0.09, Math.max(0, rawFrameMs * 0.001));
    lastRenderMs = now;

    const drawStart = performance.now();
    renderPose(dt);
    const drawCostMs = performance.now() - drawStart;

    if (perfScaleMultiplier > 0.65 && targetInterval <= 22 && rawFrameMs < 150) {
      slowSampleCount++;
      slowSampleSum += Math.max(rawFrameMs, drawCostMs);
      if (slowSampleCount >= 30) {
        const avgFrameMs = slowSampleSum / slowSampleCount;
        slowSampleCount = 0;
        slowSampleSum = 0;
        if (avgFrameMs > 25 && lastWidth > 0 && lastHeight > 0) {
          perfScaleMultiplier = 0.62;
          applyRendererResolution(lastWidth, lastHeight);
        }
      }
    }

    scheduleNextTick(performance.now());
  };

  const syncLoop = () => {
    if (canAnimate()) {
      if (rafId === null && paceTimerId === null) {
        lastRenderMs = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    } else {
      stopLoop();
    }
  };

  const wakeOnInput = () => {
    lastInputMs = performance.now();
    if (paceTimerId !== null && rafId === null && canAnimate()) {
      window.clearTimeout(paceTimerId);
      paceTimerId = null;
      rafId = window.requestAnimationFrame(renderFrame);
    }
  };

  const syncOnScrubChange = () => {
    wakeOnInput();
    const now = performance.now();
    if (canAnimate() && now - lastRenderMs >= 14) {
      const dt = Math.min(0.09, Math.max(0, (now - lastRenderMs) * 0.001));
      lastRenderMs = now;
      renderPose(dt);
    }
  };

  const unsubscribeBridgeProgress = subscribeHeroBridgeProgress((progress) => {
    knotUniforms.uProgress.value = progress;
    pointsUniforms.uProgress.value = progress;

    const wasCurtainHidden = isCurtainHidden;
    isCurtainHidden = progress >= 0.998;

    if (isCurtainHidden) {
      stopLoop();
      return;
    }

    if (wasCurtainHidden) {
      syncLoop();
    }
    syncOnScrubChange();
  });

  const unsubscribeMorphProgress = subscribeHeroMorphProgress((morph) => {
    pointsUniforms.uMorph.value = morph;
    if (!isCurtainHidden) {
      syncOnScrubChange();
    }
  });

  const onPointerMove = (e: PointerEvent) => {
    if (!canAnimate()) return;
    poseState.pointerX = (e.clientX / viewportWidth - 0.5) * 2;
    poseState.pointerY = (e.clientY / viewportHeight - 0.5) * 2;
    wakeOnInput();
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

  const onResize = () => {
    updateSize(false);
    if (isInView && isTabVisible && !isCurtainHidden && (!isHeroRevealed || rafId === null)) {
      renderPose(0);
    }
  };

  const ro = new ResizeObserver(onResize);
  ro.observe(mount);
  if (bridgeHeadline) {
    ro.observe(bridgeHeadline);
  }

  let disposed = false;
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (!disposed) {
        onResize();
      }
    });
  }

  const ioTarget = stageTarget ?? heroSection ?? wrapper;
  const io = new IntersectionObserver(
    (entries) => {
      isInView = entries.some((entry) => entry.isIntersecting);
      syncLoop();
    },
    { threshold: 0.01 },
  );
  io.observe(ioTarget);

  const unsubscribeVisibility = subscribeTabVisibility((visible) => {
    isTabVisible = visible;
    syncLoop();
  });

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("japra:hero-reveal", onHeroReveal);
  window.addEventListener("japra:intro-complete", onHeroReveal);

  syncLoop();

  return () => {
    disposed = true;
    morphLoader.dispose();
    unsubscribeBridgeProgress();
    unsubscribeMorphProgress();
    stopLoop();
    ro.disconnect();
    io.disconnect();
    unsubscribeVisibility();
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("japra:hero-reveal", onHeroReveal);
    window.removeEventListener("japra:intro-complete", onHeroReveal);
    knotGeometry.dispose();
    knotMaterial.dispose();
    pointsMaterial.dispose();
    pulseRingGeometry.dispose();
    pulseRingMaterial.dispose();
    renderer.dispose();
    canvas.remove();
    mount.removeAttribute("data-webgl-ready");
  };
}
