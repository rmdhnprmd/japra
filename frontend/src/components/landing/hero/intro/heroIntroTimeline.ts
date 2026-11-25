import { setScrollLocked } from "../../motion/scroll-control";
import { createViewportResizeFilter } from "../../motion/viewport";
import { setHeroIntroActive, setHeroIntroProgress } from "../core/state/introProgressStore";
import { queryHeroIntroTargets } from "./heroIntroQuery";
import { scheduleHeroRevealSequence, scheduleIntroTypography } from "./heroIntroReveal";
import { clearHeroIntroTargetProps, setInitialIntroStates } from "./heroIntroState";
import {
  type GsapInstance,
  type HeroIntroOverlayRefs,
  type SplitTextClass,
  TOP_SCROLL_THRESHOLD_PX,
} from "./heroIntroTypes";
import { createIntroVisualSync, type IntroVisualState } from "./heroIntroVisualSync";

export { TOP_SCROLL_THRESHOLD_PX, type HeroIntroOverlayRefs };

const PHASE_1_LOAD_STEPS: ReadonlyArray<{
  load: number;
  duration: number;
  at: number;
  ease: string;
}> = [
  // 0.00s -> 0.70s (0% -> 18%): Outer corner markers + 2H/2V hairlines converge on Aphrodite
  { load: 0.18, duration: 0.7, at: 0, ease: "none" },
  // 0.70s -> 1.08s (18% -> 28%): Aphrodite settled dwell
  { load: 0.28, duration: 0.38, at: 0.7, ease: "none" },
  // 1.08s -> 1.88s (28% -> 52%): Morph Aphrodite -> Medusa
  { load: 0.52, duration: 0.8, at: 1.08, ease: "none" },
  // 1.88s -> 2.26s (52% -> 62%): Medusa settled dwell
  { load: 0.62, duration: 0.38, at: 1.88, ease: "none" },
  // 2.26s -> 3.06s (62% -> 88%): Morph Medusa -> Ascension
  { load: 0.88, duration: 0.8, at: 2.26, ease: "none" },
  // 3.06s -> 3.52s (88% -> 100%): Ascension dwell & counter finishes smoothly onto 100 % on Alabaster
  { load: 1.0, duration: 0.46, at: 3.06, ease: "power2.out" },
];

function attachIntroResizeSync(
  refs: HeroIntroOverlayRefs,
  introState: IntroVisualState,
): () => void {
  const shouldHandleResize = createViewportResizeFilter();
  let resizeTimerId: number | null = null;

  const onResize = () => {
    if (!shouldHandleResize()) return;
    if (resizeTimerId !== null) window.clearTimeout(resizeTimerId);
    resizeTimerId = window.setTimeout(() => {
      resizeTimerId = null;
      refs.lineOverlay?.measure();
      refs.lineOverlay?.update(introState.load, introState.reveal);
    }, 64);
  };

  window.addEventListener("resize", onResize, { passive: true });
  return () => {
    if (resizeTimerId !== null) {
      window.clearTimeout(resizeTimerId);
      resizeTimerId = null;
    }
    window.removeEventListener("resize", onResize);
  };
}

function scheduleTypographyAfterFonts(
  tl: gsap.core.Timeline,
  isInactive: () => boolean,
  onReady: () => void,
): () => void {
  let fontWaitTimerId: number | null = null;
  const clearFontTimer = () => {
    if (fontWaitTimerId !== null) {
      window.clearTimeout(fontWaitTimerId);
      fontWaitTimerId = null;
    }
  };

  // Brief non-blocking webfont warmup check; only wait on SplitText right before typography reveal if still loading
  if (typeof document !== "undefined" && "fonts" in document) {
    tl.call(
      () => {
        if (isInactive()) return;
        if (document.fonts.status !== "loading") {
          onReady();
          return;
        }
        let fired = false;
        const finishSplit = () => {
          if (fired || isInactive()) return;
          fired = true;
          clearFontTimer();
          onReady();
        };
        fontWaitTimerId = window.setTimeout(finishSplit, 350);
        void document.fonts.ready.then(finishSplit, finishSplit);
      },
      undefined,
      4.9,
    );
  } else {
    tl.call(onReady, undefined, 4.9);
  }

  return clearFontTimer;
}

