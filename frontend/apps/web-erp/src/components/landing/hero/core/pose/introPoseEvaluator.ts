import type { Group, Mesh, PerspectiveCamera } from "three";
import type { IntroMorphSubsystem } from "../geometry/introMorphSubsystem";
import type { BridgeLayoutMetrics } from "../layout/bridgeFrameLayout";
import {
  clamp01,
  computeIntroSquareSizePx,
  HALF_FOV_TAN,
  MOBILE_BREAKPOINT_PX,
  smoothstep,
} from "../math/heroCoreMath";
import {
  type HeroPoseState,
  type KnotUniforms,
  smoothPosePointer,
} from "./heroPoseTypes";
import {
  type IntroPointsFrame,
  syncIntroKnotUniforms,
  syncIntroPointsUniforms,
} from "./introPoseUniforms";

export type EvaluateIntroPoseParams = {
  dt: number;
  introProgress: number;
  introReveal: number;
  state: HeroPoseState;
  layoutMetrics: BridgeLayoutMetrics;
  camera: PerspectiveCamera;
  assembly: Group;
  knotMesh: Mesh;
  knotUniforms: KnotUniforms;
  introSubsystem: IntroMorphSubsystem | null;
};

const introFrameScratch: IntroPointsFrame = {
  pairIndex: 0,
  morphMix: 0,
  isKnotMorph: 0,
  isDesktop: true,
  squarePx: 240,
  scale: 1,
  compactScale: 1,
  expandT: 0,
  bgMorph: 0,
  introFade: 0,
  meshFade: 0,
  orbitAmp: 1,
  breathAmp: 1,
  reveal: 0,
};

function advanceIntroPoseState(state: HeroPoseState, dt: number, r: number): void {
  if (dt <= 0) return;
  state.elapsed += dt;
  if (r >= 0.84) {
    state.knotElapsed += dt * smoothstep(0.84, 1.0, r);
  } else {
    state.knotElapsed = 0;
  }
  smoothPosePointer(state, dt);
}

/** Phase 1 (0 -> 100%): Aphrodite -> Medusa -> Ascension; Phase 2 (post-100%): Ascension -> Hero Knot. */
function resolveIntroMorphStage(p: number, r: number, out: IntroPointsFrame): void {
  if (r <= 0.001) {
    if (p < 0.52) {
      out.pairIndex = 0;
      out.morphMix = clamp01((p - 0.28) / 0.24);
    } else {
      out.pairIndex = 1;
      out.morphMix = clamp01((p - 0.62) / 0.26);
    }
    out.isKnotMorph = 0;
    return;
  }

  out.pairIndex = 2;
  out.isKnotMorph = 1;
  out.morphMix = smoothstep(0.0, 0.58, r);
}

function applyIntroAssemblyTransform(
  assembly: Group,
  state: HeroPoseState,
  scale: number,
  posY: number,
  orbitAmp: number,
  r: number,
): void {
  // Smoothly blend assembly idle Hero rotation in as the sculpture becomes Hero Knot
  const heroFloatWeight = smoothstep(0.58, 1.0, r);
  const introRotX = (-state.smoothPtrY * 0.14 + Math.sin(state.elapsed * 0.95) * 0.06) * orbitAmp;
  const introRotZ = Math.cos(state.elapsed * 0.72) * 0.045 * orbitAmp;
  const rotX =
    introRotX +
    (state.smoothPtrY * 0.18 + Math.sin(state.elapsed * 0.22) * 0.12) * heroFloatWeight;
  const rotY = (state.smoothPtrX * 0.22 + Math.cos(state.elapsed * 0.16) * 0.16) * heroFloatWeight;
  const rotZ = introRotZ + Math.sin(state.elapsed * 0.13) * 0.1 * heroFloatWeight;

  assembly.scale.setScalar(scale);
  assembly.position.set(0, posY, 0);
  assembly.rotation.set(rotX, rotY, rotZ);
}

/**
 * Evaluates Act 1 (Preloader counter `0 -> 1` + post-100% reveal `0 -> 1`) pose, morph phase,
 * compact-to-Hero scale expansion, and zero-pop crossfade from `introPoints` into Hero's resting `knotMesh`.
 */
export function evaluateIntroCorePose({
  dt,
  introProgress,
  introReveal,
  state,
  layoutMetrics,
  camera,
  assembly,
  knotMesh,
  knotUniforms,
  introSubsystem,
}: EvaluateIntroPoseParams): void {
  const p = clamp01(introProgress);
  const r = clamp01(introReveal);
  advanceIntroPoseState(state, dt, r);

  const isDesktop = layoutMetrics.viewportWidth >= MOBILE_BREAKPOINT_PX;
  // Hold Alabaster palette and centered framing until counter hits 100%, then unfurl ribbons & expand
  const expandT = smoothstep(0.04, 0.76, r);
  const bgMorph = smoothstep(0.0, 0.54, r);

  const visibleH = 2 * Math.max(1, camera.position.z) * HALF_FOV_TAN;
  const squarePx = computeIntroSquareSizePx(
    layoutMetrics.viewportWidth,
    layoutMetrics.viewportHeight,
  );
  const knotHeight = introSubsystem ? introSubsystem.getKnotHeight() : 4.7879;
  const compactScale =
    (((squarePx * 0.85) / Math.max(300, layoutMetrics.viewportHeight)) * visibleH) / knotHeight;
  const baseScale = isDesktop ? 0.8 : 0.6;
  const scale = compactScale + (baseScale - compactScale) * expandT;

  const compactPosY = visibleH * 0.02;
  const basePosY = isDesktop ? -0.1 : -0.05;
  const posY = compactPosY + (basePosY - compactPosY) * expandT;

  const introFadeIn = smoothstep(0.0, 0.08, p);
  // Seamless crossfade overlapping solid knotMesh arrival so expanded ribbon lobes stay watertight
  const introFadeOut = 1 - smoothstep(0.6, 0.84, r);
  const introFade = introSubsystem ? clamp01(introFadeIn * introFadeOut) : 0;

  // Glide in stationary t=0 knotMesh as 3-lobe ribbons lock onto canonical Hero Knot (r=0.50..0.76)
  const meshFade = introSubsystem ? smoothstep(0.5, 0.76, r) : smoothstep(0.08, 0.85, r);
  // Switch smoothly from static aBasePos (t=0) to live evalRibbonSurface at knotElapsed=0 (zero shape snap)
  const knotSettle = r < 0.84 ? 1 : 0;
  syncIntroKnotUniforms(knotMesh, knotUniforms, state, meshFade, knotSettle);

  const orbitAmp = 1 - smoothstep(0.0, 0.58, r);
  const breathAmp = 1 - smoothstep(0.0, 0.52, r);

  if (introSubsystem) {
    resolveIntroMorphStage(p, r, introFrameScratch);
    introFrameScratch.isDesktop = isDesktop;
    introFrameScratch.squarePx = squarePx;
    introFrameScratch.scale = scale;
    introFrameScratch.compactScale = compactScale;
    introFrameScratch.expandT = expandT;
    introFrameScratch.bgMorph = bgMorph;
    introFrameScratch.introFade = introFade;
    introFrameScratch.meshFade = meshFade;
    introFrameScratch.orbitAmp = orbitAmp;
    introFrameScratch.breathAmp = breathAmp;
    introFrameScratch.reveal = r;
    syncIntroPointsUniforms(introSubsystem, state, introFrameScratch);
  }

  applyIntroAssemblyTransform(assembly, state, scale, posY, orbitAmp, r);
}
