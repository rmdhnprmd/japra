import { bridgeParams } from "../../content/bridgeContent";
import {
  computeTargetHeartLayout,
  type BridgeFrameLayout,
} from "../../hero/core/layout/bridgeFrameLayout";

const MOBILE_LABEL_FALLBACK_OFFSET_Y = 64;
const MOBILE_NAV_SAFE_PADDING_PX = 8;
const MOBILE_HEART_BEAT_CLEARANCE_PX = 8;
const MOBILE_HEADLINE_FALLBACK_HEIGHT_PX = 68;
const MOBILE_HEART_HALO_RATIO = 0.96;
const MOBILE_INSIDE_MIN_PAD_MIN_PX = 10;
const MOBILE_INSIDE_MIN_PAD_MAX_PX = 18;
const MOBILE_INSIDE_EXPANDED_PAD_RATIO = 0.03;

export type BridgeDomMeasurements = {
  viewportW: number;
  viewportH: number;
  remScale: number;
  hasContainer: boolean;
  hasLeftLabel: boolean;
  hasRightLabel: boolean;
  bpOffsetHeight: number;
  bpOffsetWidth: number;
  leftH: number;
  rightH: number;
  leftOffsetTop: number;
  rightOffsetTop: number;
  leftOffsetLeft: number;
  leftOffsetWidth: number;
  rightOffsetLeft: number;
  headlineHeightPx: number;
};

export type LabelOffsets = {
  phase2LeftX: number;
  phase2RightX: number;
  mobileLeftPhase2Y: number;
  mobileRightPhase2Y: number;
  mobileLeftPhase3Y: number;
  mobileRightPhase3Y: number;
};

const ZERO_LABEL_OFFSETS: LabelOffsets = {
  phase2LeftX: 0,
  phase2RightX: 0,
  mobileLeftPhase2Y: 0,
  mobileRightPhase2Y: 0,
  mobileLeftPhase3Y: 0,
  mobileRightPhase3Y: 0,
};

/** Computes Phase 2 & Phase 3 vertical label offsets for mobile viewports. */
export function computeMobileLabelOffsets(
  layout: BridgeFrameLayout,
  dom: BridgeDomMeasurements,
): LabelOffsets {
  const bpRestTop = dom.hasContainer
    ? layout.centerYPx - dom.bpOffsetHeight * 0.5
    : layout.centerYPx;
  const leftRestCenterY = dom.hasLeftLabel
    ? bpRestTop + dom.leftOffsetTop + dom.leftH * 0.5
    : layout.centerYPx - MOBILE_LABEL_FALLBACK_OFFSET_Y;
  const rightRestCenterY = dom.hasRightLabel
    ? bpRestTop + dom.rightOffsetTop + dom.rightH * 0.5
    : layout.centerYPx + MOBILE_LABEL_FALLBACK_OFFSET_Y;

  const gapY = bridgeParams.FRAME_LABEL_GAP_MOBILE;
  const navSafeTop = layout.navBottomPx + MOBILE_NAV_SAFE_PADDING_PX;
  const compactTop = layout.centerYPx - layout.compactH * 0.5;
  const compactBottom = layout.centerYPx + layout.compactH * 0.5;

  const phase2TopCenterY = Math.max(
    navSafeTop + dom.leftH * 0.5,
    compactTop - gapY - dom.leftH * 0.5,
  );
  const phase2BottomCenterY = Math.min(
    layout.viewportHeight - layout.outerGapPx - dom.rightH * 0.5,
    compactBottom + gapY + dom.rightH * 0.5,
  );

  const heartLayout = computeTargetHeartLayout({
    viewportWidth: layout.viewportWidth,
    viewportHeight: layout.viewportHeight,
    headlineHeightPx: dom.headlineHeightPx,
    frameLeftPx: layout.frameLeftPx,
    frameRightPx: layout.frameRightPx,
    frameTopPx: layout.frameTopPx,
    frameBottomPx: layout.frameBottomPx,
  });
  const headlineHalfH =
    (dom.headlineHeightPx || MOBILE_HEADLINE_FALLBACK_HEIGHT_PX) * 0.5;
  const heartHaloHalfH = heartLayout.restHeightPx * MOBILE_HEART_HALO_RATIO;
  const centerpieceTop = Math.min(
    heartLayout.maxBeatTopPx - MOBILE_HEART_BEAT_CLEARANCE_PX,
    layout.centerYPx - heartHaloHalfH,
    layout.centerYPx - headlineHalfH,
  );
  const centerpieceBottom = Math.max(
    heartLayout.maxBeatBottomPx + MOBILE_HEART_BEAT_CLEARANCE_PX,
    layout.centerYPx + heartHaloHalfH,
    layout.centerYPx + headlineHalfH,
  );

  const insideMinPadY = Math.round(
    Math.min(
      MOBILE_INSIDE_MIN_PAD_MAX_PX,
      Math.max(
        MOBILE_INSIDE_MIN_PAD_MIN_PX,
        layout.expandedH * MOBILE_INSIDE_EXPANDED_PAD_RATIO,
      ),
    ),
  );
  const phase3TopCenterY = Math.max(
    layout.frameTopPx + insideMinPadY + dom.leftH * 0.5,
    centerpieceTop - gapY - dom.leftH * 0.5,
  );
  const phase3BottomCenterY = Math.min(
    layout.frameBottomPx - insideMinPadY - dom.rightH * 0.5,
    centerpieceBottom + gapY + dom.rightH * 0.5,
  );

  return {
    ...ZERO_LABEL_OFFSETS,
    mobileLeftPhase2Y: phase2TopCenterY - leftRestCenterY,
    mobileRightPhase2Y: phase2BottomCenterY - rightRestCenterY,
    mobileLeftPhase3Y: phase3TopCenterY - leftRestCenterY,
    mobileRightPhase3Y: phase3BottomCenterY - rightRestCenterY,
  };
}

/** Computes Phase 2 horizontal label dock offsets for desktop viewports. */
export function computeDesktopLabelOffsets(
  layout: BridgeFrameLayout,
  dom: BridgeDomMeasurements,
): LabelOffsets {
  const gapX = bridgeParams.FRAME_LABEL_GAP_DESKTOP;
  const compactLeft = layout.centerXPx - layout.compactW * 0.5;
  const compactRight = layout.centerXPx + layout.compactW * 0.5;
  const bpLeft = dom.hasContainer ? layout.centerXPx - dom.bpOffsetWidth * 0.5 : 0;

  const phase2LeftX = dom.hasLeftLabel
    ? compactLeft - gapX - (bpLeft + dom.leftOffsetLeft + dom.leftOffsetWidth)
    : 0;
  const phase2RightX = dom.hasRightLabel
    ? compactRight + gapX - (bpLeft + dom.rightOffsetLeft)
    : 0;

  return {
    ...ZERO_LABEL_OFFSETS,
    phase2LeftX,
    phase2RightX,
  };
}

