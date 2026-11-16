"use client";

import { useEffect, useRef, useState } from "react";
import { loadSplitText } from "../motion/load-gsap";
import { setScrollLocked } from "../motion/scroll-control";
import { MQ } from "../motion/tokens";
import { PreloaderBootChecklist } from "./intro/PreloaderBootChecklist";
import { PreloaderBottomBar, PreloaderTopBar } from "./intro/PreloaderChrome";
import { PreloaderTelemetryCard } from "./intro/PreloaderTelemetryCard";
import {
  buildHeroIntroTimeline,
  TOP_SCROLL_THRESHOLD_PX,
} from "./intro/heroIntroTimeline";

/** In-memory flag: skips preloader on client-side back-navigation, resets on full page reload. */
let hasPlayedIntroInPage = false;

/**
 * Full-screen preloader overlay + two-layer curtain wipe (`yeahright.co` style) that overlaps
 * seamlessly into the choreographed above-the-fold Hero reveal via GSAP.
 * Targets dedicated `[data-intro]` wrapper nodes so scroll-driven timelines in `HeroScrollAnimator`
 * and `LandingHeader` compose on separate DOM elements without overwriting transform/opacity.
 */
export function HeroIntroAnimator() {
  const [dismissed, setDismissed] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const trailCurtainRef = useRef<HTMLDivElement>(null);
  const mainCurtainRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const stageBadgeRef = useRef<HTMLSpanElement>(null);
  const step0Ref = useRef<HTMLLIElement>(null);
  const step1Ref = useRef<HTMLLIElement>(null);
  const step2Ref = useRef<HTMLLIElement>(null);
  const parityCardRef = useRef<HTMLDivElement>(null);
  const parityTextRef = useRef<HTMLSpanElement>(null);
  const drBarRef = useRef<HTMLSpanElement>(null);
  const crBarRef = useRef<HTMLSpanElement>(null);
  const drValRef = useRef<HTMLSpanElement>(null);
  const crValRef = useRef<HTMLSpanElement>(null);
  const latencyRef = useRef<HTMLParagraphElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const rootEl = document.documentElement;

    const hasTargetHash =
      Boolean(window.location.hash) && window.location.hash !== "#top";
    const hasTimedOut = rootEl.getAttribute("data-intro-timed-out") === "1";

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    if (
      window.matchMedia(MQ.reduce).matches ||
      window.scrollY >= TOP_SCROLL_THRESHOLD_PX ||
      hasTargetHash ||
      hasTimedOut ||
      hasPlayedIntroInPage
    ) {
      rootEl.setAttribute("data-intro-state", "done");
      setScrollLocked(false);
      queueMicrotask(() => {
        if (!cancelled) {
          setDismissed(true);
        }
      });
      return () => {
        cancelled = true;
        setScrollLocked(false);
        rootEl.setAttribute("data-intro-state", "done");
      };
    }

    rootEl.setAttribute("data-intro-state", "pending");
    setScrollLocked(true);

    const init = async () => {
      try {
        const { gsap, SplitText } = await loadSplitText();
        if (cancelled) return;

        cleanup = buildHeroIntroTimeline(
          gsap,
          SplitText,
          rootEl,
          {
            overlay: overlayRef.current,
            trailCurtain: trailCurtainRef.current,
            mainCurtain: mainCurtainRef.current,
            statusEl: statusRef.current,
            stageBadgeEl: stageBadgeRef.current,
            stepEls: [step0Ref.current, step1Ref.current, step2Ref.current],
            parityCardEl: parityCardRef.current,
            parityTextEl: parityTextRef.current,
            drBarEl: drBarRef.current,
            crBarEl: crBarRef.current,
            drValEl: drValRef.current,
            crValEl: crValRef.current,
            latencyEl: latencyRef.current,
            counterEl: counterRef.current,
            bar: barRef.current,
          },
          () => {
            hasPlayedIntroInPage = true;
            if (!cancelled) {
              setDismissed(true);
            }
          },
          () => {
            hasPlayedIntroInPage = true;
          },
        );
      } catch {
        setScrollLocked(false);
        rootEl.setAttribute("data-intro-state", "done");
        if (!cancelled) {
          setDismissed(true);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      if (cleanup) {
        cleanup();
      } else {
        setScrollLocked(false);
        rootEl.setAttribute("data-intro-state", "done");
      }
    };
  }, []);

  if (dismissed) {
    return null;
  }

  return (
    <div
      ref={overlayRef}
      data-intro-preloader
      aria-hidden="true"
      className="fixed inset-0 z-[90] pointer-events-auto select-none overflow-hidden"
    >
      {/* Trailing accent wipe curtain */}
      <div
        ref={trailCurtainRef}
        data-preloader-curtain="trail"
        className="absolute inset-0 bg-accent/90 dark:bg-accent/80 will-change-transform"
      />

      {/* Primary surface curtain */}
      <div
        ref={mainCurtainRef}
        data-preloader-curtain="main"
        data-scroll-theme="black"
        className="relative flex size-full flex-col justify-between border-b border-dotted border-[var(--nc-border)] bg-[#121314] px-[var(--gutter)] py-5 text-[#f8fcfd] will-change-transform sm:py-8"
      >
        <div
          aria-hidden
          className="preloader-grid pointer-events-none absolute inset-0 opacity-60"
        />

        <div className="bp-container relative z-10 flex size-full flex-col justify-between gap-4 border-x border-dotted border-[var(--nc-border)] py-2">
          <PreloaderTopBar />

          {/* Center split: Editorial boot checklist + Live Double-Entry Telemetry Card */}
          <div className="my-auto grid w-full items-center gap-6 py-2 lg:grid-cols-12 lg:gap-12">
            <PreloaderBootChecklist
              stageBadgeRef={stageBadgeRef}
              statusRef={statusRef}
              step0Ref={step0Ref}
              step1Ref={step1Ref}
              step2Ref={step2Ref}
            />

            <PreloaderTelemetryCard
              parityCardRef={parityCardRef}
              parityTextRef={parityTextRef}
              drValRef={drValRef}
              drBarRef={drBarRef}
              crValRef={crValRef}
              crBarRef={crBarRef}
              latencyRef={latencyRef}
            />
          </div>

          <PreloaderBottomBar counterRef={counterRef} />
        </div>

        {/* Bottom progress hairline */}
        <span
          ref={barRef}
          className="absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-[#d591fe]"
        />
      </div>
    </div>
  );
}
