import { bridgeParams } from "../../../content/bridgeContent";
import {
  HEART_BOTTOM_EXTENT_RATIO,
  HEART_HALF_WIDTH_RATIO,
  HEART_TOP_EXTENT_RATIO,
  MOBILE_BREAKPOINT_PX,
} from "../math/heroCoreMath";
import {
  clampViewportDims,
  computeBridgeCenter,
  type BridgeLayoutMetrics,
  type ComputedHeartLayout,
} from "./bridgeLayoutTypes";

const MIN_FRAME_CLEARANCE_PX = 24;
const MIN_SAFE_HEART_HEIGHT_PX = 40;
const MOBILE_HEADLINE_HEIGHT_CAP_RATIO = 1.6;
const MIN_FILL_RATIO = 0.4;

/**
 * Computes the rest pixel height and peak-beat vertical bounds for the 3D heart so it wraps
 * ~1.3-1.6x around the centered headline while never clipping the viewfinder frame at peak beat.
 */
export function computeTargetHeartLayout(metrics: BridgeLayoutMetrics): ComputedHeartLayout {
  const { safeW, safeH } = clampViewportDims(metrics.viewportWidth, metrics.viewportHeight);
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
      ? Math.max(
          textTargetPx,
          Math.min(mobileWidthTargetPx, metrics.headlineHeightPx * MOBILE_HEADLINE_HEIGHT_CAP_RATIO),
        )
      : Math.max(textTargetPx, mobileWidthTargetPx);

  const desiredHeightPx = (isDesktop ? textTargetPx : mobileTargetPx) * bridgeParams.HEART_SCALE;
  const { centerXPx: centerX, centerYPx: centerY } = computeBridgeCenter(safeW, safeH);

  const availLeft = Math.max(MIN_FRAME_CLEARANCE_PX, centerX - metrics.frameLeftPx);
  const availRight = Math.max(MIN_FRAME_CLEARANCE_PX, metrics.frameRightPx - centerX);
  const availTop = Math.max(MIN_FRAME_CLEARANCE_PX, centerY - metrics.frameTopPx);
  const availBottom = Math.max(MIN_FRAME_CLEARANCE_PX, metrics.frameBottomPx - centerY);

  const beatMax = Math.max(1, bridgeParams.HEART_BEAT_MAX_SCALE);
  const fillRatio = Math.max(MIN_FILL_RATIO, Math.min(1, bridgeParams.HEART_MAX_FRAME_FILL_RATIO));

  const maxFromTop = (availTop * fillRatio) / (HEART_TOP_EXTENT_RATIO * beatMax);
  const maxFromBottom = (availBottom * fillRatio) / (HEART_BOTTOM_EXTENT_RATIO * beatMax);
  const maxFromWidth =
    (Math.min(availLeft, availRight) * fillRatio) / (HEART_HALF_WIDTH_RATIO * beatMax);
  const maxSafeHeightPx = Math.max(
    MIN_SAFE_HEART_HEIGHT_PX,
    Math.min(maxFromTop, maxFromBottom, maxFromWidth),
  );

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

