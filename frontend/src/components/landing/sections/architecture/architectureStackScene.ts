import type { RefObject } from "react";
import { Group, Raycaster, Vector2 } from "three";
import { subscribeTabVisibility } from "../../motion/visibility";
import { buildArchitectureAssembly } from "./stackLayers";
import { ResourceTracker } from "./stackMaterials";
import {
  createStackSceneRig,
  FRUSTUM_SIZE,
  getExplodedOffsetY,
  getSlideOutOffset,
  MIN_FRAME_INTERVAL_MS,
  SLAB_BASE_Y,
} from "./stackSceneSetup";

export type ArchitectureStackController = {
  setActiveStep: (step: number) => void;
  destroy: () => void;
};

/**
 * Mounts the Orthographic 4-layer sculpted isometric architecture stack with
 * instanced 3D hardware modules, consolidated studio lighting, rAF-throttled
 * non-recursive raycasting, pre-compiled shaders, 60fps-capped rendering,
 * and viewport/tab-aware rAF sleep.
 */
export function mountArchitectureStackScene(
  mount: HTMLDivElement,
  initialStep: number,
  onSelectRef: RefObject<((stepIndex: number) => void) | undefined>,
): ArchitectureStackController | null {
  const rig = createStackSceneRig(initialStep);
  if (!rig) return null;

  const { renderer, scene, camera, activeGlowLight } = rig;
  const canvas = renderer.domElement;

  const rootGroup = new Group();
  scene.add(rootGroup);

  const tracker = new ResourceTracker();
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const assembly = buildArchitectureAssembly(rootGroup, tracker, maxAnisotropy);
  const { layers, hitTargets } = assembly;

  let activeStep = initialStep;
  let hoveredStep: number | null = null;
  let targetRotX = 0;
  let targetRotY = 0;
  // Wait for the 140px IntersectionObserver before waking rAF so 700px pre-mounts stay idle.
  let isInView = false;
  let isTabVisible = !document.hidden;
  let isContextLost = false;
  let needsPaintOnWake = false;
  let lastWidth = 0;
  let lastHeight = 0;
  let rafId: number | null = null;
  let firstFrameAfterWake = true;
  let lastRenderMs = 0;
  let lastNow = performance.now();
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

  const resize = (force = false) => {
    const rect = mount.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));
    if (!force && width === lastWidth && height === lastHeight) return false;

    lastWidth = width;
    lastHeight = height;
    cachedRect = null;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const halfH = aspect < 1 ? FRUSTUM_SIZE / aspect : FRUSTUM_SIZE;
    const halfW = halfH * aspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
    return true;
  };

  resize(true);
  mount.replaceChildren(canvas);

  const stopRender = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const tick = (now: number) => {
    rafId = null;
    if (isContextLost || !isInView || !isTabVisible) return;

    const rawFrameMs = now - lastRenderMs;
    if (!firstFrameAfterWake && rawFrameMs < MIN_FRAME_INTERVAL_MS) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }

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
    rafId = window.requestAnimationFrame(tick);
  };

  const wakeRender = () => {
    if (isContextLost || !isInView || !isTabVisible) return;
    if (needsPaintOnWake) {
      needsPaintOnWake = false;
      renderer.render(scene, camera);
    }
    if (rafId === null) {
      firstFrameAfterWake = true;
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }
  };

  mount.setAttribute("data-webgl-ready", "true");
  renderer.render(scene, camera);

  const ro = new ResizeObserver(() => {
    if (!resize(false)) return;
    if (isInView && isTabVisible && !isContextLost) {
      needsPaintOnWake = false;
      renderer.render(scene, camera);
      wakeRender();
    } else {
      needsPaintOnWake = true;
    }
  });
  ro.observe(mount);

  const io = new IntersectionObserver(
    (entries) => {
      isInView = entries.some((entry) => entry.isIntersecting);
      if (isInView && isTabVisible) {
        invalidateRect();
        wakeRender();
      } else {
        stopRender();
      }
    },
    { rootMargin: "140px 0px", threshold: 0.01 },
  );
  io.observe(mount);

  const unsubscribeVisibility = subscribeTabVisibility((visible) => {
    isTabVisible = visible;
    if (isInView && isTabVisible) {
      wakeRender();
    } else {
      stopRender();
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
    wakeRender();
  };

  const onPointerLeave = () => {
    targetRotX = 0;
    targetRotY = 0;
    hoveredStep = null;
    pointerDirty = false;
    canvas.style.cursor = "pointer";
    wakeRender();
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
    wakeRender();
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
      wakeRender();
    },
    destroy() {
      stopRender();
      ro.disconnect();
      io.disconnect();
      unsubscribeVisibility();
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
