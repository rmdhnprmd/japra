"use client";

import { useEffect, useRef } from "react";
import { MQ } from "../../motion/tokens";
import { subscribeTabVisibility } from "../../motion/visibility";
import { buildGridCache } from "./dither.grid-cache";
import { CELL } from "./dither.math";
import { paintGridCache } from "./dither.painter";
import { attachPointerLight } from "./dither.pointer";
import { attachDitherReveal } from "./dither.reveal";
import { subscribeIdleTick, unsubscribeIdleTick } from "./dither.scheduler";
import {
  prepareCanvasFrame,
  stepSceneLight,
  syncCanvasSurfaceDimensions,
  type CanvasSurfaceState,
} from "./dither.surface";
import type { DitherBannerVariant, GridCache } from "./dither.types";

const BASE_LIGHT = { x: 0.45, y: -0.35 };
const ACTIVE_FRAME_INTERVAL_MS = 1000 / 60 - 3.5; // Caps 120Hz ProMotion hover repaints cleanly at 60fps VSync.

export function useDitherCanvasLoop(variant: DitherBannerVariant) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lightRef = useRef({ ...BASE_LIGHT });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    if (window.matchMedia(MQ.reduce).matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let isInView = false;
    let isTabVisible = !document.hidden;
    let isPaused = container.hasAttribute("data-dither-paused");
    let hasEntered = false;
    let hasPaintedOnce = false;
    let forceDraw = true;
    let isIdleSubscribed = false;
    let lastDrawTime = 0;
    let prevPaintTime = 0;
    let gridCache: GridCache | null = null;

    const surface: CanvasSurfaceState = {
      width: 0,
      height: 0,
      fillStyle: getComputedStyle(container).color || "#121314",
      ctxInitialized: false,
      lastFillStyle: "",
      lastOffsetX: -1,
      lastOffsetY: -1,
    };
    syncCanvasSurfaceDimensions(container, surface);

    const stopIdleSubscription = () => {
      if (isIdleSubscribed) {
        unsubscribeIdleTick(onIdleTick);
        isIdleSubscribed = false;
      }
    };

    const stopActiveRaf = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const stopLoop = () => {
      stopIdleSubscription();
      stopActiveRaf();
    };

    const canAnimate = () => isInView && isTabVisible && hasEntered && !isPaused;

    const startIdleSubscription = () => {
      if (!canAnimate()) {
        stopLoop();
        return;
      }
      if (gridCache && gridCache.idleAnimatedCount === 0) {
        stopIdleSubscription();
        return;
      }
      stopActiveRaf();
      if (!isIdleSubscribed) {
        isIdleSubscribed = true;
        subscribeIdleTick(onIdleTick);
      }
    };

    const scheduleActiveDraw = () => {
      if (!canAnimate()) {
        stopLoop();
        return;
      }
      stopIdleSubscription();
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(drawActive);
      }
    };

    const pointer = attachPointerLight(
      container,
      BASE_LIGHT,
      canAnimate,
      scheduleActiveDraw,
    );

    const paintFrame = (now: number): { lightSettled: boolean } => {
      hasPaintedOnce = true;
      lastDrawTime = now;
      if (surface.width <= 0 || surface.height <= 0) {
        syncCanvasSurfaceDimensions(container, surface);
      }

      const dtSec =
        prevPaintTime > 0
          ? Math.min(0.1, Math.max(0.001, (now - prevPaintTime) * 0.001))
          : 1 / 60;
      prevPaintTime = now;
      const tSec = now * 0.001;
      const { changed: lightChanged, settled: lightSettled } = stepSceneLight(
        lightRef.current,
        BASE_LIGHT,
        pointer,
        dtSec,
      );

      const cols = Math.floor(surface.width / CELL);
      const rows = Math.floor(surface.height / CELL);
      const offsetX = Math.floor((surface.width - cols * CELL) / 2);
      const offsetY = Math.floor((surface.height - rows * CELL) / 2);

      const rebuiltCache =
        !gridCache ||
        gridCache.variant !== variant ||
        gridCache.cols !== cols ||
        gridCache.rows !== rows;
      if (rebuiltCache) {
        gridCache = buildGridCache(variant, cols, rows);
      }

      const fullRepaint = prepareCanvasFrame(
        ctx,
        canvas,
        container,
        surface,
        offsetX,
        offsetY,
        rebuiltCache,
      );

      // Always render the full-scale Bayer 4x4 scene; CSS clip-path handles the center aperture reveal.
      paintGridCache(
        ctx,
        gridCache!,
        offsetX,
        offsetY,
        lightRef.current.x,
        lightRef.current.y,
        tSec,
        fullRepaint,
        lightChanged,
      );

      return { lightSettled };
    };

    function onIdleTick(now: number) {
      if (!canAnimate()) {
        stopLoop();
        return;
      }
      if (now < pointer.moveUntil) {
        scheduleActiveDraw();
        return;
      }
      forceDraw = false;
      const { lightSettled } = paintFrame(now);
      if (!lightSettled) {
        scheduleActiveDraw();
      } else if (gridCache && gridCache.idleAnimatedCount === 0) {
        stopIdleSubscription();
      }
    }

    function drawActive(now: number) {
      rafRef.current = null;
      if (!canAnimate()) {
        forceDraw = true;
        return;
      }

      const isPointerHot = now < pointer.moveUntil;
      const elapsedSinceDraw = now - lastDrawTime;
      if (!forceDraw && isPointerHot && elapsedSinceDraw < ACTIVE_FRAME_INTERVAL_MS) {
        scheduleActiveDraw();
        return;
      }

      forceDraw = false;
      const { lightSettled } = paintFrame(now);
      if (isPointerHot || !lightSettled) {
        scheduleActiveDraw();
      } else {
        startIdleSubscription();
      }
    }

    const ensureInitialPaint = () => {
      if (!hasPaintedOnce) {
        paintFrame(performance.now());
      }
    };

    const resumeAnimation = () => {
      if (!canAnimate()) return;
      ensureInitialPaint();
      if (performance.now() < pointer.moveUntil) {
        forceDraw = true;
        scheduleActiveDraw();
      } else {
        startIdleSubscription();
      }
    };

    const cleanupReveal = attachDitherReveal(container, canvas, () => {
      hasEntered = true;
      isInView = true;
      if (!isPaused) {
        resumeAnimation();
      }
    });

    // Pre-warm cache/first paint just before viewport entry and stop ticking promptly off-screen.
    const visIo = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextVisible = entry.isIntersecting;
        if (nextVisible === isInView) return;
        isInView = nextVisible;
        if (!isInView || isPaused) {
          stopLoop();
          return;
        }
        resumeAnimation();
      },
      { rootMargin: "120px 0px" },
    );
    visIo.observe(container);

    const mo = new MutationObserver(() => {
      const nextPaused = container.hasAttribute("data-dither-paused");
      if (nextPaused === isPaused) return;
      isPaused = nextPaused;
      if (isPaused) {
        stopLoop();
        return;
      }
      if (isInView && hasEntered) {
        resumeAnimation();
      }
    });
    mo.observe(container, { attributes: true, attributeFilter: ["data-dither-paused"] });

    const unsubscribeTab = subscribeTabVisibility((visible) => {
      isTabVisible = visible;
      if (!visible || isPaused) {
        stopLoop();
        return;
      }
      resumeAnimation();
    });

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        syncCanvasSurfaceDimensions(
          container,
          surface,
          entry.contentRect.width,
          entry.contentRect.height,
        );
      } else {
        syncCanvasSurfaceDimensions(container, surface);
      }
      pointer.invalidateRect();
      forceDraw = true;
      if (canAnimate()) {
        paintFrame(performance.now());
        if (performance.now() < pointer.moveUntil) {
          scheduleActiveDraw();
        } else {
          startIdleSubscription();
        }
      } else if (isInView && !isPaused && hasPaintedOnce) {
        paintFrame(performance.now());
      } else {
        hasPaintedOnce = false;
      }
    });
    ro.observe(container);

    return () => {
      cleanupReveal();
      visIo.disconnect();
      mo.disconnect();
      unsubscribeTab();
      ro.disconnect();
      pointer.cleanup();
      stopLoop();
    };
  }, [variant]);

  return { containerRef, canvasRef };
}
