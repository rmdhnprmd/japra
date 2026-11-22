import { updateHeroBridgeOverlay } from "../../primitives/HeroBridgeLineOverlay";
import { setHeroBridgeProgress, setHeroMorphProgress } from "../../hero/core/state/bridgeProgressStore";
import { queryHeroTextScrollTargets, scheduleHeroTextExit } from "../heroTextScroll";
import {
  HERO_TEXT_EXIT_DURATION,
  LINE_MORPH_DURATION,
  LINE_MORPH_START,
} from "./bridgeDomSync";
import type { FrameMetrics } from "./bridgeMetrics";
import type { BridgeThemeTokens } from "./bridgeTheme";

type GsapInstance = typeof import("gsap")["gsap"];

export type BridgeTimelineRefs = {
  pinEl: HTMLElement;
  curtainEl: HTMLElement;
  curtainInnerEl: HTMLElement | null;
  bridgeSectionEl: HTMLElement;
  frameEl: HTMLElement;
  lineOverlayEl: SVGSVGElement | null;
  leftLabelEl: HTMLElement | null;
  rightLabelEl: HTMLElement | null;
  headlineEl: HTMLElement | null;
};

export type BridgePhaseContext = {
  gsap: GsapInstance;
  tl: gsap.core.Timeline;
  refs: BridgeTimelineRefs;
  heroSection: HTMLElement | null;
  vignette: HTMLElement | null;
  theme: BridgeThemeTokens;
  isMobile: boolean;
  lineMorphProxy: { value: number };
  getMetrics: () => FrameMetrics;
  onLineMorphUpdate: (value: number) => void;
};

const TIMINGS = {
  morphStart: 0.25,
  morphDuration: 0.39,
  vignetteStart: 0.22,
  vignetteDuration: 0.24,
  dockStart: 0.28,
  dockInDuration: 0.12,
  dockMoveStart: 0.4,
  dockMoveDuration: 0.15,
  themeStart: 0.25,
  themeDuration: 0.27,
  frameExpandStart: 0.4,
  frameExpandDuration: 0.15,
  headlineInStart: 0.51,
  headlineInDuration: 0.04,
  charsInStart: 0.52,
  charsInDuration: 0.1,
  charsStagger: 0.004,
  exitStart: 0.8,
  exitDuration: 0.2,
} as const;

function scheduleDockLabel(
  tl: gsap.core.Timeline,
  el: HTMLElement | null,
  isMobile: boolean,
  phase2Offset: number,
  getPhase2Pos: () => number,
  getPhase3MobileY: () => number,
): void {
  if (!el) return;
  const axis = isMobile ? "y" : "x";
  tl.fromTo(
    el,
    { opacity: 0, [axis]: () => getPhase2Pos() + phase2Offset },
    { opacity: 1, [axis]: getPhase2Pos, duration: TIMINGS.dockInDuration, ease: "power2.out" },
    TIMINGS.dockStart,
  );
  tl.to(
    el,
    isMobile
      ? { y: getPhase3MobileY, duration: TIMINGS.dockMoveDuration, ease: "power2.inOut" }
      : { x: 0, duration: TIMINGS.dockMoveDuration, ease: "power2.inOut" },
    TIMINGS.dockMoveStart,
  );
}

/** Schedules Three.js master progress & knot-to-heart morph proxies across the timeline. */
export function scheduleBridgeProgressProxies(tl: gsap.core.Timeline): void {
  const progressProxy = { value: 0 };
  tl.fromTo(
    progressProxy,
    { value: 0 },
    {
      value: 1,
      duration: 1,
      ease: "none",
      onUpdate: () => setHeroBridgeProgress(progressProxy.value),
    },
    0,
  );

  // Knot -> Heart particle morph scrubbed across Phase 2-3 (0.25 -> 0.64), reversible on scroll up
  const morphProxy = { value: 0 };
  tl.fromTo(
    morphProxy,
    { value: 0 },
    {
      value: 1,
      duration: TIMINGS.morphDuration,
      ease: "sine.inOut",
      onUpdate: () => setHeroMorphProgress(morphProxy.value),
    },
    TIMINGS.morphStart,
  );
}

/** Phase 1 (0.00 -> 0.40): Hero text masked exit, SVG line morph, and vignette fade-out. */
export function scheduleBridgePhase1HeroExit(ctx: BridgePhaseContext): void {
  const { gsap, tl, refs, heroSection, vignette, lineMorphProxy, getMetrics, onLineMorphUpdate } =
    ctx;
  const heroTextTargets = queryHeroTextScrollTargets(gsap, heroSection);
  scheduleHeroTextExit(tl, heroTextTargets, {
    exitDuration: HERO_TEXT_EXIT_DURATION,
    mode: "mask",
  });

  tl.fromTo(
    lineMorphProxy,
    { value: 0 },
    {
      value: 1,
      duration: LINE_MORPH_DURATION,
      ease: "none",
      onUpdate: () => {
        onLineMorphUpdate(lineMorphProxy.value);
        updateHeroBridgeOverlay(refs.lineOverlayEl, getMetrics().heroGrid, lineMorphProxy.value);
      },
    },
    LINE_MORPH_START,
  );

  if (vignette) {
    tl.fromTo(
      vignette,
      { opacity: 1 },
      { opacity: 0, duration: TIMINGS.vignetteDuration, ease: "sine.inOut" },
      TIMINGS.vignetteStart,
    );
  }
}

