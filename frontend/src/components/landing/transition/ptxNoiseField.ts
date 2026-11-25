import { PTX_CONFIG, type PtxScalarField } from "./ptxTypes";

/**
 * 2D 3-Octave Rotated fBm Scalar Field & Zero-Allocation Marching Squares SVG Contour Extractor.
 * Faithfully implements Melon Studio's organic burn contour mathematics (module 49442):
 * - Normalizes noise space by `min(w, h)` so narrow mobile portrait viewports and wide desktop
 *   monitors exhibit identical wave curvature and physical detail density.
 * - Pre-allocates and reuses TypedArrays across transitions to avoid GC pauses.
 */

let cachedFieldBuffer = new Float32Array(0);
let cachedPackedBuffer = new Uint8Array(0);
let cachedLastField: PtxScalarField | null = null;

// Marching Squares reuse tables (chained segment graph)
let headOut = new Int32Array(0);
let secondOut = new Int32Array(0);
let outCount = new Uint8Array(0);
let visitedEdge = new Uint8Array(0);
let segFrom = new Int32Array(0);
let segTo = new Int32Array(0);
let vertX = new Float32Array(0);
let vertY = new Float32Array(0);
let paddedField = new Float32Array(0);

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** 3-octave fBm with 2D rotation matrix [1.6, -1.2; 1.2, 1.6] */
function fbm3(x: number, y: number): number {
  let v = 0;
  let amp = 0.5;
  let cx = x;
  let cy = y;
  for (let i = 0; i < 3; i++) {
    v += amp * vnoise(cx, cy);
    const nx = 1.6 * cx - 1.2 * cy;
    const ny = 1.2 * cx + 1.6 * cy;
    cx = nx;
    cy = ny;
    amp *= 0.5;
  }
  return v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes (or returns cached) 2D organic scalar distance field + 16-bit RG packed texture
 * for the given viewport dimensions and normalized click origin `(originX, originY)`.
 */
export function computePtxScalarField(
  w: number,
  h: number,
  originX: number,
  originY: number,
): PtxScalarField {
  const cell = PTX_CONFIG.cell;
  if (
    cachedLastField &&
    cachedLastField.w === w &&
    cachedLastField.h === h &&
    Math.abs(cachedLastField.originX - originX) < 0.002 &&
    Math.abs(cachedLastField.originY - originY) < 0.002
  ) {
    return cachedLastField;
  }

  const gx = Math.ceil(w / cell) + 3;
  const gy = Math.ceil(h / cell) + 3;
  const total = gx * gy;

  if (cachedFieldBuffer.length < total) {
    cachedFieldBuffer = new Float32Array(total);
    cachedPackedBuffer = new Uint8Array(total * 4);
  }

  const field = cachedFieldBuffer.subarray(0, total);
  const packedRgba = cachedPackedBuffer.subarray(0, total * 4);

  const shortSide = Math.max(1, Math.min(w, h));
  const cx = (originX * w) / shortSide;
  const cy = (originY * h) / shortSide;
  const warpAmp = PTX_CONFIG.burn.warp;

  let min = Infinity;
  let max = -Infinity;

  for (let iy = 0; iy < gy; iy++) {
    const py = ((iy - 1) * cell) / shortSide;
    const rowOffset = iy * gx;
    for (let ix = 0; ix < gx; ix++) {
      const px = ((ix - 1) * cell) / shortSide;
      let dist = Math.hypot(px - cx, py - cy);

      const m = (fbm3(1.15 * px + 3.1 * cx, 1.15 * py + 3.1 * cy) - 0.5) * 2.4;
      const e = vnoise(6 * px - 5 * cx, 6 * py - 5 * cy) - 0.5;
      const originSmooth = smoothstep(0, 0.35, dist);

      dist += (m * warpAmp + 0.03 * e) * originSmooth;
      field[rowOffset + ix] = dist;

      if (dist < min) min = dist;
      if (dist > max) max = dist;
    }
  }

  const span = Math.max(1e-5, max - min);
  for (let i = 0; i < total; i++) {
    const norm = Math.max(0, Math.min(1, (field[i] - min) / span));
    const q16 = Math.round(norm * 65535);
    const pIdx = i * 4;
    packedRgba[pIdx] = (q16 >>> 8) & 0xff;
    packedRgba[pIdx + 1] = q16 & 0xff;
    packedRgba[pIdx + 2] = 0;
    packedRgba[pIdx + 3] = 255;
  }

  cachedLastField = {
    w,
    h,
    gx,
    gy,
    cell,
    min,
    max,
    originX,
    originY,
    field,
    packedRgba,
  };

  return cachedLastField;
}

/**
 * Marching Squares contour segment lookup table.
 * Corner bits: 1 = TL (x0,y0), 2 = TR (x1,y0), 4 = BR (x1,y1), 8 = BL (x0,y1).
 * Edges: 0 = Top, 1 = Right, 2 = Bottom, 3 = Left.
 * Each entry is flat pairs of `[fromEdge, toEdge]` orienting positive interior to the right/clockwise.
 */
const MS_EDGES: readonly (readonly number[])[] = [
  [],
  [3, 0],
  [0, 1],
  [3, 1],
  [1, 2],
  [3, 2, 1, 0],
  [0, 2],
  [3, 2],
  [2, 3],
  [2, 0],
  [0, 3, 2, 1],
  [2, 1],
  [1, 3],
  [1, 0],
  [0, 3],
  [],
];

function ensureMsBuffers(gx: number, gy: number) {
  const maxVerts = 2 * gx * gy + 8;
  const maxSegs = 2 * gx * gy + 8;

  if (headOut.length < maxVerts) {
    headOut = new Int32Array(maxVerts);
    secondOut = new Int32Array(maxVerts);
    outCount = new Uint8Array(maxVerts);
    vertX = new Float32Array(maxVerts);
    vertY = new Float32Array(maxVerts);
  }
  if (segFrom.length < maxSegs) {
    segFrom = new Int32Array(maxSegs);
    segTo = new Int32Array(maxSegs);
    visitedEdge = new Uint8Array(maxSegs);
  }
  if (paddedField.length < gx * gy) {
    paddedField = new Float32Array(gx * gy);
  }
}

/**
 * Extracts closed polygon loops for `level - field[i] > 0` via Marching Squares
 * and formats them as an SVG `clip-path: path(evenodd, "...")` string for `::view-transition-new(root)`.
 * By clamping the 1-cell outer border of the padded grid to `level + 1e3` (always exterior),
 * every contour loop that reaches the viewport edge automatically closes cleanly along the padded frame!
 */
export function extractMarchingSquaresClipPath(
  scalar: PtxScalarField,
  level: number,
): string {
  const { field, gx, gy, cell, w, h } = scalar;

  if (level <= scalar.min - 0.065) {
    return 'path(evenodd, "M0 0Z")';
  }
  if (level >= scalar.max + 0.008) {
    return `path(evenodd, "M-8 -8L${w + 8} -8L${w + 8} ${h + 8}L-8 ${h + 8}Z")`;
  }

  ensureMsBuffers(gx, gy);
  const total = gx * gy;
  const pField = paddedField.subarray(0, total);
  pField.set(field);

  // Force outer 1-cell border ring of the padded grid to be outside (> level)
  // Since the grid already extends 1 cell (-8px) before (0,0) and 2 cells (+16px) past (w,h),
  // clamping the outermost ring guarantees 100% closed topological loops with zero open chains!
  const exteriorVal = level + 1000;
  const lastRow = (gy - 1) * gx;
  for (let ix = 0; ix < gx; ix++) {
    pField[ix] = exteriorVal;
    pField[lastRow + ix] = exteriorVal;
  }
  for (let iy = 1; iy < gy - 1; iy++) {
    const r = iy * gx;
    pField[r] = exteriorVal;
    pField[r + gx - 1] = exteriorVal;
  }

  const vOffset = gx * gy;
  const totalVerts = 2 * vOffset;
  outCount.subarray(0, totalVerts).fill(0);

  let segCount = 0;

  function addDirectedSegment(u: number, v: number) {
    const idx = segCount++;
    segFrom[idx] = u;
    segTo[idx] = v;
    visitedEdge[idx] = 0;
    const c = outCount[u];
    if (c === 0) {
      headOut[u] = idx;
      outCount[u] = 1;
    } else if (c === 1) {
      secondOut[u] = idx;
      outCount[u] = 2;
    }
  }

  for (let iy = 0; iy < gy - 1; iy++) {
    const row0 = iy * gx;
    const row1 = (iy + 1) * gx;
    const y0 = (iy - 1) * cell;
    const y1 = y0 + cell;

    for (let ix = 0; ix < gx - 1; ix++) {
      const v0 = level - pField[row0 + ix];
      const v1 = level - pField[row0 + ix + 1];
      const v2 = level - pField[row1 + ix + 1];
      const v3 = level - pField[row1 + ix];

      let mask = 0;
      if (v0 > 0) mask |= 1;
      if (v1 > 0) mask |= 2;
      if (v2 > 0) mask |= 4;
      if (v3 > 0) mask |= 8;

      if (mask === 0 || mask === 15) continue;

      const x0 = (ix - 1) * cell;
      const x1 = x0 + cell;

      // Edge 0: Top horizontal (row0 + ix)
      const eTop = row0 + ix;
      if ((mask & 1) !== ((mask >> 1) & 1)) {
        const t = v0 / (v0 - v1);
        vertX[eTop] = x0 + t * cell;
        vertY[eTop] = y0;
      }
      // Edge 1: Right vertical (vOffset + row0 + ix + 1)
      const eRight = vOffset + row0 + ix + 1;
      if (((mask >> 1) & 1) !== ((mask >> 2) & 1)) {
        const t = v1 / (v1 - v2);
        vertX[eRight] = x1;
        vertY[eRight] = y0 + t * cell;
      }
      // Edge 2: Bottom horizontal (row1 + ix)
      const eBottom = row1 + ix;
      if (((mask >> 3) & 1) !== ((mask >> 2) & 1)) {
        const t = v3 / (v3 - v2);
        vertX[eBottom] = x0 + t * cell;
        vertY[eBottom] = y1;
      }
      // Edge 3: Left vertical (vOffset + row0 + ix)
      const eLeft = vOffset + row0 + ix;
      if ((mask & 1) !== ((mask >> 3) & 1)) {
        const t = v0 / (v0 - v3);
        vertX[eLeft] = x0;
        vertY[eLeft] = y0 + t * cell;
      }

      const edgeIds = [eTop, eRight, eBottom, eLeft];
      const pairs = MS_EDGES[mask];
      for (let p = 0; p < pairs.length; p += 2) {
        addDirectedSegment(edgeIds[pairs[p]], edgeIds[pairs[p + 1]]);
      }
    }
  }

  if (segCount === 0) {
    return 'path(evenodd, "M0 0Z")';
  }

  const chunks: string[] = [];

  for (let s = 0; s < segCount; s++) {
    if (visitedEdge[s] !== 0) continue;
    visitedEdge[s] = 1;
    const u0 = segFrom[s];
    let curr = segTo[s];
    let path = `M${vertX[u0].toFixed(1)} ${vertY[u0].toFixed(1)}L${vertX[curr].toFixed(1)} ${vertY[curr].toFixed(1)}`;
    let guard = 0;

    while (curr !== u0 && guard++ < segCount + 4) {
      const c = outCount[curr];
      let nextSeg = -1;
      if (c >= 1 && visitedEdge[headOut[curr]] === 0) {
        nextSeg = headOut[curr];
      } else if (c >= 2 && visitedEdge[secondOut[curr]] === 0) {
        nextSeg = secondOut[curr];
      }
      if (nextSeg === -1) break;
      visitedEdge[nextSeg] = 1;
      curr = segTo[nextSeg];
      path += `L${vertX[curr].toFixed(1)} ${vertY[curr].toFixed(1)}`;
    }

    path += "Z";
    chunks.push(path);
  }

  if (chunks.length === 0) {
    return 'path(evenodd, "M0 0Z")';
  }

  return `path(evenodd, "${chunks.join("")}")`;
}
