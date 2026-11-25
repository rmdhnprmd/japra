import type { RefObject } from "react";
import { Group, Raycaster, Vector2 } from "three";
import {
  createAdaptiveQualityController,
  getHeroAdaptiveDegraded,
  subscribeHeroAdaptiveDegraded,
} from "../../hero/core/state/adaptiveQuality";
import { subscribeTabVisibility } from "../../motion/visibility";
import { buildArchitectureAssembly } from "./stackLayers";
import { ResourceTracker, STEP_ACCENT_COLORS } from "./stackMaterials";
import {
  CONSTRAINED_STACK_DPR,
  createStackSceneRig,
  FRUSTUM_SIZE,
  IDLE_FRAME_INTERVAL_MS,
  MAX_STACK_DPR,
  MIN_FRAME_INTERVAL_MS,
} from "./stackSceneSetup";

const ACTIVE_BURST_MS = 1400;
const TRANSITION_DURATION_S = 0.54;
const TRANSITION_SETTLE_EPS = 0.004;

export type ArchitectureStackController = {
  setActiveStep: (step: number) => void;
  destroy: () => void;
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Mounts the single-stage Orthographic north.cloud Obsidian & Nebula Lavender isometric architecture diorama:
 * - Pre-compiles all 4 hero step shaders once on mount so switching never stalls.
 * - Keeps non-displayed step groups strictly at `group.visible = false` (0 draw calls, 0 CPU update).
 * - Animates a 180° mechanical turntable spin + payload fold/unfold transition when switching steps.
 * - Unconditional MSAA + up to 2.0x Retina DPR + 8x anisotropic 1024px textures.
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
  const { layers } = assembly;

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

  const clampStep = (s: number) => Math.max(0, Math.min(layers.length - 1, s));
  let displayedStep = clampStep(initialStep);
  let targetStep = displayedStep;
  let transitionT = 1; // 1 = settled at displayedStep; 0..1 = spinning turntable transition
  let spinDirection = 1; // +1 or -1 yaw direction based on step delta

  let isHovered = false;
  let hoverMix = 0;
  let targetRotX = 0;
  let targetRotY = 0;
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

  let cachedRect: DOMRect | null = null;
  let pointerDirty = false;
  let pendingClientX = 0;
  let pendingClientY = 0;

  // 1. Prime initial geometry matrices while all 4 groups are temporarily visible,
  // then pre-compile every shader program in one pass so scrolling 0..3 never stutters.
  for (let idx = 0; idx < layers.length; idx++) {
    const layer = layers[idx];
    layer.group.visible = true;
    layer.group.position.set(0, 0, 0);
    layer.payloadGroup.position.set(0, 0, 0);
    layer.payloadGroup.scale.set(1, 1, 1);
    layer.update(1, 0, 0);
  }
  renderer.compile(scene, camera);

  // 2. Immediately cull the 3 non-displayed step groups so only Step 0 (initialStep) renders.
  for (let idx = 0; idx < layers.length; idx++) {
    layers[idx].group.visible = idx === displayedStep;
  }
  assembly.updateBus(displayedStep, 0, 0);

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

  const hitTestActiveLayer = (clientX: number, clientY: number, rect: DOMRect): boolean => {
    if (rect.width <= 0 || rect.height <= 0) return false;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const activeHitTarget = layers[displayedStep]?.hitTarget;
    if (!activeHitTarget) return false;
    return raycaster.intersectObject(activeHitTarget, false).length > 0;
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
    if (pointerDirty || transitionT < 1) return true;
    const targetH = isHovered ? 1 : 0;
    return Math.abs(targetH - hoverMix) > TRANSITION_SETTLE_EPS;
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

    if (pointerDirty) {
      pointerDirty = false;
      const rect = getCanvasRect();
      const hit = hitTestActiveLayer(pendingClientX, pendingClientY, rect);
      if (hit !== isHovered) {
        isHovered = hit;
        canvas.style.cursor = "pointer";
        activeUntil = now + ACTIVE_BURST_MS;
      }
    }

    const smoothFast = 1 - Math.exp(-11 * dt);
    const smoothMed = 1 - Math.exp(-8 * dt);

    hoverMix += ((isHovered ? 1 : 0) - hoverMix) * smoothFast;

    // Advance 180° two-stage turntable spin & payload retract/unfold transition
    let spinYaw = 0;
    let stageOpen = 1; // 1 = fully unfolded, 0 = folded at 90° midpoint swap
    if (transitionT < 1) {
      transitionT = Math.min(1, transitionT + dt / TRANSITION_DURATION_S);
      const eased = easeInOutCubic(transitionT);

      // Midpoint swap at 50% (90° profile angle, peak angular speed):
      // Hide outgoing object group (0 draw calls) and reveal incoming object group.
      if (transitionT >= 0.5 && displayedStep !== targetStep) {
        layers[displayedStep].group.visible = false;
        displayedStep = targetStep;
        layers[displayedStep].group.visible = true;
      }

      if (eased < 0.5) {
        // Outgoing half: spin 0 -> +90° (or -90°) while payload folds slightly into pedestal
        const localT = eased * 2; // 0 -> 1
        spinYaw = spinDirection * localT * (Math.PI * 0.5);
        stageOpen = 1 - localT;
      } else {
        // Incoming half: spin -90° -> 0° (seamless 2-fold octagonal symmetry) while new payload unfolds
        const localT = (eased - 0.5) * 2; // 0 -> 1
        spinYaw = -spinDirection * (1 - localT) * (Math.PI * 0.5);
        stageOpen = localT;
      }
    } else if (displayedStep !== targetStep) {
      // Safety catch if targetStep changed right on boundary
      layers[displayedStep].group.visible = false;
      displayedStep = targetStep;
      layers[displayedStep].group.visible = true;
    }

    // Subtle idle turntable breathing + pointer parallax + 180° transition spin
    const idleYaw = Math.sin(elapsed * 0.55) * 0.065;
    const floatY = Math.sin(elapsed * 1.75) * 0.032;
    rootGroup.rotation.x += (targetRotX - rootGroup.rotation.x) * smoothMed;
    rootGroup.rotation.y =
      rootGroup.rotation.y +
      (targetRotY + idleYaw - (rootGroup.rotation.y - spinYaw)) * smoothMed;

    const activeLayer = layers[displayedStep];
    if (activeLayer) {
      // Apply turntable spin + gentle vertical float to the single active pedestal
      activeLayer.group.rotation.y = spinYaw;
      activeLayer.group.position.y = floatY - (1 - stageOpen) * 0.06;

      // Pedestal slab stays solid; payloadGroup folds/unfolds smoothly during spin
      const scaleXZ = 0.84 + 0.16 * stageOpen + hoverMix * 0.018;
      const scaleY = 0.24 + 0.76 * stageOpen + hoverMix * 0.018;
      activeLayer.payloadGroup.scale.set(scaleXZ, scaleY, scaleXZ);
      activeLayer.payloadGroup.position.y = -(1 - stageOpen) * 0.12;

      // Update ONLY the 1 visible step; the other 3 hidden steps consume 0 CPU & 0 GPU!
      activeLayer.update(0.35 + 0.65 * stageOpen, hoverMix, elapsed);
    }

    // Smoothly shift the studio PointLight color to the active step's GTA 6 Vice Sunset accent
    const targetAccent = STEP_ACCENT_COLORS[displayedStep] ?? STEP_ACCENT_COLORS[0];
    activeGlowLight.color.lerp(targetAccent, smoothFast);
    activeGlowLight.intensity = 3.6 + stageOpen * 0.45 + hoverMix * 0.5;

    assembly.updateBus(displayedStep, elapsed, 1 - stageOpen);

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
    targetRotY = nx * 0.32;
    targetRotX = ny * 0.18;

    pendingClientX = e.clientX;
    pendingClientY = e.clientY;
    pointerDirty = true;
    bumpActive();
  };

  const onPointerLeave = () => {
    targetRotX = 0;
    targetRotY = 0;
    isHovered = false;
    pointerDirty = false;
    bumpActive();
  };

  const onCanvasClick = () => {
    const nextIdx = (targetStep + 1) % layers.length;
    onSelectRef.current?.(nextIdx);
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
    setActiveStep(rawNextStep: number) {
      const nextStep = clampStep(rawNextStep);
      if (nextStep === targetStep && transitionT >= 1) return;

      spinDirection = nextStep >= displayedStep ? 1 : -1;

      if (transitionT >= 1) {
        // Start fresh 180° turntable transition
        targetStep = nextStep;
        transitionT = 0;
      } else if (transitionT < 0.5) {
        // Still folding outgoing object before midpoint swap: redirect target directly
        targetStep = nextStep;
        if (targetStep === displayedStep) {
          transitionT = 1 - transitionT;
        }
      } else {
        // Midpoint swap already happened to previous targetStep; reverse/continue smoothly
        targetStep = nextStep;
        if (targetStep !== displayedStep) {
          transitionT = 1 - transitionT;
        }
      }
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
