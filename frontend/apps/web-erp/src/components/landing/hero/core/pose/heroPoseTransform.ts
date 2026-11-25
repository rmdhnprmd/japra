import type { Group, PerspectiveCamera } from "three";
import { bridgeParams } from "../../../content/bridgeContent";
import {
  type BridgeLayoutMetrics,
  computeTargetHeartLayout,
} from "../layout/bridgeFrameLayout";
import {
  HALF_FOV_TAN,
  HEART_CENTER_COMPENSATION_Y,
  KNOT_CENTER_COMPENSATION_X,
  KNOT_CENTER_COMPENSATION_Y,
  MOBILE_BREAKPOINT_PX,
  smoothstep,
} from "../math/heroCoreMath";
import {
  type HeroPoseState,
  type PointsUniforms,
  setUniformNum,
} from "./heroPoseTypes";

export type HeroAssemblyTransformTarget = {
  state: HeroPoseState;
  layoutMetrics: BridgeLayoutMetrics;
  camera: PerspectiveCamera;
  assembly: Group;
  pointsUniforms: PointsUniforms;
  getKnotHeight: () => number;
  getPointDrawRatio?: () => number;
  setScaleDrawRatio?: (ratio: number) => void;
};

function getCachedHeartHeightFraction(
  state: HeroPoseState,
  layoutMetrics: BridgeLayoutMetrics,
): number {
  const sig = `${layoutMetrics.viewportWidth}|${layoutMetrics.viewportHeight}|${layoutMetrics.headlineHeightPx}|${layoutMetrics.frameLeftPx}|${layoutMetrics.frameRightPx}|${layoutMetrics.frameTopPx}|${layoutMetrics.frameBottomPx}|${bridgeParams.HEART_SCALE}|${bridgeParams.HEART_TO_TEXT_HEIGHT_RATIO}`;
  if (sig !== state.cachedHeartSig) {
    state.cachedHeartSig = sig;
    state.cachedHeartFraction = computeTargetHeartLayout(layoutMetrics).heartHeightFraction;
  }
  return state.cachedHeartFraction;
}

function syncHeartPointDensityScale(
  target: HeroAssemblyTransformTarget,
  isDesktop: boolean,
  scale: number,
  heartScale: number,
  heartHeightFraction: number,
): void {
  const apparentRatio = Math.max(0, Math.min(1, scale / Math.max(1e-4, heartScale)));
  const compactDrawRatio = 0.55 + 0.45 * apparentRatio;
  const heartCssHeight = heartHeightFraction * target.layoutMetrics.viewportHeight;
  const refHeartCssHeight = isDesktop ? 440 : 240;
  const viewportDensityRatio = Math.max(0.82, Math.min(1, heartCssHeight / refHeartCssHeight));
  target.setScaleDrawRatio?.(Math.max(0.5, Math.min(1, compactDrawRatio * viewportDensityRatio)));

  const activeDrawRatio = Math.max(0.45, Math.min(1, target.getPointDrawRatio?.() ?? 1));
  const drawDensityComp = Math.min(1.28, 1 / Math.sqrt(activeDrawRatio));
  const heartSizeRatio = Math.max(0.92, Math.min(1.38, heartCssHeight / refHeartCssHeight));
  const heartExpansionComp = 1 + (heartSizeRatio * drawDensityComp - 1) * apparentRatio;
  const compactPointScale = (0.88 + 0.12 * apparentRatio) * heartExpansionComp;
  setUniformNum(target.pointsUniforms.uCompactPointScale, compactPointScale);
}

/**
 * Evaluates Act 2/3 assembly scale, responsive framing, point density compensation,
 * center-compensated position, and knot-to-heart rotation blend.
 */
