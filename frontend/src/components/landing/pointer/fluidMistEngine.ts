import {
  createAdaptiveQualityController,
  getHeroAdaptiveDegraded,
  subscribeHeroAdaptiveDegraded,
} from "../hero/core/state/adaptiveQuality";
import {
  ACTIVE_FRAME_INTERVAL_MS,
  DEGRADED_FRAME_INTERVAL_MS,
  DYE_DISSIPATION,
  DYE_SLEEP_THRESHOLD,
  IDLE_DISSIPATION_BOOST,
  IDLE_DISSIPATION_DELAY_MS,
  IDLE_DISSIPATION_RAMP_MS,
  IDLE_SLEEP_MS,
  MAX_PENDING_SEGMENTS,
  POINTER_SMOOTH_HZ,
  RESIZE_DEBOUNCE_MS,
  SEGMENT_STRIDE,
  SPLAT_FORCE,
  SPLAT_RADIUS,
  TRACE_STEP_PX,
  VELOCITY_SMOOTH_HZ,
  resolveFluidQualityProfile,
  type FluidMistController,
} from "./fluidConfig";
import { probeFluidCapabilities, resolveDyeGridSize } from "./fluidGlUtils";
import { createFluidSimulation } from "./fluidSimulation";

export type { FluidMistController } from "./fluidConfig";

/**
 * Creates a zero-dependency WebGL2 Eulerian Navier-Stokes "mist" trail engine.
 * Sleeps cleanly to 0 GPU work when idle and restores seamlessly on context loss.
 */
