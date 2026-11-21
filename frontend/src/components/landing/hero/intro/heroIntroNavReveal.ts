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

/**
 * Schedules the 0.5x Magnetic Unfurl navbar reveal (`5.10s -> ~7.30s`):
 * compact capsule drop (keeping resting 12px border-radius), horizontal unfurl
 * with lavender rim settle, center-out top sheen, edge cluster glides,
 * center-out nav link focus, and Demo CTA arrow nudge.
 */
export function scheduleNavUnfurlSequence(
  gsap: GsapInstance,
  tl: gsap.core.Timeline,
  targets: HeroIntroTargets,
): void {
  // Phase A (5.10s -> 5.56s): Compact glass capsule drops into top dock (keeping 12px border-radius)
  // Phase B (5.56s -> 6.82s): Horizontal Magnetic Unfurl to full capsule width
  if (targets.navPill) {
    tl.to(
      targets.navPill,
      {
        opacity: 1,
        y: 0,
        scale: 1,
        left: "37%",
        right: "37%",
        duration: 0.46,
        ease: "expo.out",
      },
      5.1,
    ).to(
      targets.navPill,
      {
        left: "0%",
        right: "0%",
        duration: 1.26,
        ease: "expo.out",
        onComplete: () => {
          if (targets.navPill) {
            gsap.set(targets.navPill, { clearProps: NAV_PILL_CLEAR_PROPS });
          }
        },
      },
      5.56,
    );
  }

  // Synchronized Nebula Lavender rim glow -> resting obsidian glass dotted border
  if (targets.navPillBg) {
    tl.to(
      targets.navPillBg,
      {
        borderColor: "rgba(213, 145, 254, 0.65)",
        boxShadow:
          "0 0 26px -4px rgba(213, 145, 254, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
        duration: 0.46,
        ease: "expo.out",
      },
      5.1,
    ).to(
      targets.navPillBg,
      {
        borderColor: "rgba(175, 184, 194, 0.36)",
        boxShadow:
          "inset 0 1px 0 rgba(255, 255, 255, 0.04), 0 14px 36px -12px rgba(0, 0, 0, 0.72)",
        duration: 1.26,
        ease: "expo.out",
        onComplete: () => {
          if (targets.navPillBg) {
            gsap.set(targets.navPillBg, {
              clearProps: NAV_PILL_BG_CLEAR_PROPS,
            });
          }
        },
      },
      5.56,
    );
  }

  // Center-out top specular sheen sweeping across the unfurling rim
  if (targets.navApertureGlint) {
    tl.to(
      targets.navApertureGlint,
      {
        scaleX: 0.92,
        opacity: 0.9,
        duration: 0.76,
        ease: "expo.out",
      },
      5.58,
    ).to(
      targets.navApertureGlint,
      {
        scaleX: 1,
        opacity: 0,
        duration: 0.76,
        ease: "power2.inOut",
        onComplete: () => {
          if (targets.navApertureGlint) {
            gsap.set(targets.navApertureGlint, {
              clearProps: NAV_APERTURE_CLEAR_PROPS,
            });
          }
        },
      },
      6.34,
    );
  }

  // Left & Right header clusters glide outward to their anchored edges as the pill unfurls
  const navClusters = getNavClusters(targets);
  if (navClusters.length > 0) {
    tl.to(
      navClusters,
      {
        opacity: 1,
        x: 0,
        duration: 1.12,
        ease: "expo.out",
        onComplete: () => {
          gsap.set(navClusters, { clearProps: NAV_CLUSTER_CLEAR_PROPS });
        },
      },
      5.78,
    );
  }

  // Center desktop links resolve center-out with subtle focus sharpen
  if (targets.visibleNavLinks.length > 0) {
    tl.to(
      targets.visibleNavLinks,
      {
        opacity: 1,
        y: 0,
        scale: 1,
        filter: "blur(0px)",
        duration: 1.04,
        stagger: { each: 0.13, from: "center" },
        ease: "expo.out",
        onComplete: () => {
          gsap.set(targets.navLinks, { clearProps: NAV_LINK_CLEAR_PROPS });
        },
      },
      5.84,
    );
  }

  // Subtle welcome arrow nudge inside the Demo CTA badge
  if (targets.navCtaArrow) {
    tl.to(
      targets.navCtaArrow,
      {
        x: 0,
        opacity: 1,
        duration: 0.72,
        ease: "expo.out",
        onComplete: () => {
          if (targets.navCtaArrow) {
            gsap.set(targets.navCtaArrow, {
              clearProps: NAV_CTA_ARROW_CLEAR_PROPS,
            });
          }
        },
      },
      6.58,
    );
  }
}

