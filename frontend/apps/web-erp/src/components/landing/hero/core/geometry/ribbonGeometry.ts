import { BufferAttribute, BufferGeometry, StaticDrawUsage } from "three";
import { TWO_PI } from "../math/heroCoreMath";
import {
  buildCrossSectionTables,
  buildRibbonGridIndices,
  evalInitialCurve,
  evalRibbonFrameAtZero,
  RIBBON_U_SEGMENTS,
  RIBBON_V_SEGMENTS,
} from "./ribbonSurfaceMath";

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

function getCachedRibbonArrays(): CachedRibbonArrays {
  const slot = getRibbonCacheSlot();
  if (slot.value) return slot.value;

  const rowStride = RIBBON_V_SEGMENTS + 1;
  const vertexCount = (RIBBON_U_SEGMENTS + 1) * rowStride;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const basePos = new Float32Array(vertexCount * 3);
  const baseNorm = new Float32Array(vertexCount * 3);
  const baseOuter = new Float32Array(vertexCount);
  const indices = buildRibbonGridIndices(RIBBON_U_SEGMENTS, RIBBON_V_SEGMENTS);

  const duSurf = 0.0035;
  const { cvArr, svArr, lxArr, lyArr } = buildCrossSectionTables(RIBBON_V_SEGMENTS);

  for (let i = 0; i <= RIBBON_U_SEGMENTS; i++) {
    const uNorm = i / RIBBON_U_SEGMENTS;
    const u = uNorm * TWO_PI;
    const [cx, cy, cz] = evalInitialCurve(u);
    const f0 = evalRibbonFrameAtZero(u);
    const f1 = evalRibbonFrameAtZero(u + duSurf);

    for (let j = 0; j <= RIBBON_V_SEGMENTS; j++) {
      const vNorm = j / RIBBON_V_SEGMENTS;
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

/**
 * Builds the canonical t=0 sculpted ribbon knot mesh on CPU so `MeshSurfaceSampler`
 * samples true surface area and outward normals matching the settled Hero vertex shader.
 */
export function buildStaticKnotMeshGeometry(): BufferGeometry {
  const { basePos, indices } = getCachedRibbonArrays();
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(basePos, 3));
  geo.setIndex(new BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}
