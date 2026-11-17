import {
  type Euler,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { buildStaticKnotMeshGeometry } from "./core/staticKnotGeometry";
import {
  centerHeartPositions,
  heartF,
  sampleHeartPoints,
  sampleSingleHeartPointAt,
} from "./core/taubinHeartSampler";

export { heartF, sampleHeartPoints };

export type SampledMorphBuffers = {
  pointCount: number;
  knotPositions: Float32Array;
  knotNormals: Float32Array;
  heartPositions: Float32Array;
  heartNormals: Float32Array;
  delays: Float32Array;
  knotHeight: number;
};

const MORPH_CACHE_KEY = Symbol.for("japra.heroMorphBufferCache");

function getMorphBufferCache(): Map<number, SampledMorphBuffers> {
  const g = globalThis as Record<symbol, Map<number, SampledMorphBuffers> | undefined>;
  if (!g[MORPH_CACHE_KEY]) {
    g[MORPH_CACHE_KEY] = new Map<number, SampledMorphBuffers>();
  }
  return g[MORPH_CACHE_KEY]!;
}

const morphBufferCache = getMorphBufferCache();

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  const staticKnotGeo = buildStaticKnotMeshGeometry();
  const dummyMat = new MeshBasicMaterial();
  const tempKnotMesh = new Mesh(staticKnotGeo, dummyMat);
  const sampler = new MeshSurfaceSampler(tempKnotMesh).build();

  const knotPositions = new Float32Array(pointCount * 3);
  const knotNormals = new Float32Array(pointCount * 3);
  const heartPositions = new Float32Array(pointCount * 3);
  const heartNormals = new Float32Array(pointCount * 3);
  const delays = new Float32Array(pointCount);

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

      const [hx, hy, hz] = sampleSingleHeartPointAt(index, rng, heartPositions, heartNormals);
      sumX += hx;
      sumY += hy;
      sumZ += hz;
    }
  };

  const finalize = (): SampledMorphBuffers => {
    if (finalized) return finalized;
    disposeTemp();

    const knotHeight = Math.max(0.5, knotMaxY - knotMinY);
    const rawHeartHeight = centerHeartPositions(heartPositions, pointCount, sumX, sumY, sumZ);
    const heightScale = knotHeight / rawHeartHeight;
    for (let i = 0; i < heartPositions.length; i++) {
      heartPositions[i] *= heightScale;
    }

    finalized = {
      pointCount,
      knotPositions,
      knotNormals,
      heartPositions,
      heartNormals,
      delays,
      knotHeight,
    };
    morphBufferCache.set(pointCount, finalized);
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

  return {
    step,
    finishSync,
    dispose: disposeTemp,
  };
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
