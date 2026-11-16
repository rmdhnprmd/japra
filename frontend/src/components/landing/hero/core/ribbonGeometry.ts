import { BufferAttribute, BufferGeometry } from "three";
import { BRIDGE_HEART_3D } from "../../content/bridgeContent";
import type { SampledMorphBuffers } from "../heartGeometrySampler";
import { MOBILE_BREAKPOINT_PX, TWO_PI } from "./heroCoreMath";

const U_SEGMENTS = 144;
const V_SEGMENTS = 24;

function evalInitialCurve(u: number): [number, number, number] {
  const phi = 2.0 * u + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u;
  const rMod = 1.52 + 0.58 * Math.cos(q);
  const x = rMod * Math.cos(phi) * 1.14;
  const y = rMod * Math.sin(phi) * 1.04;
  const z = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [x, y, z];
}

export function buildRibbonParameterGeometry(): BufferGeometry {
  const rowStride = V_SEGMENTS + 1;
  const vertexCount = (U_SEGMENTS + 1) * rowStride;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint16Array(U_SEGMENTS * V_SEGMENTS * 6);

  for (let i = 0; i <= U_SEGMENTS; i++) {
    const uNorm = i / U_SEGMENTS;
    const u = uNorm * TWO_PI;
    const [cx, cy, cz] = evalInitialCurve(u);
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

  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setAttribute("uv", new BufferAttribute(uvs, 2));
  geo.setIndex(new BufferAttribute(indices, 1));
  return geo;
}

export function createBufferGeometryFromSampled(data: SampledMorphBuffers): BufferGeometry {
  const geo = new BufferGeometry();
  const knotPosAttr = new BufferAttribute(data.knotPositions, 3);
  geo.setAttribute("position", knotPosAttr);
  geo.setAttribute("aPosKnot", knotPosAttr);
  geo.setAttribute("aNormKnot", new BufferAttribute(data.knotNormals, 3));
  geo.setAttribute("aPosHeart", new BufferAttribute(data.heartPositions, 3));
  geo.setAttribute("aNormHeart", new BufferAttribute(data.heartNormals, 3));
  geo.setAttribute("aDelay", new BufferAttribute(data.delays, 1));
  return geo;
}

export function getTargetPointCount(viewportWidth: number): number {
  return viewportWidth < MOBILE_BREAKPOINT_PX
    ? BRIDGE_HEART_3D.mobilePointCount
    : BRIDGE_HEART_3D.desktopPointCount;
}

