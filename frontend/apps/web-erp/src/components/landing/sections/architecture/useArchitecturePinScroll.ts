"use client";

import { useCallback, useRef, useState } from "react";
import { ARCHITECTURE } from "../../content/architectureContent";
import { loadScrollTrigger, scheduleScrollTriggerRefresh } from "../../motion/load-gsap";
import { scrollToY } from "../../motion/scroll-control";
import { markPinStageReady } from "../../motion/scroll-restoration";
import { ARCH_PIN, MQ } from "../../motion/tokens";
import { useIdleEffect } from "../../motion/use-idle-effect";
import { getStableViewportHeight } from "../../motion/viewport";

// Fallback clearance below the scrolled compact pill navbar when the pinned seam stage is inactive.
const HEADER_CLEARANCE_PX = 72;
const TOTAL_ARCH_PIN_VH = ARCH_PIN.stepsVh + ARCH_PIN.exitRevealVh;
const ARCH_STEPS_FRACTION = ARCH_PIN.stepsVh / TOTAL_ARCH_PIN_VH;

type ScrollTriggerInstance = ReturnType<
  Awaited<ReturnType<typeof loadScrollTrigger>>["ScrollTrigger"]["create"]
>;

/** Coordinates the desktop GSAP pinned ScrollTrigger and step selection for the architecture stage. */
export function useArchitecturePinScroll() {
  const [activeStep, setActiveStep] = useState(0);
  const triggerRef = useRef<ScrollTriggerInstance | null>(null);

  const setupDesktopScroll = useCallback(async (isCancelled: () => boolean) => {
    const pinTarget =
      document.getElementById("architecture-pin") ??
      document.getElementById("architecture-stage");
    if (!pinTarget) {
      markPinStageReady("architecture");
      return;
    }

    const { gsap, ScrollTrigger } = await loadScrollTrigger();
    if (isCancelled()) return;

    const mm = gsap.matchMedia();

    mm.add(`${MQ.motion} and ${MQ.desktop}`, () => {
      const seamPinEl = document.querySelector<HTMLElement>("[data-seam-pin]") ?? undefined;
      const st = ScrollTrigger.create({
        trigger: pinTarget,
        pinnedContainer: seamPinEl,
        // Hand over directly at `[data-seam-pin]`'s unpin scroll coordinate so `#architecture-pin`
        // pins in place with 0px upward creep and zero `pinnedContainer` subpixel collision.
        start: () => {
          const seamTrigger = seamPinEl
            ? ScrollTrigger.getAll().find((t) => t.pin === seamPinEl && t.end > 0)
            : undefined;
          return seamTrigger && document.documentElement.hasAttribute("data-seam-ready")
            ? seamTrigger.end
            : `top top+=${HEADER_CLEARANCE_PX}`;
        },
        end: () => `+=${Math.round(getStableViewportHeight() * TOTAL_ARCH_PIN_VH)}`,
        pin: true,
        pinType: "transform",
        pinSpacing: true,
        // Step transitions are already smoothed inside the 3D scene; avoid trailing scrub ticks.
        scrub: true,
        invalidateOnRefresh: true,
        refreshPriority: 1,
        onUpdate: (self) => {
          const stepProgress = Math.min(1, self.progress / ARCH_STEPS_FRACTION);
          const next = Math.min(
            ARCHITECTURE.steps.length - 1,
            Math.floor(stepProgress * ARCHITECTURE.steps.length),
          );
          setActiveStep((prev) => (prev === next ? prev : next));
        },
      });
      triggerRef.current = st;

      return () => {
        st.kill();
        if (triggerRef.current === st) {
          triggerRef.current = null;
        }
      };
    });

    markPinStageReady("architecture");
    scheduleScrollTriggerRefresh(ScrollTrigger);

    return () => {
      mm.revert();
    };
  }, []);

  useIdleEffect(setupDesktopScroll, { fallbackMs: 140 });

  const handleSelectStep = useCallback((idx: number) => {
    setActiveStep(idx);
    const st = triggerRef.current;
    if (st && st.isActive) {
      const targetProgress =
        ((idx + 0.5) / ARCHITECTURE.steps.length) * ARCH_STEPS_FRACTION;
      const targetY = st.start + (st.end - st.start) * targetProgress;
      scrollToY(targetY, 0.55);
      return;
    }
    if (!st) {
      void loadScrollTrigger().then(({ ScrollTrigger }) => {
        scheduleScrollTriggerRefresh(ScrollTrigger, 20);
      });
    }
  }, []);

  return { activeStep, handleSelectStep };
}

