import type { RefObject } from "react";
import { Group, Raycaster, Vector2 } from "three";
import {
  createAdaptiveQualityController,
  getHeroAdaptiveDegraded,
  subscribeHeroAdaptiveDegraded,
} from "../../hero/core/state/adaptiveQuality";
import { subscribeTabVisibility } from "../../motion/visibility";
import { buildArchitectureAssembly } from "./stackLayers";
import { ResourceTracker } from "./stackMaterials";
import {
  CONSTRAINED_STACK_DPR,
  createStackSceneRig,
  FRUSTUM_SIZE,
  getExplodedOffsetY,
  getSlideOutOffset,
  IDLE_FRAME_INTERVAL_MS,
  MAX_STACK_DPR,
  MIN_FRAME_INTERVAL_MS,
  SLAB_BASE_Y,
} from "./stackSceneSetup";

const ACTIVE_BURST_MS = 1400;
const TRANSITION_SETTLE_EPS = 0.005;

export type ArchitectureStackController = {
  setActiveStep: (step: number) => void;
  destroy: () => void;
};

/**
 * Mounts the Orthographic 4-layer sculpted isometric architecture stack with
 * instanced 3D hardware modules, consolidated studio lighting, rAF-throttled
 * non-recursive raycasting, pre-compiled shaders, adaptive DPR, 60fps active /
 * 30fps idle pacing, and viewport/visibility/tab-aware sleep.
 */
