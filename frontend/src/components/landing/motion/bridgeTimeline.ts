import {
  bridgeParams,
  BRIDGE_THEME_FALLBACK,
  BRIDGE_TIMING,
} from "../content/bridgeContent";
import {
  applyBridgeLayoutCssVars,
  computeBridgeFrameLayout,
  computeTargetHeartLayout,
} from "../hero/core/poseEvaluator";
import { setHeroBridgeProgress, setHeroMorphProgress } from "../hero/heroCoreScene";
import { queryHeroTextScrollTargets, scheduleHeroTextExit } from "./heroTextScroll";

type GsapInstance = typeof import("gsap")["gsap"];
type ScrollTriggerClass = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];

export type BridgeTimelineRefs = {
  pinEl: HTMLElement;
  curtainEl: HTMLElement;
  bridgeSectionEl: HTMLElement;
  frameEl: HTMLElement;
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
  leftLabelEl: HTMLElement | null,
  rightLabelEl: HTMLElement | null,
  headlineEl: HTMLElement | null,
  isMobile: boolean,
): FrameMetrics {
  const viewportW =
    document.documentElement.clientWidth || window.innerWidth || bridgeSectionEl.clientWidth;
  const viewportH = window.innerHeight || bridgeSectionEl.clientHeight;
  const layout = computeBridgeFrameLayout(viewportW, viewportH);
  applyBridgeLayoutCssVars(bridgeSectionEl, frameEl, layout);

  const bpContainer =
    headlineEl?.parentElement ??
    leftLabelEl?.parentElement ??
    rightLabelEl?.parentElement ??
    null;

  if (isMobile) {
    const bpRestTop = bpContainer
      ? layout.centerYPx - bpContainer.offsetHeight * 0.5
      : layout.centerYPx;
    const leftH = leftLabelEl ? leftLabelEl.offsetHeight : 14;
    const rightH = rightLabelEl ? rightLabelEl.offsetHeight : 14;
    const leftRestCenterY = leftLabelEl
      ? bpRestTop + leftLabelEl.offsetTop + leftH * 0.5
      : layout.centerYPx - 64;
    const rightRestCenterY = rightLabelEl
      ? bpRestTop + rightLabelEl.offsetTop + rightH * 0.5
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

    // Keep Phase 3 mobile labels hugging the heart (including pulse halo) & headline cleanly
    // instead of drifting to the far top/bottom frame edges, clamped safely inside expanded bounds.
    const headlineHeightPx = headlineEl ? headlineEl.offsetHeight : 0;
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
    };
  }

  const gapX = bridgeParams.FRAME_LABEL_GAP_DESKTOP;
  const compactLeft = layout.centerXPx - layout.compactW * 0.5;
  const compactRight = layout.centerXPx + layout.compactW * 0.5;
  const bpLeft = bpContainer ? layout.centerXPx - bpContainer.offsetWidth * 0.5 : 0;

  let phase2LeftX = 0;
  if (leftLabelEl) {
    const labelRightAtRest = bpLeft + leftLabelEl.offsetLeft + leftLabelEl.offsetWidth;
    phase2LeftX = compactLeft - gapX - labelRightAtRest;
  }

  let phase2RightX = 0;
  if (rightLabelEl) {
    const labelLeftAtRest = bpLeft + rightLabelEl.offsetLeft;
    phase2RightX = compactRight + gapX - labelLeftAtRest;
  }

  return {
    phase2LeftX,
    phase2RightX,
    mobileLeftPhase2Y: 0,
    mobileRightPhase2Y: 0,
    mobileLeftPhase3Y: 0,
    mobileRightPhase3Y: 0,
  };
}

