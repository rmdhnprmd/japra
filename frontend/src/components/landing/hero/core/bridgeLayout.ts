import { bridgeParams } from "../../content/bridgeContent";

export const TWO_PI = Math.PI * 2;
export const MOBILE_BREAKPOINT_PX = 768;
export const FOV_DEG = 48;
export const HALF_FOV_TAN = Math.tan((FOV_DEG * Math.PI) / 360);

/** Normalized Taubin heart geometry extents relative to centroid (maxY - minY = 1.0). */
export const HEART_TOP_EXTENT_RATIO = 0.505;
export const HEART_BOTTOM_EXTENT_RATIO = 0.505;
export const HEART_HALF_WIDTH_RATIO = 0.52;

/**
 * Settled t=0 ribbon knot bounding-box extents & center compensation after KNOT_BASE_EULER.
 * Offsets align the projected 2D silhouette midpoint to the shared viewport/frame center.
 */
export const KNOT_PROJ_WIDTH_UNITS = 5.64;
export const KNOT_PROJ_HEIGHT_UNITS = 5.4;
export const KNOT_CENTER_COMPENSATION_X = 0.285;
export const KNOT_CENTER_COMPENSATION_Y = -0.05;
/** Compensates slight upward lobe skew of the mean-centered Taubin heart so top/bottom frame gaps match. */
export const HEART_CENTER_COMPENSATION_Y = -0.02;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export type BridgeFrameLayout = {
  viewportWidth: number;
  viewportHeight: number;
  isMobile: boolean;
  centerXPx: number;
  centerYPx: number;
  centerXPercent: string;
  centerYPercent: string;
  compactW: number;
  compactH: number;
  expandedW: number;
  expandedH: number;
  frameLeftPx: number;
  frameRightPx: number;
  frameTopPx: number;
  frameBottomPx: number;
  navBottomPx: number;
  outerGapPx: number;
  dxLeft: number;
  dxRight: number;
  dxMid: number;
  dyTop: number;
  dyBottom: number;
  dyMid: number;
  sx: number;
  sy: number;
  originXPercent: string;
  originYPercent: string;
};

export type BridgeLayoutMetrics = {
  viewportWidth: number;
  viewportHeight: number;
  headlineHeightPx: number;
  frameLeftPx: number;
  frameRightPx: number;
  frameTopPx: number;
  frameBottomPx: number;
};

export type ComputedHeartLayout = {
  restHeightPx: number;
  maxBeatTopPx: number;
  maxBeatBottomPx: number;
  heartHeightFraction: number;
};

export type HeroBottomSplit =
  | { mode: "vertical"; splitX: number }
  | { mode: "horizontal"; splitY: number };

export type HeroGridMetrics = {
  svgWidth: number;
  svgHeight: number;
  heroLeft: number;
  heroTop: number;
  heroRight: number;
  heroBottom: number;
  yTopDiv: number;
  yBotDiv: number;
  bottomSplit: HeroBottomSplit;
  compactLeft: number;
  compactTop: number;
  compactRight: number;
  compactBottom: number;
  showCornerDots: boolean;
};

/**
 * Reads root rem scale once per layout pass. Call BEFORE any DOM writes to avoid layout thrashing.
 */
