import {
  type Euler,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import {
  allocateMorphRawArrays,
  createSeededRng,
  finalizeAndCacheMorphBuffers,
  getMorphBufferCache,
  type SampledMorphBuffers,
} from "./morphBufferHelpers";
import { buildStaticKnotMeshGeometry } from "./ribbonGeometry";
import {
  createStratifiedHeartPointSampler,
  heartF,
  sampleHeartPoints,
} from "./taubinHeartSampler";

export { heartF, sampleHeartPoints, type SampledMorphBuffers };

const morphBufferCache = getMorphBufferCache();

export type MorphBufferJob = {
  /** Advances sampling up to `budgetMs`; returns buffers once complete, or `null` if more work remains. */
  step: (budgetMs?: number) => SampledMorphBuffers | null;
  /** Completes all remaining points synchronously and caches the result. */
  finishSync: () => SampledMorphBuffers;
  /** Disposes any temporary sampling geometry if aborted before completion. */
  dispose: () => void;
};

/**
 * Creates a progressive, time-sliced sampler job so 15k-40k point buffers can be built across
 * idle slices without blocking initial paint, while still supporting instant sync completion.
 */
export function createMorphBufferJob(
  pointCount: number,
  knotBaseEuler: Euler,
): MorphBufferJob {
  const cached = morphBufferCache.get(pointCount);
  if (cached) {
    return {
      step: () => cached,
      finishSync: () => cached,
      dispose: () => {},
    };
  }

  const rng = createSeededRng(0x4a415052 + pointCount);
  const sampleHeartPoint = createStratifiedHeartPointSampler(pointCount, rng);
  const staticKnotGeo = buildStaticKnotMeshGeometry();
  const dummyMat = new MeshBasicMaterial();
  const sampler = new MeshSurfaceSampler(new Mesh(staticKnotGeo, dummyMat)).build();

  const arrays = allocateMorphRawArrays(pointCount);
  const knotQuat = new Quaternion().setFromEuler(knotBaseEuler);
  const tmpPos = new Vector3();
  const tmpNorm = new Vector3();

  let index = 0;
  let knotMinY = Infinity;
  let knotMaxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let finalized: SampledMorphBuffers | null = null;
  let tempDisposed = false;

  const disposeTemp = () => {
    if (tempDisposed) return;
    tempDisposed = true;
    staticKnotGeo.dispose();
    dummyMat.dispose();
  };

  const sampleBatch = (endIdx: number) => {
    const { knotPositions, knotNormals, heartPositions, heartNormals, delays } = arrays;
    for (; index < endIdx; index++) {
      sampler.sample(tmpPos, tmpNorm);
      tmpPos.applyQuaternion(knotQuat);
      tmpNorm.applyQuaternion(knotQuat).normalize();

      const offset = index * 3;
      knotPositions[offset] = tmpPos.x;
      knotPositions[offset + 1] = tmpPos.y;
      knotPositions[offset + 2] = tmpPos.z;
      knotNormals[offset] = tmpNorm.x;
      knotNormals[offset + 1] = tmpNorm.y;
      knotNormals[offset + 2] = tmpNorm.z;
      delays[index] = rng();

      if (tmpPos.y < knotMinY) knotMinY = tmpPos.y;
      if (tmpPos.y > knotMaxY) knotMaxY = tmpPos.y;

      const [hx, hy, hz] = sampleHeartPoint(index, heartPositions, heartNormals);
      sumX += hx;
      sumY += hy;
      sumZ += hz;
    }
  };

  const finalize = (): SampledMorphBuffers => {
    if (finalized) return finalized;
    disposeTemp();
    finalized = finalizeAndCacheMorphBuffers(
      pointCount,
      arrays,
      knotMinY,
      knotMaxY,
      sumX,
      sumY,
      sumZ,
    );
    return finalized;
  };

  const step = (budgetMs = 5): SampledMorphBuffers | null => {
    if (finalized) return finalized;
    if (tempDisposed || budgetMs <= 0) return null;

    const startMs = performance.now();
    const chunkSize = 1024;
    while (index < pointCount) {
      sampleBatch(Math.min(pointCount, index + chunkSize));
      if (performance.now() - startMs >= budgetMs) break;
    }
    return index >= pointCount ? finalize() : null;
  };

  const finishSync = (): SampledMorphBuffers => {
    if (finalized) return finalized;
    sampleBatch(pointCount);
    return finalize();
  };

  return { step, finishSync, dispose: disposeTemp };
}

/**
 * Returns cached 1:1 paired knot & normalized-height heart particle buffers for `pointCount`.
 * Temporary sampling knot mesh/geometry is disposed immediately after building the cache.
 */
export function getCachedKnotToHeartMorphData(
  pointCount: number,
  knotBaseEuler: Euler,
): SampledMorphBuffers {
  return createMorphBufferJob(pointCount, knotBaseEuler).finishSync();
}
