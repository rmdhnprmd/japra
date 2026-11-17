import { Vector3, type Group, type Mesh, type PerspectiveCamera, type ShaderMaterial } from "three";
import { bridgeParams } from "../../content/bridgeContent";
import {
  type BridgeLayoutMetrics,
  computeTargetHeartLayout,
} from "./bridgeLayout";
import {
  HALF_FOV_TAN,
  HEART_CENTER_COMPENSATION_Y,
  hexToSrgbVec3,
  KNOT_CENTER_COMPENSATION_X,
  KNOT_CENTER_COMPENSATION_Y,
  MOBILE_BREAKPOINT_PX,
  smoothstep,
} from "./heroCoreMath";

const DARK_GROUND = new Vector3(0.0706, 0.0745, 0.0784);
const ACCENT_GROUND = new Vector3(0.8353, 0.5686, 0.9961);
const HERO_MAX_START = new Vector3(0.7, 0.75, 0.82);
const HERO_MAX_END = new Vector3(0.95, 0.82, 1.0);

export type KnotUniforms = {
  uKnotAnimTime: { value: number };
  uProgress: { value: number };
  uSettleT: { value: number };
  uMeshFade: { value: number };
  uDuotone: { value: number };
  uScanDrift: { value: number };
  uScanFreq: { value: number };
  uAaWidth: { value: number };
  uCamDist: { value: number };
  uGroundRgb: { value: Vector3 };
  uHeroMaxRgb: { value: Vector3 };
  uHeartShadow: { value: Vector3 };
  uHeartBase: { value: Vector3 };
  uHeartHighlight: { value: Vector3 };
};

export type PointsUniforms = {
  uMorph: { value: number };
  uMorphScaled: { value: number };
  uIsFullMorph: { value: number };
  uScanTime: { value: number };
  uBeatB1Amt: { value: number };
  uBeatTotal: { value: number };
  uBeatAmt: { value: number };
  uRestingBreath: { value: number };
  uRippleTime: { value: number };
  uEmberTime: { value: number };
  uEmberWobbleTime: { value: number };
  uSweepCoord: { value: number };
  uBgMorph: { value: number };
  uCamDist: { value: number };
  uPixelRatio: { value: number };
  uPointSizeKnot: { value: number };
  uPointSizeHeart: { value: number };
  uScanFreq: { value: number };
  uAaWidth: { value: number };
  uProgress: { value: number };
  uPointsFade: { value: number };
  uSoftenEnabled: { value: number };
  uSoftenDesat: { value: number };
  uSoftenLift: { value: number };
  uIsFullHeartColor: { value: number };
  uHeartBase: { value: Vector3 };
  uHeartHighlight: { value: Vector3 };
  uHeartShadow: { value: Vector3 };
  uHeartGlow: { value: Vector3 };
  uHeartGlowBase: { value: Vector3 };
  uHeartScanLit: { value: Vector3 };
};

export type PulseUniforms = {
  uRingColor: { value: Vector3 };
  uRingRadius: { value: number };
  uRingThickness: { value: number };
  uEchoRadius: { value: number };
  uEchoWeight: { value: number };
  uRingAlphaScale: { value: number };
  uMaxRingAlpha: { value: number };
  uMaxDistSq: { value: number };
};

export type HeartPaletteUniforms = {
  shadow: Vector3;
  base: Vector3;
  highlight: Vector3;
  glow: Vector3;
  ring: Vector3;
  scanLit: Vector3;
  lastSig: string;
};

/** Allocates shared sRGB palette vectors initialized from `bridgeParams`. */
export function createHeartPaletteVectors(): HeartPaletteUniforms {
  const shadow = hexToSrgbVec3(bridgeParams.heartColorShadow);
  const base = hexToSrgbVec3(bridgeParams.heartColorBase);
  const highlight = hexToSrgbVec3(bridgeParams.heartColorHighlight);
  const glow = hexToSrgbVec3(bridgeParams.heartGlowColor);
  const ring = hexToSrgbVec3(bridgeParams.ringColor);
  const scanLit = new Vector3().copy(highlight).lerp(glow, 0.45);
  const lastSig = `${bridgeParams.heartColorShadow}|${bridgeParams.heartColorBase}|${bridgeParams.heartColorHighlight}|${bridgeParams.heartGlowColor}|${bridgeParams.ringColor}|${bridgeParams.ringOpacity}`;
  return { shadow, base, highlight, glow, ring, scanLit, lastSig };
}

