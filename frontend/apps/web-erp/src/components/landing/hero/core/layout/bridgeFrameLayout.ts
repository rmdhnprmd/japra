import { bridgeParams } from "../../../content/bridgeContent";
import {
  HALF_FOV_TAN,
  KNOT_PROJ_HEIGHT_UNITS,
  KNOT_PROJ_WIDTH_UNITS,
  MOBILE_BREAKPOINT_PX,
} from "../math/heroCoreMath";
import { readRootRemScale } from "./bridgeLayoutDom";
import {
  clampViewportDims,
  computeBridgeCenter,
  type BridgeFrameLayout,
  type BridgeLayoutMetrics,
  type BridgeViewportCenter,
} from "./bridgeLayoutTypes";

export { computeTargetHeartLayout } from "./bridgeHeartLayout";
export { applyBridgeLayoutCssVars, readRootRemScale } from "./bridgeLayoutDom";
export type {
  BridgeFrameLayout,
  BridgeLayoutMetrics,
  ComputedHeartLayout,
} from "./bridgeLayoutTypes";

const DESKTOP_NAV_BREAKPOINT_PX = 1024;
const SM_NAV_BREAKPOINT_PX = 640;
const NAV_HEIGHT_DESKTOP_REM_PX = 58;
const NAV_HEIGHT_SM_REM_PX = 78;
const NAV_HEIGHT_XS_REM_PX = 76;

const BASE_CAMERA_Z = 6.2;
const PORTRAIT_CAMERA_Z_SLOPE = 2.6;
const COMPACT_KNOT_Z = -0.65;
const COMPACT_SCALE_MOBILE = 0.17;
const COMPACT_SCALE_DESKTOP = 0.25;
const COMPACT_MAX_FILL_RATIO = 0.88;

type ExpandedFrameBounds = Pick<
  BridgeFrameLayout,
  | "expandedW"
  | "expandedH"
  | "frameLeftPx"
  | "frameRightPx"
  | "frameTopPx"
  | "frameBottomPx"
  | "navBottomPx"
  | "outerGapPx"
>;

function computeExpandedBounds(
  safeW: number,
  safeH: number,
  remScale: number,
): ExpandedFrameBounds {
  const isDesktopNav = safeW >= DESKTOP_NAV_BREAKPOINT_PX;
  const navBasePx = isDesktopNav
    ? NAV_HEIGHT_DESKTOP_REM_PX
    : safeW >= SM_NAV_BREAKPOINT_PX
      ? NAV_HEIGHT_SM_REM_PX
      : NAV_HEIGHT_XS_REM_PX;
  const navBottomPx = navBasePx * remScale;

  const minViewportDim = Math.min(safeW, safeH);
  const outerGapPx = Math.round(Math.min(48, Math.max(14, minViewportDim * 0.038)));
  const topGapBelowNav = isDesktopNav ? Math.round(outerGapPx * 0.9) : outerGapPx;

  const frameLeftPx = outerGapPx;
  const frameRightPx = safeW - outerGapPx;
  const expandedW = Math.max(240, frameRightPx - frameLeftPx);

  const frameTopPx = navBottomPx + topGapBelowNav;
  const frameBottomPx = Math.max(frameTopPx + 140, safeH - outerGapPx);
  const expandedH = Math.max(140, frameBottomPx - frameTopPx);

  return {
    expandedW,
    expandedH,
    frameLeftPx,
    frameRightPx,
    frameTopPx,
    frameBottomPx,
    navBottomPx,
    outerGapPx,
  };
}

