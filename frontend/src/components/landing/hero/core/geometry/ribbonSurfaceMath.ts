import { TWO_PI } from "../math/heroCoreMath";

export const RIBBON_U_SEGMENTS = 144;
export const RIBBON_V_SEGMENTS = 24;

export type RibbonFrame = {
  cx: number;
  cy: number;
  cz: number;
  nx: number;
  ny: number;
  nz: number;
  bx: number;
  by: number;
  bz: number;
  wRad: number;
  tRad: number;
  outerMask: number;
};

export type CrossSectionTables = {
  cvArr: Float32Array;
  svArr: Float32Array;
  lxArr: Float32Array;
  lyArr: Float32Array;
};

export function evalInitialCurve(u: number): [number, number, number] {
  const phi = 2.0 * u + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u;
  const rMod = 1.52 + 0.58 * Math.cos(q);
  const x = rMod * Math.cos(phi) * 1.14;
  const y = rMod * Math.sin(phi) * 1.04;
  const z = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [x, y, z];
}

// Keep t=0 spine/ribbon formulas synced with `buildKnotSpine` / `buildRibbonFrame` in `../shaders/knotRibbonSurfaceGlsl.ts`.
export function evalSpineAtZero(u: number): [number, number, number, number, number] {
  const phi = 2.0 * u + 0.30 * Math.sin(u) + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u + 0.34 * Math.sin(u);
  const rMod = 1.52 + 0.58 * Math.cos(q) + 0.16 * Math.sin(2.0 * u);
  const px = rMod * Math.cos(phi) * 1.14 + 0.18 * Math.sin(u);
  const py = rMod * Math.sin(phi) * 1.04;
  const pz = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [px, py, pz, phi, q];
}

export function evalRibbonFrameAtZero(u: number): RibbonFrame {
  const du = 0.004;
  const [cx, cy, cz, phi0, q0] = evalSpineAtZero(u);
  const [px, py, pz] = evalSpineAtZero(u + du);
  const [nxS, nyS, nzS] = evalSpineAtZero(u - du);

  let tx = px - nxS;
  let ty = py - nyS;
  let tz = pz - nzS;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  const rx = Math.cos(phi0);
  const ry = Math.sin(phi0);
  // cross(tang, (rx, ry, 0))
  let nbx = -tz * ry;
  let nby = tz * rx;
  let nbz = tx * ry - ty * rx;
  const nbLen = Math.hypot(nbx, nby, nbz) || 1;
  nbx /= nbLen;
  nby /= nbLen;
  nbz /= nbLen;

  // cross(nBase, tang)
  const bbx = nby * tz - nbz * ty;
  const bby = nbz * tx - nbx * tz;
  const bbz = nbx * ty - nby * tx;

  const tw = 2.0 * u + 0.65 * Math.sin(u) + 0.34 * Math.sin(3.0 * u);
  const ct = Math.cos(tw);
  const st = Math.sin(tw);

  const nx = nbx * ct + bbx * st;
  const ny = nby * ct + bby * st;
  const nz = nbz * ct + bbz * st;

  const bx = -nbx * st + bbx * ct;
  const by = -nby * st + bby * ct;
  const bz = -nbz * st + bbz * ct;

  const outerMask = 0.5 + 0.5 * Math.cos(q0);
  const swell = 0.20 + 0.28 * outerMask + 0.05 * Math.sin(2.0 * u);
  const wRad = swell * (1.22 + 0.16 * Math.sin(2.0 * u));
  const tRad = swell * (0.86 + 0.10 * Math.cos(3.0 * u));

  return { cx, cy, cz, nx, ny, nz, bx, by, bz, wRad, tRad, outerMask };
}

export function buildCrossSectionTables(vSegments: number): CrossSectionTables {
  const rowStride = vSegments + 1;
  const cvArr = new Float32Array(rowStride);
  const svArr = new Float32Array(rowStride);
  const lxArr = new Float32Array(rowStride);
  const lyArr = new Float32Array(rowStride);

  for (let j = 0; j <= vSegments; j++) {
    const v = (j / vSegments) * TWO_PI;
    const cv = Math.cos(v);
    const sv = Math.sin(v);
    cvArr[j] = cv;
    svArr[j] = sv;
    lxArr[j] = cv + 0.08 * (sv * sv - 0.5);
    lyArr[j] = sv * (0.94 + 0.06 * cv);
  }

  return { cvArr, svArr, lxArr, lyArr };
}

export function buildRibbonGridIndices(uSegments: number, vSegments: number): Uint16Array {
  const rowStride = vSegments + 1;
  const indices = new Uint16Array(uSegments * vSegments * 6);
  let ptr = 0;

  for (let i = 0; i < uSegments; i++) {
    for (let j = 0; j < vSegments; j++) {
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

  return indices;
}

