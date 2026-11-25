import {
  NormalBlending,
  Points,
  ShaderMaterial,
  type Group,
} from "three";
import { MOBILE_BREAKPOINT_PX } from "../math/heroCoreMath";
import {
  INTRO_POINTS_FRAGMENT_SHADER,
  INTRO_POINTS_VERTEX_SHADER,
} from "../shaders/introPointsShaders";
import { clearCachedIntroPoses, type UnpackedIntroPoses } from "./introMorphBinary";
import { createIntroPointsBuffers } from "./introPointsBuffers";

const DESKTOP_INTRO_POINTS = 40000;
const MOBILE_INTRO_POINTS = 22000;
const MIN_INTRO_POINTS = 12000;

export type IntroPointsUniforms = {
  uMorphScaled: { value: number };
  uPoseRotY: { value: number };
  uAnimTime: { value: number };
  uBreathAmp: { value: number };
  uMorphArc: { value: number };
  uKnotMorph: { value: number };
  uPointSize: { value: number };
  uPixelRatio: { value: number };
  uCamDist: { value: number };
  uBgMorph: { value: number };
  uIntroFade: { value: number };
  uScanFreq: { value: number };
  uStageFreqScale: { value: number };
  uAaWidth: { value: number };
  uScanDrift: { value: number };
};

export type IntroMorphSubsystem = {
  points: Points;
  material: ShaderMaterial;
  uniforms: IntroPointsUniforms;
  setPosePair: (pairIndex: number) => void;
  syncPointTier: (viewportWidth: number) => void;
  setPointRatio: (ratio: number) => void;
  syncDepthWrite: (fade: number) => void;
  getKnotHeight: () => number;
  getActiveDrawRatio: () => number;
  dispose: () => void;
};

function resolveIntroTierMax(viewportWidth: number, maxPoints: number): number {
  const tierLimit =
    viewportWidth < MOBILE_BREAKPOINT_PX ? MOBILE_INTRO_POINTS : DESKTOP_INTRO_POINTS;
  return Math.min(maxPoints, tierLimit);
}

function clampIntroPointRatio(ratio: number): number {
  return Math.max(0.25, Math.min(1, ratio));
}

export function createIntroMorphSubsystem(params: {
  poses: UnpackedIntroPoses;
  assembly: Group;
  initialWidth: number;
  initialPointRatio: number;
  uniforms: IntroPointsUniforms;
}): IntroMorphSubsystem {
  const { poses, assembly, initialWidth, initialPointRatio, uniforms } = params;
  const maxPoints = poses.pointCount;
  const buffers = createIntroPointsBuffers(poses);

  const material = new ShaderMaterial({
    vertexShader: INTRO_POINTS_VERTEX_SHADER,
    fragmentShader: INTRO_POINTS_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    blending: NormalBlending,
    depthWrite: true,
    depthTest: true,
  });

  const points = new Points(buffers.geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  assembly.add(points);

  let tierMax = resolveIntroTierMax(initialWidth, maxPoints);
  let pointRatio = clampIntroPointRatio(initialPointRatio);
  let activeDrawCount = tierMax;

  const applyDrawRange = () => {
    const target = Math.max(
      MIN_INTRO_POINTS,
      Math.min(tierMax, Math.floor(tierMax * pointRatio)),
    );
    activeDrawCount = Math.min(maxPoints, target);
    buffers.setDrawCount(activeDrawCount);
  };
  applyDrawRange();

  let disposed = false;

  return {
    points,
    material,
    uniforms,
    setPosePair: (pairIndex: number) => {
      if (!disposed) buffers.setPosePair(pairIndex);
    },
    syncPointTier: (viewportWidth: number) => {
      if (disposed) return;
      const nextMax = resolveIntroTierMax(viewportWidth, maxPoints);
      if (nextMax === tierMax) return;
      tierMax = nextMax;
      applyDrawRange();
    },
    setPointRatio: (ratio: number) => {
      if (disposed) return;
      const clamped = clampIntroPointRatio(ratio);
      if (clamped === pointRatio) return;
      pointRatio = clamped;
      applyDrawRange();
    },
    syncDepthWrite: (fade: number) => {
      if (!disposed) material.depthWrite = fade >= 0.99;
    },
    getKnotHeight: () => poses.knotHeight,
    getActiveDrawRatio: () => (tierMax > 0 ? activeDrawCount / tierMax : 1),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      assembly.remove(points);
      buffers.dispose();
      material.dispose();
      clearCachedIntroPoses();
    },
  };
}
