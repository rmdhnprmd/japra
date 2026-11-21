import { BufferAttribute, BufferGeometry, StaticDrawUsage } from "three";
import { BRIDGE_HEART_3D } from "../../../content/bridgeContent";
import type { SampledMorphBuffers } from "./heartGeometrySampler";
import { MOBILE_BREAKPOINT_PX, TWO_PI } from "../math/heroCoreMath";

const U_SEGMENTS = 144;
const V_SEGMENTS = 24;

type CachedRibbonArrays = {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
  basePos: Float32Array;
  baseNorm: Float32Array;
  baseOuter: Float32Array;
};

const RIBBON_CACHE_KEY = Symbol.for("japra.heroRibbonBaseCache");

function getRibbonCacheSlot(): { value?: CachedRibbonArrays } {
  const g = globalThis as Record<symbol, { value?: CachedRibbonArrays } | undefined>;
  if (!g[RIBBON_CACHE_KEY]) {
    g[RIBBON_CACHE_KEY] = {};
  }
  return g[RIBBON_CACHE_KEY]!;
}

function evalInitialCurve(u: number): [number, number, number] {
  const phi = 2.0 * u + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u;
  const rMod = 1.52 + 0.58 * Math.cos(q);
  const x = rMod * Math.cos(phi) * 1.14;
  const y = rMod * Math.sin(phi) * 1.04;
  const z = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [x, y, z];
}

// Keep t=0 spine/ribbon formulas synced with `knotShaders.ts`.
function evalSpineAtZero(u: number): [number, number, number, number, number] {
  const phi = 2.0 * u + 0.30 * Math.sin(u) + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u + 0.34 * Math.sin(u);
  const rMod = 1.52 + 0.58 * Math.cos(q) + 0.16 * Math.sin(2.0 * u);
  const px = rMod * Math.cos(phi) * 1.14 + 0.18 * Math.sin(u);
  const py = rMod * Math.sin(phi) * 1.04;
  const pz = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [px, py, pz, phi, q];
}

