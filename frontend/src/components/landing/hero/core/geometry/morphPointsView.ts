import {
  BufferAttribute,
  BufferGeometry,
  type Group,
  type Mesh,
  type PerspectiveCamera,
  Points,
  type Scene,
  type ShaderMaterial,
  StaticDrawUsage,
  type WebGLRenderer,
} from "three";
import { BRIDGE_HEART_3D } from "../../../content/bridgeContent";
import { MOBILE_BREAKPOINT_PX } from "../math/heroCoreMath";
import type { SampledMorphBuffers } from "./morphBufferHelpers";

export function getTargetPointCount(viewportWidth: number): number {
  return viewportWidth < MOBILE_BREAKPOINT_PX
    ? BRIDGE_HEART_3D.mobilePointCount
    : BRIDGE_HEART_3D.desktopPointCount;
}

export function createBufferGeometryFromSampled(data: SampledMorphBuffers): BufferGeometry {
  const geo = new BufferGeometry();
  const knotPosAttr = new BufferAttribute(data.knotPositions, 3).setUsage(StaticDrawUsage);
  geo.setAttribute("position", knotPosAttr);
  geo.setAttribute("aPosKnot", knotPosAttr);
  geo.setAttribute("aNormKnot", new BufferAttribute(data.knotNormals, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aPosHeart", new BufferAttribute(data.heartPositions, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aNormHeart", new BufferAttribute(data.heartNormals, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aDelay", new BufferAttribute(data.delays, 1).setUsage(StaticDrawUsage));
  return geo;
}

function warmMorphShaderPrograms(params: {
  morphPoints: Points;
  pulseRingMesh: Mesh;
  pointsFadeUniform: { value: number };
  pulseAlphaUniform: { value: number };
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
}): void {
  const {
    morphPoints,
    pulseRingMesh,
    pointsFadeUniform,
    pulseAlphaUniform,
    scene,
    camera,
    renderer,
  } = params;

  const prevPointsFade = pointsFadeUniform.value;
  const prevPulseAlpha = pulseAlphaUniform.value;
  const prevPulseVisible = pulseRingMesh.visible;

  pointsFadeUniform.value = 0;
  pulseAlphaUniform.value = 0;
  morphPoints.visible = true;
  pulseRingMesh.visible = true;
  renderer.compile(scene, camera);

  pointsFadeUniform.value = prevPointsFade;
  pulseAlphaUniform.value = prevPulseAlpha;
  pulseRingMesh.visible = prevPulseVisible;
}

export type MorphPointsViewDeps = {
  initialPointRatio: number;
  assembly: Group;
  pointsMaterial: ShaderMaterial;
  pointsFadeUniform: { value: number };
  pulseRingMesh: Mesh;
  pulseAlphaUniform: { value: number };
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  isContextLost: () => boolean;
};

/** Owns the Bridge 3D `Points` mesh, buffer swap, draw-range scaling, shader warm-up, and disposal. */
export function createMorphPointsView(deps: MorphPointsViewDeps) {
  const {
    initialPointRatio,
    assembly,
    pointsMaterial,
    pointsFadeUniform,
    pulseRingMesh,
    pulseAlphaUniform,
    scene,
    camera,
    renderer,
    isContextLost,
  } = deps;

  let pointRatio = initialPointRatio;
  let scaleDrawRatio = 1;
  let pointsGeometry: BufferGeometry | null = null;
  let morphPoints: Points | null = null;
  let pointsTierCount = 0;
  let activeDrawCount = 0;
  let knotHeight = 3.8;
  let programsWarmed = false;

  const syncDrawRange = () => {
    if (!pointsGeometry || pointsTierCount <= 0) {
      activeDrawCount = 0;
      return;
    }
    const clampedAdaptive = Math.max(0.5, Math.min(1, pointRatio));
    const clampedScale = Math.max(0.5, Math.min(1, scaleDrawRatio));
    const combinedRatio = Math.max(0.45, Math.min(1, clampedAdaptive * clampedScale));
    const nextDrawCount = Math.max(1, Math.round(pointsTierCount * combinedRatio));
    if (nextDrawCount !== activeDrawCount) {
      activeDrawCount = nextDrawCount;
      pointsGeometry.setDrawRange(0, activeDrawCount);
    }
  };

  return {
    attach: (data: SampledMorphBuffers) => {
      const oldGeo = pointsGeometry;
      pointsGeometry = createBufferGeometryFromSampled(data);
      pointsTierCount = data.pointCount;
      knotHeight = data.knotHeight;
      syncDrawRange();
      pulseRingMesh.scale.setScalar(knotHeight * 2.15);

      if (!morphPoints) {
        morphPoints = new Points(pointsGeometry, pointsMaterial);
        morphPoints.frustumCulled = false;
        morphPoints.renderOrder = 2;
        assembly.add(morphPoints);
      } else {
        morphPoints.geometry = pointsGeometry;
      }

      if (!programsWarmed && !isContextLost()) {
        programsWarmed = true;
        warmMorphShaderPrograms({
          morphPoints,
          pulseRingMesh,
          pointsFadeUniform,
          pulseAlphaUniform,
          scene,
          camera,
          renderer,
        });
      }

      morphPoints.visible = pointsFadeUniform.value > 0.01;
      oldGeo?.dispose();
    },
    hasTier: (pointCount: number) => pointsTierCount === pointCount && pointsGeometry !== null,
    isAttached: () => morphPoints !== null,
    setPointRatio: (nextRatio: number) => {
      if (nextRatio === pointRatio) return;
      pointRatio = nextRatio;
      syncDrawRange();
    },
    setScaleDrawRatio: (nextRatio: number) => {
      const quantized = Math.round(Math.max(0.5, Math.min(1, nextRatio)) * 50) / 50;
      if (quantized === scaleDrawRatio) return;
      scaleDrawRatio = quantized;
      syncDrawRange();
    },
    syncVisibility: (pointsFade: number): boolean => {
      const visible = pointsFade > 0.01;
      if (morphPoints) {
        morphPoints.visible = visible;
      }
      return visible && morphPoints !== null;
    },
    getKnotHeight: () => knotHeight,
    getActiveDrawRatio: () =>
      pointsTierCount > 0 && activeDrawCount > 0 ? activeDrawCount / pointsTierCount : 1,
    getActivePointsEstimate: (defaultPoints: number) =>
      activeDrawCount || Math.round(defaultPoints * pointRatio),
    dispose: () => {
      pointsGeometry?.dispose();
      pointsGeometry = null;
      morphPoints = null;
    },
  };
}