function computeCompactSize(
  safeW: number,
  safeH: number,
  isMobile: boolean,
  center: BridgeViewportCenter,
  expanded: ExpandedFrameBounds,
) {
  const aspect = safeW / safeH;
  const camZ = aspect < 1 ? BASE_CAMERA_Z + (1 - aspect) * PORTRAIT_CAMERA_Z_SLOPE : BASE_CAMERA_Z;
  const compactScale = isMobile ? COMPACT_SCALE_MOBILE : COMPACT_SCALE_DESKTOP;
  const depthAtCompact = camZ - COMPACT_KNOT_Z;
  const visibleHAtCompact = 2 * depthAtCompact * HALF_FOV_TAN;
  const pxPerUnitAtCompact = safeH / visibleHAtCompact;

  const knotW = KNOT_PROJ_WIDTH_UNITS * compactScale * pxPerUnitAtCompact;
  const knotH = KNOT_PROJ_HEIGHT_UNITS * compactScale * pxPerUnitAtCompact;

  const padRatio = Math.max(0.08, Math.min(0.24, bridgeParams.FRAME_PADDING_RATIO));
  const frameAspect = Math.max(1.05, bridgeParams.FRAME_COMPACT_ASPECT);

  const minCompactW = knotW * (1 + 2 * padRatio);
  const minCompactH = knotH * (1 + 2 * padRatio);
  const rawCompactH = Math.max(minCompactH, minCompactW / frameAspect);

  const availHalfW = Math.max(
    60,
    Math.min(center.centerXPx - expanded.frameLeftPx, expanded.frameRightPx - center.centerXPx),
  );
  const availHalfH = Math.max(
    50,
    Math.min(center.centerYPx - expanded.frameTopPx, expanded.frameBottomPx - center.centerYPx),
  );
  const maxCompactH = Math.min(
    availHalfH * 2 * COMPACT_MAX_FILL_RATIO,
    (availHalfW * 2 * COMPACT_MAX_FILL_RATIO) / frameAspect,
  );
  const compactH = Math.min(rawCompactH, maxCompactH);
  return { compactW: compactH * frameAspect, compactH };
}

function computeFrameDeltas(
  center: BridgeViewportCenter,
  compact: { compactW: number; compactH: number },
  expanded: ExpandedFrameBounds,
) {
  const compactLeft = center.centerXPx - compact.compactW * 0.5;
  const compactRight = center.centerXPx + compact.compactW * 0.5;
  const compactTop = center.centerYPx - compact.compactH * 0.5;
  const compactBottom = center.centerYPx + compact.compactH * 0.5;

  const dxLeft = Math.max(0, compactLeft - expanded.frameLeftPx);
  const dxRight = Math.max(0, expanded.frameRightPx - compactRight);
  const dxMid = (dxLeft - dxRight) * 0.5;

  const dyTop = Math.max(0, compactTop - expanded.frameTopPx);
  const dyBottom = Math.max(0, expanded.frameBottomPx - compactBottom);
  const dyMid = (dyTop - dyBottom) * 0.5;

  const sx =
    expanded.expandedW > 0 ? Math.max(0.12, Math.min(1, compact.compactW / expanded.expandedW)) : 0.35;
  const sy =
    expanded.expandedH > 0 ? Math.max(0.12, Math.min(1, compact.compactH / expanded.expandedH)) : 0.35;

  const originXPercent = `${(((center.centerXPx - expanded.frameLeftPx) / expanded.expandedW) * 100).toFixed(4)}%`;
  const originYPercent = `${(((center.centerYPx - expanded.frameTopPx) / expanded.expandedH) * 100).toFixed(4)}%`;

  return {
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

/**
 * Computes the single-source-of-truth center anchor, compact Phase 2 dimensions (~4:3 around knot),
 * and full-width symmetric Phase 3 expanded dimensions inside safe viewport margins.
 */
export function computeBridgeFrameLayout(
  viewportWidth: number,
  viewportHeight: number,
  remScale = readRootRemScale(),
): BridgeFrameLayout {
  const { safeW, safeH } = clampViewportDims(viewportWidth, viewportHeight);
  const isMobile = safeW < MOBILE_BREAKPOINT_PX;
  const center = computeBridgeCenter(safeW, safeH);
  const expanded = computeExpandedBounds(safeW, safeH, remScale);
  const compact = computeCompactSize(safeW, safeH, isMobile, center, expanded);
  const deltas = computeFrameDeltas(center, compact, expanded);

  return {
    viewportWidth: safeW,
    viewportHeight: safeH,
    isMobile,
    ...center,
    ...compact,
    ...expanded,
    ...deltas,
  };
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
