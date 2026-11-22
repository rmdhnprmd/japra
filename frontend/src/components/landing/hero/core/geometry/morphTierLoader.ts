import {
  type BufferGeometry,
  type Group,
  type Mesh,
  type PerspectiveCamera,
  Points,
  type Scene,
  type ShaderMaterial,
  type WebGLRenderer,
} from "three";
import {
  createMorphBufferJob,
  getCachedKnotToHeartMorphData,
  type MorphBufferJob,
  type SampledMorphBuffers,
} from "./heartGeometrySampler";
import { KNOT_BASE_EULER } from "../math/heroThreeMath";
import { createBufferGeometryFromSampled, getTargetPointCount } from "./ribbonGeometry";

export type MorphTierLoaderDeps = {
  initialWidth: number;
  initialPointRatio?: number;
  assembly: Group;
  pointsMaterial: ShaderMaterial;
  pointsFadeUniform: { value: number };
  pointsMorphUniform: { value: number };
  pulseRingMesh: Mesh;
  pulseAlphaUniform: { value: number };
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  isContextLost: () => boolean;
};

export type MorphTierLoader = ReturnType<typeof createMorphTierLoader>;

export function createMorphTierLoader({
  initialWidth,
  initialPointRatio = 1,
  assembly,
  pointsMaterial,
  pointsFadeUniform,
  pointsMorphUniform,
  pulseRingMesh,
  pulseAlphaUniform,
  scene,
  camera,
  renderer,
  isContextLost,
}: MorphTierLoaderDeps) {
  let activePointCount = getTargetPointCount(initialWidth);
  let pointRatio = initialPointRatio;
  let scaleDrawRatio = 1;
  let pointsGeometry: BufferGeometry | null = null;
  let morphPoints: Points | null = null;
  let pointsTierCount = 0;
  let activeDrawCount = 0;
  let knotHeight = 3.8;
  let morphJob: MorphBufferJob | null = null;
  let morphJobCount = 0;
  let idleHandle: { kind: "idle" | "timeout"; id: number } | null = null;
  let isDisposed = false;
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

  const cancelIdleSampler = () => {
    if (!idleHandle) return;
    if (idleHandle.kind === "idle" && typeof window.cancelIdleCallback === "function") {
      window.cancelIdleCallback(idleHandle.id);
    } else {
      window.clearTimeout(idleHandle.id);
    }
    idleHandle = null;
  };

  const attachMorphData = (data: SampledMorphBuffers) => {
    if (isDisposed) return;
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

    // Pre-compile both particle & pulse ring shader programs during idle so morph & heartbeat have zero hitch.
    if (!programsWarmed && !isContextLost()) {
      programsWarmed = true;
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

    morphPoints.visible = pointsFadeUniform.value > 0.01;
    oldGeo?.dispose();
  };

  const scheduleMorphIdleSlice = () => {
    if (isDisposed || idleHandle !== null || !morphJob) return;
    const runSlice = () => {
      idleHandle = null;
      if (isDisposed || !morphJob) return;
      const done = morphJob.step(4.5);
      if (done) {
        morphJob = null;
        attachMorphData(done);
      } else {
        scheduleMorphIdleSlice();
      }
    };

    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(runSlice, { timeout: 120 });
      idleHandle = { kind: "idle", id };
    } else {
      const id = window.setTimeout(runSlice, 16);
      idleHandle = { kind: "timeout", id };
    }
  };

  const prepareMorphTier = (pointCount: number, immediate: boolean) => {
    if (pointsTierCount === pointCount && pointsGeometry) return;

    if (immediate) {
      cancelIdleSampler();
      const data =
        morphJob && morphJobCount === pointCount
          ? morphJob.finishSync()
          : getCachedKnotToHeartMorphData(pointCount, KNOT_BASE_EULER);
      if (morphJob && morphJobCount !== pointCount) {
        morphJob.dispose();
      }
      morphJob = null;
      attachMorphData(data);
      return;
    }

    if (morphJob && morphJobCount === pointCount) {
      scheduleMorphIdleSlice();
      return;
    }

    cancelIdleSampler();
    morphJob?.dispose();
    morphJobCount = pointCount;
    morphJob = createMorphBufferJob(pointCount, KNOT_BASE_EULER);

    // Zero-cost cache hit finishes immediately; otherwise slice work across idle callbacks.
    const maybeCached = morphJob.step(0);
    if (maybeCached) {
      morphJob = null;
      attachMorphData(maybeCached);
    } else {
      scheduleMorphIdleSlice();
    }
  };

  const syncPointTier = (width: number) => {
    const desiredCount = getTargetPointCount(width);
    if (desiredCount === activePointCount && (pointsTierCount === desiredCount || morphJob)) return;
    activePointCount = desiredCount;
    prepareMorphTier(desiredCount, pointsMorphUniform.value > 0.002);
  };

  const setPointRatio = (nextRatio: number) => {
    if (nextRatio === pointRatio) return;
    pointRatio = nextRatio;
    syncDrawRange();
  };

  const setScaleDrawRatio = (nextRatio: number) => {
    const quantized = Math.round(Math.max(0.5, Math.min(1, nextRatio)) * 50) / 50;
    if (quantized === scaleDrawRatio) return;
    scaleDrawRatio = quantized;
    syncDrawRange();
  };

  const ensureReadyForMorph = (pointsFade: number) => {
    if (pointsFade > 0.01 && (!morphPoints || pointsTierCount !== activePointCount)) {
      prepareMorphTier(activePointCount, true);
    }
  };

  const syncVisibility = (pointsFade: number): boolean => {
    const visible = pointsFade > 0.01;
    if (morphPoints) {
      morphPoints.visible = visible;
    }
    return visible && morphPoints !== null;
  };

  const dispose = () => {
    isDisposed = true;
    cancelIdleSampler();
    morphJob?.dispose();
    morphJob = null;
    pointsGeometry?.dispose();
    pointsGeometry = null;
    morphPoints = null;
  };

  return {
    syncPointTier,
    setPointRatio,
    setScaleDrawRatio,
    ensureReadyForMorph,
    syncVisibility,
    getKnotHeight: () => knotHeight,
    getPointStats: () => ({
      defaultPoints: activePointCount,
      activePoints: activeDrawCount || Math.round(activePointCount * pointRatio),
      isAttached: morphPoints !== null,
    }),
    dispose,
  };
}
