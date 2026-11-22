"use client";

import { useEffect, useRef } from "react";
import { MQ } from "../../motion/tokens";
import { subscribeTabVisibility } from "../../motion/visibility";
import { buildGridCache } from "./dither.grid-cache";
import { CELL } from "./dither.math";
import { paintGridCache } from "./dither.painter";
import { attachPointerLight } from "./dither.pointer";
import { attachDitherReveal } from "./dither.reveal";
import {
  prepareCanvasFrame,
  stepSceneLight,
  syncCanvasSurfaceDimensions,
  type CanvasSurfaceState,
} from "./dither.surface";
import type { DitherBannerVariant, GridCache } from "./dither.types";

const BASE_LIGHT = { x: 0.45, y: -0.35 };
const ACTIVE_FRAME_INTERVAL_MS = 1000 / 60 - 3.5; // Caps 120Hz ProMotion hover repaints cleanly at 60fps VSync.
const IDLE_FRAME_INTERVAL_MS = 1000 / 30 - 3.5; // Aligns cleanly to 30fps on 60Hz/120Hz without 120Hz rAF idle spins.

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
    let lastDrawTime = 0;
    let prevPaintTime = 0;
    let gridCache: GridCache | null = null;
    let idleTimerId: number | null = null;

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

    const clearIdleTimer = () => {
      if (idleTimerId !== null) {
        window.clearTimeout(idleTimerId);
        idleTimerId = null;
      }
    };

    const stopLoop = () => {
      clearIdleTimer();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const canAnimate = () => isInView && isTabVisible && hasEntered && !isPaused;

    const scheduleDraw = () => {
      if (!canAnimate()) {
        stopLoop();
        return;
      }
      clearIdleTimer();
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(draw);
      }
    };

    const scheduleIdleDraw = (elapsedSinceDraw: number) => {
      if (!canAnimate()) {
        stopLoop();
        return;
      }
      if (rafRef.current !== null || idleTimerId !== null) return;
      const delayMs = Math.max(4, IDLE_FRAME_INTERVAL_MS - elapsedSinceDraw - 4);
      idleTimerId = window.setTimeout(() => {
        idleTimerId = null;
        scheduleDraw();
      }, delayMs);
    };

    const pointer = attachPointerLight(container, BASE_LIGHT, canAnimate, scheduleDraw);

    const paintFrame = (now: number) => {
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
      stepSceneLight(lightRef.current, BASE_LIGHT, pointer, tSec, dtSec);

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
      );
    };

    const draw = (now: number) => {
      rafRef.current = null;
      if (!canAnimate()) {
        forceDraw = true;
        return;
      }

      const isActive = now < pointer.moveUntil;
      const elapsedSinceDraw = now - lastDrawTime;
      if (!forceDraw) {
        if (!isActive && elapsedSinceDraw < IDLE_FRAME_INTERVAL_MS) {
          scheduleIdleDraw(elapsedSinceDraw);
          return;
        }
        if (isActive && elapsedSinceDraw < ACTIVE_FRAME_INTERVAL_MS) {
          scheduleDraw();
          return;
        }
      }

      forceDraw = false;
      paintFrame(now);
      if (now >= pointer.moveUntil) {
        scheduleIdleDraw(0);
      } else {
        scheduleDraw();
      }
    };

    const ensureInitialPaint = () => {
      if (!hasPaintedOnce) {
        paintFrame(performance.now());
      }
    };

    const cleanupReveal = attachDitherReveal(container, canvas, () => {
      hasEntered = true;
      isInView = true;
      forceDraw = true;
      if (!isPaused) {
        ensureInitialPaint();
        scheduleDraw();
      }
    });

    // Pre-warm cache/first paint just before viewport entry and pause loop when scrolled off-screen.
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
        ensureInitialPaint();
        forceDraw = true;
        scheduleDraw();
      },
      { rootMargin: "240px 0px" },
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
        ensureInitialPaint();
        forceDraw = true;
        scheduleDraw();
      }
    });
    mo.observe(container, { attributes: true, attributeFilter: ["data-dither-paused"] });

    const unsubscribeTab = subscribeTabVisibility((visible) => {
      isTabVisible = visible;
      if (!visible || isPaused) {
        stopLoop();
        return;
      }
      forceDraw = true;
      scheduleDraw();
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
        scheduleDraw();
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
