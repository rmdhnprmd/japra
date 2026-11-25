import type { GsapInstance, HeroIntroTargets } from "./heroIntroTypes";

export function queryHeroIntroTargets(gsap: GsapInstance): HeroIntroTargets {
  const heroSection = document.getElementById("hero-section");
  const backdropEl =
    heroSection?.querySelector<HTMLElement>("[data-intro-backdrop]") ?? null;
  const backdropDarkEl =
    backdropEl?.querySelector<HTMLElement>("[data-intro-backdrop-dark]") ?? null;
  const portalEl =
    heroSection?.querySelector<HTMLElement>("[data-intro-portal]") ?? null;
  const vignetteEl =
    heroSection?.querySelector<HTMLElement>("[data-hero-vignette]") ?? null;
  const ledgerGrid = document.querySelector<HTMLElement>("#main .ledger-grid");
  const grid = document.querySelector<HTMLElement>(
    "#hero-section [data-hero-grid]",
  );
  const coreBg = document.querySelector<HTMLElement>(
    '#hero-section [data-intro="hero-core-bg"]',
  );

  const header = document.querySelector<HTMLElement>('[data-intro="header"]');
  const navCapsule = header?.querySelector<HTMLElement>(".nav-capsule") ?? null;
  const navSeam =
    header?.querySelector<HTMLElement>('[data-intro="nav-seam"]') ?? null;
  const navApertureGlint =
    header?.querySelector<HTMLElement>('[data-intro="nav-aperture-glint"]') ??
    null;
  const navLeft =
    header?.querySelector<HTMLElement>('[data-intro="nav-left"]') ?? null;
  const navRight =
    header?.querySelector<HTMLElement>('[data-intro="nav-right"]') ?? null;
  const navLinks = header
    ? gsap.utils.toArray<HTMLElement>('[data-intro="nav-link"]', header)
    : [];
  const visibleNavLinks = navLinks.filter(
    (el) => el.getClientRects().length > 0,
  );
  const navCtaArrow = navRight?.querySelector<SVGElement>("a svg") ?? null;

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
    header,
    ledgerGrid,
    grid,
    coreBg,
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
    heroSection,
    backdropEl,
    backdropDarkEl,
    portalEl,
    vignetteEl,
    header,
    ledgerGrid,
    grid,
    coreBg,
    navCapsule,
    navSeam,
    navApertureGlint,
    navLeft,
    navRight,
    navLinks,
    visibleNavLinks,
    navCtaArrow,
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