export function mountArchitectureStackScene(
  mount: HTMLDivElement,
  initialStep: number,
  onSelectRef: RefObject<((stepIndex: number) => void) | undefined>,
): ArchitectureStackController | null {
  const hardwareConstrained = (navigator.hardwareConcurrency ?? 8) <= 4;
  let maxDpr =
    hardwareConstrained || getHeroAdaptiveDegraded()
      ? CONSTRAINED_STACK_DPR
      : MAX_STACK_DPR;

  const rig = createStackSceneRig(initialStep, maxDpr);
  if (!rig) return null;

  const { renderer, scene, camera, activeGlowLight } = rig;
  const canvas = renderer.domElement;
  const adaptive = createAdaptiveQualityController(
    Math.min(window.devicePixelRatio || 1, maxDpr),
  );

  const rootGroup = new Group();
  scene.add(rootGroup);

  const tracker = new ResourceTracker();
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const assembly = buildArchitectureAssembly(rootGroup, tracker, maxAnisotropy);
  const { layers, hitTargets } = assembly;

  const archClipEl = mount.closest<HTMLElement>("[data-seam-arch-clip]");
  const portalFrameEl = mount.closest<HTMLElement>("[data-north-portal-frame]");

  const isAncestorsRevealed = () => {
    if (
      archClipEl &&
      (archClipEl.hidden ||
        archClipEl.style.visibility === "hidden" ||
        archClipEl.style.opacity === "0")
    ) {
      return false;
    }
    if (
      portalFrameEl &&
      (portalFrameEl.hidden ||
        portalFrameEl.style.visibility === "hidden" ||
        portalFrameEl.style.opacity === "0")
    ) {
      return false;
    }
    return true;
  };

  let activeStep = initialStep;
  let hoveredStep: number | null = null;
  let targetRotX = 0;
  let targetRotY = 0;
  // Wait for the 140px IntersectionObserver + seam visibility before waking rAF so pre-mounts & hidden overlays stay idle.
  let isInView = false;
  let isTabVisible = !document.hidden;
  let isRevealed = isAncestorsRevealed();
  let isContextLost = false;
  let needsPaintOnWake = false;
  let lastWidth = 0;
  let lastHeight = 0;
  let lastAppliedDpr = adaptive.getEffectiveDpr();
  let rafId: number | null = null;
  let idleTimerId: number | null = null;
  let firstFrameAfterWake = true;
  let wasHighFpsFrame = false;
  let lastRenderMs = 0;
  let lastNow = performance.now();
  let activeUntil = lastNow + ACTIVE_BURST_MS;
  let elapsed = 0;

  // Cached bounding rect & rAF-throttled pointer state to avoid layout thrashing on pointermove
  let cachedRect: DOMRect | null = null;
  let pointerDirty = false;
  let pendingClientX = 0;
  let pendingClientY = 0;

  // Per-layer smooth animation state
  const activeMixes = new Float32Array(layers.length);
  const hoverMixes = new Float32Array(layers.length);
  const currentYs = new Float32Array(layers.length);
  const currentSlides = new Float32Array(layers.length);

  for (let i = 0; i < layers.length; i++) {
    activeMixes[i] = i === initialStep ? 1 : 0;
    hoverMixes[i] = 0;
    currentYs[i] = SLAB_BASE_Y[i] + getExplodedOffsetY(i, initialStep, false);
    currentSlides[i] = getSlideOutOffset(i, initialStep, false);
  }

  // Pre-compile all shader variants (including active plates, halos & custom instanced shaders)
  // while every overlay is still visible so switching steps 0..3 never triggers a compile hitch.
  renderer.compile(scene, camera);

  // Apply initial positions & visual states before first paint
  for (let idx = 0; idx < layers.length; idx++) {
    const layer = layers[idx];
    layer.group.position.set(currentSlides[idx], currentYs[idx], currentSlides[idx]);
    layer.group.scale.setScalar(idx === initialStep ? 1.036 : 1);
    layer.update(activeMixes[idx], 0, 0);
  }
  assembly.updateBus(activeStep, 0, currentYs);

  const canRender = () => isInView && isTabVisible && isRevealed && !isContextLost;

  const invalidateRect = () => {
    if (cachedRect !== null) {
      cachedRect = null;
    }
  };

  const getCanvasRect = (): DOMRect => {
    if (!cachedRect) {
      cachedRect = canvas.getBoundingClientRect();
    }
    return cachedRect;
  };

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  const hitTestLayer = (clientX: number, clientY: number, rect: DOMRect): number | null => {
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    // Non-recursive check against 4 lightweight 12-triangle bounding hulls
    const hits = raycaster.intersectObjects(hitTargets, false);
    for (let i = 0; i < hits.length; i++) {
      const idx = hits[i].object.userData.stepIndex;
      if (typeof idx === "number") return idx;
    }
    return null;
  };

  const syncRendererDpr = (force = false) => {
    const nextDpr = Math.min(adaptive.getEffectiveDpr(), maxDpr);
    if (!force && nextDpr === lastAppliedDpr) return false;
    lastAppliedDpr = nextDpr;
    renderer.setPixelRatio(nextDpr);
    if (lastWidth > 0 && lastHeight > 0) {
      renderer.setSize(lastWidth, lastHeight, false);
    }
    return true;
  };

  const resize = (force = false) => {
    const rect = mount.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));
    const dprChanged = adaptive.setBaseDpr(
      Math.min(window.devicePixelRatio || 1, maxDpr),
    );
    const sizeChanged = width !== lastWidth || height !== lastHeight;
    if (!force && !sizeChanged && !dprChanged) return false;

    lastWidth = width;
    lastHeight = height;
    cachedRect = null;
    syncRendererDpr(true);
    if (sizeChanged || force) {
      const aspect = width / height;
      const halfH = aspect < 1 ? FRUSTUM_SIZE / aspect : FRUSTUM_SIZE;
      const halfW = halfH * aspect;
      camera.left = -halfW;
      camera.right = halfW;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();
    }
    return true;
  };

  resize(true);
  mount.replaceChildren(canvas);

  const clearIdleTimer = () => {
    if (idleTimerId !== null) {
      window.clearTimeout(idleTimerId);
      idleTimerId = null;
    }
  };

  const stopRender = () => {
    clearIdleTimer();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    wasHighFpsFrame = false;
  };

  const hasTransitioningState = () => {
    if (pointerDirty) return true;
    for (let i = 0; i < layers.length; i++) {
      const targetActive = i === activeStep ? 1 : 0;
      const targetHover = i === hoveredStep ? 1 : 0;
      if (
        Math.abs(targetActive - activeMixes[i]) > TRANSITION_SETTLE_EPS ||
        Math.abs(targetHover - hoverMixes[i]) > TRANSITION_SETTLE_EPS
      ) {
        return true;
      }
    }
    return false;
  };

  const scheduleNextFrame = (now: number) => {
    if (!canRender()) {
      stopRender();
      return;
    }
    const stayHighFps = now < activeUntil || hasTransitioningState();
    if (stayHighFps) {
      clearIdleTimer();
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
      return;
    }
    wasHighFpsFrame = false;
    if (rafId !== null || idleTimerId !== null) return;
    const delayMs = Math.max(4, IDLE_FRAME_INTERVAL_MS - 4);
    idleTimerId = window.setTimeout(() => {
      idleTimerId = null;
      if (canRender() && rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    }, delayMs);
  };

  const tick = (now: number) => {
    rafId = null;
    if (!canRender()) return;

    const stayHighFps = now < activeUntil || hasTransitioningState();
    const rawFrameMs = now - lastRenderMs;
    if (stayHighFps && !firstFrameAfterWake && rawFrameMs < MIN_FRAME_INTERVAL_MS) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    if (stayHighFps && !firstFrameAfterWake && wasHighFpsFrame && rawFrameMs > 0) {
      if (adaptive.recordFrame(rawFrameMs)) {
        syncRendererDpr();
      }
    }
    wasHighFpsFrame = stayHighFps;
    firstFrameAfterWake = false;
    lastRenderMs = now;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    elapsed += dt;

    // Evaluate hover raycast at most once per animation frame (zero pointermove spam)
    if (pointerDirty) {
      pointerDirty = false;
      const rect = getCanvasRect();
      const hitIdx = hitTestLayer(pendingClientX, pendingClientY, rect);
      if (hitIdx !== hoveredStep) {
        hoveredStep = hitIdx;
        canvas.style.cursor = hitIdx !== null ? "pointer" : "default";
        activeUntil = now + ACTIVE_BURST_MS;
      }
    }

    // Frame-rate-independent exponential smoothing factor
    const smoothFast = 1 - Math.exp(-10 * dt);
    const smoothMed = 1 - Math.exp(-7.5 * dt);

    // Subtle idle turntable breathing + pointer parallax
    const idleYaw = Math.sin(elapsed * 0.45) * 0.055;
    rootGroup.rotation.x += (targetRotX - rootGroup.rotation.x) * smoothMed;
    rootGroup.rotation.y += (targetRotY + idleYaw - rootGroup.rotation.y) * smoothMed;

    for (let idx = 0; idx < layers.length; idx++) {
      const layer = layers[idx];
      const isHovered = idx === hoveredStep;
      const targetActive = idx === activeStep ? 1 : 0;
      const targetHover = isHovered ? 1 : 0;

      activeMixes[idx] += (targetActive - activeMixes[idx]) * smoothFast;
      hoverMixes[idx] += (targetHover - hoverMixes[idx]) * smoothFast;

      const floatBreath = Math.sin(elapsed * 1.65 + idx * 1.1) * 0.02;
      const targetY =
        SLAB_BASE_Y[idx] + getExplodedOffsetY(idx, activeStep, isHovered) + floatBreath;
      currentYs[idx] += (targetY - currentYs[idx]) * smoothFast;

      const targetSlide = getSlideOutOffset(idx, activeStep, isHovered);
      currentSlides[idx] += (targetSlide - currentSlides[idx]) * smoothFast;

      layer.group.position.set(currentSlides[idx], currentYs[idx], currentSlides[idx]);

      // Subtle scale prominence for active / hovered layer
      const targetScale = 1 + activeMixes[idx] * 0.04 + hoverMixes[idx] * 0.015;
      const curScale = layer.group.scale.x + (targetScale - layer.group.scale.x) * smoothFast;
      layer.group.scale.setScalar(curScale);

      layer.update(activeMixes[idx], hoverMixes[idx], elapsed);
    }

    // Track active layer with warm lavender point light positioned cleanly above & forward of the pulled-out blade
    const lightTargetY = (currentYs[activeStep] ?? 0) + 0.85;
    const lightTargetSlide = (currentSlides[activeStep] ?? 0) + 1.2;
    activeGlowLight.position.y += (lightTargetY - activeGlowLight.position.y) * smoothFast;
    activeGlowLight.position.x += (lightTargetSlide - activeGlowLight.position.x) * smoothFast;
    activeGlowLight.position.z += (lightTargetSlide - activeGlowLight.position.z) * smoothFast;

    assembly.updateBus(activeStep, elapsed, currentYs);

    renderer.render(scene, camera);
    scheduleNextFrame(now);
  };

  const wakeRender = () => {
    if (!canRender()) return;
    if (needsPaintOnWake) {
      needsPaintOnWake = false;
      renderer.render(scene, camera);
    }
    clearIdleTimer();
    if (rafId === null) {
      firstFrameAfterWake = true;
      wasHighFpsFrame = false;
      lastNow = performance.now();
      adaptive.resetWindow();
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const bumpActive = (durationMs = ACTIVE_BURST_MS) => {
    const nextUntil = performance.now() + durationMs;
    if (nextUntil > activeUntil) {
      activeUntil = nextUntil;
    }
    wakeRender();
  };

  mount.setAttribute("data-webgl-ready", "true");
  renderer.render(scene, camera);

  const ro = new ResizeObserver(() => {
    if (!resize(false)) return;
    if (canRender()) {
      needsPaintOnWake = false;
      renderer.render(scene, camera);
      bumpActive(600);
    } else {
      needsPaintOnWake = true;
    }
  });
  ro.observe(mount);

  const io = new IntersectionObserver(
    (entries) => {
      isInView = entries.some((entry) => entry.isIntersecting);
      if (canRender()) {
        invalidateRect();
        bumpActive(800);
      } else {
        stopRender();
      }
    },
    { rootMargin: "140px 0px", threshold: 0.01 },
  );
  io.observe(mount);

  const visibilityTargets = [archClipEl, portalFrameEl].filter(
    (el): el is HTMLElement => Boolean(el),
  );
  let styleMo: MutationObserver | null = null;
  if (visibilityTargets.length > 0) {
    styleMo = new MutationObserver(() => {
      const nextRevealed = isAncestorsRevealed();
      if (nextRevealed === isRevealed) return;
      isRevealed = nextRevealed;
      if (canRender()) {
        invalidateRect();
        needsPaintOnWake = true;
        bumpActive(800);
      } else {
        stopRender();
      }
    });
    for (const target of visibilityTargets) {
      styleMo.observe(target, { attributes: true, attributeFilter: ["style", "hidden"] });
    }
  }

  const unsubscribeVisibility = subscribeTabVisibility((visible) => {
    isTabVisible = visible;
    if (canRender()) {
      bumpActive(600);
    } else {
      stopRender();
    }
  });

  const unsubscribeHeroQuality = subscribeHeroAdaptiveDegraded((degraded) => {
    const nextMaxDpr =
      hardwareConstrained || degraded ? CONSTRAINED_STACK_DPR : MAX_STACK_DPR;
    if (nextMaxDpr === maxDpr) return;
    maxDpr = nextMaxDpr;
    adaptive.setBaseDpr(Math.min(window.devicePixelRatio || 1, maxDpr));
    if (syncRendererDpr()) {
      if (canRender()) {
        renderer.render(scene, camera);
      } else {
        needsPaintOnWake = true;
      }
    }
  });

  const onPointerEnter = () => {
    cachedRect = canvas.getBoundingClientRect();
  };

  const onPointerMove = (e: PointerEvent) => {
    const rect = getCanvasRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    targetRotY = nx * 0.28;
    targetRotX = ny * 0.16;

    pendingClientX = e.clientX;
    pendingClientY = e.clientY;
    pointerDirty = true;
    bumpActive();
  };

  const onPointerLeave = () => {
    targetRotX = 0;
    targetRotY = 0;
    hoveredStep = null;
    pointerDirty = false;
    canvas.style.cursor = "pointer";
    bumpActive();
  };

  const onCanvasClick = (e: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    cachedRect = rect;
    const hitIdx = hitTestLayer(e.clientX, e.clientY, rect);
    if (hitIdx !== null) {
      onSelectRef.current?.(hitIdx);
    }
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    isContextLost = true;
    stopRender();
    mount.removeAttribute("data-webgl-ready");
  };

  const onContextRestored = () => {
    isContextLost = false;
    resize(true);
    needsPaintOnWake = true;
    mount.setAttribute("data-webgl-ready", "true");
    bumpActive(800);
  };

  window.addEventListener("scroll", invalidateRect, { passive: true });
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  canvas.addEventListener("pointerenter", onPointerEnter, { passive: true });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
  canvas.addEventListener("click", onCanvasClick);

  return {
    setActiveStep(nextStep: number) {
      activeStep = nextStep;
      bumpActive();
    },
    destroy() {
      stopRender();
      ro.disconnect();
      io.disconnect();
      styleMo?.disconnect();
      unsubscribeVisibility();
      unsubscribeHeroQuality();
      window.removeEventListener("scroll", invalidateRect);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      canvas.removeEventListener("pointerenter", onPointerEnter);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", onCanvasClick);
      tracker.disposeAll();
      renderer.dispose();
      canvas.remove();
      mount.removeAttribute("data-webgl-ready");
    },
  };
}
