import { BufferAttribute, BufferGeometry } from "three";
import { TWO_PI } from "../math/heroCoreMath";

const STATIC_U_SEGMENTS = 144;
const STATIC_V_SEGMENTS = 24;

// Keep synced with t=0 `buildKnotSpine` / `buildRibbonFrame` in `./knotShaders.ts`.
function evalKnotSpineStatic(u: number): [number, number, number, number, number] {
  const phi = 2.0 * u + 0.3 * Math.sin(u) + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u + 0.34 * Math.sin(u);
  const rMod = 1.52 + 0.58 * Math.cos(q) + 0.16 * Math.sin(2.0 * u);

  const px = rMod * Math.cos(phi) * 1.14 + 0.18 * Math.sin(u);
  const py = rMod * Math.sin(phi) * 1.04;
  const pz = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [px, py, pz, phi, q];
}

function evalStaticRibbonPoint(u: number, v: number): [number, number, number] {
  const du = 0.004;
  const [cx, cy, cz, phi0, q0] = evalKnotSpineStatic(u);
  const [px, py, pz] = evalKnotSpineStatic(u + du);
  const [nxSpine, nySpine, nzSpine] = evalKnotSpineStatic(u - du);

  let tx = px - nxSpine;
  let ty = py - nySpine;
  let tz = pz - nzSpine;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  const rx = Math.cos(phi0);
  const ry = Math.sin(phi0);
  const rz = 0;

  let nbx = ty * rz - tz * ry;
  let nby = tz * rx - tx * rz;
  let nbz = tx * ry - ty * rx;
  const nbLen = Math.hypot(nbx, nby, nbz) || 1;
  nbx /= nbLen;
  nby /= nbLen;
  nbz /= nbLen;

  const bbx = nby * tz - nbz * ty;
  const bby = nbz * tx - nbx * tz;
  const bbz = nbx * ty - nby * tx;

  const tw = 2.0 * u + 0.65 * Math.sin(u) + 0.34 * Math.sin(3.0 * u);
  const ct = Math.cos(tw);
  const st = Math.sin(tw);

  const nrx = nbx * ct + bbx * st;
  const nry = nby * ct + bby * st;
  const nrz = nbz * ct + bbz * st;

  const brx = -nbx * st + bbx * ct;
  const bry = -nby * st + bby * ct;
  const brz = -nbz * st + bbz * ct;

  const outerMask = 0.5 + 0.5 * Math.cos(q0);
  const swell = 0.2 + 0.28 * outerMask + 0.05 * Math.sin(2.0 * u);
  const wRad = swell * (1.22 + 0.16 * Math.sin(2.0 * u));
  const tRad = swell * (0.86 + 0.1 * Math.cos(3.0 * u));

  const cv = Math.cos(v);
  const sv = Math.sin(v);
  const lxScale = cv + 0.08 * (sv * sv - 0.5);
  const lyScale = sv * (0.94 + 0.06 * cv);

  return [
    cx + nrx * (wRad * lxScale) + brx * (tRad * lyScale),
    cy + nry * (wRad * lxScale) + bry * (tRad * lyScale),
    cz + nrz * (wRad * lxScale) + brz * (tRad * lyScale),
  ];
}

/**
 * Evaluates the canonical t=0 sculpted ribbon knot mesh on CPU so `MeshSurfaceSampler`
 * samples true surface area and outward normals matching the Hero vertex shader.
 */
export function buildStaticKnotMeshGeometry(): BufferGeometry {
  const rowStride = STATIC_V_SEGMENTS + 1;
  const vertexCount = (STATIC_U_SEGMENTS + 1) * rowStride;
  const positions = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(STATIC_U_SEGMENTS * STATIC_V_SEGMENTS * 6);

  for (let i = 0; i <= STATIC_U_SEGMENTS; i++) {
    const u = (i / STATIC_U_SEGMENTS) * TWO_PI;
    for (let j = 0; j <= STATIC_V_SEGMENTS; j++) {
      const v = (j / STATIC_V_SEGMENTS) * TWO_PI;
      const [px, py, pz] = evalStaticRibbonPoint(u, v);
      const offset = (i * rowStride + j) * 3;
      positions[offset] = px;
      positions[offset + 1] = py;
      positions[offset + 2] = pz;
    }
  }

  let ptr = 0;
  for (let i = 0; i < STATIC_U_SEGMENTS; i++) {
    for (let j = 0; j < STATIC_V_SEGMENTS; j++) {
      const a = i * rowStride + j;
      const b = (i + 1) * rowStride + j;
      const c = (i + 1) * rowStride + (j + 1);
      const d = i * rowStride + (j + 1);
      indices[ptr++] = a;
      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setIndex(new BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

