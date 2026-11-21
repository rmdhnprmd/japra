import { getStableViewportHeight } from "../../motion/viewport";
import { computeIntroSquareSizePx } from "../core/math/heroCoreMath";

export type HeroIntroMetrics = {
  vw: number;
  vh: number;
  sqLeft: number;
  sqRight: number;
  sqTop: number;
  sqBottom: number;
  heroLeft: number;
  heroRight: number;
  heroTop: number;
  heroBottom: number;
  yHeadlineBot: number;
  xSubheadCtaSplit: number | null;
  yMobileStackSplit: number | null;
};

/** Measures `#hero-section` live blueprint coordinates once (outside the GSAP animation tick). */
export function measureHeroIntroMetrics(): HeroIntroMetrics {
  const vw = document.documentElement.clientWidth || window.innerWidth || 1280;
  const vh = getStableViewportHeight(800);

  const sq = computeIntroSquareSizePx(vw, vh);
  const cx = vw * 0.5;
  const cy = vh * 0.48;
  const sqLeft = cx - sq * 0.5;
  const sqRight = cx + sq * 0.5;
  const sqTop = cy - sq * 0.5;
  const sqBottom = cy + sq * 0.5;

  const heroSection = document.getElementById("hero-section");
  const headlineEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="headline"]') ?? null;
  const subheadEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="subhead"]') ?? null;
  const ctaEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="cta"]') ?? null;

  if (headlineEl && subheadEl && ctaEl) {
    const hl = headlineEl.getBoundingClientRect();
    const sh = subheadEl.getBoundingClientRect();
    const ct = ctaEl.getBoundingClientRect();

    const heroLeft = Math.min(hl.left, sh.left);
    const heroRight = Math.max(hl.right, ct.right);
    const heroTop = hl.top;
    const heroBottom = Math.max(sh.bottom, ct.bottom);
    const isDesktopSideBySide = ct.left >= sh.right - 8;

    return {
      vw,
      vh,
      sqLeft,
      sqRight,
      sqTop,
      sqBottom,
      heroLeft,
      heroRight,
      heroTop,
      heroBottom,
      yHeadlineBot: hl.bottom,
      xSubheadCtaSplit: isDesktopSideBySide ? sh.right : null,
      yMobileStackSplit: isDesktopSideBySide ? null : sh.bottom,
    };
  }

  // Fallback geometry matching `.bp-container` if DOM cells aren't ready
  const padX = Math.max(12, Math.min(44, vw * 0.025));
  const maxW = 135 * 16;
  const containerW = Math.min(vw, maxW);
  const heroLeft = (vw - containerW) * 0.5 + padX;
  const heroRight = vw - heroLeft;
  const heroTop = vw >= 640 ? 96 : 80;
  const heroBottom = vh - (vw >= 640 ? 32 : 24);

  return {
    vw,
    vh,
    sqLeft,
    sqRight,
    sqTop,
    sqBottom,
    heroLeft,
    heroRight,
    heroTop,
    heroBottom,
    yHeadlineBot: heroBottom - 110,
    xSubheadCtaSplit: vw >= 1024 ? heroLeft + (heroRight - heroLeft) * 0.5 : null,
    yMobileStackSplit: vw >= 1024 ? null : heroBottom - 56,
  };
}

