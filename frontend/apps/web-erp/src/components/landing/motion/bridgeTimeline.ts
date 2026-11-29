import { BRIDGE_TIMING } from "../content/bridgeContent";
import { updateHeroBridgeOverlay } from "../primitives/HeroBridgeLineOverlay";
import {
  createBridgeDomSync,
  LINE_MORPH_START,
} from "./bridge/bridgeDomSync";
import { measureFrameMetrics } from "./bridge/bridgeMetrics";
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
    // Defensive top-of-page guard: never allow stale Phase 4 curtain transforms to linger at rest.
    if (progress <= 0.002) {
      if (Number(gsap.getProperty(curtainEl, "yPercent")) !== 0) {
        gsap.set(curtainEl, { yPercent: 0 });
      }
      if (refs.curtainInnerEl && Number(gsap.getProperty(refs.curtainInnerEl, "yPercent")) !== 0) {
        gsap.set(refs.curtainInnerEl, { yPercent: 0 });
      }
    }
    syncDomAttributes(progress);
  };

  syncVisibilityState(0);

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
      // On touch devices native inertia already smooths scrolling; avoid premature fixed-pin
      // anticipation flips and async scrubTween lag during high-velocity upward flings.
      anticipatePin: isTouchDevice ? 0 : 1,
      scrub: true,
      invalidateOnRefresh: true,
      refreshPriority: BRIDGE_TIMING.refreshPriority,
      onUpdate: (self) => {
        syncVisibilityState(tl ? tl.progress() : self.progress);
      },
      onEnterBack: (self) => {
        syncVisibilityState(tl ? tl.progress() : self.progress);
      },
      onLeaveBack: () => {
        syncVisibilityState(0);
      },
      // Update metrics ONCE BEFORE ScrollTrigger's invalidateOnRefresh reverts & re-evaluates getters.
      onRefreshInit: () => {
        metrics = refreshMetrics();
      },
      onRefresh: (self) => {
        // ScrollTrigger's `invalidateOnRefresh: true` already reverted & re-evaluated tween getters.
        // Never call bare `tl.invalidate()` here without reverting first, or Phase 4 `yPercent: -100`
        // would stay frozen offscreen when returning to `progress = 0`.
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