/**
 * Builds the single scroll-scrubbed GSAP timeline governing all 4 phases of the
 * Hero -> Bridge -> Eight Guarantees transition.
 *
 * Phases (timeline progress 0 -> 1, ease: "none" at timeline level):
 * - Phase 1 (0.00 -> 0.25): Hero headline/subhead parallax exit + CTA drop/fade + 3D knot centers
 * - Phase 2 (0.25 -> 0.50): Viewfinder frame + mono labels fade in, backdrop morphs black -> lavender
 * - Phase 3 (0.50 -> 0.80): Frame expands to viewport, full purple duotone 3D, split-text char reveal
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
    leftLabelEl,
    rightLabelEl,
    headlineEl,
  } = refs;

  const heroSection = pinEl.querySelector<HTMLElement>("#hero-section");
  const heroContent = heroSection?.querySelector<HTMLElement>(".bp-container") ?? null;
  const heroTextTargets = queryHeroTextScrollTargets(gsap, heroSection);
  const ctas = heroSection?.querySelector<HTMLElement>('[data-hero-float="ctas"]') ?? null;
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
    leftLabelEl,
    rightLabelEl,
    headlineEl,
    isMobile,
  );

  const pinPercent = isMobile
    ? BRIDGE_TIMING.mobilePinPercent
    : BRIDGE_TIMING.desktopPinPercent;

  const syncVisibilityState = (progress: number) => {
    if (heroContent) {
      heroContent.style.pointerEvents = progress > 0.18 ? "none" : "";
      heroContent.style.visibility = progress > 0.24 ? "hidden" : "";
    }
    bridgeSectionEl.style.visibility = progress < 0.22 ? "hidden" : "";
    curtainEl.style.visibility = progress >= 0.998 ? "hidden" : "";
  };

  syncVisibilityState(0);

  const metricsDiffer = (a: FrameMetrics, b: FrameMetrics) =>
    a.phase2LeftX !== b.phase2LeftX ||
    a.phase2RightX !== b.phase2RightX ||
    a.mobileLeftPhase2Y !== b.mobileLeftPhase2Y ||
    a.mobileRightPhase2Y !== b.mobileRightPhase2Y ||
    a.mobileLeftPhase3Y !== b.mobileLeftPhase3Y ||
    a.mobileRightPhase3Y !== b.mobileRightPhase3Y;

  const refreshMetrics = () =>
    measureFrameMetrics(
      bridgeSectionEl,
      frameEl,
      leftLabelEl,
      rightLabelEl,
      headlineEl,
      isMobile,
    );

  let tl: gsap.core.Timeline | null = null;
  tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: pinEl,
      start: "top top",
      end: () => `+=${Math.round(window.innerHeight * (pinPercent / 100))}`,
      pin: true,
      pinSpacing: true,
      anticipatePin: 1,
      scrub: BRIDGE_TIMING.scrub,
      invalidateOnRefresh: true,
      refreshPriority: BRIDGE_TIMING.refreshPriority,
      // Update metrics BEFORE ScrollTrigger's invalidateOnRefresh re-evaluates tween getter functions.
      onRefreshInit: () => {
        metrics = refreshMetrics();
      },
      onRefresh: (self) => {
        const latest = refreshMetrics();
        if (metricsDiffer(latest, metrics)) {
          metrics = latest;
          if (tl) {
            tl.invalidate();
            tl.progress(self.progress);
          }
        } else {
          metrics = latest;
        }
        syncVisibilityState(self.progress);
      },
      onUpdate: (self) => {
        syncVisibilityState(self.progress);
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

  /* ---- Phase 1 (0.00 -> 0.25): Hero Exit ---- */
  scheduleHeroTextExit(tl, heroTextTargets, { exitDuration: 0.22 });
  if (ctas) {
    tl.fromTo(
      ctas,
      { yPercent: 0, opacity: 1 },
      { yPercent: 34, opacity: 0, duration: 0.21, ease: "power2.in" },
      0,
    );
  }
  if (vignette) {
    tl.fromTo(
      vignette,
      { opacity: 1 },
      { opacity: 0, duration: 0.24, ease: "sine.inOut" },
      0.22,
    );
  }

  /* ---- Phase 2 (0.25 -> 0.50): Viewfinder Appears + Color Morph Begins ---- */
  tl.fromTo(
    frameEl,
    { opacity: 0, scale: 0.92, "--bridge-expand": 0 },
    { opacity: 1, scale: 1, "--bridge-expand": 0, duration: 0.15, ease: "power2.out" },
    0.25,
  );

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
  tl.to(
    frameEl,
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
