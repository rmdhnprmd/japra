import {
  bridgeParams,
  BRIDGE_THEME_FALLBACK,
  BRIDGE_TIMING,
} from "../content/bridgeContent";
import {
  applyBridgeLayoutCssVars,
  computeBridgeFrameLayout,
  computeTargetHeartLayout,
  measureHeroGridMetrics,
  readRootRemScale,
  type HeroGridMetrics,
} from "../hero/core/bridgeLayout";
import { setHeroBridgeProgress, setHeroMorphProgress } from "../hero/core/bridgeProgressStore";
import { updateHeroBridgeOverlay } from "../primitives/HeroBridgeLineOverlay";
import { queryHeroTextScrollTargets, scheduleHeroTextExit } from "./heroTextScroll";

type GsapInstance = typeof import("gsap")["gsap"];
type ScrollTriggerClass = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];

export type BridgeTimelineRefs = {
  pinEl: HTMLElement;
  curtainEl: HTMLElement;
  bridgeSectionEl: HTMLElement;
  frameEl: HTMLElement;
  lineOverlayEl: SVGSVGElement | null;
  leftLabelEl: HTMLElement | null;
  rightLabelEl: HTMLElement | null;
  headlineEl: HTMLElement | null;
};

type FrameMetrics = {
  phase2LeftX: number;
  phase2RightX: number;
  mobileLeftPhase2Y: number;
  mobileRightPhase2Y: number;
  mobileLeftPhase3Y: number;
  mobileRightPhase3Y: number;
  heroGrid: HeroGridMetrics;
};

function readCssToken(
  styles: CSSStyleDeclaration,
  token: string,
  fallback: string,
): string {
  const val = styles.getPropertyValue(token).trim();
  return val || fallback;
}