export function applyHeroAssemblyTransform(
  target: HeroAssemblyTransformTarget,
  p: number,
  m: number,
  pointsVisible: boolean,
  b1Amt: number,
): void {
  const { state, layoutMetrics, camera, assembly, getKnotHeight } = target;
  const isDesktop = layoutMetrics.viewportWidth >= MOBILE_BREAKPOINT_PX;

  const enterT = smoothstep(0, 0.25, p);
  const scaleExpandT = smoothstep(0.4, 0.58, p);
  const expandT = smoothstep(0.45, 0.61, p);

  const baseScale = isDesktop ? 0.8 : 0.6;
  const compactScale = isDesktop ? 0.25 : 0.17;
  const phase1Scale = baseScale + (compactScale - baseScale) * enterT;
  const phase1PosY = (isDesktop ? -0.1 : -0.05) * (1 - enterT);
  const phase1PosZ = -0.65 * enterT;

  const targetPosZ = phase1PosZ + 0.77 * expandT;
  const visibleHAtTarget = 2 * Math.max(1, camera.position.z - targetPosZ) * HALF_FOV_TAN;
  const visibleWAtTarget = visibleHAtTarget * Math.max(0.25, camera.aspect);

  const knotHeight = getKnotHeight();
  let scale = phase1Scale;
  if (scaleExpandT > 0 || m > 0 || pointsVisible) {
    const heartHeightFraction = getCachedHeartHeightFraction(state, layoutMetrics);
    const heartScale = (heartHeightFraction * visibleHAtTarget) / knotHeight;
    scale = phase1Scale + (heartScale - compactScale) * scaleExpandT;

    if (pointsVisible) {
      syncHeartPointDensityScale(target, isDesktop, scale, heartScale, heartHeightFraction);
    }
  }

  const sharedPosX = bridgeParams.HEART_OFFSET_X * (visibleWAtTarget * 0.5);
  const sharedPosY = bridgeParams.HEART_OFFSET_Y * (visibleHAtTarget * 0.5);

  const heartWeight = m > 0.15 ? smoothstep(0.15, 0.78, m) : 0;
  let heartFloatX = 0;
  let heartFloatY = 0;
  if (heartWeight > 0) {
    heartFloatX = Math.sin(state.elapsed * 0.78) * 0.036 * heartWeight;
    heartFloatY = (Math.sin(state.elapsed * 1.55) * 0.044 + b1Amt * 0.022) * heartWeight;
  }

  const geomCenterX = enterT * (1 - m) * scale * KNOT_CENTER_COMPENSATION_X;
  const geomCenterY =
    enterT * (1 - m) * scale * KNOT_CENTER_COMPENSATION_Y +
    m * knotHeight * scale * HEART_CENTER_COMPENSATION_Y;

  const posX = sharedPosX * enterT + geomCenterX + heartFloatX;
  const posY = phase1PosY + sharedPosY * enterT + geomCenterY + heartFloatY;
  const posZ = targetPosZ;

  let rotX = 0;
  let rotY = 0;
  let rotZ = 0;
  if (heartWeight < 1) {
    const ptrWeight = 1 - smoothstep(0.08, 0.32, p);
    rotX = state.smoothPtrY * 0.18 * ptrWeight + Math.sin(state.elapsed * 0.22) * 0.12;
    rotY = state.smoothPtrX * 0.22 * ptrWeight + Math.cos(state.elapsed * 0.16) * 0.16;
    rotZ = Math.sin(state.elapsed * 0.13) * 0.1;
  }

  if (heartWeight > 0) {
    const heartRotX =
      0.08 +
      Math.sin(state.elapsed * 0.72) * 0.095 -
      state.smoothPtrY * 0.22 * heartWeight -
      b1Amt * 0.065;
    const heartRotY =
      Math.sin(state.elapsed * 0.92) * 0.44 +
      Math.sin(state.elapsed * 0.37) * 0.12 +
      state.smoothPtrX * 0.34 * heartWeight;
    const heartRotZ = Math.sin(state.elapsed * 0.61) * 0.065 + b1Amt * 0.035;

    rotX += (heartRotX - rotX) * heartWeight;
    rotY += (heartRotY - rotY) * heartWeight;
    rotZ += (heartRotZ - rotZ) * heartWeight;
  }

  assembly.scale.setScalar(scale);
  assembly.position.set(posX, posY, posZ);
  assembly.rotation.set(rotX, rotY, rotZ);
}