type RibbonFrame = {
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

function evalRibbonFrameAtZero(u: number): RibbonFrame {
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

function getCachedRibbonArrays(): CachedRibbonArrays {
  const slot = getRibbonCacheSlot();
  if (slot.value) return slot.value;

  const rowStride = V_SEGMENTS + 1;
  const vertexCount = (U_SEGMENTS + 1) * rowStride;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const basePos = new Float32Array(vertexCount * 3);
  const baseNorm = new Float32Array(vertexCount * 3);
  const baseOuter = new Float32Array(vertexCount);
  const indices = new Uint16Array(U_SEGMENTS * V_SEGMENTS * 6);

  const duSurf = 0.0035;
  const cvArr = new Float32Array(rowStride);
  const svArr = new Float32Array(rowStride);
  const lxArr = new Float32Array(rowStride);
  const lyArr = new Float32Array(rowStride);
  for (let j = 0; j <= V_SEGMENTS; j++) {
    const v = (j / V_SEGMENTS) * TWO_PI;
    const cv = Math.cos(v);
    const sv = Math.sin(v);
    cvArr[j] = cv;
    svArr[j] = sv;
    lxArr[j] = cv + 0.08 * (sv * sv - 0.5);
    lyArr[j] = sv * (0.94 + 0.06 * cv);
  }

  for (let i = 0; i <= U_SEGMENTS; i++) {
    const uNorm = i / U_SEGMENTS;
    const u = uNorm * TWO_PI;
    const [cx, cy, cz] = evalInitialCurve(u);
    const f0 = evalRibbonFrameAtZero(u);
    const f1 = evalRibbonFrameAtZero(u + duSurf);

    for (let j = 0; j <= V_SEGMENTS; j++) {
      const vNorm = j / V_SEGMENTS;
      const idx = i * rowStride + j;
      const pOffset = idx * 3;
      const uvOffset = idx * 2;

      positions[pOffset] = cx;
      positions[pOffset + 1] = cy;
      positions[pOffset + 2] = cz;
      uvs[uvOffset] = uNorm;
      uvs[uvOffset + 1] = vNorm;

      const cv = cvArr[j];
      const sv = svArr[j];
      const lxScale = lxArr[j];
      const lyScale = lyArr[j];

      const ox = f0.cx + f0.nx * (f0.wRad * lxScale) + f0.bx * (f0.tRad * lyScale);
      const oy = f0.cy + f0.ny * (f0.wRad * lxScale) + f0.by * (f0.tRad * lyScale);
      const oz = f0.cz + f0.nz * (f0.wRad * lxScale) + f0.bz * (f0.tRad * lyScale);

      basePos[pOffset] = ox;
      basePos[pOffset + 1] = oy;
      basePos[pOffset + 2] = oz;
      baseOuter[idx] = f0.outerMask;

      const dlx = f0.wRad * sv * (0.16 * cv - 1.0);
      const dly = f0.tRad * (0.94 * cv + 0.06 * (cv * cv - sv * sv));
      const dPdvX = f0.nx * dlx + f0.bx * dly;
      const dPdvY = f0.ny * dlx + f0.by * dly;
      const dPdvZ = f0.nz * dlx + f0.bz * dly;

      const u1x = f1.cx + f1.nx * (f1.wRad * lxScale) + f1.bx * (f1.tRad * lyScale) - ox;
      const u1y = f1.cy + f1.ny * (f1.wRad * lxScale) + f1.by * (f1.tRad * lyScale) - oy;
      const u1z = f1.cz + f1.nz * (f1.wRad * lxScale) + f1.bz * (f1.tRad * lyScale) - oz;

      let normX = u1y * dPdvZ - u1z * dPdvY;
      let normY = u1z * dPdvX - u1x * dPdvZ;
      let normZ = u1x * dPdvY - u1y * dPdvX;
      const nLen = Math.hypot(normX, normY, normZ) || 1;
      normX /= nLen;
      normY /= nLen;
      normZ /= nLen;

      baseNorm[pOffset] = normX;
      baseNorm[pOffset + 1] = normY;
      baseNorm[pOffset + 2] = normZ;
    }
  }

  let ptr = 0;
  for (let i = 0; i < U_SEGMENTS; i++) {
    for (let j = 0; j < V_SEGMENTS; j++) {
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

  slot.value = { positions, uvs, indices, basePos, baseNorm, baseOuter };
  return slot.value;
}

export function buildRibbonParameterGeometry(): BufferGeometry {
  const { positions, uvs, indices, basePos, baseNorm, baseOuter } = getCachedRibbonArrays();

  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("uv", new BufferAttribute(uvs, 2).setUsage(StaticDrawUsage));
  geo.setAttribute("aBasePos", new BufferAttribute(basePos, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aBaseNorm", new BufferAttribute(baseNorm, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aBaseOuter", new BufferAttribute(baseOuter, 1).setUsage(StaticDrawUsage));
  geo.setIndex(new BufferAttribute(indices, 1).setUsage(StaticDrawUsage));
  return geo;
}

export function createBufferGeometryFromSampled(data: SampledMorphBuffers): BufferGeometry {
  const geo = new BufferGeometry();
  const knotPosAttr = new BufferAttribute(data.knotPositions, 3).setUsage(StaticDrawUsage);
  geo.setAttribute("position", knotPosAttr);
  geo.setAttribute("aPosKnot", knotPosAttr);
  geo.setAttribute("aNormKnot", new BufferAttribute(data.knotNormals, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aPosHeart", new BufferAttribute(data.heartPositions, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aNormHeart", new BufferAttribute(data.heartNormals, 3).setUsage(StaticDrawUsage));
  geo.setAttribute("aDelay", new BufferAttribute(data.delays, 1).setUsage(StaticDrawUsage));
  return geo;
}

export function getTargetPointCount(viewportWidth: number): number {
  return viewportWidth < MOBILE_BREAKPOINT_PX
    ? BRIDGE_HEART_3D.mobilePointCount
    : BRIDGE_HEART_3D.desktopPointCount;
}
