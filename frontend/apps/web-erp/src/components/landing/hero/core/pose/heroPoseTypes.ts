import { Vector3 } from "three";
import { bridgeParams } from "../../../content/bridgeContent";
import { hexToSrgbVec3 } from "../math/heroThreeMath";

export const DARK_GROUND = new Vector3(0.0706, 0.0745, 0.0784);
export const ACCENT_GROUND = new Vector3(0.8353, 0.5686, 0.9961);
export const HERO_MAX_START = new Vector3(0.7, 0.75, 0.82);
export const HERO_MAX_END = new Vector3(0.95, 0.82, 1.0);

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
  uCompactPointScale: { value: number };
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

export type HeroPoseState = {
  pointerX: number;
  pointerY: number;
  smoothPtrX: number;
  smoothPtrY: number;
  elapsed: number;
  knotElapsed: number;
  scanElapsed: number;
  currentBeatAmt: number;
  cachedHeartFraction: number;
  cachedHeartSig: string;
};

export function setUniformNum(uniform: { value: number }, next: number): void {
  if (uniform.value !== next) uniform.value = next;
}

/** Exponentially eases pointer coordinates in-place so cursor tilt stays frame-rate independent. */
export function smoothPosePointer(state: HeroPoseState, dt: number): void {
  const ptrAlpha = 1 - Math.exp(-4.8 * dt);
  state.smoothPtrX += (state.pointerX - state.smoothPtrX) * ptrAlpha;
  state.smoothPtrY += (state.pointerY - state.smoothPtrY) * ptrAlpha;
}

function getHeartPaletteSignature(): string {
  return `${bridgeParams.heartColorShadow}|${bridgeParams.heartColorBase}|${bridgeParams.heartColorHighlight}|${bridgeParams.heartGlowColor}|${bridgeParams.ringColor}|${bridgeParams.ringOpacity}`;
}

/** Allocates shared sRGB palette vectors initialized from `bridgeParams`. */
export function createHeartPaletteVectors(): HeartPaletteUniforms {
  const shadow = hexToSrgbVec3(bridgeParams.heartColorShadow);
  const base = hexToSrgbVec3(bridgeParams.heartColorBase);
  const highlight = hexToSrgbVec3(bridgeParams.heartColorHighlight);
  const glow = hexToSrgbVec3(bridgeParams.heartGlowColor);
  const ring = hexToSrgbVec3(bridgeParams.ringColor);
  const scanLit = new Vector3().copy(highlight).lerp(glow, 0.45);
  return { shadow, base, highlight, glow, ring, scanLit, lastSig: getHeartPaletteSignature() };
}

/** Syncs shared shader uniforms in-place ONLY when `bridgeParams` colors or opacity actually change. */
export function syncHeartPaletteUniforms(
  palette: HeartPaletteUniforms,
  pulseUniforms: PulseUniforms,
): void {
  const sig = getHeartPaletteSignature();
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