/** Phase 2 (0.25 -> 0.52): Viewfinder frame init, dock labels, and blueprint-to-purple theme morph. */
export function scheduleBridgePhase2DockAndTheme(ctx: BridgePhaseContext): void {
  const { gsap, tl, refs, heroSection, theme, isMobile, getMetrics } = ctx;
  gsap.set(refs.frameEl, { opacity: 1, scale: 1, "--bridge-expand": 0 });

  scheduleDockLabel(
    tl,
    refs.leftLabelEl,
    isMobile,
    isMobile ? -8 : 14,
    () => (isMobile ? getMetrics().mobileLeftPhase2Y : getMetrics().phase2LeftX),
    () => getMetrics().mobileLeftPhase3Y,
  );
  scheduleDockLabel(
    tl,
    refs.rightLabelEl,
    isMobile,
    isMobile ? 8 : -14,
    () => (isMobile ? getMetrics().mobileRightPhase2Y : getMetrics().phase2RightX),
    () => getMetrics().mobileRightPhase3Y,
  );

  tl.fromTo(
    heroSection ? [refs.curtainEl, heroSection] : refs.curtainEl,
    {
      backgroundColor: theme.bgStart,
      "--bridge-bg": theme.bgStart,
      "--bridge-ink": theme.inkStart,
      "--bridge-frame": theme.frameStart,
    },
    {
      backgroundColor: theme.bgEnd,
      "--bridge-bg": theme.bgEnd,
      "--bridge-ink": theme.inkEnd,
      "--bridge-frame": theme.frameEnd,
      duration: TIMINGS.themeDuration,
      ease: "sine.inOut",
    },
    TIMINGS.themeStart,
  );
}

/** Phase 3 (0.40 -> 0.80): CornerFrame expand and split-text character reveal. */
export function scheduleBridgePhase3FrameAndHeadline(ctx: BridgePhaseContext): void {
  const { gsap, tl, refs } = ctx;
  const chars = refs.headlineEl
    ? gsap.utils.toArray<HTMLElement>("[data-bridge-char]", refs.headlineEl)
    : [];

  tl.fromTo(
    refs.frameEl,
    { "--bridge-expand": 0 },
    { "--bridge-expand": 1, duration: TIMINGS.frameExpandDuration, ease: "power2.inOut" },
    TIMINGS.frameExpandStart,
  );

  if (refs.headlineEl) {
    tl.fromTo(
      refs.headlineEl,
      { opacity: 0, y: 0 },
      { opacity: 1, y: 0, duration: TIMINGS.headlineInDuration, ease: "none" },
      TIMINGS.headlineInStart,
    );
  }

  if (chars.length > 0) {
    tl.fromTo(
      chars,
      { opacity: 0, yPercent: 48 },
      {
        opacity: 1,
        yPercent: 0,
        duration: TIMINGS.charsInDuration,
        stagger: { each: TIMINGS.charsStagger, from: "start" },
        ease: "power3.out",
      },
      TIMINGS.charsInStart,
    );
  }
}

/** Phase 4 (0.80 -> 1.00): Exit text lift and upward purple curtain GPU transform wipe. */
export function scheduleBridgePhase4CurtainExit(ctx: BridgePhaseContext): void {
  const { tl, refs } = ctx;
  const exitTextTargets = [refs.headlineEl, refs.leftLabelEl, refs.rightLabelEl].filter(
    (el): el is HTMLElement => el !== null,
  );
  if (exitTextTargets.length > 0) {
    tl.to(
      exitTextTargets,
      { y: "-=32", duration: TIMINGS.exitDuration, ease: "power1.in" },
      TIMINGS.exitStart,
    );
  }

  // Slide `[data-bridge-curtain]` up while counter-translating its inner wrapper down so
  // `overflow: clip` crops the rising bottom edge via pure compositor transforms (zero clip-path).
  tl.fromTo(
    refs.curtainEl,
    { yPercent: 0 },
    {
      yPercent: -100,
      duration: TIMINGS.exitDuration,
      ease: "power2.inOut",
      immediateRender: false,
    },
    TIMINGS.exitStart,
  );

  if (refs.curtainInnerEl) {
    tl.fromTo(
      refs.curtainInnerEl,
      { yPercent: 0 },
      {
        yPercent: 100,
        duration: TIMINGS.exitDuration,
        ease: "power2.inOut",
        immediateRender: false,
      },
      TIMINGS.exitStart,
    );
  }
}
