import type { Group, Mesh, PerspectiveCamera, ShaderMaterial, Vector3 } from "three";
import { bridgeParams } from "../../content/bridgeContent";
import {
  HALF_FOV_TAN,
  HEART_BOTTOM_EXTENT_RATIO,
  HEART_CENTER_COMPENSATION_Y,
  HEART_HALF_WIDTH_RATIO,
  HEART_TOP_EXTENT_RATIO,
  hexToSrgbVec3,
  KNOT_CENTER_COMPENSATION_X,
  KNOT_CENTER_COMPENSATION_Y,
  KNOT_PROJ_HEIGHT_UNITS,
  KNOT_PROJ_WIDTH_UNITS,
  MOBILE_BREAKPOINT_PX,
  smoothstep,
} from "./heroCoreMath";

export type KnotUniforms = {
  uTime: { value: number };
  uProgress: { value: number };
  uSettleT: { value: number };
  uMeshFade: { value: number };
  uScanFreq: { value: number };
  uCamDist: { value: number };
  uHeartShadow: { value: Vector3 };
  uHeartBase: { value: Vector3 };
  uHeartHighlight: { value: Vector3 };
};

export type PointsUniforms = {
  uMorph: { value: number };
  uTime: { value: number };
  uScanTime: { value: number };
  uBeatPeriod: { value: number };
  uBeatAmt: { value: number };
  uCamDist: { value: number };
  uPixelRatio: { value: number };
  uPointSizeKnot: { value: number };
  uPointSizeHeart: { value: number };
  uScanFreq: { value: number };
  uProgress: { value: number };
  uPointsFade: { value: number };
  uSoftenDesat: { value: number };
  uSoftenLift: { value: number };
  uHeartBase: { value: Vector3 };
  uHeartHighlight: { value: Vector3 };
  uHeartShadow: { value: Vector3 };
  uHeartGlow: { value: Vector3 };
};

export type PulseUniforms = {
  uTime: { value: number };
  uBeatPeriod: { value: number };
  uBeatAmt: { value: number };
  uRingColor: { value: Vector3 };
  uRingOpacity: { value: number };
};

export type HeartPaletteUniforms = {
  shadow: Vector3;
  base: Vector3;
  highlight: Vector3;
  glow: Vector3;
  ring: Vector3;
};

/** Allocates shared sRGB palette vectors initialized from `bridgeParams`. */
export function createHeartPaletteVectors(): HeartPaletteUniforms {
  return {
    shadow: hexToSrgbVec3(bridgeParams.heartColorShadow),
    base: hexToSrgbVec3(bridgeParams.heartColorBase),
    highlight: hexToSrgbVec3(bridgeParams.heartColorHighlight),
    glow: hexToSrgbVec3(bridgeParams.heartGlowColor),
    ring: hexToSrgbVec3(bridgeParams.ringColor),
  };
}

/** Syncs shared shader uniforms in-place whenever `bridgeParams` colors or opacity change. */
export function syncHeartPaletteUniforms(
  palette: HeartPaletteUniforms,
  pulseUniforms: PulseUniforms,
) {
  hexToSrgbVec3(bridgeParams.heartColorShadow, palette.shadow);
  hexToSrgbVec3(bridgeParams.heartColorBase, palette.base);
  hexToSrgbVec3(bridgeParams.heartColorHighlight, palette.highlight);
  hexToSrgbVec3(bridgeParams.heartGlowColor, palette.glow);
  hexToSrgbVec3(bridgeParams.ringColor, palette.ring);
  pulseUniforms.uRingOpacity.value = bridgeParams.ringOpacity;
}

export type HeroPoseState = {
  pointerX: number;
  pointerY: number;
  smoothPtrX: number;
  smoothPtrY: number;
  elapsed: number;
  scanElapsed: number;
  currentBeatAmt: number;
};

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

/**
 * Computes the single-source-of-truth center anchor, compact Phase 2 dimensions (~4:3 around knot),
 * and full-width symmetric Phase 3 expanded dimensions inside safe viewport margins.
 */