export function readRootRemScale(): number {
  if (typeof document === "undefined") return 1;
  return (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
}

/**
 * Computes the single-source-of-truth center anchor, compact Phase 2 dimensions (~4:3 around knot),
 * and full-width symmetric Phase 3 expanded dimensions inside safe viewport margins.
 */
export function computeBridgeFrameLayout(
  viewportWidth: number,
  viewportHeight: number,
  remScale = readRootRemScale(),
): BridgeFrameLayout {
  const safeW = Math.max(300, viewportWidth);
  const safeH = Math.max(300, viewportHeight);
  const isMobile = safeW < MOBILE_BREAKPOINT_PX;

  const normX = 0.5 + bridgeParams.HEART_OFFSET_X * 0.5;
  const normY = 0.5 - bridgeParams.HEART_OFFSET_Y * 0.5;
  const centerXPx = safeW * normX;
  const centerYPx = safeH * normY;
  const centerXPercent = `${(normX * 100).toFixed(4)}%`;
  const centerYPercent = `${(normY * 100).toFixed(4)}%`;

  const aspect = safeW / safeH;
  const camZ = aspect < 1 ? 6.2 + (1 - aspect) * 2.6 : 6.2;
  const compactScale = isMobile ? 0.17 : 0.25;
  const depthAtCompact = camZ - -0.65;
  const visibleHAtCompact = 2 * depthAtCompact * HALF_FOV_TAN;
  const pxPerUnitAtCompact = safeH / visibleHAtCompact;

  const knotW = KNOT_PROJ_WIDTH_UNITS * compactScale * pxPerUnitAtCompact;
  const knotH = KNOT_PROJ_HEIGHT_UNITS * compactScale * pxPerUnitAtCompact;

  const padRatio = Math.max(0.08, Math.min(0.24, bridgeParams.FRAME_PADDING_RATIO));
  const frameAspect = Math.max(1.05, bridgeParams.FRAME_COMPACT_ASPECT);

  const minCompactW = knotW * (1 + 2 * padRatio);
  const minCompactH = knotH * (1 + 2 * padRatio);
  const rawCompactH = Math.max(minCompactH, minCompactW / frameAspect);

  const isDesktopNav = safeW >= 1024;
  const navBottomPx = (isDesktopNav ? 58 : safeW >= 640 ? 78 : 76) * remScale;

  const minViewportDim = Math.min(safeW, safeH);
  const outerGapPx = Math.round(Math.min(48, Math.max(14, minViewportDim * 0.038)));
  const topGapBelowNav = isDesktopNav ? Math.round(outerGapPx * 0.9) : outerGapPx;

  const frameLeftPx = outerGapPx;
  const frameRightPx = safeW - outerGapPx;
  const expandedW = Math.max(240, frameRightPx - frameLeftPx);

  const frameTopPx = navBottomPx + topGapBelowNav;
  const frameBottomPx = Math.max(frameTopPx + 140, safeH - outerGapPx);
  const expandedH = Math.max(140, frameBottomPx - frameTopPx);

  const availHalfW = Math.max(60, Math.min(centerXPx - frameLeftPx, frameRightPx - centerXPx));
  const availHalfH = Math.max(50, Math.min(centerYPx - frameTopPx, frameBottomPx - centerYPx));
  const maxCompactH = Math.min(availHalfH * 2 * 0.88, (availHalfW * 2 * 0.88) / frameAspect);
  const compactH = Math.min(rawCompactH, maxCompactH);
  const compactW = compactH * frameAspect;

  const compactLeft = centerXPx - compactW * 0.5;
  const compactRight = centerXPx + compactW * 0.5;
  const compactTop = centerYPx - compactH * 0.5;
  const compactBottom = centerYPx + compactH * 0.5;

  const dxLeft = Math.max(0, compactLeft - frameLeftPx);
  const dxRight = Math.max(0, frameRightPx - compactRight);
  const dxMid = (dxLeft - dxRight) * 0.5;

  const dyTop = Math.max(0, compactTop - frameTopPx);
  const dyBottom = Math.max(0, frameBottomPx - compactBottom);
  const dyMid = (dyTop - dyBottom) * 0.5;

  const sx = expandedW > 0 ? Math.max(0.12, Math.min(1, compactW / expandedW)) : 0.35;
  const sy = expandedH > 0 ? Math.max(0.12, Math.min(1, compactH / expandedH)) : 0.35;

  const originXPercent = `${(((centerXPx - frameLeftPx) / expandedW) * 100).toFixed(4)}%`;
  const originYPercent = `${(((centerYPx - frameTopPx) / expandedH) * 100).toFixed(4)}%`;

  return {
    viewportWidth: safeW,
    viewportHeight: safeH,
    isMobile,
    centerXPx,
    centerYPx,
    centerXPercent,
    centerYPercent,
    compactW,
    compactH,
    expandedW,
    expandedH,
    frameLeftPx,
    frameRightPx,
    frameTopPx,
    frameBottomPx,
    navBottomPx,
    outerGapPx,
    dxLeft,
    dxRight,
    dxMid,
    dyTop,
    dyBottom,
    dyMid,
    sx,
    sy,
    originXPercent,
    originYPercent,
  };
}

const lastAppliedLayoutSig = new WeakMap<HTMLElement, string>();

/** Writes shared center & frame boundary CSS variables onto the Bridge DOM nodes (cached to skip unchanged writes). */
export function applyBridgeLayoutCssVars(
  bridgeSectionEl: HTMLElement | null,
  frameEl: HTMLElement | null,
  layout: BridgeFrameLayout,
): void {
  if (bridgeSectionEl) {
    const fLeft = `${layout.frameLeftPx.toFixed(2)}px`;
    const fTop = `${layout.frameTopPx.toFixed(2)}px`;
    const fW = `${layout.expandedW.toFixed(2)}px`;
    const fH = `${layout.expandedH.toFixed(2)}px`;
    const sig = `${layout.centerXPercent}|${layout.centerYPercent}|${fLeft}|${fTop}|${fW}|${fH}`;
    if (lastAppliedLayoutSig.get(bridgeSectionEl) !== sig) {
      lastAppliedLayoutSig.set(bridgeSectionEl, sig);
      bridgeSectionEl.style.setProperty("--bridge-center-x", layout.centerXPercent);
      bridgeSectionEl.style.setProperty("--bridge-center-y", layout.centerYPercent);
      bridgeSectionEl.style.setProperty("--frame-expanded-left", fLeft);
      bridgeSectionEl.style.setProperty("--frame-expanded-top", fTop);
      bridgeSectionEl.style.setProperty("--frame-expanded-w", fW);
      bridgeSectionEl.style.setProperty("--frame-expanded-h", fH);
    }
  }
  if (frameEl) {
    const dxL = `${layout.dxLeft.toFixed(2)}px`;
    const dxR = `${layout.dxRight.toFixed(2)}px`;
    const dxM = `${layout.dxMid.toFixed(2)}px`;
    const dyT = `${layout.dyTop.toFixed(2)}px`;
    const dyB = `${layout.dyBottom.toFixed(2)}px`;
    const dyM = `${layout.dyMid.toFixed(2)}px`;
    const sx = layout.sx.toFixed(4);
    const sy = layout.sy.toFixed(4);
    const sig = `${dxL}|${dxR}|${dxM}|${dyT}|${dyB}|${dyM}|${sx}|${sy}|${layout.originXPercent}|${layout.originYPercent}`;
    if (lastAppliedLayoutSig.get(frameEl) !== sig) {
      lastAppliedLayoutSig.set(frameEl, sig);
      frameEl.style.setProperty("--frame-dx-left", dxL);
      frameEl.style.setProperty("--frame-dx-right", dxR);
      frameEl.style.setProperty("--frame-dx-mid", dxM);
      frameEl.style.setProperty("--frame-dy-top", dyT);
      frameEl.style.setProperty("--frame-dy-bottom", dyB);
      frameEl.style.setProperty("--frame-dy-mid", dyM);
      frameEl.style.setProperty("--frame-sx", sx);
      frameEl.style.setProperty("--frame-sy", sy);
      frameEl.style.setProperty("--frame-origin-x", layout.originXPercent);
      frameEl.style.setProperty("--frame-origin-y", layout.originYPercent);
    }
  }
}

/**
 * Computes symmetric Phase 3 Bridge viewfinder frame bounds and headline height in viewport pixels.
 */
export function measureBridgeLayoutMetrics(
  viewportWidth: number,
  viewportHeight: number,
  headlineEl: HTMLElement | null,
  precomputedLayout?: BridgeFrameLayout,
): BridgeLayoutMetrics {
  const headlineHeightPx = headlineEl ? headlineEl.offsetHeight : 0;
  const frameLayout = precomputedLayout ?? computeBridgeFrameLayout(viewportWidth, viewportHeight);

  return {
    viewportWidth: frameLayout.viewportWidth,
    viewportHeight: frameLayout.viewportHeight,
    headlineHeightPx,
    frameLeftPx: frameLayout.frameLeftPx,
    frameRightPx: frameLayout.frameRightPx,
    frameTopPx: frameLayout.frameTopPx,
    frameBottomPx: frameLayout.frameBottomPx,
  };
}

/**
 * Computes the rest pixel height and peak-beat vertical bounds for the 3D heart so it wraps
 * ~1.3-1.6x around the centered headline while never clipping the viewfinder frame at peak beat.
 */
export function computeTargetHeartLayout(metrics: BridgeLayoutMetrics): ComputedHeartLayout {
  const safeW = Math.max(300, metrics.viewportWidth);
  const safeH = Math.max(300, metrics.viewportHeight);
  const isDesktop = safeW >= MOBILE_BREAKPOINT_PX;

  const fallbackHeightPx =
    safeH *
    (isDesktop
      ? bridgeParams.HEART_HEIGHT_FRACTION_DESKTOP
      : bridgeParams.HEART_HEIGHT_FRACTION_MOBILE);
  const textTargetPx =
    metrics.headlineHeightPx > 0
      ? metrics.headlineHeightPx * bridgeParams.HEART_TO_TEXT_HEIGHT_RATIO
      : fallbackHeightPx;

  const mobileWidthTargetPx = isDesktop ? 0 : safeW * bridgeParams.HEART_MOBILE_WIDTH_RATIO;
  const mobileTargetPx =
    metrics.headlineHeightPx > 0
      ? Math.max(textTargetPx, Math.min(mobileWidthTargetPx, metrics.headlineHeightPx * 1.6))
      : Math.max(textTargetPx, mobileWidthTargetPx);

  const desiredHeightPx = (isDesktop ? textTargetPx : mobileTargetPx) * bridgeParams.HEART_SCALE;

  const centerX = safeW * 0.5 + bridgeParams.HEART_OFFSET_X * (safeW * 0.5);
  const centerY = safeH * 0.5 - bridgeParams.HEART_OFFSET_Y * (safeH * 0.5);

  const availLeft = Math.max(24, centerX - metrics.frameLeftPx);
  const availRight = Math.max(24, metrics.frameRightPx - centerX);
  const availTop = Math.max(24, centerY - metrics.frameTopPx);
  const availBottom = Math.max(24, metrics.frameBottomPx - centerY);

  const beatMax = Math.max(1, bridgeParams.HEART_BEAT_MAX_SCALE);
  const fillRatio = Math.max(0.4, Math.min(1, bridgeParams.HEART_MAX_FRAME_FILL_RATIO));

  const maxFromTop = (availTop * fillRatio) / (HEART_TOP_EXTENT_RATIO * beatMax);
  const maxFromBottom = (availBottom * fillRatio) / (HEART_BOTTOM_EXTENT_RATIO * beatMax);
  const maxFromWidth =
    (Math.min(availLeft, availRight) * fillRatio) / (HEART_HALF_WIDTH_RATIO * beatMax);
  const maxSafeHeightPx = Math.max(40, Math.min(maxFromTop, maxFromBottom, maxFromWidth));

  const restHeightPx = Math.min(desiredHeightPx, maxSafeHeightPx);
  const maxBeatTopPx = centerY - restHeightPx * HEART_TOP_EXTENT_RATIO * beatMax;
  const maxBeatBottomPx = centerY + restHeightPx * HEART_BOTTOM_EXTENT_RATIO * beatMax;

  return {
    restHeightPx,
    maxBeatTopPx,
    maxBeatBottomPx,
    heartHeightFraction: restHeightPx / safeH,
  };
}

/**
 * Measures the live Hero blueprint cell seams in `.bridge-viewport` pixel space alongside
 * the compact Phase 2 `CornerFrame` bounds. Call BEFORE writing layout attributes or styles.
 */
export function measureHeroGridMetrics(
  heroSection: HTMLElement | null,
  viewportEl: HTMLElement | null,
  layout: BridgeFrameLayout,
): HeroGridMetrics {
  const viewportRect = viewportEl?.getBoundingClientRect() ?? null;
  const originX = viewportRect ? viewportRect.left : 0;
  const originY = viewportRect ? viewportRect.top : 0;
  const svgWidth = Math.max(300, Math.round(viewportRect?.width || layout.viewportWidth));
  const svgHeight = Math.max(300, Math.round(viewportRect?.height || layout.viewportHeight));

  const compactLeft = layout.centerXPx - layout.compactW * 0.5;
  const compactRight = layout.centerXPx + layout.compactW * 0.5;
  const compactTop = layout.centerYPx - layout.compactH * 0.5;
  const compactBottom = layout.centerYPx + layout.compactH * 0.5;
  const showCornerDots = layout.viewportWidth >= MOBILE_BREAKPOINT_PX;

  const eyebrowEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="eyebrow"]') ?? null;
  const headlineEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="headline"]') ?? null;
  const subheadEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="subhead"]') ?? null;
  const ctaEl = heroSection?.querySelector<HTMLElement>('[data-hero-cell="cta"]') ?? null;

  if (!eyebrowEl || !headlineEl || !subheadEl || !ctaEl) {
    const heroLeft = layout.outerGapPx + 0.5;
    const heroRight = svgWidth - layout.outerGapPx - 0.5;
    const heroTop = layout.navBottomPx + 0.5;
    const heroBottom = svgHeight - layout.outerGapPx - 0.5;
    return {
      svgWidth,
      svgHeight,
      heroLeft,
      heroTop,
      heroRight,
      heroBottom,
      yTopDiv: heroTop + 44,
      yBotDiv: heroBottom - 96,
      bottomSplit: { mode: "vertical", splitX: (heroLeft + heroRight) * 0.5 },
      compactLeft,
      compactTop,
      compactRight,
      compactBottom,
      showCornerDots,
    };
  }

  const eyebrowRect = eyebrowEl.getBoundingClientRect();
  const headlineRect = headlineEl.getBoundingClientRect();
  const subheadRect = subheadEl.getBoundingClientRect();
  const ctaRect = ctaEl.getBoundingClientRect();

  const heroLeft = headlineRect.left - originX + 0.5;
  const heroRight = headlineRect.right - originX - 0.5;
  const heroTop = eyebrowRect.top - originY + 0.5;
  const heroBottom = Math.max(subheadRect.bottom, ctaRect.bottom) - originY - 0.5;
  const yTopDiv = headlineRect.top - originY + 0.5;
  const yBotDiv = headlineRect.bottom - originY - 0.5;

  const isHorizontalColumns = ctaRect.left >= subheadRect.right - 2;
  const bottomSplit: HeroBottomSplit = isHorizontalColumns
    ? { mode: "vertical", splitX: subheadRect.right - originX - 0.5 }
    : { mode: "horizontal", splitY: subheadRect.bottom - originY - 0.5 };

  return {
    svgWidth,
    svgHeight,
    heroLeft,
    heroTop,
    heroRight,
    heroBottom,
    yTopDiv,
    yBotDiv,
    bottomSplit,
    compactLeft,
    compactTop,
    compactRight,
    compactBottom,
    showCornerDots,
  };
}

