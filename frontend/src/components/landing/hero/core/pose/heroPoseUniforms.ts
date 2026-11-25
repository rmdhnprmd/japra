import type { Mesh, ShaderMaterial } from "three";
import { bridgeParams } from "../../../content/bridgeContent";
import { smoothstep } from "../math/heroCoreMath";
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
} from "./heroPoseTypes";

export type CardiacPulseSample = {
  beatAmt: number;
  beatPhase: number;
  b1Amt: number;
  beatTotal: number;
};

type HeroKnotSyncTarget = {
  state: HeroPoseState;
  knotMesh: Mesh;
  knotUniforms: KnotUniforms;
};

type HeroPointsSyncTarget = {
  state: HeroPoseState;
  pointsMaterial: ShaderMaterial | null;
  pointsUniforms: PointsUniforms;
  palette: HeartPaletteUniforms;
};

type PulseRingSyncTarget = {
  beatPeriodSec: number;
  pulseRingMesh: Mesh | null;
  pulseUniforms: PulseUniforms;
};

/** Computes cardiac lub-dub pulse scalars once on CPU into `out` (zero per-frame allocations). */
export function evaluateCardiacPulse(
  elapsed: number,
  beatPeriodSec: number,
  beatAmt: number,
  out: CardiacPulseSample,
): void {
  const beatPhase = elapsed % beatPeriodSec;
  let b1 = 0;
  let b2 = 0;
  if (beatAmt > 0.001) {
    const d1 = (beatPhase - 0.1) / 0.068;
    const d2 = (beatPhase - 0.28) / 0.075;
    b1 = Math.exp(-(d1 * d1));
    b2 = 0.65 * Math.exp(-(d2 * d2));
  }
  out.beatAmt = beatAmt;
  out.beatPhase = beatPhase;
  out.b1Amt = b1 * beatAmt;
  out.beatTotal = (b1 + b2) * beatAmt;
}

/** Updates solid knot mesh visibility and shader uniforms; skips work once hidden in Bridge/Heart. */
export function syncHeroKnotUniforms(
  { state, knotMesh, knotUniforms }: HeroKnotSyncTarget,
  settleT: number,
  meshFade: number,
  duotone: number,
): void {
  const knotVisible = meshFade > 0.002;
  knotMesh.visible = knotVisible;
  if (!knotVisible) return;

  setUniformNum(knotUniforms.uKnotAnimTime, state.knotElapsed * 0.85);
  setUniformNum(knotUniforms.uSettleT, settleT);
  setUniformNum(knotUniforms.uMeshFade, meshFade);
  setUniformNum(knotUniforms.uDuotone, duotone);
  setUniformNum(knotUniforms.uScanDrift, duotone * state.elapsed * 1.35);
  knotUniforms.uGroundRgb.value.copy(DARK_GROUND).lerp(ACCENT_GROUND, duotone);
  knotUniforms.uHeroMaxRgb.value.copy(HERO_MAX_START).lerp(HERO_MAX_END, duotone);
}

/** Syncs morphing particle cloud uniforms, overlay softening, glow base, and depthWrite. */
export function syncHeroPointsUniforms(
  { state, pointsMaterial, pointsUniforms, palette }: HeroPointsSyncTarget,
  m: number,
  duotone: number,
  pointsFade: number,
  cardiac: Readonly<CardiacPulseSample>,
): void {
  const softenWeight = smoothstep(0.55, 0.95, m);
  const softenDesat = bridgeParams.HEART_OVERLAY_SOFTEN_DESAT * softenWeight;
  const softenLift = bridgeParams.HEART_OVERLAY_SOFTEN_LIFT * softenWeight;
  const isFullMorph = m >= 1.0 ? 1 : 0;

  setUniformNum(pointsUniforms.uMorphScaled, m * 1.4);
  setUniformNum(pointsUniforms.uIsFullMorph, isFullMorph);
  setUniformNum(pointsUniforms.uScanTime, state.scanElapsed);
  setUniformNum(pointsUniforms.uBeatB1Amt, cardiac.b1Amt);
  setUniformNum(pointsUniforms.uBeatTotal, cardiac.beatTotal);
  setUniformNum(pointsUniforms.uBeatAmt, cardiac.beatAmt);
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

  if (cardiac.beatAmt > 0.001) {
    const glowMix = Math.max(0, Math.min(1, 0.25 + cardiac.beatTotal * 0.65));
    pointsUniforms.uHeartGlowBase.value.copy(palette.highlight).lerp(palette.glow, glowMix);
  }
  if (pointsMaterial) {
    pointsMaterial.depthWrite = pointsFade >= 0.99;
  }
}

/** Updates pulse ring wave/echo uniforms; hides ring during silent 16% of cardiac cycle or low beatAmt. */
export function syncPulseRingUniforms(
  { beatPeriodSec, pulseRingMesh, pulseUniforms }: PulseRingSyncTarget,
  cardiac: Readonly<CardiacPulseSample>,
): void {
  if (!pulseRingMesh) return;

  let pulseVisible = false;
  if (cardiac.beatAmt > 0.01) {
    const cycleRaw = (cardiac.beatPhase - 0.1 + beatPeriodSec) % beatPeriodSec;
    const cycle = cycleRaw / beatPeriodSec;
    if (cycle <= 0.84) {
      const wave = cycle / 0.84;
      const rawFade = smoothstep(0, 0.08, wave) * Math.pow(1 - wave, 1.65);
      const fade = Math.max(0, Math.min(1, rawFade / 0.871));
      const ringAlphaScale = fade * cardiac.beatAmt * bridgeParams.ringOpacity;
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

  pulseRingMesh.visible = pulseVisible;
}

