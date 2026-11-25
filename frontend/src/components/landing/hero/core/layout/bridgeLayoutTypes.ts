import { bridgeParams } from "../../../content/bridgeContent";

export const MIN_VIEWPORT_DIM_PX = 300;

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

export type BridgeViewportCenter = {
  centerXPx: number;
  centerYPx: number;
  centerXPercent: string;
  centerYPercent: string;
};

export function clampViewportDims(
  viewportWidth: number,
  viewportHeight: number,
): { safeW: number; safeH: number } {
  return {
    safeW: Math.max(MIN_VIEWPORT_DIM_PX, viewportWidth),
    safeH: Math.max(MIN_VIEWPORT_DIM_PX, viewportHeight),
  };
}

/** Computes the shared viewport anchor center used by the 3D object, viewfinder frame, and labels. */
export function computeBridgeCenter(safeW: number, safeH: number): BridgeViewportCenter {
  const normX = 0.5 + bridgeParams.HEART_OFFSET_X * 0.5;
  const normY = 0.5 - bridgeParams.HEART_OFFSET_Y * 0.5;
  return {
    centerXPx: safeW * normX,
    centerYPx: safeH * normY,
    centerXPercent: `${(normX * 100).toFixed(4)}%`,
    centerYPercent: `${(normY * 100).toFixed(4)}%`,
  };
}

