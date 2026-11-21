import {
  BufferAttribute,
  BufferGeometry,
  NormalBlending,
  Points,
  ShaderMaterial,
  StaticDrawUsage,
  type Group,
} from "three";
import { MOBILE_BREAKPOINT_PX } from "../math/heroCoreMath";
import {
  INTRO_POINTS_FRAGMENT_SHADER,
  INTRO_POINTS_VERTEX_SHADER,
} from "../shaders/introPointsShaders";
import { clearCachedIntroPoses, type UnpackedIntroPoses } from "./introMorphBinary";

const DESKTOP_INTRO_POINTS = 24000;
const MOBILE_INTRO_POINTS = 13000;
const MIN_INTRO_POINTS = 6000;

export type IntroPointsUniforms = {
  uMorphScaled: { value: number };
  uPoseRotY: { value: number };
  uAnimTime: { value: number };
  uBreathAmp: { value: number };
  uMorphArc: { value: number };
  uPointSize: { value: number };
  uPixelRatio: { value: number };
  uCamDist: { value: number };
  uBgMorph: { value: number };
  uIntroFade: { value: number };
  uScanFreq: { value: number };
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
  dispose: () => void;
};

export function createIntroMorphSubsystem(params: {
  poses: UnpackedIntroPoses;
  assembly: Group;
  initialWidth: number;
  initialPointRatio: number;
  uniforms: IntroPointsUniforms;
}): IntroMorphSubsystem {
  const { poses, assembly, initialWidth, initialPointRatio, uniforms } = params;
  const maxPoints = poses.pointCount;

  const posAArr = new Float32Array(poses.positions[0]);
  const normAArr = new Float32Array(poses.normals[0]);
  const posBArr = new Float32Array(poses.positions[Math.min(1, poses.poseCount - 1)]);
  const normBArr = new Float32Array(poses.normals[Math.min(1, poses.poseCount - 1)]);

  const geometry = new BufferGeometry();
  const posAAttr = new BufferAttribute(posAArr, 3).setUsage(StaticDrawUsage);
  const normAAttr = new BufferAttribute(normAArr, 3).setUsage(StaticDrawUsage);
  const posBAttr = new BufferAttribute(posBArr, 3).setUsage(StaticDrawUsage);
  const normBAttr = new BufferAttribute(normBArr, 3).setUsage(StaticDrawUsage);
  const delayAttr = new BufferAttribute(poses.delays, 1).setUsage(StaticDrawUsage);

  geometry.setAttribute("position", posAAttr);
  geometry.setAttribute("aNormA", normAAttr);
  geometry.setAttribute("aPosB", posBAttr);
  geometry.setAttribute("aNormB", normBAttr);
  geometry.setAttribute("aDelay", delayAttr);

  const material = new ShaderMaterial({
    vertexShader: INTRO_POINTS_VERTEX_SHADER,
    fragmentShader: INTRO_POINTS_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    blending: NormalBlending,
    depthWrite: true,
    depthTest: true,
  });

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  assembly.add(points);

  let currentPair = 0;
  let tierMax = Math.min(
    maxPoints,
    initialWidth < MOBILE_BREAKPOINT_PX ? MOBILE_INTRO_POINTS : DESKTOP_INTRO_POINTS,
  );
  let pointRatio = Math.max(0.25, Math.min(1, initialPointRatio));

  const applyDrawRange = () => {
    const target = Math.max(
      MIN_INTRO_POINTS,
      Math.min(tierMax, Math.floor(tierMax * pointRatio)),
    );
    geometry.setDrawRange(0, Math.min(maxPoints, target));
  };
  applyDrawRange();

  let disposed = false;

  return {
    points,
    material,
    uniforms,
    setPosePair: (pairIndex: number) => {
      if (disposed) return;
      const clampedPair = Math.max(0, Math.min(poses.poseCount - 2, pairIndex));
      if (clampedPair === currentPair) return;
      currentPair = clampedPair;

      posAArr.set(poses.positions[clampedPair]);
      normAArr.set(poses.normals[clampedPair]);
      posBArr.set(poses.positions[clampedPair + 1]);
      normBArr.set(poses.normals[clampedPair + 1]);

      posAAttr.needsUpdate = true;
      normAAttr.needsUpdate = true;
      posBAttr.needsUpdate = true;
      normBAttr.needsUpdate = true;
    },
    syncPointTier: (viewportWidth: number) => {
      if (disposed) return;
      const nextMax = Math.min(
        maxPoints,
        viewportWidth < MOBILE_BREAKPOINT_PX ? MOBILE_INTRO_POINTS : DESKTOP_INTRO_POINTS,
      );
      if (nextMax === tierMax) return;
      tierMax = nextMax;
      applyDrawRange();
    },
    setPointRatio: (ratio: number) => {
      if (disposed) return;
      const clamped = Math.max(0.25, Math.min(1, ratio));
      if (clamped === pointRatio) return;
      pointRatio = clamped;
      applyDrawRange();
    },
    syncDepthWrite: (fade: number) => {
      if (disposed) return;
      material.depthWrite = fade >= 0.99;
    },
    getKnotHeight: () => poses.knotHeight,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      assembly.remove(points);
      geometry.dispose();
      material.dispose();
      clearCachedIntroPoses();
    },
  };
}

