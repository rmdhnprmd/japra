import {
  getNavClusters,
  type GsapInstance,
  type HeroIntroTargets,
  NAV_APERTURE_CLEAR_PROPS,
  NAV_CLUSTER_CLEAR_PROPS,
  NAV_CTA_ARROW_CLEAR_PROPS,
  NAV_LINK_CLEAR_PROPS,
  NAV_SEAM_CLEAR_PROPS,
} from "./heroIntroTypes";

/**
 * Schedules the GPU-composited Blueprint Seam Draw navbar reveal (`5.10s -> ~6.30s`):
 * center-out bottom seam scaleX draw, synchronized lavender specular glint sweep,
 * horizontal edge cluster glides, center-out nav link fade/lift, and Demo CTA arrow nudge.
 * Uses strictly `transform` and `opacity` (zero blur/layout/box-shadow animations).
 */
export function scheduleNavSeamDrawSequence(
  gsap: GsapInstance,
  tl: gsap.core.Timeline,
  targets: HeroIntroTargets,
): void {
  if (targets.navSeam) {
    tl.to(
      targets.navSeam,
      {
        scaleX: 1,
        opacity: 1,
        duration: 0.68,
        ease: "expo.out",
        onComplete: () => {
          if (targets.navSeam) {
            gsap.set(targets.navSeam, { clearProps: NAV_SEAM_CLEAR_PROPS });
          }
        },
      },
      5.1,
    );
  }

  if (targets.navApertureGlint) {
    tl.to(
      targets.navApertureGlint,
      {
        scaleX: 0.95,
        opacity: 0.92,
        duration: 0.48,
        ease: "expo.out",
      },
      5.18,
    ).to(
      targets.navApertureGlint,
      {
        scaleX: 1,
        opacity: 0,
        duration: 0.56,
        ease: "power2.inOut",
        onComplete: () => {
          if (targets.navApertureGlint) {
            gsap.set(targets.navApertureGlint, {
              clearProps: NAV_APERTURE_CLEAR_PROPS,
            });
          }
        },
      },
      5.66,
    );
  }

  const navClusters = getNavClusters(targets);
  if (navClusters.length > 0) {
    tl.to(
      navClusters,
      {
        opacity: 1,
        x: 0,
        duration: 0.64,
        ease: "expo.out",
        onComplete: () => {
          gsap.set(navClusters, { clearProps: NAV_CLUSTER_CLEAR_PROPS });
        },
      },
      5.3,
    );
  }

  if (targets.visibleNavLinks.length > 0) {
    tl.to(
      targets.visibleNavLinks,
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.56,
        stagger: { each: 0.09, from: "center" },
        ease: "expo.out",
        onComplete: () => {
          gsap.set(targets.navLinks, { clearProps: NAV_LINK_CLEAR_PROPS });
        },
      },
      5.38,
    );
  }

  if (targets.navCtaArrow) {
    tl.to(
      targets.navCtaArrow,
      {
        x: 0,
        opacity: 1,
        duration: 0.48,
        ease: "expo.out",
        onComplete: () => {
          if (targets.navCtaArrow) {
            gsap.set(targets.navCtaArrow, {
              clearProps: NAV_CTA_ARROW_CLEAR_PROPS,
            });
          }
        },
      },
      5.66,
    );
  }
}
