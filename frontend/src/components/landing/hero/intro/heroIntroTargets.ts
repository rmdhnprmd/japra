import type { PreloaderRefs } from "./preloaderTelemetry";

export type GsapInstance = typeof import("gsap")["gsap"];

export const NAV_DROPLET_PX = 38;
export const NAV_PILL_CLEAR_PROPS =
  "transform,opacity,scale,width,height,left,top,right,bottom,xPercent,yPercent,borderRadius,transformOrigin,willChange";
export const NAV_ITEM_CLEAR_PROPS =
  "transform,opacity,scale,transformOrigin,willChange";

export type HeroIntroTargets = {
  grid: HTMLElement | null;
  coreBg: HTMLElement | null;
  navCapsule: HTMLElement | null;
  navPill: HTMLElement | null;
  navItems: HTMLElement[];
  visibleNavItems: HTMLElement[];
  eyebrows: HTMLElement[];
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

export function queryHeroIntroTargets(gsap: GsapInstance): HeroIntroTargets {
  const grid = document.querySelector<HTMLElement>("#main .ledger-grid");
  const coreBg = document.querySelector<HTMLElement>(
    '#hero-section [data-intro="hero-core-bg"]',
  );
  const header = document.querySelector<HTMLElement>('[data-intro="header"]');
  const navCapsule = header?.querySelector<HTMLElement>(".nav-capsule") ?? null;
  const navPill =
    header?.querySelector<HTMLElement>('[data-intro="nav-pill"]') ?? null;
  const navItems = header
    ? gsap.utils.toArray<HTMLElement>('[data-intro="nav-item"]', header)
    : [];
  const visibleNavItems = navItems.filter(
    (el) => el.getClientRects().length > 0,
  );
  const eyebrows = gsap.utils.toArray<HTMLElement>(
    '#hero-section [data-intro="eyebrow"]',
  );
  const rotatorWords = gsap.utils.toArray<HTMLElement>(
    '#hero-section [data-intro="rotator-word"]',
  );
  const softWords = gsap.utils.toArray<HTMLElement>(
    '#hero-section [data-intro="soft-word"]',
  );
  const subhead = document.querySelector<HTMLElement>(
    '#hero-section [data-intro="subhead"]',
  );
  const ctaItems = gsap.utils.toArray<HTMLElement>(
    '#hero-section [data-intro="cta-item"]',
  );
  const stageWrap = document.querySelector<HTMLElement>(
    '#hero-section [data-intro="stage-wrap"]',
  );
  const stageTopbar = document.querySelector<HTMLElement>(
    '#hero-section [data-intro="stage-topbar"]',
  );
  const stageNodes = gsap.utils.toArray<HTMLElement>(
    '#hero-section [data-intro="stage-node"]',
  );
  const stageFooters = gsap.utils.toArray<HTMLElement>(
    '#hero-section [data-intro="stage-footer"]',
  );

  const allTargets = [
    grid,
    coreBg,
    ...eyebrows,
    ...rotatorWords,
    ...softWords,
    subhead,
    ...ctaItems,
    stageWrap,
    stageTopbar,
    ...stageNodes,
    ...stageFooters,
  ].filter((el): el is HTMLElement => el !== null);

  return {
    grid,
    coreBg,
    navCapsule,
    navPill,
    navItems,
    visibleNavItems,
    eyebrows,
    rotatorWords,
    softWords,
    subhead,
    ctaItems,
    stageWrap,
    stageTopbar,
    stageNodes,
    stageFooters,
    allTargets,
  };
}

export function setInitialIntroStates(
  gsap: GsapInstance,
  refs: PreloaderRefs,
  preloaderItems: HTMLElement[],
  targets: HeroIntroTargets,
) {
  if (refs.bar) gsap.set(refs.bar, { scaleX: 0 });
  if (refs.mainCurtain) gsap.set(refs.mainCurtain, { yPercent: 0 });
  if (refs.trailCurtain) gsap.set(refs.trailCurtain, { yPercent: 0 });
  if (preloaderItems.length > 0) {
    gsap.set(preloaderItems, { y: 0, opacity: 1 });
  }

  if (targets.grid) {
    gsap.set(targets.grid, {
      opacity: 0,
      scale: 1.035,
      willChange: "transform, opacity",
    });
  }
  if (targets.coreBg) {
    gsap.set(targets.coreBg, {
      opacity: 0,
      scale: 1.04,
      willChange: "transform, opacity",
    });
  }
  if (targets.navPill) {
    gsap.set(targets.navPill, {
      left: "50%",
      top: "50%",
      right: "auto",
      bottom: "auto",
      xPercent: -50,
      yPercent: -50,
      width: NAV_DROPLET_PX,
      height: NAV_DROPLET_PX,
      borderRadius: 999,
      opacity: 0,
      scale: 0.2,
      y: -10,
      transformOrigin: "center center",
      willChange: "transform, width, height, border-radius, opacity",
    });
  }
  if (targets.navItems.length > 0) {
    gsap.set(targets.navItems, {
      opacity: 0,
      scaleX: 0.76,
      scaleY: 0.64,
      y: 2,
      transformOrigin: "center center",
    });
    if (targets.visibleNavItems.length > 0) {
      gsap.set(targets.visibleNavItems, { willChange: "transform, opacity" });
    }
  }
  if (targets.eyebrows.length > 0) {
    gsap.set(targets.eyebrows, {
      opacity: 1,
      yPercent: 135,
      willChange: "transform",
    });
  }
  if (targets.rotatorWords.length > 0) {
    gsap.set(targets.rotatorWords, {
      opacity: 1,
      yPercent: 125,
      willChange: "transform",
    });
  }
  if (targets.softWords.length > 0) {
    gsap.set(targets.softWords, {
      opacity: 1,
      yPercent: 125,
      willChange: "transform",
    });
  }
  if (targets.subhead) {
    gsap.set(targets.subhead, {
      opacity: 0,
    });
  }
  if (targets.ctaItems.length > 0) {
    gsap.set(targets.ctaItems, {
      opacity: 1,
      yPercent: 135,
      willChange: "transform",
    });
  }
  if (targets.stageWrap) {
    gsap.set(targets.stageWrap, {
      opacity: 0,
      y: 38,
      scale: 0.96,
      willChange: "transform, opacity",
    });
  }
  if (targets.stageTopbar) {
    gsap.set(targets.stageTopbar, {
      opacity: 0,
      y: 12,
      willChange: "transform, opacity",
    });
  }
  if (targets.stageNodes.length > 0) {
    gsap.set(targets.stageNodes, {
      opacity: 0,
      y: 22,
      scale: 0.96,
      willChange: "transform, opacity",
    });
  }
  if (targets.stageFooters.length > 0) {
    gsap.set(targets.stageFooters, {
      opacity: 0,
      y: 14,
      willChange: "transform, opacity",
    });
  }
}

export function clearHeroIntroTargetProps(
  gsap: GsapInstance,
  targets: HeroIntroTargets,
) {
  if (targets.allTargets.length > 0) {
    gsap.set(targets.allTargets, {
      clearProps: "transform,opacity,scale,rotation,yPercent,willChange",
    });
  }
  if (targets.navPill) {
    gsap.set(targets.navPill, { clearProps: NAV_PILL_CLEAR_PROPS });
  }
  if (targets.navItems.length > 0) {
    gsap.set(targets.navItems, { clearProps: NAV_ITEM_CLEAR_PROPS });
  }
}

