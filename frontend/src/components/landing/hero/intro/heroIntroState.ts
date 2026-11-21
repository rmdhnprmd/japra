import {
  getNavClusters,
  type GsapInstance,
  type HeroIntroTargets,
  NAV_APERTURE_CLEAR_PROPS,
  NAV_CLUSTER_CLEAR_PROPS,
  NAV_CTA_ARROW_CLEAR_PROPS,
  NAV_LINK_CLEAR_PROPS,
  NAV_PILL_BG_CLEAR_PROPS,
  NAV_PILL_CLEAR_PROPS,
} from "./heroIntroTypes";

const HERO_STAGE_CSS_VARS = [
  "--intro-bg",
  "--intro-portal-opacity",
  "--intro-portal-scale",
  "--intro-vignette-opacity",
] as const;

const MASKED_WORD_INITIAL_VARS: gsap.TweenVars = {
  opacity: 1,
  yPercent: 125,
  willChange: "transform",
};

function setIfPresent(
  gsap: GsapInstance,
  target: gsap.TweenTarget | null | undefined,
  vars: gsap.TweenVars,
) {
  if (!target) return;
  if (Array.isArray(target) && target.length === 0) return;
  gsap.set(target, vars);
}

function setBackdropInitialState(targets: HeroIntroTargets) {
  document.documentElement.style.setProperty("--intro-bg", "#eef0f4");
  if (targets.heroSection) {
    targets.heroSection.style.setProperty("--intro-bg", "#eef0f4");
    targets.heroSection.style.setProperty("--intro-portal-opacity", "0");
    targets.heroSection.style.setProperty("--intro-portal-scale", "1.55");
    targets.heroSection.style.setProperty("--intro-vignette-opacity", "0");
  }
  if (targets.backdropEl) {
    targets.backdropEl.style.backgroundColor = "#eef0f4";
  }
  if (targets.portalEl) {
    targets.portalEl.style.opacity = "0";
    targets.portalEl.style.transform = "scale(1.55)";
  }
}

function setNavInitialStates(gsap: GsapInstance, targets: HeroIntroTargets) {
  setIfPresent(gsap, targets.header, { opacity: 0, willChange: "opacity" });

  if (targets.navPill) {
    // Keep border-radius inherited from .nav-capsule (12px) while compact before unfurling
    gsap.set(targets.navPill, {
      left: "38%",
      right: "38%",
      y: -24,
      scale: 0.9,
      opacity: 0,
      transformOrigin: "center center",
      willChange: "transform, opacity, left, right",
    });
  }
  setIfPresent(gsap, targets.navPillBg, {
    borderColor: "rgba(213, 145, 254, 0.72)",
    boxShadow:
      "0 0 24px -2px rgba(213, 145, 254, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.22)",
  });
  setIfPresent(gsap, targets.navApertureGlint, {
    xPercent: -50,
    scaleX: 0.24,
    opacity: 0,
    transformOrigin: "center center",
    willChange: "transform, opacity",
  });
  setIfPresent(gsap, targets.navLeft, {
    opacity: 0,
    x: 36,
    willChange: "transform, opacity",
  });
  setIfPresent(gsap, targets.navRight, {
    opacity: 0,
    x: -36,
    willChange: "transform, opacity",
  });
  if (targets.navLinks.length > 0) {
    gsap.set(targets.navLinks, {
      opacity: 0,
      y: 7,
      scale: 0.95,
      filter: "blur(4px)",
    });
    setIfPresent(gsap, targets.visibleNavLinks, {
      willChange: "transform, opacity, filter",
    });
  }
  setIfPresent(gsap, targets.navCtaArrow, {
    x: -4,
    opacity: 0.4,
    willChange: "transform, opacity",
  });
}

function setHeroContentInitialStates(
  gsap: GsapInstance,
  targets: HeroIntroTargets,
) {
  // Keep `coreBg` visible from frame 1 so the shared WebGL busts render above `#eef0f4`
  setIfPresent(gsap, targets.coreBg, { opacity: 1, scale: 1 });
  setIfPresent(gsap, targets.ledgerGrid, { opacity: 0, willChange: "opacity" });
  // Keep `grid` at scale 1 so `[data-hero-cell]` rects measure pixel-exact resting bounds
  setIfPresent(gsap, targets.grid, {
    opacity: 0,
    scale: 1,
    willChange: "opacity",
  });

  setIfPresent(gsap, targets.rotatorWords, MASKED_WORD_INITIAL_VARS);
  setIfPresent(gsap, targets.softWords, MASKED_WORD_INITIAL_VARS);
  setIfPresent(gsap, targets.subhead, { opacity: 0 });
  setIfPresent(gsap, targets.ctaItems, {
    opacity: 1,
    yPercent: 135,
    willChange: "transform",
  });

  setIfPresent(gsap, targets.stageWrap, {
    opacity: 0,
    y: 38,
    scale: 0.96,
    willChange: "transform, opacity",
  });
  setIfPresent(gsap, targets.stageTopbar, {
    opacity: 0,
    y: 12,
    willChange: "transform, opacity",
  });
  setIfPresent(gsap, targets.stageNodes, {
    opacity: 0,
    y: 22,
    scale: 0.96,
    willChange: "transform, opacity",
  });
  setIfPresent(gsap, targets.stageFooters, {
    opacity: 0,
    y: 14,
    willChange: "transform, opacity",
  });
}

export function setInitialIntroStates(
  gsap: GsapInstance,
  targets: HeroIntroTargets,
): void {
  setBackdropInitialState(targets);
  setNavInitialStates(gsap, targets);
  setHeroContentInitialStates(gsap, targets);
}

export function clearHeroIntroTargetProps(
  gsap: GsapInstance,
  targets: HeroIntroTargets,
): void {
  document.documentElement.style.removeProperty("--intro-bg");
  if (targets.heroSection) {
    for (const cssVar of HERO_STAGE_CSS_VARS) {
      targets.heroSection.style.removeProperty(cssVar);
    }
  }
  if (targets.backdropEl) {
    targets.backdropEl.style.removeProperty("background-color");
  }
  if (targets.portalEl) {
    targets.portalEl.style.removeProperty("opacity");
    targets.portalEl.style.removeProperty("transform");
  }

  setIfPresent(gsap, targets.allTargets, {
    clearProps: "transform,opacity,scale,rotation,yPercent,willChange",
  });
  setIfPresent(gsap, targets.navPill, { clearProps: NAV_PILL_CLEAR_PROPS });
  setIfPresent(gsap, targets.navPillBg, { clearProps: NAV_PILL_BG_CLEAR_PROPS });
  setIfPresent(gsap, targets.navApertureGlint, {
    clearProps: NAV_APERTURE_CLEAR_PROPS,
  });
  setIfPresent(gsap, getNavClusters(targets), {
    clearProps: NAV_CLUSTER_CLEAR_PROPS,
  });
  setIfPresent(gsap, targets.navLinks, { clearProps: NAV_LINK_CLEAR_PROPS });
  setIfPresent(gsap, targets.navCtaArrow, {
    clearProps: NAV_CTA_ARROW_CLEAR_PROPS,
  });
}

