import type { Group, Mesh, PerspectiveCamera, ShaderMaterial } from "three";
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
  ACCENT_GROUND,
  DARK_GROUND,
  HERO_MAX_END,
  HERO_MAX_START,
  type HeartPaletteUniforms,
  type HeroPoseState,
  type KnotUniforms,
  type PointsUniforms,
  type PulseUniforms,
  setUniformNum,
  syncHeartPaletteUniforms,
} from "./heroPoseTypes";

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

export type EvaluateHeroPoseParams = {
  dt: number;
  state: HeroPoseState;
  layoutMetrics: BridgeLayoutMetrics;
  beatPeriodSec: number;
  reduceMotion: boolean;
  camera: PerspectiveCamera;
  assembly: Group;
  knotMesh: Mesh;
  pulseRingMesh: Mesh | null;
  pointsMaterial: ShaderMaterial | null;
  knotUniforms: KnotUniforms;
  pointsUniforms: PointsUniforms;
  pulseUniforms: PulseUniforms;
  palette: HeartPaletteUniforms;
  getKnotHeight: () => number;
  ensureReadyForMorph: (pointsFade: number) => void;
  syncPointsVisibility: (pointsFade: number) => boolean;
  setScaleDrawRatio?: (ratio: number) => void;
};

/** Evaluates Act 2/3 (Hero ribbon knot -> morphing particle heart -> beating 72 BPM core). */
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
  setScaleDrawRatio,
}: EvaluateHeroPoseParams): void {
  syncHeartPaletteUniforms(palette, pulseUniforms);

  if (dt > 0) {
    state.elapsed += dt;
    state.knotElapsed += dt;
    const ptrAlpha = 1 - Math.exp(-4.8 * dt);
    state.smoothPtrX += (state.pointerX - state.smoothPtrX) * ptrAlpha;
    state.smoothPtrY += (state.pointerY - state.smoothPtrY) * ptrAlpha;
  }

  const p = knotUniforms.uProgress.value;
  const m = pointsUniforms.uMorph.value;
  const isDesktop = layoutMetrics.viewportWidth >= MOBILE_BREAKPOINT_PX;

  if (dt > 0 && m > 0.0001) {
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
  const pointsFade = smoothstep(0.0, 0.1, m);

  ensureReadyForMorph(pointsFade);

  const duotone = smoothstep(0.25, 0.52, p);

  // Skip all knot uniform updates when knot mesh is completely hidden (full Bridge / Heart phase).
  const knotVisible = meshFade > 0.002;
  knotMesh.visible = knotVisible;
  if (knotVisible) {
    setUniformNum(knotUniforms.uKnotAnimTime, state.knotElapsed * 0.85);
    setUniformNum(knotUniforms.uSettleT, settleT);
    setUniformNum(knotUniforms.uMeshFade, meshFade);
    setUniformNum(knotUniforms.uDuotone, duotone);
    setUniformNum(knotUniforms.uScanDrift, duotone * state.elapsed * 1.35);
    knotUniforms.uGroundRgb.value.copy(DARK_GROUND).lerp(ACCENT_GROUND, duotone);
    knotUniforms.uHeroMaxRgb.value.copy(HERO_MAX_START).lerp(HERO_MAX_END, duotone);
  }

  // Compute cardiac pulse scalars once on CPU instead of 40,000x/frame on GPU.
  const beatAmt = state.currentBeatAmt;
  const beatPhase = state.elapsed % beatPeriodSec;
  let b1 = 0;
  let b2 = 0;
  if (beatAmt > 0.001) {
    const d1 = (beatPhase - 0.1) / 0.068;
    const d2 = (beatPhase - 0.28) / 0.075;
    b1 = Math.exp(-(d1 * d1));
    b2 = 0.65 * Math.exp(-(d2 * d2));
  }
  const b1Amt = b1 * beatAmt;
  const beatTotal = (b1 + b2) * beatAmt;

  // Skip all points uniform updates when particle cloud is completely hidden (pure Hero phase).
  const pointsVisible = syncPointsVisibility(pointsFade);
  if (pointsVisible) {
    const softenWeight = smoothstep(0.55, 0.95, m);
    const softenDesat = bridgeParams.HEART_OVERLAY_SOFTEN_DESAT * softenWeight;
    const softenLift = bridgeParams.HEART_OVERLAY_SOFTEN_LIFT * softenWeight;
    const isFullMorph = m >= 1.0 ? 1 : 0;

    setUniformNum(pointsUniforms.uMorphScaled, m * 1.4);
    setUniformNum(pointsUniforms.uIsFullMorph, isFullMorph);
    setUniformNum(pointsUniforms.uScanTime, state.scanElapsed);
    setUniformNum(pointsUniforms.uBeatB1Amt, b1Amt);
    setUniformNum(pointsUniforms.uBeatTotal, beatTotal);
    setUniformNum(pointsUniforms.uBeatAmt, beatAmt);
    setUniformNum(pointsUniforms.uRestingBreath, 0.024 * Math.sin(state.elapsed * 2.15));
    setUniformNum(pointsUniforms.uRippleTime, state.elapsed * 3.1);
    setUniformNum(pointsUniforms.uEmberTime, state.elapsed * 0.38);
    setUniformNum(pointsUniforms.uEmberWobbleTime, state.elapsed * 2.4);
    const sweepFrac = (state.elapsed * 0.45) % 1;
    setUniformNum(pointsUniforms.uSweepCoord, (sweepFrac < 0 ? sweepFrac + 1 : sweepFrac) * 3.0 - 1.5);
    setUniformNum(pointsUniforms.uBgMorph, duotone);
    setUniformNum(pointsUniforms.uPointsFade, pointsFade);
    setUniformNum(pointsUniforms.uSoftenDesat, softenDesat);
    setUniformNum(pointsUniforms.uSoftenLift, softenLift);
    setUniformNum(pointsUniforms.uSoftenEnabled, softenDesat > 0.001 || softenLift > 0.001 ? 1 : 0);
    setUniformNum(pointsUniforms.uIsFullHeartColor, isFullMorph);
    if (beatAmt > 0.001) {
      const glowMix = Math.max(0, Math.min(1, 0.25 + beatTotal * 0.65));
      pointsUniforms.uHeartGlowBase.value.copy(palette.highlight).lerp(palette.glow, glowMix);
    }
    if (pointsMaterial) {
      pointsMaterial.depthWrite = pointsFade >= 0.99;
    }
  }

  // Pulse ring: hide & skip all uniforms during silent 16% of cardiac cycle or when beatAmt <= 0.01.
  let pulseVisible = false;
  if (pulseRingMesh && beatAmt > 0.01) {
    const cycleRaw = (beatPhase - 0.1 + beatPeriodSec) % beatPeriodSec;
    const cycle = cycleRaw / beatPeriodSec;
    if (cycle <= 0.84) {
      const wave = cycle / 0.84;
      const rawFade = smoothstep(0, 0.08, wave) * Math.pow(1 - wave, 1.65);
      const fade = Math.max(0, Math.min(1, rawFade / 0.871));
      const ringAlphaScale = fade * beatAmt * bridgeParams.ringOpacity;
      if (ringAlphaScale >= 0.004) {
        pulseVisible = true;
        const easeWave = 1 - Math.pow(1 - wave, 2.2);
        const radius = 0.28 + (0.94 - 0.28) * easeWave;
        const thickness = 0.024 + (0.011 - 0.024) * easeWave;
        const echoWeight = wave > 0.14 ? 0.45 * smoothstep(0.14, 0.28, wave) : 0;
        const maxR = radius + thickness;

        setUniformNum(pulseUniforms.uRingRadius, radius);
        setUniformNum(pulseUniforms.uRingThickness, thickness);
        setUniformNum(pulseUniforms.uEchoRadius, radius - 0.13);
        setUniformNum(pulseUniforms.uEchoWeight, echoWeight);
        setUniformNum(pulseUniforms.uRingAlphaScale, ringAlphaScale);
        setUniformNum(pulseUniforms.uMaxDistSq, maxR * maxR);
      }
    }
  }
  if (pulseRingMesh) {
    pulseRingMesh.visible = pulseVisible;
  }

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
      const apparentRatio = Math.max(0, Math.min(1, scale / Math.max(1e-4, heartScale)));
      const compactDrawRatio = 0.55 + 0.45 * apparentRatio;
      const heartCssHeight = heartHeightFraction * layoutMetrics.viewportHeight;
      const refHeartCssHeight = isDesktop ? 440 : 240;
      const viewportDensityRatio = Math.max(0.65, Math.min(1, heartCssHeight / refHeartCssHeight));
      setScaleDrawRatio?.(Math.max(0.5, Math.min(1, compactDrawRatio * viewportDensityRatio)));
      setUniformNum(pointsUniforms.uCompactPointScale, 0.88 + 0.12 * apparentRatio);
    }
  }

  const sharedPosX = bridgeParams.HEART_OFFSET_X * (visibleWAtTarget * 0.5);
  const sharedPosY = bridgeParams.HEART_OFFSET_Y * (visibleHAtTarget * 0.5);

  const heartWeight = m > 0.15 ? smoothstep(0.15, 0.78, m) : 0;
  let heartFloatX = 0;
  let heartFloatY = 0;
  if (heartWeight > 0) {
    heartFloatX = Math.sin(state.elapsed * 0.78) * 0.036 * heartWeight;
    heartFloatY =
      (Math.sin(state.elapsed * 1.55) * 0.044 + b1Amt * 0.022) * heartWeight;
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