/** Syncs shared shader uniforms in-place ONLY when `bridgeParams` colors or opacity actually change. */
export function syncHeartPaletteUniforms(
  palette: HeartPaletteUniforms,
  pulseUniforms: PulseUniforms,
) {
  const sig = `${bridgeParams.heartColorShadow}|${bridgeParams.heartColorBase}|${bridgeParams.heartColorHighlight}|${bridgeParams.heartGlowColor}|${bridgeParams.ringColor}|${bridgeParams.ringOpacity}`;
  if (sig === palette.lastSig) return;
  palette.lastSig = sig;
  hexToSrgbVec3(bridgeParams.heartColorShadow, palette.shadow);
  hexToSrgbVec3(bridgeParams.heartColorBase, palette.base);
  hexToSrgbVec3(bridgeParams.heartColorHighlight, palette.highlight);
  hexToSrgbVec3(bridgeParams.heartGlowColor, palette.glow);
  hexToSrgbVec3(bridgeParams.ringColor, palette.ring);
  palette.scanLit.copy(palette.highlight).lerp(palette.glow, 0.45);
  pulseUniforms.uMaxRingAlpha.value = bridgeParams.ringOpacity;
}

export type HeroPoseState = {
  pointerX: number;
  pointerY: number;
  smoothPtrX: number;
  smoothPtrY: number;
  elapsed: number;
  scanElapsed: number;
  currentBeatAmt: number;
  cachedHeartFraction: number;
  cachedHeartSig: string;
};

function setNum(uniform: { value: number }, next: number) {
  if (uniform.value !== next) uniform.value = next;
}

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

type EvaluateHeroPoseParams = {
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
  const pointsFade = smoothstep(0.0, 0.10, m);

  ensureReadyForMorph(pointsFade);

  const duotone = smoothstep(0.25, 0.52, p);

  // Skip all knot uniform updates when knot mesh is completely hidden (full Bridge / Heart phase).
  const knotVisible = meshFade > 0.002;
  knotMesh.visible = knotVisible;
  if (knotVisible) {
    setNum(knotUniforms.uKnotAnimTime, state.elapsed * 0.85);
    setNum(knotUniforms.uSettleT, settleT);
    setNum(knotUniforms.uMeshFade, meshFade);
    setNum(knotUniforms.uDuotone, duotone);
    setNum(knotUniforms.uScanDrift, duotone * state.elapsed * 1.35);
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

    setNum(pointsUniforms.uMorphScaled, m * 1.4);
    setNum(pointsUniforms.uIsFullMorph, isFullMorph);
    setNum(pointsUniforms.uScanTime, state.scanElapsed);
    setNum(pointsUniforms.uBeatB1Amt, b1Amt);
    setNum(pointsUniforms.uBeatTotal, beatTotal);
    setNum(pointsUniforms.uBeatAmt, beatAmt);
    setNum(pointsUniforms.uRestingBreath, 0.024 * Math.sin(state.elapsed * 2.15));
    setNum(pointsUniforms.uRippleTime, state.elapsed * 3.1);
    setNum(pointsUniforms.uEmberTime, state.elapsed * 0.38);
    setNum(pointsUniforms.uEmberWobbleTime, state.elapsed * 2.4);
    const sweepFrac = (state.elapsed * 0.45) % 1;
    setNum(pointsUniforms.uSweepCoord, (sweepFrac < 0 ? sweepFrac + 1 : sweepFrac) * 3.0 - 1.5);
    setNum(pointsUniforms.uBgMorph, duotone);
    setNum(pointsUniforms.uPointsFade, pointsFade);
    setNum(pointsUniforms.uSoftenDesat, softenDesat);
    setNum(pointsUniforms.uSoftenLift, softenLift);
    setNum(pointsUniforms.uSoftenEnabled, softenDesat > 0.001 || softenLift > 0.001 ? 1 : 0);
    setNum(pointsUniforms.uIsFullHeartColor, isFullMorph);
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

        setNum(pulseUniforms.uRingRadius, radius);
        setNum(pulseUniforms.uRingThickness, thickness);
        setNum(pulseUniforms.uEchoRadius, radius - 0.13);
        setNum(pulseUniforms.uEchoWeight, echoWeight);
        setNum(pulseUniforms.uRingAlphaScale, ringAlphaScale);
        setNum(pulseUniforms.uMaxDistSq, maxR * maxR);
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
  if (scaleExpandT > 0 || m > 0) {
    const heartHeightFraction = getCachedHeartHeightFraction(state, layoutMetrics);
    const heartScale = (heartHeightFraction * visibleHAtTarget) / knotHeight;
    scale = phase1Scale + (heartScale - compactScale) * scaleExpandT;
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
