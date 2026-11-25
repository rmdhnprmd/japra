import type { Mesh } from "three";
import type { IntroMorphSubsystem } from "../geometry/introMorphSubsystem";
import { smoothstep } from "../math/heroCoreMath";
import {
  DARK_GROUND,
  HERO_MAX_START,
  type HeroPoseState,
  type KnotUniforms,
  setUniformNum,
} from "./heroPoseTypes";

export type IntroPointsFrame = {
  pairIndex: number;
  morphMix: number;
  isKnotMorph: number;
  isDesktop: boolean;
  squarePx: number;
  scale: number;
  compactScale: number;
  expandT: number;
  bgMorph: number;
  introFade: number;
  meshFade: number;
  orbitAmp: number;
  breathAmp: number;
  reveal: number;
};

/** Syncs resting Hero knot mesh visibility & uniforms during Act 1 crossfade handoff. */
export function syncIntroKnotUniforms(
  knotMesh: Mesh,
  knotUniforms: KnotUniforms,
  state: HeroPoseState,
  meshFade: number,
  knotSettle: number,
): void {
  const knotVisible = meshFade > 0.002;
  knotMesh.visible = knotVisible;
  if (!knotVisible) return;

  setUniformNum(knotUniforms.uKnotAnimTime, state.knotElapsed * 0.85);
  setUniformNum(knotUniforms.uProgress, 0);
  setUniformNum(knotUniforms.uSettleT, knotSettle);
  setUniformNum(knotUniforms.uMeshFade, meshFade);
  setUniformNum(knotUniforms.uDuotone, 0);
  setUniformNum(knotUniforms.uScanDrift, 0);
  knotUniforms.uGroundRgb.value.copy(DARK_GROUND);
  knotUniforms.uHeroMaxRgb.value.copy(HERO_MAX_START);
}

/** Syncs Act 1 morphing sculpture particle cloud uniforms & screen-space point magnification. */
export function syncIntroPointsUniforms(
  introSubsystem: IntroMorphSubsystem,
  state: HeroPoseState,
  frame: Readonly<IntroPointsFrame>,
): void {
  const pointsVisible = frame.introFade > 0.002;
  introSubsystem.points.visible = pointsVisible;
  if (!pointsVisible) return;

  introSubsystem.setPosePair(frame.pairIndex);
  introSubsystem.syncDepthWrite(frame.meshFade > 0.002 ? 0 : frame.introFade);

  const u = introSubsystem.uniforms;
  const poseRotY =
    (Math.sin(state.elapsed * 1.15 - 0.35) * 0.32 + state.smoothPtrX * 0.24) * frame.orbitAmp;

  // Scale point size directly with true screen-space magnification (`scale / compactScale`)
  // so expanding from compact bust (~260px) to Hero Knot (~600px) never introduces black holes.
  const compactPtSize = frame.isDesktop ? 4.25 : 4.0;
  const squareRefPx = frame.isDesktop ? 315 : 205;
  const compactScaleRatio = Math.max(0.88, Math.min(1.22, (frame.squarePx * 0.85) / squareRefPx));
  const scaleRatio = Math.max(1, Math.min(3.2, frame.scale / Math.max(0.12, frame.compactScale)));
  const knotCoverBoost = 1 + (frame.isDesktop ? 0.22 : 0.18) * smoothstep(0.14, 0.56, frame.reveal);
  const drawRatio = Math.max(0.35, Math.min(1, introSubsystem.getActiveDrawRatio()));
  const drawDensityComp = Math.min(1.32, 1 / Math.sqrt(drawRatio));
  const ptSize =
    compactPtSize *
    compactScaleRatio *
    Math.pow(scaleRatio, 0.94) *
    knotCoverBoost *
    drawDensityComp;

  // Track scanline pitch inversely with apparent scale so mid-morph ribbons stay finely louvered,
  // locking to exact 1.0x as `scale` reaches `baseScale` for zero-seam knotMesh handoff.
  const stageFreqScale = 1.0 + 0.64 * (1 - frame.expandT);

  setUniformNum(u.uMorphScaled, frame.morphMix * 1.4);
  setUniformNum(u.uPoseRotY, poseRotY);
  setUniformNum(u.uAnimTime, state.elapsed);
  setUniformNum(u.uBreathAmp, frame.breathAmp);
  setUniformNum(u.uMorphArc, 1.0);
  setUniformNum(u.uKnotMorph, frame.isKnotMorph);
  setUniformNum(u.uPointSize, ptSize);
  setUniformNum(u.uBgMorph, frame.bgMorph);
  setUniformNum(u.uIntroFade, frame.introFade);
  setUniformNum(u.uStageFreqScale, stageFreqScale);
  setUniformNum(u.uScanDrift, state.elapsed * 0.85 * (1 - frame.expandT));
}

