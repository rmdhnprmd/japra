import { centerHeartPositions } from "./taubinHeartSampler";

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

export function getMorphBufferCache(): Map<number, SampledMorphBuffers> {
  const g = globalThis as Record<symbol, Map<number, SampledMorphBuffers> | undefined>;
  if (!g[MORPH_CACHE_KEY]) {
    g[MORPH_CACHE_KEY] = new Map<number, SampledMorphBuffers>();
  }
  return g[MORPH_CACHE_KEY]!;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type MorphRawArrays = {
  knotPositions: Float32Array;
  knotNormals: Float32Array;
  heartPositions: Float32Array;
  heartNormals: Float32Array;
  delays: Float32Array;
};

export function allocateMorphRawArrays(pointCount: number): MorphRawArrays {
  return {
    knotPositions: new Float32Array(pointCount * 3),
    knotNormals: new Float32Array(pointCount * 3),
    heartPositions: new Float32Array(pointCount * 3),
    heartNormals: new Float32Array(pointCount * 3),
    delays: new Float32Array(pointCount),
  };
}

/** Centers heart points, matches raw knot height, and stores the result in the global morph cache. */
export function finalizeAndCacheMorphBuffers(
  pointCount: number,
  arrays: MorphRawArrays,
  knotMinY: number,
  knotMaxY: number,
  sumX: number,
  sumY: number,
  sumZ: number,
): SampledMorphBuffers {
  const knotHeight = Math.max(0.5, knotMaxY - knotMinY);
  const rawHeartHeight = centerHeartPositions(arrays.heartPositions, pointCount, sumX, sumY, sumZ);
  const heightScale = knotHeight / rawHeartHeight;
  for (let i = 0; i < arrays.heartPositions.length; i++) {
    arrays.heartPositions[i] *= heightScale;
  }

  const buffers: SampledMorphBuffers = {
    pointCount,
    ...arrays,
    knotHeight,
  };
  getMorphBufferCache().set(pointCount, buffers);
  return buffers;
}
