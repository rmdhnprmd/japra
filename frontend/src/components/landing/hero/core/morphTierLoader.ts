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
} from "../heartGeometrySampler";
import { KNOT_BASE_EULER } from "./heroCoreMath";
import { createBufferGeometryFromSampled, getTargetPointCount } from "./ribbonGeometry";

type MorphTierLoaderDeps = {
  initialWidth: number;
  assembly: Group;
  pointsMaterial: ShaderMaterial;
  pointsFadeUniform: { value: number };
  pointsMorphUniform: { value: number };
  pulseRingMesh: Mesh;
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  isContextLost: () => boolean;
};

export function createMorphTierLoader({
  initialWidth,
  assembly,
  pointsMaterial,
  pointsFadeUniform,
  pointsMorphUniform,
  pulseRingMesh,
  scene,
  camera,
  renderer,
  isContextLost,
}: MorphTierLoaderDeps) {
  let activePointCount = getTargetPointCount(initialWidth);
  let pointsGeometry: BufferGeometry | null = null;
  let morphPoints: Points | null = null;
  let pointsTierCount = 0;
  let knotHeight = 3.8;
  let morphJob: MorphBufferJob | null = null;
  let morphJobCount = 0;
  let idleHandle: { kind: "idle" | "timeout"; id: number } | null = null;
  let isDisposed = false;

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
    pulseRingMesh.scale.setScalar(knotHeight * 2.15);

    if (!morphPoints) {
      morphPoints = new Points(pointsGeometry, pointsMaterial);
      morphPoints.frustumCulled = false;
      morphPoints.renderOrder = 2;
      assembly.add(morphPoints);

      // Pre-compile particle shaders during idle so morph start has zero compile hitch
      if (!isContextLost()) {
        const prevFade = pointsFadeUniform.value;
        pointsFadeUniform.value = 0;
        morphPoints.visible = true;
        renderer.compile(scene, camera);
        pointsFadeUniform.value = prevFade;
      }
      morphPoints.visible = pointsFadeUniform.value > 0.01;
    } else {
      morphPoints.geometry = pointsGeometry;
    }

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

    // Zero-cost cache hit finishes immediately; otherwise slice work across idle callbacks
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

  const ensureReadyForMorph = (pointsFade: number) => {
    if (pointsFade > 0.01 && (!morphPoints || pointsTierCount !== activePointCount)) {
      prepareMorphTier(activePointCount, true);
    }
  };

  const syncVisibility = (pointsFade: number) => {
    if (morphPoints) {
      morphPoints.visible = pointsFade > 0.01;
    }
  };

  const dispose = () => {
    isDisposed = true;
    cancelIdleSampler();
    morphJob?.dispose();
    morphJob = null;
    pointsGeometry?.dispose();
  };

  return {
    syncPointTier,
    ensureReadyForMorph,
    syncVisibility,
    getKnotHeight: () => knotHeight,
    dispose,
  };
}