function measureFrameMetrics(
  bridgeSectionEl: HTMLElement,
  frameEl: HTMLElement,
  heroSection: HTMLElement | null,
  viewportEl: HTMLElement | null,
  leftLabelEl: HTMLElement | null,
  rightLabelEl: HTMLElement | null,
  headlineEl: HTMLElement | null,
  isMobile: boolean,
): FrameMetrics {
  const bpContainer =
    headlineEl?.parentElement ??
    leftLabelEl?.parentElement ??
    rightLabelEl?.parentElement ??
    null;

  // Batch ALL DOM layout reads BEFORE writing CSS variables to avoid read-after-write layout thrashing.
  const viewportW =
    document.documentElement.clientWidth || window.innerWidth || bridgeSectionEl.clientWidth;
  const viewportH = window.innerHeight || bridgeSectionEl.clientHeight;
  const remScale = readRootRemScale();

  const bpOffsetHeight = bpContainer ? bpContainer.offsetHeight : 0;
  const bpOffsetWidth = bpContainer ? bpContainer.offsetWidth : 0;
  const leftH = leftLabelEl ? leftLabelEl.offsetHeight : 14;
  const rightH = rightLabelEl ? rightLabelEl.offsetHeight : 14;
  const leftOffsetTop = leftLabelEl ? leftLabelEl.offsetTop : 0;
  const rightOffsetTop = rightLabelEl ? rightLabelEl.offsetTop : 0;
  const leftOffsetLeft = leftLabelEl ? leftLabelEl.offsetLeft : 0;
  const leftOffsetWidth = leftLabelEl ? leftLabelEl.offsetWidth : 0;
  const rightOffsetLeft = rightLabelEl ? rightLabelEl.offsetLeft : 0;
  const headlineHeightPx = headlineEl ? headlineEl.offsetHeight : 0;

  const layout = computeBridgeFrameLayout(viewportW, viewportH, remScale);
  const heroGrid = measureHeroGridMetrics(heroSection, viewportEl, layout);
  applyBridgeLayoutCssVars(bridgeSectionEl, frameEl, layout);

  if (isMobile) {
    const bpRestTop = bpContainer
      ? layout.centerYPx - bpOffsetHeight * 0.5
      : layout.centerYPx;
    const leftRestCenterY = leftLabelEl
      ? bpRestTop + leftOffsetTop + leftH * 0.5
      : layout.centerYPx - 64;
    const rightRestCenterY = rightLabelEl
      ? bpRestTop + rightOffsetTop + rightH * 0.5
      : layout.centerYPx + 64;

    const gapY = bridgeParams.FRAME_LABEL_GAP_MOBILE;
    const navSafeTop = layout.navBottomPx + 8;
    const compactTop = layout.centerYPx - layout.compactH * 0.5;
    const compactBottom = layout.centerYPx + layout.compactH * 0.5;

    const phase2TopCenterY = Math.max(navSafeTop + leftH * 0.5, compactTop - gapY - leftH * 0.5);
    const phase2BottomCenterY = Math.min(
      layout.viewportHeight - layout.outerGapPx - rightH * 0.5,
      compactBottom + gapY + rightH * 0.5,
    );

    const heartLayout = computeTargetHeartLayout({
      viewportWidth: layout.viewportWidth,
      viewportHeight: layout.viewportHeight,
      headlineHeightPx,
      frameLeftPx: layout.frameLeftPx,
      frameRightPx: layout.frameRightPx,
      frameTopPx: layout.frameTopPx,
      frameBottomPx: layout.frameBottomPx,
    });
    const headlineHalfH = (headlineHeightPx || 68) * 0.5;
    const heartHaloHalfH = heartLayout.restHeightPx * 0.96;
    const centerpieceTop = Math.min(
      heartLayout.maxBeatTopPx - 8,
      layout.centerYPx - heartHaloHalfH,
      layout.centerYPx - headlineHalfH,
    );
    const centerpieceBottom = Math.max(
      heartLayout.maxBeatBottomPx + 8,
      layout.centerYPx + heartHaloHalfH,
      layout.centerYPx + headlineHalfH,
    );

    const insideMinPadY = Math.round(Math.min(18, Math.max(10, layout.expandedH * 0.03)));
    const phase3TopCenterY = Math.max(
      layout.frameTopPx + insideMinPadY + leftH * 0.5,
      centerpieceTop - gapY - leftH * 0.5,
    );
    const phase3BottomCenterY = Math.min(
      layout.frameBottomPx - insideMinPadY - rightH * 0.5,
      centerpieceBottom + gapY + rightH * 0.5,
    );

    return {
      phase2LeftX: 0,
      phase2RightX: 0,
      mobileLeftPhase2Y: phase2TopCenterY - leftRestCenterY,
      mobileRightPhase2Y: phase2BottomCenterY - rightRestCenterY,
      mobileLeftPhase3Y: phase3TopCenterY - leftRestCenterY,
      mobileRightPhase3Y: phase3BottomCenterY - rightRestCenterY,
      heroGrid,
    };
  }

  const gapX = bridgeParams.FRAME_LABEL_GAP_DESKTOP;
  const compactLeft = layout.centerXPx - layout.compactW * 0.5;
  const compactRight = layout.centerXPx + layout.compactW * 0.5;
  const bpLeft = bpContainer ? layout.centerXPx - bpOffsetWidth * 0.5 : 0;

  let phase2LeftX = 0;
  if (leftLabelEl) {
    const labelRightAtRest = bpLeft + leftOffsetLeft + leftOffsetWidth;
    phase2LeftX = compactLeft - gapX - labelRightAtRest;
  }

  let phase2RightX = 0;
  if (rightLabelEl) {
    const labelLeftAtRest = bpLeft + rightOffsetLeft;
    phase2RightX = compactRight + gapX - labelLeftAtRest;
  }

  return {
    phase2LeftX,
    phase2RightX,
    mobileLeftPhase2Y: 0,
    mobileRightPhase2Y: 0,
    mobileLeftPhase3Y: 0,
    mobileRightPhase3Y: 0,
    heroGrid,
  };
}

const HERO_TEXT_EXIT_DURATION = 0.17;
const HERO_TEXT_HIDDEN_AT = 0.175;
const LINE_MORPH_START = 0.18;
const FRAME_HANDOFF_AT = 0.4;
const LINE_MORPH_DURATION = FRAME_HANDOFF_AT - LINE_MORPH_START;

function toggleBoolAttr(el: HTMLElement | null, attr: string, active: boolean) {
  if (!el) return;
  if (active) el.setAttribute(attr, "true");
  else el.removeAttribute(attr);
}