export function buildHeroIntroTimeline(
  gsap: GsapInstance,
  SplitText: SplitTextClass,
  rootEl: HTMLElement,
  refs: HeroIntroOverlayRefs,
  onDone?: () => void,
  onSeen?: () => void,
): () => void {
  const targets = queryHeroIntroTargets(gsap);
  const introState: IntroVisualState = { load: 0, reveal: 0 };

  const detachResize = attachIntroResizeSync(refs, introState);

  setInitialIntroStates(gsap, targets);
  refs.lineOverlay?.measure();
  refs.lineOverlay?.update(0, 0);
  setHeroIntroActive(true);
  setHeroIntroProgress(0, 0);
  rootEl.setAttribute("data-intro-state", "running");
  rootEl.removeAttribute("data-intro-lines-docked");

  let subheadSplit: InstanceType<SplitTextClass> | null = null;
  let isCompleted = false;
  let isDisposed = false;
  let hasScheduledTypography = false;
  let cancelFontWait: () => void = () => {};

  const clearHeroTargets = () => {
    subheadSplit?.revert();
    subheadSplit = null;
    clearHeroIntroTargetProps(gsap, targets);
  };

  const syncVisuals = createIntroVisualSync(rootEl, refs, targets, introState);

  // Clamp frame hitches >= 50ms down to 16ms during Act 1 so shader/DOM stalls cannot jump 0% -> 18%.
  gsap.ticker.lagSmoothing(50, 16);

  const tl = gsap.timeline({
    paused: true,
    defaults: { ease: "power2.inOut" },
    onComplete: () => {
      isCompleted = true;
      cancelFontWait();
      detachResize();
      gsap.ticker.lagSmoothing(500, 33);
      onSeen?.();

      if (refs.overlay) {
        refs.overlay.style.pointerEvents = "none";
        refs.overlay.style.display = "none";
      }

      rootEl.setAttribute("data-intro-state", "done");
      rootEl.removeAttribute("data-intro-lines-docked");
      rootEl.removeAttribute("data-intro-dark");
      setHeroIntroProgress(1, 1);
      setHeroIntroActive(false);
      setScrollLocked(false);
      clearHeroTargets();
      window.dispatchEvent(new CustomEvent("japra:intro-complete"));
      onDone?.();
    },
  });

  /* ---- Phase 1 (0.00s -> 3.52s): Alabaster loader counter 000% -> 100% + sculpted bust morphs ---- */
  for (const step of PHASE_1_LOAD_STEPS) {
    tl.to(
      introState,
      { load: step.load, duration: step.duration, ease: step.ease, onUpdate: syncVisuals },
      step.at,
    );
  }
  /* ---- Phase 2 (3.72s -> 5.04s): Post-100% color inversion, portal flash, SVG dock & Hero Knot morph ---- */
  tl.to(introState, { reveal: 1.0, duration: 1.32, ease: "none", onUpdate: syncVisuals }, 3.72);

  cancelFontWait = scheduleTypographyAfterFonts(
    tl,
    () => isDisposed || isCompleted,
    () => {
      if (isDisposed || isCompleted || hasScheduledTypography) return;
      hasScheduledTypography = true;
      subheadSplit = scheduleIntroTypography(gsap, SplitText, tl, targets);
    },
  );

  // Hand off docked blueprint frame lines cleanly as SVG lines finish docking post-100%
  if (targets.grid) {
    tl.to(targets.grid, { opacity: 1, duration: 0.24, ease: "power2.out" }, 4.84);
  }

  // Hold 100 % clearly on Alabaster (3.52s -> 3.72s), then lift HUD cleanly as the dark portal enters
  if (refs.hudWrap) {
    tl.to(refs.hudWrap, { opacity: 0, y: -10, duration: 0.34, ease: "power2.inOut" }, 3.88);
  }

  scheduleHeroRevealSequence(gsap, tl, targets);

  // Start on the next clean rAF after initial DOM/SVG setup so frame 1 always begins at 000%.
  const startRafId = window.requestAnimationFrame(() => {
    if (!isDisposed && !isCompleted) {
      tl.play(0);
    }
  });

  return () => {
    isDisposed = true;
    window.cancelAnimationFrame(startRafId);
    cancelFontWait();
    detachResize();
    tl.kill();
    if (!isCompleted) {
      gsap.ticker.lagSmoothing(500, 33);
      clearHeroTargets();
      if (refs.hudWrap) {
        gsap.set(refs.hudWrap, { clearProps: "all" });
      }
      if (refs.overlay) {
        refs.overlay.style.pointerEvents = "";
        refs.overlay.style.display = "";
      }
      setHeroIntroProgress(0, 0);
      setHeroIntroActive(false);
      setScrollLocked(false);
      rootEl.setAttribute("data-intro-state", "done");
      rootEl.removeAttribute("data-intro-lines-docked");
      rootEl.removeAttribute("data-intro-dark");
    }
  };
}
