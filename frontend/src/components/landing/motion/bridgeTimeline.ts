import { BRIDGE_TIMING } from "../content/bridgeContent";
import { updateHeroBridgeOverlay } from "../primitives/HeroBridgeLineOverlay";
import {
  createBridgeDomSync,
  LINE_MORPH_START,
} from "./bridge/bridgeDomSync";
import {
  measureFrameMetrics,
  metricsDiffer,
  type FrameMetrics,
} from "./bridge/bridgeMetrics";
import {
  scheduleBridgePhase1HeroExit,
  scheduleBridgePhase2DockAndTheme,
  scheduleBridgePhase3FrameAndHeadline,
  scheduleBridgePhase4CurtainExit,
  scheduleBridgeProgressProxies,
  type BridgePhaseContext,
  type BridgeTimelineRefs,
} from "./bridge/bridgePhases";
import { readBridgeThemeTokens } from "./bridge/bridgeTheme";
import { MQ } from "./tokens";
import { getStableViewportHeight } from "./viewport";

type GsapInstance = typeof import("gsap")["gsap"];
type ScrollTriggerClass = typeof import("gsap/ScrollTrigger")["ScrollTrigger"];

export type { BridgeTimelineRefs };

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
  const vignette = heroSection?.querySelector<HTMLElement>("[data-hero-vignette]") ?? null;
  const theme = readBridgeThemeTokens();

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

  let metrics = refreshMetrics();

  const lineMorphProxy = { value: 0 };
  let lastRenderedLineMorph = 0;
  updateHeroBridgeOverlay(lineOverlayEl, metrics.heroGrid, 0);

  const pinPercent = isMobile
    ? BRIDGE_TIMING.mobilePinPercent
    : BRIDGE_TIMING.desktopPinPercent;

  const syncDomAttributes = createBridgeDomSync({
    heroSection,
    heroContent,
    vignette,
    frameEl,
    lineOverlayEl,
    curtainEl,
    leftLabelEl,
    rightLabelEl,
    headlineEl,
  });

  const syncVisibilityState = (progress: number) => {
    if (progress <= LINE_MORPH_START && lastRenderedLineMorph !== 0) {
      lastRenderedLineMorph = 0;
      lineMorphProxy.value = 0;
      updateHeroBridgeOverlay(lineOverlayEl, metrics.heroGrid, 0);
    }
    syncDomAttributes(progress);
  };

  syncVisibilityState(0);

  let prevMetricsBeforeRefresh: FrameMetrics | null = null;
  let tl: gsap.core.Timeline | null = null;

  const isTouchDevice = window.matchMedia(MQ.touch).matches;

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
      end: () => `+=${Math.round(getStableViewportHeight() * (pinPercent / 100))}`,
      pin: true,
      pinSpacing: true,
      anticipatePin: 1,
      // Lenis already smooths pointer scrolling; use 1:1 scrub to avoid double-damping GPU tails.
      scrub: isTouchDevice ? BRIDGE_TIMING.mobileScrub : true,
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

  const phaseCtx: BridgePhaseContext = {
    gsap,
    tl,
    refs,
    heroSection,
    vignette,
    theme,
    isMobile,
    lineMorphProxy,
    getMetrics: () => metrics,
    onLineMorphUpdate: (value) => {
      lastRenderedLineMorph = value;
    },
  };

  scheduleBridgeProgressProxies(tl);
  scheduleBridgePhase1HeroExit(phaseCtx);
  scheduleBridgePhase2DockAndTheme(phaseCtx);
  scheduleBridgePhase3FrameAndHeadline(phaseCtx);
  scheduleBridgePhase4CurtainExit(phaseCtx);

  return tl;
}
