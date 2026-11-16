"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import {
  advanceSpringState,
  applyHoloCssVars,
  createInitialSpringState,
  createInitialTargetState,
  type HoloSpringState,
  type HoloTargetState,
} from "@/lib/holo-spring";

/**
 * Manages spring-driven 3D pointer tilt state and CSS custom property updates
 * for a holographic card element, respecting `prefers-reduced-motion`.
 */
export function useHoloTilt(maxTilt: number) {
  const rootRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const reducedMotionRef = useRef<boolean>(false);

  const stateRef = useRef<HoloSpringState>(createInitialSpringState());
  const targetRef = useRef<HoloTargetState>(createInitialTargetState());

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => {
      reducedMotionRef.current = mq.matches;
    };
    syncPreference();
    mq.addEventListener("change", syncPreference);

    return () => {
      mq.removeEventListener("change", syncPreference);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const ensureAnimationRunning = () => {
    if (rafRef.current || reducedMotionRef.current) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.032) || 0.016;
      lastFrameRef.current = now;

      const settled = advanceSpringState(
        stateRef.current,
        targetRef.current,
        dt,
      );

      if (rootRef.current) {
        applyHoloCssVars(rootRef.current, stateRef.current);
      }

      if (settled) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const updateTargetFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" || reducedMotionRef.current) return;
    const el = rootRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const nx = (px - 0.5) * 2;
    const ny = (py - 0.5) * 2;

    targetRef.current.px = px;
    targetRef.current.py = py;
    targetRef.current.rx = -ny * maxTilt;
    targetRef.current.ry = nx * maxTilt;
    targetRef.current.active = 1;

    ensureAnimationRunning();
  };

  const resetTarget = () => {
    if (reducedMotionRef.current) return;
    Object.assign(targetRef.current, createInitialTargetState());
    ensureAnimationRunning();
  };

  return {
    rootRef,
    pointerHandlers: {
      onPointerEnter: updateTargetFromPointer,
      onPointerMove: updateTargetFromPointer,
      onPointerLeave: resetTarget,
      onPointerCancel: resetTarget,
    },
  };
}

