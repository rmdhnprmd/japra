import {
  IDLE_SLEEP_MS,
  MAX_PENDING_SEGMENTS,
  RESIZE_DEBOUNCE_MS,
  SEGMENT_STRIDE,
  SPLAT_FORCE,
  TRACE_STEP_PX,
  resolveFluidQualityProfile,
  type FluidMistController,
} from "./fluidConfig";
import { probeFluidCapabilities } from "./fluidGlUtils";
import { createFluidSimulation } from "./fluidSimulation";

export type { FluidMistController } from "./fluidConfig";

/**
 * Creates a zero-dependency WebGL2 Eulerian Navier-Stokes "mist" trail engine.
 * Sleeps cleanly to 0 GPU work when idle and restores seamlessly on context loss.
 */
export function createFluidMistEngine(
  canvas: HTMLCanvasElement,
): FluidMistController | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    premultipliedAlpha: true,
    powerPreference: "default",
  });

  if (!gl) return null;

  const capabilities = probeFluidCapabilities(gl);
  if (!capabilities) return null;

  const quality = resolveFluidQualityProfile();

  let destroyed = false;
  let contextLost = false;
  let rafId: number | null = null;
  let resizeTimer: number | null = null;
  let lastFrameAt = 0;
  let lastActiveAt = 0;
  let isSleeping = true;

  let viewportW = Math.max(1, window.innerWidth);
  let viewportH = Math.max(1, window.innerHeight);

  let hasPrevPointer = false;
  let prevClientX = 0;
  let prevClientY = 0;

  // Fixed pre-allocated linear buffer: [x0, y0, x1, y1, r, g, b]
  const pendingSegments = new Float32Array(
    MAX_PENDING_SEGMENTS * SEGMENT_STRIDE,
  );
  let pendingCount = 0;

  function syncCanvasSize() {
    viewportW = Math.max(1, window.innerWidth);
    viewportH = Math.max(1, window.innerHeight);
    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6;
    const targetW = Math.max(1, Math.round(viewportW * scale));
    const targetH = Math.max(1, Math.round(viewportH * scale));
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

  function processPendingSplats() {
    if (pendingCount === 0 || !simulation) return;
    const aspect = viewportW / viewportH;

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

      const forceX = (dxNorm * SPLAT_FORCE) / steps;
      const forceY = (-dyNorm * SPLAT_FORCE) / steps;
      const amount = Math.min(0.14, 0.014 + speedNorm * 2.1) / Math.sqrt(steps);

      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const px = x0 + dxPx * t;
        const py = y0 + dyPx * t;
        const u = px / viewportW;
        const v = 1 - py / viewportH;
        simulation.applySplat(
          u,
          v,
          forceX,
          forceY,
          amount,
          tintR,
          tintG,
          tintB,
          aspect,
        );
      }
    }

    pendingCount = 0;
  }

  function sleep() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingCount = 0;
    if (!isSleeping) {
      isSleeping = true;
      if (!contextLost) {
        simulation?.clearAllTargets();
      }
      canvas.style.visibility = "hidden";
    }
  }

  function wake() {
    if (destroyed || contextLost) return;
    if (isSleeping) {
      isSleeping = false;
      canvas.style.visibility = "visible";
      lastFrameAt = performance.now();
    }
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function tick(now: number) {
    rafId = null;
    if (destroyed || contextLost || document.hidden) {
      return;
    }

    if (now - lastActiveAt >= IDLE_SLEEP_MS && pendingCount === 0) {
      sleep();
      return;
    }

    const rawDt = lastFrameAt > 0 ? (now - lastFrameAt) / 1000 : 1 / 60;
    lastFrameAt = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.033);

    processPendingSplats();
    simulation?.step(dt);

    rafId = window.requestAnimationFrame(tick);
  }

  const onResize = () => {
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      if (destroyed || contextLost) return;
      syncCanvasSize();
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
    syncCanvasSize();
    simulation.reinit(viewportW, viewportH);
  };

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

      if (!hasPrevPointer) {
        prevClientX = clientX;
        prevClientY = clientY;
        hasPrevPointer = true;
        return;
      }

      if (!splatEnabled) {
        prevClientX = clientX;
        prevClientY = clientY;
        return;
      }

      if (pendingCount >= MAX_PENDING_SEGMENTS) {
        // Merge newest endpoint into last slot to stay strictly allocation-free
        const lastBase = (MAX_PENDING_SEGMENTS - 1) * SEGMENT_STRIDE;
        pendingSegments[lastBase + 2] = clientX;
        pendingSegments[lastBase + 3] = clientY;
        pendingSegments[lastBase + 4] = tintR;
        pendingSegments[lastBase + 5] = tintG;
        pendingSegments[lastBase + 6] = tintB;
      } else {
        const base = pendingCount * SEGMENT_STRIDE;
        pendingSegments[base] = prevClientX;
        pendingSegments[base + 1] = prevClientY;
        pendingSegments[base + 2] = clientX;
        pendingSegments[base + 3] = clientY;
        pendingSegments[base + 4] = tintR;
        pendingSegments[base + 5] = tintG;
        pendingSegments[base + 6] = tintB;
        pendingCount++;
      }

      prevClientX = clientX;
      prevClientY = clientY;
      lastActiveAt = performance.now();
      wake();
    },

    resetPointer() {
      hasPrevPointer = false;
    },

    pause() {
      hasPrevPointer = false;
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
