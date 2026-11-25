import { Vector3 } from "three";
import { bridgeParams } from "../../../content/bridgeContent";
import type { IntroPointsUniforms } from "../geometry/introMorphSubsystem";
import { MOBILE_BREAKPOINT_PX } from "../math/heroCoreMath";
import type {
  HeartPaletteUniforms,
  HeroPoseState,
  KnotUniforms,
  PointsUniforms,
  PulseUniforms,
} from "../pose/heroPoseTypes";

export type HeroSceneUniformBundle = {
  knotUniforms: KnotUniforms;
  pointsUniforms: PointsUniforms;
  pulseUniforms: PulseUniforms;
  introPointsUniforms: IntroPointsUniforms;
};

/**
 * Creates the shared mutable uniform objects held by Three.js ShaderMaterials.
 * Uniform objects are mutated in-place each frame to avoid per-frame allocations.
 */
export function createHeroSceneUniforms(params: {
  initialWidth: number;
  initialProgress: number;
  initialMorph: number;
  palette: HeartPaletteUniforms;
}): HeroSceneUniformBundle {
  const { initialWidth, initialProgress, initialMorph, palette } = params;
  const isMobile = initialWidth < MOBILE_BREAKPOINT_PX;

  const knotUniforms: KnotUniforms = {
    uKnotAnimTime: { value: 0 },
    uProgress: { value: initialProgress },
    uSettleT: { value: 0 },
    uMeshFade: { value: 1 },
    uDuotone: { value: 0 },
    uScanDrift: { value: 0 },
    uScanFreq: { value: 0.9 },
    uAaWidth: { value: 0.252 },
    uCamDist: { value: 6.2 },
    uGroundRgb: { value: new Vector3(0.0706, 0.0745, 0.0784) },
    uHeroMaxRgb: { value: new Vector3(0.7, 0.75, 0.82) },
    uHeartShadow: { value: palette.shadow },
    uHeartBase: { value: palette.base },
    uHeartHighlight: { value: palette.highlight },
  };

  const pointsUniforms: PointsUniforms = {
    uMorph: { value: initialMorph },
    uMorphScaled: { value: initialMorph * 1.4 },
    uIsFullMorph: { value: initialMorph >= 1 ? 1 : 0 },
    uScanTime: { value: 0 },
    uBeatB1Amt: { value: 0 },
    uBeatTotal: { value: 0 },
    uBeatAmt: { value: 0 },
    uRestingBreath: { value: 0 },
    uRippleTime: { value: 0 },
    uEmberTime: { value: 0 },
    uEmberWobbleTime: { value: 0 },
    uSweepCoord: { value: -1.5 },
    uBgMorph: { value: 0 },
    uCamDist: { value: 6.2 },
    uPixelRatio: { value: 1 },
    uPointSizeKnot: { value: isMobile ? 3.5 : 3.2 },
    uPointSizeHeart: { value: isMobile ? 6.2 : 6.8 },
    uCompactPointScale: { value: 1 },
    uScanFreq: { value: 0.9 },
    uAaWidth: { value: 0.252 },
    uProgress: { value: initialProgress },
    uPointsFade: { value: 0 },
    uSoftenEnabled: { value: 0 },
    uSoftenDesat: { value: 0 },
    uSoftenLift: { value: 0 },
    uIsFullHeartColor: { value: initialMorph >= 1 ? 1 : 0 },
    uHeartBase: { value: palette.base },
    uHeartHighlight: { value: palette.highlight },
    uHeartShadow: { value: palette.shadow },
    uHeartGlow: { value: palette.glow },
    uHeartGlowBase: { value: new Vector3().copy(palette.highlight) },
    uHeartScanLit: { value: palette.scanLit },
  };

  const pulseUniforms: PulseUniforms = {
    uRingColor: { value: palette.ring },
    uRingRadius: { value: 0.28 },
    uRingThickness: { value: 0.024 },
    uEchoRadius: { value: 0.15 },
    uEchoWeight: { value: 0 },
    uRingAlphaScale: { value: 0 },
    uMaxRingAlpha: { value: bridgeParams.ringOpacity },
    uMaxDistSq: { value: 0.1 },
  };

  const introPointsUniforms: IntroPointsUniforms = {
    uMorphScaled: { value: 0 },
    uPoseRotY: { value: 0 },
    uAnimTime: { value: 0 },
    uBreathAmp: { value: 1 },
    uMorphArc: { value: 1 },
    uKnotMorph: { value: 0 },
    uPointSize: { value: isMobile ? 4.0 : 4.25 },
    uPixelRatio: { value: 1 },
    uCamDist: { value: 6.2 },
    uBgMorph: { value: 0 },
    uIntroFade: { value: 0 },
    uScanFreq: { value: 0.9 },
    uStageFreqScale: { value: 1.62 },
    uAaWidth: { value: 0.252 },
    uScanDrift: { value: 0 },
  };

  return {
    knotUniforms,
    pointsUniforms,
    pulseUniforms,
    introPointsUniforms,
  };
}

export function createInitialHeroPoseState(): HeroPoseState {
  return {
    pointerX: 0,
    pointerY: 0,
    smoothPtrX: 0,
    smoothPtrY: 0,
    elapsed: 0,
    knotElapsed: 0,
    scanElapsed: 0,
    currentBeatAmt: 0,
    cachedHeartFraction: 0.28,
    cachedHeartSig: "",
  };
}