/**
 * Builds the single scroll-scrubbed GSAP timeline governing all 4 phases of the
 * Hero -> Bridge -> Eight Guarantees transition.
 *
 * Phases (timeline progress 0 -> 1, ease: "none" at timeline level):
 * - Phase 1 (0.00 -> 0.17): Hero text & CTA bottom-to-top masked exit while blueprint grid stays open
 * - Phase 2 (0.18 -> 0.40): Blueprint grid Dot-Fuse + Slide-Dock contraction into 4:3 Bridge viewfinder
 * - Phase 3 (0.40 -> 0.80): DOM CornerFrame expand to viewport, purple duotone 3D, split-text char reveal
 * - Phase 4 (0.80 -> 1.00): Purple curtain wipes upward via clip-path revealing Eight Guarantees
 */
export function buildBridgeTimeline(
  gsap: GsapInstance,
  _ScrollTrigger: ScrollTriggerClass,
  refs: BridgeTimelineRefs,
  isMobile: boolean,
): gsap.core.Timeline {
  const {
    pinEl,
    curtainEl,
    bridgeSectionEl,
    frameEl,
    lineOverlayEl,
    leftLabelEl,
    rightLabelEl,
    headlineEl,
  } = refs;

  const heroSection = pinEl.querySelector<HTMLElement>("#hero-section");
  const viewportEl = bridgeSectionEl.querySelector<HTMLElement>(".bridge-viewport");
  const heroContent = heroSection?.querySelector<HTMLElement>(".bp-container") ?? null;
  const heroTextTargets = queryHeroTextScrollTargets(gsap, heroSection);
  const vignette = heroSection?.querySelector<HTMLElement>("[data-hero-vignette]") ?? null;
  const chars = headlineEl
    ? gsap.utils.toArray<HTMLElement>("[data-bridge-char]", headlineEl)
    : [];

  const rootStyles = getComputedStyle(document.documentElement);
  const bgStart = readCssToken(rootStyles, "--bridge-bg-start", BRIDGE_THEME_FALLBACK.bgStart);
  const bgEnd = readCssToken(rootStyles, "--bridge-bg-end", BRIDGE_THEME_FALLBACK.bgEnd);
  const inkStart = readCssToken(rootStyles, "--bridge-ink-start", BRIDGE_THEME_FALLBACK.inkStart);
  const inkEnd = readCssToken(rootStyles, "--bridge-ink-end", BRIDGE_THEME_FALLBACK.inkEnd);
  const frameStart = readCssToken(
    rootStyles,
    "--bridge-frame-start",
    BRIDGE_THEME_FALLBACK.frameStart,
  );
  const frameEnd = readCssToken(rootStyles, "--bridge-frame-end", BRIDGE_THEME_FALLBACK.frameEnd);

  let metrics = measureFrameMetrics(
    bridgeSectionEl,
    frameEl,
    heroSection,
    viewportEl,
    leftLabelEl,
    rightLabelEl,
    headlineEl,
    isMobile,
  );

  heroSection?.setAttribute("data-hero-svg-lines", "true");
  const lineMorphProxy = { value: 0 };
  let lastRenderedLineMorph = 0;
  updateHeroBridgeOverlay(lineOverlayEl, metrics.heroGrid, 0);

  const pinPercent = isMobile
    ? BRIDGE_TIMING.mobilePinPercent
    : BRIDGE_TIMING.desktopPinPercent;

  // Cache boolean DOM states so scroll ticks only touch `.style`/attributes when transitioning.
  let lastHeroPointerNone: boolean | null = null;
  let lastHeroTextExiting: boolean | null = null;
  let lastHeroHidden: boolean | null = null;
  let lastFrameDomOwner: boolean | null = null;
  let lastCurtainHidden: boolean | null = null;

  let lastVignetteAnim: boolean | null = null;
  let lastFrameAnim: boolean | null = null;
  let lastLabelAnim: boolean | null = null;
  let lastCharsAnim: boolean | null = null;
  let lastHeadlineAnim: boolean | null = null;
  let lastCurtainMode: "none" | "bg" | "wipe" | null = null;

  const syncVisibilityState = (progress: number) => {
    const heroPointerNone = progress > 0.04;
    // Keep `.hero-exit-mask` clipping active slightly past `HERO_TEXT_HIDDEN_AT` so forward & reverse transitions overlap safely.
    const heroTextExiting = progress > 0.0005 && progress <= LINE_MORPH_START;
    const heroHidden = progress > HERO_TEXT_HIDDEN_AT;
    const frameDomOwner = progress >= FRAME_HANDOFF_AT;
    const curtainHidden = progress >= 0.998;

    if (progress <= LINE_MORPH_START && lastRenderedLineMorph !== 0) {
      lastRenderedLineMorph = 0;
      lineMorphProxy.value = 0;
      updateHeroBridgeOverlay(lineOverlayEl, metrics.heroGrid, 0);
    }

    if (heroSection && heroTextExiting !== lastHeroTextExiting) {
      lastHeroTextExiting = heroTextExiting;
      toggleBoolAttr(heroSection, "data-hero-text-exiting", heroTextExiting);
    }

    if (heroContent) {
      if (heroPointerNone !== lastHeroPointerNone) {
        lastHeroPointerNone = heroPointerNone;
        heroContent.style.pointerEvents = heroPointerNone ? "none" : "";
      }
      if (heroHidden !== lastHeroHidden) {
        lastHeroHidden = heroHidden;
        heroContent.style.visibility = heroHidden ? "hidden" : "";
      }
    }

    if (frameDomOwner !== lastFrameDomOwner) {
      lastFrameDomOwner = frameDomOwner;
      if (frameDomOwner) frameEl.setAttribute("data-frame-owner", "dom");
      else frameEl.removeAttribute("data-frame-owner");
      if (lineOverlayEl) {
        lineOverlayEl.style.visibility = frameDomOwner ? "hidden" : "";
      }
    }

    if (curtainHidden !== lastCurtainHidden) {
      lastCurtainHidden = curtainHidden;
      curtainEl.style.visibility = curtainHidden ? "hidden" : "";
    }

    // Apply `will-change` ONLY while each element is actively animating, releasing GPU layers immediately after.
    const vignetteAnim = progress >= 0.2 && progress <= 0.48;
    if (vignetteAnim !== lastVignetteAnim) {
      lastVignetteAnim = vignetteAnim;
      toggleBoolAttr(vignette, "data-vignette-anim", vignetteAnim);
    }

    const frameAnim = progress >= 0.39 && progress <= 0.58;
    if (frameAnim !== lastFrameAnim) {
      lastFrameAnim = frameAnim;
      toggleBoolAttr(frameEl, "data-frame-anim", frameAnim);
    }

    const labelAnim =
      (progress >= 0.26 && progress <= 0.58) || (progress >= 0.78 && progress < 0.998);
    if (labelAnim !== lastLabelAnim) {
      lastLabelAnim = labelAnim;
      toggleBoolAttr(leftLabelEl, "data-label-anim", labelAnim);
      toggleBoolAttr(rightLabelEl, "data-label-anim", labelAnim);
    }

    const charsAnim = progress >= 0.5 && progress <= 0.68;
    if (charsAnim !== lastCharsAnim) {
      lastCharsAnim = charsAnim;
      toggleBoolAttr(headlineEl, "data-chars-anim", charsAnim);
    }

    const headlineAnim =
      (progress >= 0.49 && progress <= 0.56) || (progress >= 0.78 && progress < 0.998);
    if (headlineAnim !== lastHeadlineAnim) {
      lastHeadlineAnim = headlineAnim;
      toggleBoolAttr(headlineEl, "data-headline-anim", headlineAnim);
    }

    const curtainMode: "none" | "bg" | "wipe" =
      progress >= 0.78 && progress < 0.998
        ? "wipe"
        : progress >= 0.24 && progress <= 0.54
          ? "bg"
          : "none";
    if (curtainMode !== lastCurtainMode) {
      lastCurtainMode = curtainMode;
      if (curtainMode === "none") curtainEl.removeAttribute("data-curtain-anim");
      else curtainEl.setAttribute("data-curtain-anim", curtainMode);
    }
  };

  syncVisibilityState(0);

  const metricsDiffer = (a: FrameMetrics, b: FrameMetrics) =>
    a.phase2LeftX !== b.phase2LeftX ||
    a.phase2RightX !== b.phase2RightX ||
    a.mobileLeftPhase2Y !== b.mobileLeftPhase2Y ||
    a.mobileRightPhase2Y !== b.mobileRightPhase2Y ||
    a.mobileLeftPhase3Y !== b.mobileLeftPhase3Y ||
    a.mobileRightPhase3Y !== b.mobileRightPhase3Y ||
    a.heroGrid.svgWidth !== b.heroGrid.svgWidth ||
    a.heroGrid.svgHeight !== b.heroGrid.svgHeight ||
    a.heroGrid.heroLeft !== b.heroGrid.heroLeft ||
    a.heroGrid.heroBottom !== b.heroGrid.heroBottom ||
    a.heroGrid.compactLeft !== b.heroGrid.compactLeft ||
    a.heroGrid.compactBottom !== b.heroGrid.compactBottom ||
    a.heroGrid.bottomSplit.mode !== b.heroGrid.bottomSplit.mode;

  const refreshMetrics = () =>
    measureFrameMetrics(
      bridgeSectionEl,
      frameEl,
      heroSection,
      viewportEl,
      leftLabelEl,
      rightLabelEl,
      headlineEl,
      isMobile,
    );

  let prevMetricsBeforeRefresh: FrameMetrics | null = null;
  let tl: gsap.core.Timeline | null = null;

  tl = gsap.timeline({
    defaults: { ease: "none" },
    onUpdate: () => {
      if (tl) {
        syncVisibilityState(tl.progress());
      }
    },
    scrollTrigger: {
      trigger: pinEl,
      start: "top top",
      end: () => `+=${Math.round(window.innerHeight * (pinPercent / 100))}`,
      pin: true,
      pinSpacing: true,
      anticipatePin: 1,
      scrub: isMobile ? BRIDGE_TIMING.mobileScrub : BRIDGE_TIMING.scrub,
      invalidateOnRefresh: true,
      refreshPriority: BRIDGE_TIMING.refreshPriority,
      // Update metrics ONCE BEFORE ScrollTrigger's invalidateOnRefresh re-evaluates tween getters.
      onRefreshInit: () => {
        prevMetricsBeforeRefresh = metrics;
        metrics = refreshMetrics();
      },
      onRefresh: (self) => {
        const baseline = prevMetricsBeforeRefresh ?? metrics;
        prevMetricsBeforeRefresh = null;
        if (metricsDiffer(metrics, baseline)) {
          if (tl) {
            tl.invalidate();
            tl.progress(self.progress);
          }
        }
        const activeProgress = tl ? tl.progress() : self.progress;
        syncVisibilityState(activeProgress);
        const clampedMorph = activeProgress <= LINE_MORPH_START ? 0 : lineMorphProxy.value;
        lastRenderedLineMorph = clampedMorph;
        updateHeroBridgeOverlay(lineOverlayEl, metrics.heroGrid, clampedMorph);
      },
    },
  });

  // Master 3D progress proxy (drives Three.js uProgress across all 4 phases)
  const progressProxy = { value: 0 };
  tl.fromTo(
    progressProxy,
    { value: 0 },
    {
      value: 1,
      duration: 1,
      ease: "none",
      onUpdate: () => {
        setHeroBridgeProgress(progressProxy.value);
      },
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
      duration: 0.39,
      ease: "sine.inOut",
      onUpdate: () => {
        setHeroMorphProgress(morphProxy.value);
      },
    },
    0.25,
  );

  /* ---- Phase 1 (0.00 -> 0.17): Hero Text & CTA Exit -> Line Morph (0.18 -> 0.40) ---- */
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
        lastRenderedLineMorph = lineMorphProxy.value;
        updateHeroBridgeOverlay(lineOverlayEl, metrics.heroGrid, lineMorphProxy.value);
      },
    },
    LINE_MORPH_START,
  );

  if (vignette) {
    tl.fromTo(
      vignette,
      { opacity: 1 },
      { opacity: 0, duration: 0.24, ease: "sine.inOut" },
      0.22,
    );
  }

  /* ---- Phase 2 (0.25 -> 0.50): Viewfinder Dock + Color Morph Begins ---- */
  gsap.set(frameEl, { opacity: 1, scale: 1, "--bridge-expand": 0 });

  if (leftLabelEl) {
    if (isMobile) {
      tl.fromTo(
        leftLabelEl,
        { opacity: 0, y: () => metrics.mobileLeftPhase2Y - 8 },
        { opacity: 1, y: () => metrics.mobileLeftPhase2Y, duration: 0.12, ease: "power2.out" },
        0.28,
      );
    } else {
      tl.fromTo(
        leftLabelEl,
        { opacity: 0, x: () => metrics.phase2LeftX + 14 },
        { opacity: 1, x: () => metrics.phase2LeftX, duration: 0.12, ease: "power2.out" },
        0.28,
      );
    }
  }

  if (rightLabelEl) {
    if (isMobile) {
      tl.fromTo(
        rightLabelEl,
        { opacity: 0, y: () => metrics.mobileRightPhase2Y + 8 },
        { opacity: 1, y: () => metrics.mobileRightPhase2Y, duration: 0.12, ease: "power2.out" },
        0.28,
      );
    } else {
      tl.fromTo(
        rightLabelEl,
        { opacity: 0, x: () => metrics.phase2RightX - 14 },
        { opacity: 1, x: () => metrics.phase2RightX, duration: 0.12, ease: "power2.out" },
        0.28,
      );
    }
  }

  tl.fromTo(
    heroSection ? [curtainEl, heroSection] : curtainEl,
    {
      backgroundColor: bgStart,
      "--bridge-bg": bgStart,
      "--bridge-ink": inkStart,
      "--bridge-frame": frameStart,
    },
    {
      backgroundColor: bgEnd,
      "--bridge-bg": bgEnd,
      "--bridge-ink": inkEnd,
      "--bridge-frame": frameEnd,
      duration: 0.27,
      ease: "sine.inOut",
    },
    0.25,
  );

  /* ---- Phase 3 (0.50 -> 0.80): Frame Expand + Full Purple + Split-Text Reveal ---- */
  tl.fromTo(
    frameEl,
    { "--bridge-expand": 0 },
    {
      "--bridge-expand": 1,
      duration: 0.15,
      ease: "power2.inOut",
    },
    0.4,
  );

  if (leftLabelEl) {
    tl.to(
      leftLabelEl,
      isMobile
        ? { y: () => metrics.mobileLeftPhase3Y, duration: 0.15, ease: "power2.inOut" }
        : { x: 0, duration: 0.15, ease: "power2.inOut" },
      0.4,
    );
  }
  if (rightLabelEl) {
    tl.to(
      rightLabelEl,
      isMobile
        ? { y: () => metrics.mobileRightPhase3Y, duration: 0.15, ease: "power2.inOut" }
        : { x: 0, duration: 0.15, ease: "power2.inOut" },
      0.4,
    );
  }

  if (headlineEl) {
    tl.fromTo(
      headlineEl,
      { opacity: 0, y: 0 },
      { opacity: 1, y: 0, duration: 0.04, ease: "none" },
      0.51,
    );
  }

  if (chars.length > 0) {
    tl.fromTo(
      chars,
      { opacity: 0, yPercent: 48 },
      {
        opacity: 1,
        yPercent: 0,
        duration: 0.1,
        stagger: { each: 0.004, from: "start" },
        ease: "power3.out",
      },
      0.52,
    );
  }

  /* ---- Phase 4 (0.80 -> 1.00): Exit Curtain Wipe -> Eight Guarantees ---- */
  const exitTextTargets = [headlineEl, leftLabelEl, rightLabelEl].filter(
    (el): el is HTMLElement => el !== null,
  );
  if (exitTextTargets.length > 0) {
    tl.to(
      exitTextTargets,
      { y: "-=32", duration: 0.2, ease: "power1.in" },
      0.8,
    );
  }

  tl.fromTo(
    curtainEl,
    { clipPath: "inset(0% 0% 0% 0%)" },
    {
      clipPath: "inset(0% 0% 100% 0%)",
      duration: 0.2,
      ease: "power2.inOut",
      immediateRender: false,
    },
    0.8,
  );

  return tl;
}
