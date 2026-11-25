import type { Group, Mesh, PerspectiveCamera, ShaderMaterial } from "three";
import type { BridgeLayoutMetrics } from "../layout/bridgeFrameLayout";
import { smoothstep } from "../math/heroCoreMath";
import { applyHeroAssemblyTransform } from "./heroPoseTransform";
import {
  type HeartPaletteUniforms,
  type HeroPoseState,
  type KnotUniforms,
  type PointsUniforms,
  type PulseUniforms,
  smoothPosePointer,
  syncHeartPaletteUniforms,
} from "./heroPoseTypes";
import {
  type CardiacPulseSample,
  evaluateCardiacPulse,
  syncHeroKnotUniforms,
  syncHeroPointsUniforms,
  syncPulseRingUniforms,
} from "./heroPoseUniforms";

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
  getPointDrawRatio?: () => number;
  ensureReadyForMorph: (pointsFade: number) => void;
  syncPointsVisibility: (pointsFade: number) => boolean;
  setScaleDrawRatio?: (ratio: number) => void;
};

const cardiacScratch: CardiacPulseSample = {
  beatAmt: 0,
  beatPhase: 0,
  b1Amt: 0,
  beatTotal: 0,
};

function advanceHeroPoseState(
  state: HeroPoseState,
  dt: number,
  m: number,
  reduceMotion: boolean,
): void {
  if (dt > 0) {
    state.elapsed += dt;
    state.knotElapsed += dt;
    smoothPosePointer(state, dt);
    if (m > 0.0001) {
      state.scanElapsed += dt * (1.35 + 2.35 * m);
    }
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
}

/** Evaluates Act 2/3 (Hero ribbon knot -> morphing particle heart -> beating 72 BPM core). */
export function evaluateHeroCorePose(params: EvaluateHeroPoseParams): void {
  const {
    dt,
    state,
    beatPeriodSec,
    reduceMotion,
    knotUniforms,
    pointsUniforms,
    pulseUniforms,
    palette,
    ensureReadyForMorph,
    syncPointsVisibility,
  } = params;

  syncHeartPaletteUniforms(palette, pulseUniforms);

  const p = knotUniforms.uProgress.value;
  const m = pointsUniforms.uMorph.value;
  advanceHeroPoseState(state, dt, m, reduceMotion);

  // Crossfade solid knot mesh -> particle cloud right as morph starts
  const settleT = smoothstep(0.06, 0.24, p);
  const meshFade = 1 - smoothstep(0.0, 0.14, m);
  const pointsFade = smoothstep(0.0, 0.1, m);

  ensureReadyForMorph(pointsFade);

  const duotone = smoothstep(0.25, 0.52, p);
  syncHeroKnotUniforms(params, settleT, meshFade, duotone);

  evaluateCardiacPulse(state.elapsed, beatPeriodSec, state.currentBeatAmt, cardiacScratch);

  // Skip all points uniform updates when particle cloud is completely hidden (pure Hero phase).
  const pointsVisible = syncPointsVisibility(pointsFade);
  if (pointsVisible) {
    syncHeroPointsUniforms(params, m, duotone, pointsFade, cardiacScratch);
  }

  syncPulseRingUniforms(params, cardiacScratch);

  applyHeroAssemblyTransform(params, p, m, pointsVisible, cardiacScratch.b1Amt);
}
