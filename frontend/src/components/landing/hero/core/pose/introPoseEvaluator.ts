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
  DARK_GROUND,
  HERO_MAX_START,
  type HeroPoseState,
  type KnotUniforms,
  setUniformNum,
} from "./heroPoseTypes";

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

  if (dt > 0) {
    state.elapsed += dt;
    if (r >= 0.82) {
      state.knotElapsed += dt * smoothstep(0.82, 1.0, r);
    } else {
      state.knotElapsed = 0;
    }
    const ptrAlpha = 1 - Math.exp(-4.8 * dt);
    state.smoothPtrX += (state.pointerX - state.smoothPtrX) * ptrAlpha;
    state.smoothPtrY += (state.pointerY - state.smoothPtrY) * ptrAlpha;
  }

  const isDesktop = layoutMetrics.viewportWidth >= MOBILE_BREAKPOINT_PX;
  // Hold Alabaster palette and centered framing until counter hits 100%, then expand & invert
  const expandT = smoothstep(0.02, 0.72, r);
  const bgMorph = smoothstep(0.0, 0.54, r);

  const visibleH = 2 * Math.max(1, camera.position.z) * HALF_FOV_TAN;
  const squarePx = computeIntroSquareSizePx(
    layoutMetrics.viewportWidth,
    layoutMetrics.viewportHeight,
  );
  const knotHeight = introSubsystem ? introSubsystem.getKnotHeight() : 4.7792;
  const compactScale =
    (((squarePx * 0.85) / Math.max(300, layoutMetrics.viewportHeight)) * visibleH) / knotHeight;
  const baseScale = isDesktop ? 0.8 : 0.6;
  const scale = compactScale + (baseScale - compactScale) * expandT;

  const compactPosY = visibleH * 0.02;
  const basePosY = isDesktop ? -0.1 : -0.05;
  const posY = compactPosY + (basePosY - compactPosY) * expandT;

  // Phase 1 (0 -> 100%): Aphrodite -> Medusa -> Ascension; Phase 2 (post-100%): Ascension -> Hero Knot
  let pairIndex = 0;
  let morphMix = 0;
  if (r <= 0.001) {
    if (p < 0.52) {
      pairIndex = 0;
      morphMix = clamp01((p - 0.28) / 0.24);
    } else {
      pairIndex = 1;
      morphMix = clamp01((p - 0.62) / 0.26);
    }
  } else {
    pairIndex = 2;
    morphMix = smoothstep(0.0, 0.54, r);
  }

  const introFadeIn = smoothstep(0.0, 0.08, p);
  // Balanced crossfade once particle Hero Knot is formed so particles dissolve cleanly into solid mesh
  const introFadeOut = 1 - smoothstep(0.6, 0.86, r);
  const introFade = introSubsystem ? clamp01(introFadeIn * introFadeOut) : 0;

  // Fade in stationary t=0 knotMesh right after particles finish Hero Knot coalescence (r=0.54)
  const meshFade = introSubsystem ? smoothstep(0.54, 0.78, r) : smoothstep(0.08, 0.85, r);
  // Switch smoothly from static aBasePos (t=0) to live evalRibbonSurface at knotElapsed=0 (zero shape snap)
  const knotSettle = r < 0.82 ? 1 : 0;
  const knotVisible = meshFade > 0.002;
  knotMesh.visible = knotVisible;
  if (knotVisible) {
    setUniformNum(knotUniforms.uKnotAnimTime, state.knotElapsed * 0.85);
    setUniformNum(knotUniforms.uProgress, 0);
    setUniformNum(knotUniforms.uSettleT, knotSettle);
    setUniformNum(knotUniforms.uMeshFade, meshFade);
    setUniformNum(knotUniforms.uDuotone, 0);
    setUniformNum(knotUniforms.uScanDrift, 0);
    knotUniforms.uGroundRgb.value.copy(DARK_GROUND);
    knotUniforms.uHeroMaxRgb.value.copy(HERO_MAX_START);
  }

  const orbitAmp = 1 - smoothstep(0.0, 0.55, r);
  const breathAmp = 1 - smoothstep(0.0, 0.48, r);
  const morphArc = r <= 0.001 ? 1.0 : 0.82;

  if (introSubsystem) {
    const pointsVisible = introFade > 0.002;
    introSubsystem.points.visible = pointsVisible;
    if (pointsVisible) {
      introSubsystem.setPosePair(pairIndex);
      introSubsystem.syncDepthWrite(meshFade > 0.002 ? 0 : introFade);

      const u = introSubsystem.uniforms;
      const poseRotY =
        (Math.sin(state.elapsed * 1.15 - 0.35) * 0.32 + state.smoothPtrX * 0.24) * orbitAmp;
      const compactPtSize = isDesktop ? 4.5 : 4.1;
      const knotPtSize = isDesktop ? 4.6 : 4.3;

      setUniformNum(u.uMorphScaled, morphMix * 1.4);
      setUniformNum(u.uPoseRotY, poseRotY);
      setUniformNum(u.uAnimTime, state.elapsed);
      setUniformNum(u.uBreathAmp, breathAmp);
      setUniformNum(u.uMorphArc, morphArc);
      setUniformNum(u.uPointSize, compactPtSize + (knotPtSize - compactPtSize) * expandT);
      setUniformNum(u.uBgMorph, bgMorph);
      setUniformNum(u.uIntroFade, introFade);
      setUniformNum(u.uScanDrift, state.elapsed * 0.85 * (1 - expandT));
    }
  }

  // Smoothly blend assembly idle Hero rotation in as the sculpture becomes Hero Knot
  const heroFloatWeight = smoothstep(0.56, 1.0, r);
  const introRotX =
    (-state.smoothPtrY * 0.14 + Math.sin(state.elapsed * 0.95) * 0.06) * orbitAmp;
  const introRotZ = Math.cos(state.elapsed * 0.72) * 0.045 * orbitAmp;
  const rotX =
    introRotX +
    (state.smoothPtrY * 0.18 + Math.sin(state.elapsed * 0.22) * 0.12) * heroFloatWeight;
  const rotY =
    (state.smoothPtrX * 0.22 + Math.cos(state.elapsed * 0.16) * 0.16) * heroFloatWeight;
  const rotZ = introRotZ + Math.sin(state.elapsed * 0.13) * 0.1 * heroFloatWeight;

  assembly.scale.setScalar(scale);
  assembly.position.set(0, posY, 0);
  assembly.rotation.set(rotX, rotY, rotZ);
}