export function createFluidMistEngine(
  canvas: HTMLCanvasElement,
  onActiveChange?: (active: boolean) => void,
): FluidMistController | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    premultipliedAlpha: true,
    powerPreference: "low-power",
  });

  if (!gl) return null;

  const capabilities = probeFluidCapabilities(gl);
  if (!capabilities) return null;

  const hardwareConcurrency = navigator.hardwareConcurrency ?? 8;
  const hardwareConstrained = hardwareConcurrency <= 4;
  let heroDegraded = getHeroAdaptiveDegraded();
  let localDegraded = false;
  let currentDegraded = hardwareConstrained || heroDegraded;
  let quality = resolveFluidQualityProfile(hardwareConcurrency, currentDegraded);
  let pendingFboResize = false;
  const localAdaptive = createAdaptiveQualityController(1);

  let destroyed = false;
  let contextLost = false;
  let rafId: number | null = null;
  let frameTimerId: number | null = null;
  let resizeTimer: number | null = null;
  let lastFrameAt = 0;
  let lastActiveAt = 0;
  let peakDyeAlpha = 0;
  let isSleeping = true;

  let viewportW = Math.max(1, window.innerWidth);
  let viewportH = Math.max(1, window.innerHeight);

  let hasPrevPointer = false;
  let targetClientX = 0;
  let targetClientY = 0;
  let smoothClientX = 0;
  let smoothClientY = 0;
  let smoothVelX = 0;
  let smoothVelY = 0;
  let latestSplatEnabled = false;
  let latestTintR = 1;
  let latestTintG = 1;
  let latestTintB = 1;

  // Fixed pre-allocated linear buffer: [x0, y0, x1, y1, r, g, b]
  const pendingSegments = new Float32Array(
    MAX_PENDING_SEGMENTS * SEGMENT_STRIDE,
  );
  // Pre-allocated GPU upload buffers for single-pass batched capsule splats
  const batchGeom = new Float32Array(MAX_PENDING_SEGMENTS * 4);
  const batchBounds = new Float32Array(MAX_PENDING_SEGMENTS * 4);
  const batchForce = new Float32Array(MAX_PENDING_SEGMENTS * 2);
  const batchDye = new Float32Array(MAX_PENDING_SEGMENTS * 4);
  let pendingCount = 0;
  const splatCutoffRadius = Math.sqrt(9 * SPLAT_RADIUS);

  function syncCanvasSize() {
    viewportW = Math.max(1, window.innerWidth);
    viewportH = Math.max(1, window.innerHeight);
    const { width: targetW, height: targetH } = resolveDyeGridSize(
      quality.dyeShortSide,
      viewportW,
      viewportH,
    );
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  syncCanvasSize();
  const simulation = createFluidSimulation(
    gl,
    canvas,
    capabilities,
    quality,
    viewportW,
    viewportH,
  );
  if (!simulation) return null;

  function enqueueSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    tintR: number,
    tintG: number,
    tintB: number,
  ) {
    if (pendingCount >= MAX_PENDING_SEGMENTS) {
      const lastBase = (MAX_PENDING_SEGMENTS - 1) * SEGMENT_STRIDE;
      pendingSegments[lastBase + 2] = x1;
      pendingSegments[lastBase + 3] = y1;
      pendingSegments[lastBase + 4] = tintR;
      pendingSegments[lastBase + 5] = tintG;
      pendingSegments[lastBase + 6] = tintB;
      return;
    }
    const base = pendingCount * SEGMENT_STRIDE;
    pendingSegments[base] = x0;
    pendingSegments[base + 1] = y0;
    pendingSegments[base + 2] = x1;
    pendingSegments[base + 3] = y1;
    pendingSegments[base + 4] = tintR;
    pendingSegments[base + 5] = tintG;
    pendingSegments[base + 6] = tintB;
    pendingCount++;
  }

  function advanceSmoothedEmitter(dt: number, now: number) {
    if (!hasPrevPointer) return;

    const posAlpha = 1 - Math.exp(-POINTER_SMOOTH_HZ * dt);
    const velAlpha = 1 - Math.exp(-VELOCITY_SMOOTH_HZ * dt);

    const prevX = smoothClientX;
    const prevY = smoothClientY;
    const nextX = prevX + (targetClientX - prevX) * posAlpha;
    const nextY = prevY + (targetClientY - prevY) * posAlpha;

    const stepDx = nextX - prevX;
    const stepDy = nextY - prevY;
    smoothClientX = nextX;
    smoothClientY = nextY;

    smoothVelX += (stepDx - smoothVelX) * velAlpha;
    smoothVelY += (stepDy - smoothVelY) * velAlpha;

    if (!latestSplatEnabled) return;

    const moveDistSq = stepDx * stepDx + stepDy * stepDy;
    const velDistSq = smoothVelX * smoothVelX + smoothVelY * smoothVelY;
    if (moveDistSq < 0.02 && velDistSq < 0.04) {
      return;
    }

    // Sub-divide into two cubic-like micro-steps when velocity curve bends sharply
    const midX = (prevX + nextX) * 0.5 - (stepDx - smoothVelX) * 0.18;
    const midY = (prevY + nextY) * 0.5 - (stepDy - smoothVelY) * 0.18;
    if (moveDistSq > 144) {
      enqueueSegment(
        prevX,
        prevY,
        midX,
        midY,
        latestTintR,
        latestTintG,
        latestTintB,
      );
      enqueueSegment(
        midX,
        midY,
        nextX,
        nextY,
        latestTintR,
        latestTintG,
        latestTintB,
      );
    } else {
      enqueueSegment(
        prevX,
        prevY,
        nextX,
        nextY,
        latestTintR,
        latestTintG,
        latestTintB,
      );
    }

    if (moveDistSq > 0.12) {
      lastActiveAt = now;
    }
  }

  function processPendingSplats() {
    if (pendingCount === 0 || !simulation) return;
    const aspect = viewportW / viewportH;
    let batchCount = 0;

    for (let s = 0; s < pendingCount; s++) {
      const base = s * SEGMENT_STRIDE;
      const x0 = pendingSegments[base];
      const y0 = pendingSegments[base + 1];
      const x1 = pendingSegments[base + 2];
      const y1 = pendingSegments[base + 3];
      const tintR = pendingSegments[base + 4];
      const tintG = pendingSegments[base + 5];
      const tintB = pendingSegments[base + 6];

      const dxPx = x1 - x0;
      const dyPx = y1 - y0;
      const distPx = Math.hypot(dxPx, dyPx);
      if (distPx < 0.05) continue;

      const dxNorm = dxPx / viewportW;
      const dyNorm = dyPx / viewportH;
      const speedNorm = Math.hypot(dxNorm, dyNorm);
      const steps = Math.min(
        quality.maxTraceSteps,
        Math.max(1, Math.ceil(distPx / TRACE_STEP_PX)),
      );

      const u0 = x0 / viewportW;
      const v0 = 1 - y0 / viewportH;
      const u1 = x1 / viewportW;
      const v1 = 1 - y1 / viewportH;

      const startU = u0;
      const startV = v0;
      const deltaU = u1 - u0;
      const deltaV = v1 - v0;
      let overlap = 1;

      if (steps > 1) {
        const ds = Math.hypot(deltaU * aspect, deltaV) / steps;
        const mid = (steps + 1) * 0.5;
        overlap = 0;
        for (let i = 1; i <= steps; i++) {
          const d = (i - mid) * ds;
          overlap += Math.exp(-(d * d) / SPLAT_RADIUS);
        }
      }

      // Blend raw segment displacement with inertial velocity for silkier wake momentum
      const blendDxNorm = (dxPx * 0.65 + smoothVelX * 0.35) / viewportW;
      const blendDyNorm = (dyPx * 0.65 + smoothVelY * 0.35) / viewportH;
      const rawForceScale = (SPLAT_FORCE * overlap) / steps;
      const forceMag = Math.hypot(blendDxNorm, blendDyNorm) * rawForceScale;
      // Soft-knee saturation prevents explosive impulse spikes on sudden fast flicks
      const softForceScale =
        forceMag > 1e-5
          ? (180 * Math.tanh(forceMag / 180)) / Math.hypot(blendDxNorm, blendDyNorm)
          : rawForceScale;

      const forceX = blendDxNorm * softForceScale;
      const forceY = -blendDyNorm * softForceScale;
      const amount =
        (Math.min(0.135, 0.015 + Math.pow(speedNorm, 0.85) * 1.65) * overlap) /
        Math.sqrt(steps);

      const gBase = batchCount * 4;
      const startX = startU * aspect;
      const startY = startV;
      const dX = deltaU * aspect;
      const dY = deltaV;
      const endX = startX + dX;
      const endY = startY + dY;

      batchGeom[gBase] = startX;
      batchGeom[gBase + 1] = startY;
      batchGeom[gBase + 2] = dX;
      batchGeom[gBase + 3] = dY;

      batchBounds[gBase] = Math.min(startX, endX) - splatCutoffRadius;
      batchBounds[gBase + 1] = Math.min(startY, endY) - splatCutoffRadius;
      batchBounds[gBase + 2] = Math.max(startX, endX) + splatCutoffRadius;
      batchBounds[gBase + 3] = Math.max(startY, endY) + splatCutoffRadius;

      const fBase = batchCount * 2;
      batchForce[fBase] = forceX;
      batchForce[fBase + 1] = forceY;

      batchDye[gBase] = tintR * amount;
      batchDye[gBase + 1] = tintG * amount;
      batchDye[gBase + 2] = tintB * amount;
      batchDye[gBase + 3] = amount;

      const segLenUv = Math.hypot(dxNorm * aspect, dyNorm);
      const spatialOverlap = Math.exp(
        -(segLenUv * segLenUv) / SPLAT_RADIUS,
      );
      peakDyeAlpha = Math.min(
        4,
        Math.max(peakDyeAlpha, amount + peakDyeAlpha * spatialOverlap),
      );

      batchCount++;
    }

    if (batchCount > 0) {
      simulation.applySplats(
        batchCount,
        aspect,
        batchGeom,
        batchBounds,
        batchForce,
        batchDye,
      );
    }

    pendingCount = 0;
  }

  function clearFrameTimer() {
    if (frameTimerId !== null) {
      window.clearTimeout(frameTimerId);
      frameTimerId = null;
    }
  }

  function sleep() {
    clearFrameTimer();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingCount = 0;
    peakDyeAlpha = 0;
    if (!isSleeping) {
      isSleeping = true;
      if (!contextLost) {
        if (pendingFboResize) {
          pendingFboResize = false;
          syncCanvasSize();
          simulation?.resizeFbos(viewportW, viewportH);
        } else {
          simulation?.clearAllTargets();
        }
      }
      canvas.style.visibility = "hidden";
      onActiveChange?.(false);
    }
  }

  function wake() {
    if (destroyed || contextLost) return;
    if (isSleeping) {
      if (pendingFboResize) {
        pendingFboResize = false;
        syncCanvasSize();
        if (!simulation?.resizeFbos(viewportW, viewportH)) {
          return;
        }
      }
      isSleeping = false;
      canvas.style.visibility = "visible";
      onActiveChange?.(true);
      lastFrameAt = 0;
      localAdaptive.resetWindow();
    }
    clearFrameTimer();
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function scheduleNextTick() {
    if (destroyed || contextLost || document.hidden || isSleeping) return;
    if (!currentDegraded) {
      clearFrameTimer();
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
      return;
    }
    if (rafId !== null || frameTimerId !== null) return;
    const delayMs = Math.max(4, DEGRADED_FRAME_INTERVAL_MS - 4);
    frameTimerId = window.setTimeout(() => {
      frameTimerId = null;
      if (destroyed || contextLost || document.hidden || isSleeping) return;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    }, delayMs);
  }

  function syncFluidQuality(resizeImmediately: boolean) {
    const nextDegraded = hardwareConstrained || heroDegraded || localDegraded;
    if (nextDegraded === currentDegraded) return;
    currentDegraded = nextDegraded;
    quality = resolveFluidQualityProfile(hardwareConcurrency, currentDegraded);
    simulation?.setQuality(quality);
    if (resizeImmediately && !contextLost && !destroyed) {
      pendingFboResize = false;
      syncCanvasSize();
      if (!simulation?.resizeFbos(viewportW, viewportH)) {
        sleep();
      }
    } else {
      pendingFboResize = true;
    }
  }

  function tick(now: number) {
    rafId = null;
    if (destroyed || contextLost || document.hidden) {
      return;
    }

    const isFirstFrame = lastFrameAt === 0;
    const rawFrameMs = isFirstFrame ? 1000 / 60 : now - lastFrameAt;
    const targetIntervalMs = currentDegraded
      ? DEGRADED_FRAME_INTERVAL_MS
      : ACTIVE_FRAME_INTERVAL_MS;

    if (!isFirstFrame && rawFrameMs < targetIntervalMs) {
      if (!currentDegraded) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        scheduleNextTick();
      }
      return;
    }

    lastFrameAt = now;
    const dt = Math.min(Math.max(rawFrameMs / 1000, 0.001), 0.045);

    if (!isFirstFrame && rawFrameMs > 0) {
      const sampleMs = currentDegraded
        ? Math.max(16.67, rawFrameMs - (1000 / 30 - 16.67))
        : rawFrameMs;
      if (localAdaptive.recordFrame(sampleMs)) {
        localDegraded = localAdaptive.getSnapshot().isDegraded;
        syncFluidQuality(false);
      }
    }

    advanceSmoothedEmitter(dt, now);
    processPendingSplats();

    const idleMs = now - lastActiveAt;
    if (
      pendingCount === 0 &&
      (peakDyeAlpha <= DYE_SLEEP_THRESHOLD || idleMs >= IDLE_SLEEP_MS)
    ) {
      sleep();
      return;
    }

    const rampT = Math.min(
      1,
      Math.max(0, (idleMs - IDLE_DISSIPATION_DELAY_MS) / IDLE_DISSIPATION_RAMP_MS),
    );
    const smoothRamp = rampT * rampT * (3 - 2 * rampT);
    const dyeDissipation = DYE_DISSIPATION + IDLE_DISSIPATION_BOOST * smoothRamp;

    simulation?.step(dt, dyeDissipation);
    peakDyeAlpha /= 1 + dyeDissipation * dt;

    scheduleNextTick();
  }

  const onResize = () => {
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      if (destroyed || contextLost) return;
      pendingFboResize = false;
      syncCanvasSize();
      peakDyeAlpha = 0;
      if (!simulation.resizeFbos(viewportW, viewportH)) {
        sleep();
      }
    }, RESIZE_DEBOUNCE_MS);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      sleep();
    }
  };

  const onBlur = () => {
    hasPrevPointer = false;
    sleep();
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    hasPrevPointer = false;
    sleep();
  };

  const onContextRestored = () => {
    if (destroyed) return;
    contextLost = false;
    peakDyeAlpha = 0;
    pendingFboResize = false;
    syncCanvasSize();
    simulation.reinit(viewportW, viewportH);
  };

  const unsubscribeHeroQuality = subscribeHeroAdaptiveDegraded((degraded) => {
    heroDegraded = degraded;
    syncFluidQuality(isSleeping);
  });

  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("blur", onBlur, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  return {
    onPointerMove(
      clientX: number,
      clientY: number,
      splatEnabled: boolean,
      tintR: number,
      tintG: number,
      tintB: number,
    ) {
      if (destroyed || contextLost || document.hidden) return;

      latestSplatEnabled = splatEnabled;
      latestTintR = tintR;
      latestTintG = tintG;
      latestTintB = tintB;

      if (!hasPrevPointer) {
        targetClientX = clientX;
        targetClientY = clientY;
        smoothClientX = clientX;
        smoothClientY = clientY;
        smoothVelX = 0;
        smoothVelY = 0;
        hasPrevPointer = true;
        return;
      }

      if (!splatEnabled) {
        targetClientX = clientX;
        targetClientY = clientY;
        smoothClientX = clientX;
        smoothClientY = clientY;
        smoothVelX *= 0.4;
        smoothVelY *= 0.4;
        return;
      }

      const dx = clientX - targetClientX;
      const dy = clientY - targetClientY;
      if (dx * dx + dy * dy < 0.0025) {
        return;
      }

      targetClientX = clientX;
      targetClientY = clientY;
      lastActiveAt = performance.now();
      wake();
    },

    resetPointer() {
      hasPrevPointer = false;
      smoothVelX = 0;
      smoothVelY = 0;
    },

    pause() {
      hasPrevPointer = false;
      smoothVelX = 0;
      smoothVelY = 0;
      sleep();
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
        resizeTimer = null;
      }
      sleep();
      unsubscribeHeroQuality();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      simulation.destroy();
      canvas.style.visibility = "hidden";
    },
  };
}
