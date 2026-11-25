import type {
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from "three";
import { KNOT_BASE_EULER } from "../math/heroThreeMath";
import {
  createMorphBufferJob,
  getCachedKnotToHeartMorphData,
  type MorphBufferJob,
} from "./heartGeometrySampler";
import { createMorphPointsView, getTargetPointCount } from "./morphPointsView";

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

function createIdleSliceScheduler(onSlice: () => boolean) {
  let idleHandle: { kind: "idle" | "timeout"; id: number } | null = null;

  const cancel = () => {
    if (!idleHandle) return;
    if (idleHandle.kind === "idle" && typeof window.cancelIdleCallback === "function") {
      window.cancelIdleCallback(idleHandle.id);
    } else {
      window.clearTimeout(idleHandle.id);
    }
    idleHandle = null;
  };

  const schedule = () => {
    if (idleHandle !== null) return;
    const runSlice = () => {
      idleHandle = null;
      if (onSlice()) schedule();
    };

    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(runSlice, { timeout: 120 });
      idleHandle = { kind: "idle", id };
    } else {
      const id = window.setTimeout(runSlice, 16);
      idleHandle = { kind: "timeout", id };
    }
  };

  return { schedule, cancel };
}

export function createMorphTierLoader({
  initialWidth,
  initialPointRatio = 1,
  pointsMorphUniform,
  ...viewDeps
}: MorphTierLoaderDeps) {
  const view = createMorphPointsView({ initialPointRatio, ...viewDeps });
  let activePointCount = getTargetPointCount(initialWidth);
  let morphJob: MorphBufferJob | null = null;
  let morphJobCount = 0;
  let isDisposed = false;

  const idleScheduler = createIdleSliceScheduler(() => {
    if (isDisposed || !morphJob) return false;
    const done = morphJob.step(4.5);
    if (!done) return true;
    morphJob = null;
    if (!isDisposed) view.attach(done);
    return false;
  });

  const prepareMorphTier = (pointCount: number, immediate: boolean) => {
    if (view.hasTier(pointCount)) return;

    if (immediate) {
      idleScheduler.cancel();
      const data =
        morphJob && morphJobCount === pointCount
          ? morphJob.finishSync()
          : getCachedKnotToHeartMorphData(pointCount, KNOT_BASE_EULER);
      if (morphJob && morphJobCount !== pointCount) {
        morphJob.dispose();
      }
      morphJob = null;
      if (!isDisposed) view.attach(data);
      return;
    }

    if (morphJob && morphJobCount === pointCount) {
      idleScheduler.schedule();
      return;
    }

    idleScheduler.cancel();
    morphJob?.dispose();
    morphJobCount = pointCount;
    morphJob = createMorphBufferJob(pointCount, KNOT_BASE_EULER);

    // Zero-cost cache hit finishes immediately; otherwise slice work across idle callbacks.
    const maybeCached = morphJob.step(0);
    if (maybeCached) {
      morphJob = null;
      if (!isDisposed) view.attach(maybeCached);
    } else {
      idleScheduler.schedule();
    }
  };

  return {
    syncPointTier: (width: number) => {
      const desiredCount = getTargetPointCount(width);
      if (desiredCount === activePointCount && (view.hasTier(desiredCount) || morphJob)) return;
      activePointCount = desiredCount;
      prepareMorphTier(desiredCount, pointsMorphUniform.value > 0.002);
    },
    setPointRatio: view.setPointRatio,
    setScaleDrawRatio: view.setScaleDrawRatio,
    ensureReadyForMorph: (pointsFade: number) => {
      if (pointsFade > 0.01 && (!view.isAttached() || !view.hasTier(activePointCount))) {
        prepareMorphTier(activePointCount, true);
      }
    },
    syncVisibility: view.syncVisibility,
    getKnotHeight: view.getKnotHeight,
    getActiveDrawRatio: view.getActiveDrawRatio,
    getPointStats: () => ({
      defaultPoints: activePointCount,
      activePoints: view.getActivePointsEstimate(activePointCount),
      isAttached: view.isAttached(),
    }),
    dispose: () => {
      isDisposed = true;
      idleScheduler.cancel();
      morphJob?.dispose();
      morphJob = null;
      view.dispose();
    },
  };
}
