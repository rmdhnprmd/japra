"use client";

import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { HERO_VISUAL } from "../../content/heroVisualContent";
import type { HeroRoleId } from "../../content/types";
import { MQ } from "../../motion/tokens";
import { subscribeTabVisibility } from "../../motion/visibility";
import {
  CYCLE_INTERVAL_MS,
  DEFAULT_FLOW_INDEX_BY_ROLE,
  EMPTY_ROLE_SET,
  INTERACTION_HOLD_TICKS,
  WORKFLOWS_FOR_ROLE,
  WORKFLOW_ROLE_SETS,
} from "./orbitGeometry";

const { workflows } = HERO_VISUAL;

export type HeroViewport = "both" | "desktop" | "mobile";

export function useHeroWorkflowCycle(rootRef: RefObject<HTMLDivElement | null>) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewport, setViewport] = useState<HeroViewport>("both");
  const isHoveredRef = useRef(false);
  const holdTicksRef = useRef(0);

  const activeWorkflow = workflows[activeIndex] ?? workflows[0];
  const activeRoleSet =
    WORKFLOW_ROLE_SETS.get(activeWorkflow.id) ?? EMPTY_ROLE_SET;

  // Unmount the inactive responsive OrbitCanvas/FlowConnector on idle to halve DOM/SVG/animation nodes without adding hydration TBT.
  useEffect(() => {
    const mq = window.matchMedia(MQ.desktop);
    const sync = () =>
      startTransition(() => setViewport(mq.matches ? "desktop" : "mobile"));
    const scheduleIdle =
      window.requestIdleCallback ??
      ((cb: () => void) => window.setTimeout(cb, 120));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const idleId = scheduleIdle(sync);
    mq.addEventListener("change", sync);
    return () => {
      cancelIdle(idleId);
      mq.removeEventListener("change", sync);
    };
  }, []);

  // Auto-cycle across the 5 PRD workflows only while visible in viewport, tab active, and unhovered.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia(MQ.reduce).matches) return;

    let isVisible = true;
    let isTabVisible = !document.hidden;
    let timerId: number | undefined;

    const tick = () => {
      if (isHoveredRef.current) return;
      if (holdTicksRef.current > 0) {
        holdTicksRef.current -= 1;
        return;
      }
      setActiveIndex((prev) => (prev + 1) % workflows.length);
    };

    const syncTimer = () => {
      if (isVisible && isTabVisible) {
        if (timerId === undefined) {
          timerId = window.setInterval(tick, CYCLE_INTERVAL_MS);
        }
      } else if (timerId !== undefined) {
        window.clearInterval(timerId);
        timerId = undefined;
      }
    };

    const unsubscribeVisibility = subscribeTabVisibility((visible) => {
      isTabVisible = visible;
      syncTimer();
    });

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? false;
        syncTimer();
      },
      { threshold: 0.01 },
    );
    io.observe(root);

    return () => {
      unsubscribeVisibility();
      io.disconnect();
      if (timerId !== undefined) {
        window.clearInterval(timerId);
      }
    };
  }, [rootRef]);

  const handleSelectRole = useCallback((roleId: HeroRoleId) => {
    holdTicksRef.current = INTERACTION_HOLD_TICKS;
    const matchingFlows = WORKFLOWS_FOR_ROLE.get(roleId) ?? [];
    if (matchingFlows.length === 0) return;

    setActiveIndex((prev) => {
      if (matchingFlows.includes(prev) && matchingFlows.length > 1) {
        const pos = matchingFlows.indexOf(prev);
        return matchingFlows[(pos + 1) % matchingFlows.length];
      }
      return DEFAULT_FLOW_INDEX_BY_ROLE.get(roleId) ?? matchingFlows[0];
    });
  }, []);

  const handleSelectWorkflow = useCallback((idx: number) => {
    holdTicksRef.current = INTERACTION_HOLD_TICKS;
    setActiveIndex(idx);
  }, []);

  const handleMouseEnter = useCallback(() => {
    isHoveredRef.current = true;
  }, []);

  const handleMouseLeave = useCallback(() => {
    isHoveredRef.current = false;
  }, []);

  return {
    activeIndex,
    activeWorkflow,
    activeRoleSet,
    viewport,
    handleSelectRole,
    handleSelectWorkflow,
    handleMouseEnter,
    handleMouseLeave,
  };
}

