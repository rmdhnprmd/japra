/**
 * Zero-Three.js binary loader/decoder for `/models/intro-morph-poses.bin`.
 * Kept strictly free of WebGL/Three imports so client components can eagerly preload
 * the binary without pulling `three` into the initial JS bundle.
 */
const INTRO_MORPH_URL = "/models/intro-morph-poses.bin";
const HEADER_BYTES = 32;

export type UnpackedIntroPoses = {
  poseCount: number;
  pointCount: number;
  knotHeight: number;
  delays: Float32Array;
  positions: Float32Array[];
  normals: Float32Array[];
};

let cachedPoses: UnpackedIntroPoses | null = null;
let inflightLoad: Promise<UnpackedIntroPoses | null> | null = null;

function decodeIntroPosesBinary(buffer: ArrayBuffer): UnpackedIntroPoses {
  if (buffer.byteLength < HEADER_BYTES) {
    throw new Error("Intro morph binary truncated");
  }
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "JPRM") {
    throw new Error(`Invalid intro morph header magic: ${magic}`);
  }
  const version = view.getUint32(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported intro morph binary version: ${version}`);
  }

  const poseCount = view.getUint32(8, true);
  const pointCount = view.getUint32(12, true);
  const knotHeight = view.getFloat32(16, true);
  const maxExtent = view.getFloat32(20, true);

  const delaysBytes = pointCount;
  const posBytes = poseCount * pointCount * 3 * 2;
  const normBytes = poseCount * pointCount * 3;
  const expectedTotal = HEADER_BYTES + delaysBytes + posBytes + normBytes;
  if (buffer.byteLength < expectedTotal) {
    throw new Error("Intro morph binary size mismatch");
  }

  const delayU8 = new Uint8Array(buffer, HEADER_BYTES, pointCount);
  const delays = new Float32Array(pointCount);
  for (let i = 0; i < pointCount; i++) {
    delays[i] = delayU8[i] / 255;
  }

  const posI16 = new Int16Array(buffer, HEADER_BYTES + delaysBytes, poseCount * pointCount * 3);
  const normI8 = new Int8Array(
    buffer,
    HEADER_BYTES + delaysBytes + posBytes,
    poseCount * pointCount * 3,
  );

  const invPosScale = maxExtent / 32767;
  const invNormScale = 1 / 127;

  const positions: Float32Array[] = [];
  const normals: Float32Array[] = [];
  const stride = pointCount * 3;

  for (let p = 0; p < poseCount; p++) {
    const pArr = new Float32Array(stride);
    const nArr = new Float32Array(stride);
    const base = p * stride;
    for (let k = 0; k < stride; k++) {
      pArr[k] = posI16[base + k] * invPosScale;
      nArr[k] = normI8[base + k] * invNormScale;
    }
    positions.push(pArr);
    normals.push(nArr);
  }

  return { poseCount, pointCount, knotHeight, delays, positions, normals };
}

/** Eagerly downloads & decodes `/models/intro-morph-poses.bin` once; fails safely to `null`. */
export function preloadIntroMorphBinary(): Promise<UnpackedIntroPoses | null> {
  if (cachedPoses) return Promise.resolve(cachedPoses);
  if (inflightLoad) return inflightLoad;

  inflightLoad = fetch(INTRO_MORPH_URL, { credentials: "same-origin" })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      cachedPoses = decodeIntroPosesBinary(buf);
      return cachedPoses;
    })
    .catch(() => {
      inflightLoad = null;
      return null;
    });

  return inflightLoad;
}

export function getCachedIntroPoses(): UnpackedIntroPoses | null {
  return cachedPoses;
}

export function clearCachedIntroPoses(): void {
  cachedPoses = null;
  inflightLoad = null;
}