export function computeBridgeFrameLayout(
  viewportWidth: number,
  viewportHeight: number,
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

  // Expanded Phase 3 box uses proportional outer whitespace on all four visible sides
  // (left, right, bottom, and clearance below the floating navbar) across mobile, tablet, and desktop.
  const remScale =
    typeof document !== "undefined"
      ? (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16
      : 1;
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

/** Writes shared center & frame boundary CSS variables onto the Bridge DOM nodes. */
export function applyBridgeLayoutCssVars(
  bridgeSectionEl: HTMLElement | null,
  frameEl: HTMLElement | null,
  layout: BridgeFrameLayout,
): void {
  if (bridgeSectionEl) {
    bridgeSectionEl.style.setProperty("--bridge-center-x", layout.centerXPercent);
    bridgeSectionEl.style.setProperty("--bridge-center-y", layout.centerYPercent);
    bridgeSectionEl.style.setProperty("--frame-expanded-left", `${layout.frameLeftPx.toFixed(2)}px`);
    bridgeSectionEl.style.setProperty("--frame-expanded-top", `${layout.frameTopPx.toFixed(2)}px`);
    bridgeSectionEl.style.setProperty("--frame-expanded-w", `${layout.expandedW.toFixed(2)}px`);
    bridgeSectionEl.style.setProperty("--frame-expanded-h", `${layout.expandedH.toFixed(2)}px`);
  }
  if (frameEl) {
    frameEl.style.setProperty("--frame-dx-left", `${layout.dxLeft.toFixed(2)}px`);
    frameEl.style.setProperty("--frame-dx-right", `${layout.dxRight.toFixed(2)}px`);
    frameEl.style.setProperty("--frame-dx-mid", `${layout.dxMid.toFixed(2)}px`);
    frameEl.style.setProperty("--frame-dy-top", `${layout.dyTop.toFixed(2)}px`);
    frameEl.style.setProperty("--frame-dy-bottom", `${layout.dyBottom.toFixed(2)}px`);
    frameEl.style.setProperty("--frame-dy-mid", `${layout.dyMid.toFixed(2)}px`);
    frameEl.style.setProperty("--frame-sx", layout.sx.toFixed(4));
    frameEl.style.setProperty("--frame-sy", layout.sy.toFixed(4));
    frameEl.style.setProperty("--frame-origin-x", layout.originXPercent);
    frameEl.style.setProperty("--frame-origin-y", layout.originYPercent);
  }
}

/**
 * Reads symmetric Phase 3 Bridge viewfinder frame bounds and headline height in viewport pixels.
 */
export function measureBridgeLayoutMetrics(
  viewportWidth: number,
  viewportHeight: number,
  headlineEl: HTMLElement | null,
): BridgeLayoutMetrics {
  const headlineHeightPx = headlineEl ? headlineEl.offsetHeight : 0;
  const frameLayout = computeBridgeFrameLayout(viewportWidth, viewportHeight);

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

type EvaluateHeroPoseParams = {
  dt: number;
  state: HeroPoseState;
  layoutMetrics: BridgeLayoutMetrics;
  beatPeriodSec: number;
  reduceMotion: boolean;
  camera: PerspectiveCamera;
  assembly: Group;
  knotMesh: Mesh;
  pulseRingMesh: Mesh;
  pointsMaterial: ShaderMaterial;
  knotUniforms: KnotUniforms;
  pointsUniforms: PointsUniforms;
  pulseUniforms: PulseUniforms;
  palette: HeartPaletteUniforms;
  getKnotHeight: () => number;
  ensureReadyForMorph: (pointsFade: number) => void;
  syncPointsVisibility: (pointsFade: number) => void;
};

export function evaluateHeroCorePose({
  dt,
  state,
  layoutMetrics,
  beatPeriodSec,
  reduceMotion,
  camera,
  assembly,
  knotMesh,
  pulseRingMesh,
  pointsMaterial,
  knotUniforms,
  pointsUniforms,
  pulseUniforms,
  palette,
  getKnotHeight,
  ensureReadyForMorph,
  syncPointsVisibility,
}: EvaluateHeroPoseParams) {
  syncHeartPaletteUniforms(palette, pulseUniforms);
  if (dt > 0) {
    state.elapsed += dt;
    const ptrAlpha = 1 - Math.exp(-4.8 * dt);
    state.smoothPtrX += (state.pointerX - state.smoothPtrX) * ptrAlpha;
    state.smoothPtrY += (state.pointerY - state.smoothPtrY) * ptrAlpha;
  }

  const p = knotUniforms.uProgress.value;
  const m = pointsUniforms.uMorph.value;
  const isDesktop = layoutMetrics.viewportWidth >= MOBILE_BREAKPOINT_PX;

  if (dt > 0) {
    state.scanElapsed += dt * (1.35 + 2.35 * m);
  }

  const targetBeatAmt = reduceMotion ? 0 : smoothstep(0.88, 0.98, m);
  if (dt > 0) {
    const rampRate = targetBeatAmt > state.currentBeatAmt ? 2.6 : 6.0;
    const alpha = 1 - Math.exp(-rampRate * dt);
    state.currentBeatAmt += (targetBeatAmt - state.currentBeatAmt) * alpha;
  } else {
    state.currentBeatAmt = targetBeatAmt;
  }
  if (state.currentBeatAmt < 0.002) state.currentBeatAmt = 0;

  // Crossfade solid knot mesh -> particle cloud right as morph starts
  const settleT = smoothstep(0.06, 0.24, p);
  const meshFade = 1 - smoothstep(0.0, 0.14, m);
  const pointsFade = smoothstep(0.0, 0.10, m);

  ensureReadyForMorph(pointsFade);

  knotUniforms.uTime.value = state.elapsed;
  knotUniforms.uSettleT.value = settleT;
  knotUniforms.uMeshFade.value = meshFade;
  knotMesh.visible = meshFade > 0.002;

  const softenWeight = smoothstep(0.55, 0.95, m);
  pointsUniforms.uTime.value = state.elapsed;
  pointsUniforms.uScanTime.value = state.scanElapsed;
  pointsUniforms.uBeatAmt.value = state.currentBeatAmt;
  pointsUniforms.uPointsFade.value = pointsFade;
  pointsUniforms.uSoftenDesat.value = bridgeParams.HEART_OVERLAY_SOFTEN_DESAT * softenWeight;
  pointsUniforms.uSoftenLift.value = bridgeParams.HEART_OVERLAY_SOFTEN_LIFT * softenWeight;
  syncPointsVisibility(pointsFade);
  pointsMaterial.depthWrite = pointsFade >= 0.99;

  pulseUniforms.uTime.value = state.elapsed;
  pulseUniforms.uBeatAmt.value = state.currentBeatAmt;
  pulseRingMesh.visible = state.currentBeatAmt > 0.01;

  const enterT = smoothstep(0, 0.25, p);
  // Scale grows in sync with Phase 3 frame expansion so heart transitions smoothly small frame -> full frame
  const scaleExpandT = smoothstep(0.40, 0.58, p);
  const expandT = smoothstep(0.45, 0.61, p);

  const baseScale = isDesktop ? 0.8 : 0.6;
  const compactScale = isDesktop ? 0.25 : 0.17;
  const phase1Scale = baseScale + (compactScale - baseScale) * enterT;
  const phase1PosY = (isDesktop ? -0.1 : -0.05) * (1 - enterT);
  const phase1PosZ = -0.65 * enterT;

  const targetPosZ = phase1PosZ + 0.77 * expandT;
  const visibleHAtTarget = 2 * Math.max(1, camera.position.z - targetPosZ) * HALF_FOV_TAN;
  const visibleWAtTarget = visibleHAtTarget * Math.max(0.25, camera.aspect);

  const { heartHeightFraction } = computeTargetHeartLayout(layoutMetrics);
  const knotHeight = getKnotHeight();
  const heartScale = (heartHeightFraction * visibleHAtTarget) / knotHeight;
  const sharedPosX = bridgeParams.HEART_OFFSET_X * (visibleWAtTarget * 0.5);
  const sharedPosY = bridgeParams.HEART_OFFSET_Y * (visibleHAtTarget * 0.5);

  const heartWeight = smoothstep(0.15, 0.78, m);
  const lubPhase = state.elapsed % beatPeriodSec;
  const lubImpulse = Math.exp(-Math.pow((lubPhase - 0.1) / 0.068, 2)) * state.currentBeatAmt;
  const heartFloatX = Math.sin(state.elapsed * 0.78) * 0.036 * heartWeight;
  const heartFloatY =
    (Math.sin(state.elapsed * 1.55) * 0.044 + lubImpulse * 0.022) * heartWeight;

  const scale = phase1Scale + (heartScale - compactScale) * scaleExpandT;
  const geomCenterX = enterT * (1 - m) * scale * KNOT_CENTER_COMPENSATION_X;
  const geomCenterY =
    enterT * (1 - m) * scale * KNOT_CENTER_COMPENSATION_Y +
    m * knotHeight * scale * HEART_CENTER_COMPENSATION_Y;

  const posX = sharedPosX * enterT + geomCenterX + heartFloatX;
  const posY = phase1PosY + sharedPosY * enterT + geomCenterY + heartFloatY;
  const posZ = targetPosZ;

  const ptrWeight = 1 - smoothstep(0.08, 0.32, p);
  const knotRotX = state.smoothPtrY * 0.18 * ptrWeight + Math.sin(state.elapsed * 0.22) * 0.12;
  const knotRotY = state.smoothPtrX * 0.22 * ptrWeight + Math.cos(state.elapsed * 0.16) * 0.16;
  const knotRotZ = Math.sin(state.elapsed * 0.13) * 0.1;

  const heartRotX =
    0.08 +
    Math.sin(state.elapsed * 0.72) * 0.095 -
    state.smoothPtrY * 0.22 * heartWeight -
    lubImpulse * 0.065;
  const heartRotY =
    Math.sin(state.elapsed * 0.92) * 0.44 +
    Math.sin(state.elapsed * 0.37) * 0.12 +
    state.smoothPtrX * 0.34 * heartWeight;
  const heartRotZ = Math.sin(state.elapsed * 0.61) * 0.065 + lubImpulse * 0.035;

  assembly.scale.setScalar(scale);
  assembly.position.set(posX, posY, posZ);
  assembly.rotation.set(
    knotRotX + (heartRotX - knotRotX) * heartWeight,
    knotRotY + (heartRotY - knotRotY) * heartWeight,
    knotRotZ + (heartRotZ - knotRotZ) * heartWeight,
  );
}

