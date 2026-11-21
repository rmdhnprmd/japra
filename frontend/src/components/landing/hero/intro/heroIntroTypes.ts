import type { HeroIntroLineOverlayHandle } from "./HeroIntroLineOverlay";

export type GsapInstance = typeof import("gsap")["gsap"];
export type SplitTextClass = typeof import("gsap/SplitText")["SplitText"];

export const TOP_SCROLL_THRESHOLD_PX = 48;
export const NAV_PILL_CLEAR_PROPS =
  "transform,opacity,left,right,transformOrigin,willChange";
export const NAV_PILL_BG_CLEAR_PROPS = "borderColor,boxShadow";
export const NAV_APERTURE_CLEAR_PROPS =
  "transform,opacity,scale,xPercent,transformOrigin,willChange";
export const NAV_CLUSTER_CLEAR_PROPS = "transform,opacity,willChange";
export const NAV_LINK_CLEAR_PROPS = "transform,opacity,filter,willChange";
export const NAV_CTA_ARROW_CLEAR_PROPS = "transform,opacity,willChange";

export type HeroIntroOverlayRefs = {
  overlay: HTMLDivElement | null;
  lineOverlay: HeroIntroLineOverlayHandle | null;
  hudWrap: HTMLDivElement | null;
  counterWrap: HTMLDivElement | null;
  counterEl: HTMLSpanElement | null;
};

export type HeroIntroTargets = {
  heroSection: HTMLElement | null;
  backdropEl: HTMLElement | null;
  portalEl: HTMLElement | null;
  header: HTMLElement | null;
  grid: HTMLElement | null;
  coreBg: HTMLElement | null;
  ledgerGrid: HTMLElement | null;
  navCapsule: HTMLElement | null;
  navPill: HTMLElement | null;
  navPillBg: HTMLElement | null;
  navApertureGlint: HTMLElement | null;
  navLeft: HTMLElement | null;
  navRight: HTMLElement | null;
  navLinks: HTMLElement[];
  visibleNavLinks: HTMLElement[];
  navCtaArrow: SVGElement | null;
  rotatorWords: HTMLElement[];
  softWords: HTMLElement[];
  subhead: HTMLElement | null;
  ctaItems: HTMLElement[];
  stageWrap: HTMLElement | null;
  stageTopbar: HTMLElement | null;
  stageNodes: HTMLElement[];
  stageFooters: HTMLElement[];
  allTargets: HTMLElement[];
};

export function getNavClusters(targets: HeroIntroTargets): HTMLElement[] {
  return [targets.navLeft, targets.navRight].filter(
    (el): el is HTMLElement => el !== null,
  );
}

