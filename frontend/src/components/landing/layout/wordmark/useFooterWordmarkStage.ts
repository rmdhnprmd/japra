"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { MQ } from "../../motion/tokens";
import { getFloorY } from "./catActions";
import { renderCatDOM, resolveCatDomElements } from "./catDomRenderer";
import { handleCatStageClick, triggerCatMouseReaction } from "./catInteractions";
import { updateCatPhysicsAndAI } from "./catPhysics";
import { measureWordmarkLayout, updateWordmarkRipple } from "./wordmarkRipple";
import {
  createInitialCatState,
  createInitialDomDirtyCache,
  createInitialGlyphOffsets,
  createInitialLayoutCache,
  createInitialRippleState,
  type CatDomElements,
} from "./wordmarkTypes";

/** Manages wordmark layout measurement, 60fps pointer ripple + cat NPC loop, and pointer interactions. */
export function useFooterWordmarkStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const hairlineRef = useRef<HTMLSpanElement>(null);
  const glyphRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const shadowRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const catRootRef = useRef<HTMLDivElement>(null);
  const catElsRef = useRef<CatDomElements | null>(null);

  const glyphOffsetsRef = useRef(createInitialGlyphOffsets());
  const layoutCacheRef = useRef(createInitialLayoutCache());
  const domDirtyCacheRef = useRef(createInitialDomDirtyCache());
  const stateRef = useRef(createInitialRippleState());
  const catRef = useRef(createInitialCatState());

  const syncLayout = () => {
    const measured = measureWordmarkLayout(
      stageRef.current,
      wordRef.current,
      glyphRefs.current,
      glyphOffsetsRef.current,
    );
    if (measured) {
      layoutCacheRef.current = measured;
    }
  };

  useEffect(() => {
    const mq = window.matchMedia(MQ.reduce);
    const state = stateRef.current;

    if (catRootRef.current) {
      catElsRef.current = resolveCatDomElements(catRootRef.current);
    }

    const tick = (now: number) => {
      const cat = catRef.current;
      if (!layoutCacheRef.current.valid) {
        syncLayout();
      }

      const layout = layoutCacheRef.current;
      const { stageWidth, stageHeight } = layout;

      if (stageWidth <= 0) {
        state.rafId = 0;
        return;
      }

      const dt =
        cat.lastTime > 0
          ? Math.min(0.05, Math.max(0.001, (now - cat.lastTime) / 1000))
          : 0.016;
      cat.lastTime = now;

      if (!cat.initialized) {
        cat.initialized = true;
        cat.perch = "floor";
        cat.x = Math.min(stageWidth * 0.24, stageWidth - 42);
        cat.y = getFloorY(stageHeight);
        cat.renderX = cat.x;
        cat.renderY = cat.y;
        cat.targetX = stageWidth * 0.52;
        cat.mode = "walk";
        cat.facing = 1;
      }

      updateWordmarkRipple(
        state,
        layout,
        hairlineRef.current,
        glyphRefs.current,
        shadowRefs.current,
        glyphOffsetsRef.current,
      );

      updateCatPhysicsAndAI(
        cat,
        layout,
        state.pointerPxX,
        state.pointerPxY,
        state.reducedMotion,
        dt,
      );

      renderCatDOM(
        cat,
        catElsRef.current,
        domDirtyCacheRef.current,
        glyphOffsetsRef.current,
      );

      if (state.inView && state.tabVisible) {
        state.rafId = window.requestAnimationFrame(tick);
      } else {
        state.rafId = 0;
      }
    };

    const ensureLoop = () => {
      if (!state.rafId && state.inView && state.tabVisible) {
        catRef.current.lastTime = 0;
        state.rafId = window.requestAnimationFrame(tick);
      }
    };

    const syncMotion = () => {
      state.reducedMotion = mq.matches;
    };
    syncMotion();
    mq.addEventListener("change", syncMotion);

    syncLayout();

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            syncLayout();
          })
        : null;
    if (ro && stageRef.current) {
      ro.observe(stageRef.current);
    }

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              state.inView = entry.isIntersecting;
              if (state.inView) {
                syncLayout();
                ensureLoop();
              }
            },
            { threshold: 0.01 },
          )
        : null;
    if (io && stageRef.current) {
      io.observe(stageRef.current);
    }

    const handleVisibilityChange = () => {
      state.tabVisible = !document.hidden;
      if (state.tabVisible) {
        ensureLoop();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    ensureLoop();

    return () => {
      mq.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      ro?.disconnect();
      io?.disconnect();
      if (state.rafId) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
    };
  }, []);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || stateRef.current.reducedMotion) return;
    if (!layoutCacheRef.current.valid) syncLayout();
    const layout = layoutCacheRef.current;
    if (layout.stageWidth <= 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const ratio = localX / rect.width;

    const state = stateRef.current;
    state.pointerVx = localX - state.pointerPxX;
    state.pointerVy = localY - state.pointerPxY;
    state.pointerPxX = localX;
    state.pointerPxY = localY;
    state.targetX = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;
    state.targetOpacity = 1;
    state.active = true;
    state.rippleSettled = false;

    if (Math.hypot(state.pointerVx, state.pointerVy) > 1.5) {
      triggerCatMouseReaction(
        catRef.current,
        state,
        localX,
        localY,
        rect.width,
        rect.height,
      );
    }
  };

  const handlePointerLeave = () => {
    stateRef.current.active = false;
    stateRef.current.targetOpacity = 0;
    stateRef.current.pointerPxX = -9999;
    stateRef.current.pointerPxY = -9999;
    stateRef.current.rippleSettled = false;
  };

  const handleStageClick = (e: PointerEvent<HTMLDivElement>) => {
    if (stateRef.current.reducedMotion) return;
    if (!layoutCacheRef.current.valid) syncLayout();
    const layout = layoutCacheRef.current;
    if (!layout.valid) return;

    const rect = e.currentTarget.getBoundingClientRect();
    handleCatStageClick(
      catRef.current,
      layout,
      e.clientX - rect.left,
      e.clientY - rect.top,
    );
  };

  return {
    stageRef,
    wordRef,
    hairlineRef,
    glyphRefs,
    shadowRefs,
    catRootRef,
    handlePointerMove,
    handlePointerLeave,
    handleStageClick,
  };
}
