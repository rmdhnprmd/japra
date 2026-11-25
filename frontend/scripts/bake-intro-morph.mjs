#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Euler, Quaternion } from "three";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_MODELS_DIR = path.resolve(__dirname, "../assets/models");
const OUT_FILE = path.resolve(__dirname, "../public/models/intro-morph-poses.bin");

const POINT_COUNT = 40000;
const CHUNK_TRIS = 32768;
const TWO_PI = Math.PI * 2;
const KNOT_BASE_EULER = new Euler(0.46, -0.28, 1.42, "XYZ");

// 2D Roberts R2 plastic-constant quasi-random sequence for zero-void blue-noise sub-cell coverage
const R2_G1 = 0.7548776662466927;
const R2_G2 = 0.5698402909980532;

/**
 * Ordered sculpture morph manifest.
 * Models in `frontend/assets/models/` are Z-up binary STLs centered off-origin;
 * `euler` rotates them into standing `+Y` up, `+Z` facing camera space.
 */
const BUST_MANIFEST = [
  {
    id: "aphrodite",
    label: "01 · APHRODITE",
    file: "aphrodite.stl",
    euler: new Euler(-Math.PI / 2, 0, 0, "YXZ"),
  },
  {
    id: "medusa",
    label: "02 · MEDUSA",
    file: "medusa.stl",
    euler: new Euler(-Math.PI / 2, 0, 0, "YXZ"),
  },
  {
    id: "ascension",
    label: "03 · ASCENSION",
    file: "obj_1_statue bust 3d model close eyes.stl",
    euler: new Euler(-Math.PI / 2, -Math.PI / 2, 0, "YXZ"),
  },
];

function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quatToMat3(quat) {
  return [
    1 - 2 * (quat.y * quat.y + quat.z * quat.z),
    2 * (quat.x * quat.y - quat.z * quat.w),
    2 * (quat.x * quat.z + quat.y * quat.w),
    2 * (quat.x * quat.y + quat.z * quat.w),
    1 - 2 * (quat.x * quat.x + quat.z * quat.z),
    2 * (quat.y * quat.z - quat.x * quat.w),
    2 * (quat.x * quat.z - quat.y * quat.w),
    2 * (quat.y * quat.z + quat.x * quat.w),
    1 - 2 * (quat.x * quat.x + quat.y * quat.y),
  ];
}

function evalKnotSpineStatic(u) {
  const phi = 2.0 * u + 0.3 * Math.sin(u) + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u + 0.34 * Math.sin(u);
  const rMod = 1.52 + 0.58 * Math.cos(q) + 0.16 * Math.sin(2.0 * u);

  const px = rMod * Math.cos(phi) * 1.14 + 0.18 * Math.sin(u);
  const py = rMod * Math.sin(phi) * 1.04;
  const pz = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [px, py, pz, phi, q];
}

function evalRibbonFrameStatic(u) {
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

  let nbx = -tz * ry;
  let nby = tz * rx;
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

  return { cx, cy, cz, nrx, nry, nrz, brx, bry, brz, wRad, tRad };
}

function evalRibbonSurfaceExact(u, v, m) {
  const duSurf = 0.0035;
  const f0 = evalRibbonFrameStatic(u);
  const f1 = evalRibbonFrameStatic(u + duSurf);

  const cv = Math.cos(v);
  const sv = Math.sin(v);
  const lxScale = cv + 0.08 * (sv * sv - 0.5);
  const lyScale = sv * (0.94 + 0.06 * cv);

  const ox = f0.cx + f0.nrx * (f0.wRad * lxScale) + f0.brx * (f0.tRad * lyScale);
  const oy = f0.cy + f0.nry * (f0.wRad * lxScale) + f0.bry * (f0.tRad * lyScale);
  const oz = f0.cz + f0.nrz * (f0.wRad * lxScale) + f0.brz * (f0.tRad * lyScale);

  const dlx = f0.wRad * sv * (0.16 * cv - 1.0);
  const dly = f0.tRad * (0.94 * cv + 0.06 * (cv * cv - sv * sv));
  const dPdvX = f0.nrx * dlx + f0.brx * dly;
  const dPdvY = f0.nry * dlx + f0.bry * dly;
  const dPdvZ = f0.nrz * dlx + f0.brz * dly;

  const dPduX = (f1.cx + f1.nrx * (f1.wRad * lxScale) + f1.brx * (f1.tRad * lyScale) - ox) / duSurf;
  const dPduY = (f1.cy + f1.nry * (f1.wRad * lxScale) + f1.bry * (f1.tRad * lyScale) - oy) / duSurf;
  const dPduZ = (f1.cz + f1.nrz * (f1.wRad * lxScale) + f1.brz * (f1.tRad * lyScale) - oz) / duSurf;

  let nx0 = dPduY * dPdvZ - dPduZ * dPdvY;
  let ny0 = dPduZ * dPdvX - dPduX * dPdvZ;
  let nz0 = dPduX * dPdvY - dPduY * dPdvX;
  const areaJacobian = Math.hypot(nx0, ny0, nz0);
  const invLen = 1 / (areaJacobian || 1);
  nx0 *= invLen;
  ny0 *= invLen;
  nz0 *= invLen;

  const px = m[0] * ox + m[1] * oy + m[2] * oz;
  const py = m[3] * ox + m[4] * oy + m[5] * oz;
  const pz = m[6] * ox + m[7] * oy + m[8] * oz;

  let nx = m[0] * nx0 + m[1] * ny0 + m[2] * nz0;
  let ny = m[3] * nx0 + m[4] * ny0 + m[5] * nz0;
  let nz = m[6] * nx0 + m[7] * ny0 + m[8] * nz0;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  return { px, py, pz, nx, ny, nz, areaJacobian };
}

/**
 * Low-discrepancy R2 stratified sampler on the analytical (u, v) Hero Ribbon Knot.
 * Blankets both flat front ribbon faces and outer edges with zero Poisson voids,
 * and records exact spine parameter `u` per sample for 3-strand ribbon unfurling.
 */
function sampleCanonicalKnot(pointCount) {
  const m = quatToMat3(new Quaternion().setFromEuler(KNOT_BASE_EULER));
  const uSteps = 560;
  const vSteps = 96;
  const cellCount = uSteps * vSteps;
  const cumWeights = new Float64Array(cellCount);

  let minY = Infinity;
  let maxY = -Infinity;
  let totalWeight = 0;

  for (let iu = 0; iu < uSteps; iu++) {
    const uMid = ((iu + 0.5) / uSteps) * TWO_PI;
    for (let iv = 0; iv < vSteps; iv++) {
      const vMid = ((iv + 0.5) / vSteps) * TWO_PI;
      const sample = evalRibbonSurfaceExact(uMid, vMid, m);
      if (sample.py < minY) minY = sample.py;
      if (sample.py > maxY) maxY = sample.py;

      // Uniformly dense coverage across all front faces + rims; minimal budget on culled underside
      let visWeight = 0.08;
      if (sample.nz >= 0.0) {
        visWeight = 1.48;
      } else if (sample.nz >= -0.26) {
        visWeight = 1.54;
      } else if (sample.nz >= -0.54) {
        visWeight = 0.38;
      }

      totalWeight += sample.areaJacobian * visWeight;
      cumWeights[iu * vSteps + iv] = totalWeight;
    }
  }

  const positions = new Float32Array(pointCount * 3);
  const normals = new Float32Array(pointCount * 3);
  const spineU = new Float32Array(pointCount);

  let cellIdx = 0;
  for (let i = 0; i < pointCount; i++) {
    const r2a = (0.5 + i * R2_G1) % 1;
    const r2b = (0.5 + i * R2_G2) % 1;
    const target = ((i + r2a) / pointCount) * totalWeight;
    while (cellIdx < cellCount - 1 && cumWeights[cellIdx] < target) {
      cellIdx++;
    }
    const iu = Math.floor(cellIdx / vSteps);
    const iv = cellIdx - iu * vSteps;

    const u = ((iu + r2a) / uSteps) * TWO_PI;
    const v = ((iv + r2b) / vSteps) * TWO_PI;
    const hit = evalRibbonSurfaceExact(u, v, m);

    if (hit.py < minY) minY = hit.py;
    if (hit.py > maxY) maxY = hit.py;

    const o = i * 3;
    positions[o] = hit.px;
    positions[o + 1] = hit.py;
    positions[o + 2] = hit.pz;
    normals[o] = hit.nx;
    normals[o + 1] = hit.ny;
    normals[o + 2] = hit.nz;
    spineU[i] = u;
  }

  return {
    positions,
    normals,
    spineU,
    knotHeight: Math.max(1e-4, maxY - minY),
  };
}

function computeBustImportanceWeight(mx, my, mz, nx, ny, nz, bounds) {
  const { minY, invH, centerX, invHalfW, minZ, invD } = bounds;
  const y01 = (my - minY) * invH;
  const z01 = (mz - minZ) * invD;

  if (y01 < 0.048 && ny < -0.80) return 0.015;
  if (z01 < 0.075 && nz < -0.86) return 0.03;

  let hemiWeight = 0.07;
  if (nz >= 0.10) {
    hemiWeight = 1.38;
  } else if (nz >= -0.26) {
    hemiWeight = 1.60;
  } else if (nz >= -0.54) {
    hemiWeight = 0.36;
  }

  let focalBoost = 1.0;
  if (nz > -0.28 && y01 > 0.28) {
    const dy = (y01 - 0.58) / 0.24;
    const dx = ((mx - centerX) * invHalfW) / 0.62;
    const gauss = Math.exp(-0.5 * (dy * dy + dx * dx));
    focalBoost = 1.0 + 0.72 * gauss;
  }

  return hemiWeight * focalBoost;
}

function sampleBinaryStl({ filePath, euler, pointCount, targetHeight, seed }) {
  const fd = fs.openSync(filePath, "r");
  const hdr = Buffer.alloc(84);
  fs.readSync(fd, hdr, 0, 84, 0);
  const triCount = hdr.readUInt32LE(80);
  const stat = fs.fstatSync(fd);
  const expected = 84 + triCount * 50;
  if (stat.size !== expected) {
    fs.closeSync(fd);
    throw new Error(
      `Unsupported or corrupt binary STL (${path.basename(filePath)}): expected ${expected} bytes, got ${stat.size}`,
    );
  }

  const m = quatToMat3(new Quaternion().setFromEuler(euler));
  const buf = Buffer.allocUnsafe(CHUNK_TRIS * 50);

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  let offset = 84;
  let remaining = triCount;
  while (remaining > 0) {
    const n = Math.min(remaining, CHUNK_TRIS);
    fs.readSync(fd, buf, 0, n * 50, offset);
    for (let i = 0; i < n; i++) {
      const b = i * 50;
      for (let v = 0; v < 3; v++) {
        const vo = b + 12 + v * 12;
        const x0 = buf.readFloatLE(vo);
        const y0 = buf.readFloatLE(vo + 4);
        const z0 = buf.readFloatLE(vo + 8);
        const x = m[0] * x0 + m[1] * y0 + m[2] * z0;
        const y = m[3] * x0 + m[4] * y0 + m[5] * z0;
        const z = m[6] * x0 + m[7] * y0 + m[8] * z0;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    offset += n * 50;
    remaining -= n;
  }

  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const rawHeight = Math.max(1e-4, maxY - minY);
  const rawWidth = Math.max(1e-4, maxX - minX);
  const rawDepth = Math.max(1e-4, maxZ - minZ);
  const normScale = targetHeight / rawHeight;

  const bounds = {
    minY,
    invH: 1 / rawHeight,
    centerX,
    invHalfW: 1 / (rawWidth * 0.5),
    minZ,
    invD: 1 / rawDepth,
  };

  let totalWeightedArea = 0;
  offset = 84;
  remaining = triCount;
  while (remaining > 0) {
    const n = Math.min(remaining, CHUNK_TRIS);
    fs.readSync(fd, buf, 0, n * 50, offset);
    for (let i = 0; i < n; i++) {
      const b = i * 50;
      const ax0 = buf.readFloatLE(b + 12), ay0 = buf.readFloatLE(b + 16), az0 = buf.readFloatLE(b + 20);
      const bx0 = buf.readFloatLE(b + 24), by0 = buf.readFloatLE(b + 28), bz0 = buf.readFloatLE(b + 32);
      const cx0 = buf.readFloatLE(b + 36), cy0 = buf.readFloatLE(b + 40), cz0 = buf.readFloatLE(b + 44);

      const ax = m[0] * ax0 + m[1] * ay0 + m[2] * az0;
      const ay = m[3] * ax0 + m[4] * ay0 + m[5] * az0;
      const az = m[6] * ax0 + m[7] * ay0 + m[8] * az0;

      const bx = m[0] * bx0 + m[1] * by0 + m[2] * bz0;
      const by = m[3] * bx0 + m[4] * by0 + m[5] * bz0;
      const bz = m[6] * bx0 + m[7] * by0 + m[8] * bz0;

      const cx = m[0] * cx0 + m[1] * cy0 + m[2] * cz0;
      const cy = m[3] * cx0 + m[4] * cy0 + m[5] * cz0;
      const cz = m[6] * cx0 + m[7] * cy0 + m[8] * cz0;

      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const dblArea = Math.hypot(nx, ny, nz);
      if (dblArea > 0) {
        const invL = 1 / dblArea;
        const w = computeBustImportanceWeight(
          (ax + bx + cx) / 3,
          (ay + by + cy) / 3,
          (az + bz + cz) / 3,
          nx * invL,
          ny * invL,
          nz * invL,
          bounds,
        );
        totalWeightedArea += 0.5 * dblArea * w;
      }
    }
    offset += n * 50;
    remaining -= n;
  }

  const rng = createSeededRng(seed);
  const areaTargets = new Float64Array(pointCount);
  for (let i = 0; i < pointCount; i++) {
    areaTargets[i] = ((i + rng()) / pointCount) * totalWeightedArea;
  }
  areaTargets.sort();

  const positions = new Float32Array(pointCount * 3);
  const normals = new Float32Array(pointCount * 3);

  let cumArea = 0;
  let sampleIdx = 0;
  offset = 84;
  remaining = triCount;

  while (remaining > 0 && sampleIdx < pointCount) {
    const n = Math.min(remaining, CHUNK_TRIS);
    fs.readSync(fd, buf, 0, n * 50, offset);
    for (let i = 0; i < n && sampleIdx < pointCount; i++) {
      const b = i * 50;
      const ax0 = buf.readFloatLE(b + 12), ay0 = buf.readFloatLE(b + 16), az0 = buf.readFloatLE(b + 20);
      const bx0 = buf.readFloatLE(b + 24), by0 = buf.readFloatLE(b + 28), bz0 = buf.readFloatLE(b + 32);
      const cx0 = buf.readFloatLE(b + 36), cy0 = buf.readFloatLE(b + 40), cz0 = buf.readFloatLE(b + 44);

      const ax = m[0] * ax0 + m[1] * ay0 + m[2] * az0;
      const ay = m[3] * ax0 + m[4] * ay0 + m[5] * az0;
      const az = m[6] * ax0 + m[7] * ay0 + m[8] * az0;

      const bx = m[0] * bx0 + m[1] * by0 + m[2] * bz0;
      const by = m[3] * bx0 + m[4] * by0 + m[5] * bz0;
      const bz = m[6] * bx0 + m[7] * by0 + m[8] * bz0;

      const cx = m[0] * cx0 + m[1] * cy0 + m[2] * cz0;
      const cy = m[3] * cx0 + m[4] * cy0 + m[5] * cz0;
      const cz = m[6] * cx0 + m[7] * cy0 + m[8] * cz0;

      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const dblArea = Math.hypot(nx, ny, nz);
      if (dblArea <= 0) continue;

      const invLen = 1 / dblArea;
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const w = computeBustImportanceWeight(
        (ax + bx + cx) / 3,
        (ay + by + cy) / 3,
        (az + bz + cz) / 3,
        nx,
        ny,
        nz,
        bounds,
      );
      const nextCum = cumArea + 0.5 * dblArea * w;

      while (sampleIdx < pointCount && areaTargets[sampleIdx] <= nextCum) {
        const r1 = Math.sqrt(rng());
        const r2 = rng();
        const wA = 1 - r1;
        const wB = r1 * (1 - r2);
        const wC = r1 * r2;

        const px = (wA * ax + wB * bx + wC * cx - centerX) * normScale;
        const py = (wA * ay + wB * by + wC * cy - centerY) * normScale;
        const pz = (wA * az + wB * bz + wC * cz - centerZ) * normScale;

        const out = sampleIdx * 3;
        positions[out] = px;
        positions[out + 1] = py;
        positions[out + 2] = pz;
        normals[out] = nx;
        normals[out + 1] = ny;
        normals[out + 2] = nz;
        sampleIdx++;
      }

      cumArea = nextCum;
    }
    offset += n * 50;
    remaining -= n;
  }

  fs.closeSync(fd);

  while (sampleIdx < pointCount && sampleIdx > 0) {
    const prev = (sampleIdx - 1) * 3;
    const out = sampleIdx * 3;
    positions[out] = positions[prev];
    positions[out + 1] = positions[prev + 1];
    positions[out + 2] = positions[prev + 2];
    normals[out] = normals[prev];
    normals[out + 1] = normals[prev + 1];
    normals[out + 2] = normals[prev + 2];
    sampleIdx++;
  }

  return { positions, normals, triCount };
}

/**
 * Hemisphere-preserving Knothe-Rosenblatt sliced transport sort (88% front/rim, 12% rear, 80 Y-bands).
 * Optionally reorders an auxiliary scalar array (`aux`) alongside positions & normals.
 */
function sortPoseBySlicedTransport(positions, normals, pointCount, aux = null) {
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pointCount; i++) {
    const z = positions[i * 3 + 2];
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const invDz = 1 / Math.max(1e-5, maxZ - minZ);

  const frontScores = new Float32Array(pointCount);
  const order = new Int32Array(pointCount);
  for (let i = 0; i < pointCount; i++) {
    order[i] = i;
    const o = i * 3;
    const z01 = (positions[o + 2] - minZ) * invDz;
    frontScores[i] = normals[o + 2] * 0.78 + (z01 * 2 - 1) * 0.22;
  }

  order.sort((a, b) => frontScores[b] - frontScores[a]);

  const frontCount = Math.round(pointCount * 0.88);
  const sortStratumBands = (start, end, bandCount) => {
    const len = end - start;
    if (len <= 1) return;
    const slice = order.subarray(start, end);
    slice.sort((a, b) => positions[a * 3 + 1] - positions[b * 3 + 1]);

    for (let b = 0; b < bandCount; b++) {
      const bStart = Math.floor((b * len) / bandCount);
      const bEnd = Math.floor(((b + 1) * len) / bandCount);
      if (bEnd - bStart > 1) {
        slice
          .subarray(bStart, bEnd)
          .sort(
            (iA, iB) =>
              positions[iA * 3] +
              0.06 * positions[iA * 3 + 2] -
              (positions[iB * 3] + 0.06 * positions[iB * 3 + 2]),
          );
      }
    }
  };

  sortStratumBands(0, frontCount, 80);
  sortStratumBands(frontCount, pointCount, 20);

  const sortedPos = new Float32Array(pointCount * 3);
  const sortedNorm = new Float32Array(pointCount * 3);
  const sortedAux = aux ? new Float32Array(pointCount) : null;

  for (let i = 0; i < pointCount; i++) {
    const idx = order[i];
    const src = idx * 3;
    const dst = i * 3;
    sortedPos[dst] = positions[src];
    sortedPos[dst + 1] = positions[src + 1];
    sortedPos[dst + 2] = positions[src + 2];
    sortedNorm[dst] = normals[src];
    sortedNorm[dst + 1] = normals[src + 1];
    sortedNorm[dst + 2] = normals[src + 2];
    if (sortedAux) sortedAux[i] = aux[idx];
  }

  return { positions: sortedPos, normals: sortedNorm, aux: sortedAux };
}

function main() {
  const startMs = performance.now();
  const knot = sampleCanonicalKnot(POINT_COUNT);
  console.log(`Sampled canonical Hero Ribbon Knot (${POINT_COUNT} pts, knotHeight=${knot.knotHeight.toFixed(4)})`);

  const poses = [];
  for (let idx = 0; idx < BUST_MANIFEST.length; idx++) {
    const item = BUST_MANIFEST[idx];
    const filePath = path.join(SOURCE_MODELS_DIR, item.file);
    const sampled = sampleBinaryStl({
      filePath,
      euler: item.euler,
      pointCount: POINT_COUNT,
      targetHeight: knot.knotHeight,
      seed: 0x51a700 + idx * 97,
    });
    const sorted = sortPoseBySlicedTransport(sampled.positions, sampled.normals, POINT_COUNT);
    poses.push(sorted);
    console.log(`Baked ${item.id} (${sampled.triCount.toLocaleString()} tris) -> ${POINT_COUNT} pts`);
  }

  const sortedKnot = sortPoseBySlicedTransport(
    knot.positions,
    knot.normals,
    POINT_COUNT,
    knot.spineU,
  );
  poses.push(sortedKnot);

  const poseCount = poses.length;

  // Encode 3-lobed ribbon-spine wave (`3 * knotU`) + vertical flow into `aDelay` so during
  // Ascension -> Hero Knot, particles peel off in 3 articulated, weaving ribbon loops!
  const rawDelays = new Float32Array(POINT_COUNT);
  const sortedSpineU = sortedKnot.aux;
  const knotPos = sortedKnot.positions;
  const invHalfH = 1 / Math.max(1e-4, knot.knotHeight * 0.5);
  for (let i = 0; i < POINT_COUNT; i++) {
    const u = sortedSpineU[i];
    const yNorm = Math.max(-1, Math.min(1, knotPos[i * 3 + 1] * invHalfH));
    const y01 = yNorm * 0.5 + 0.5;
    const lobeWave = 0.5 + 0.5 * Math.sin(3.0 * u - y01 * 2.1);
    const r2Jitter = (0.5 + i * R2_G1) % 1;
    const d = 0.44 * lobeWave + 0.42 * y01 + 0.14 * r2Jitter;
    rawDelays[i] = Math.max(0, Math.min(1, d));
  }

  // Apply ONE identical seeded Fisher-Yates permutation across ALL poses AND delays
  const shuffleRng = createSeededRng(0x4a415042);
  const perm = new Uint32Array(POINT_COUNT);
  for (let i = 0; i < POINT_COUNT; i++) perm[i] = i;
  for (let i = POINT_COUNT - 1; i > 0; i--) {
    const j = Math.floor(shuffleRng() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }

  const permutedPoses = poses.map((pose) => {
    const pOut = new Float32Array(POINT_COUNT * 3);
    const nOut = new Float32Array(POINT_COUNT * 3);
    for (let i = 0; i < POINT_COUNT; i++) {
      const src = perm[i] * 3;
      const dst = i * 3;
      pOut[dst] = pose.positions[src];
      pOut[dst + 1] = pose.positions[src + 1];
      pOut[dst + 2] = pose.positions[src + 2];
      nOut[dst] = pose.normals[src];
      nOut[dst + 1] = pose.normals[src + 1];
      nOut[dst + 2] = pose.normals[src + 2];
    }
    return { positions: pOut, normals: nOut };
  });

  const permutedDelays = new Float32Array(POINT_COUNT);
  for (let i = 0; i < POINT_COUNT; i++) {
    permutedDelays[i] = rawDelays[perm[i]];
  }

  let maxExtent = 0;
  for (const pose of permutedPoses) {
    for (let i = 0; i < pose.positions.length; i++) {
      const a = Math.abs(pose.positions[i]);
      if (a > maxExtent) maxExtent = a;
    }
  }
  maxExtent = Math.max(0.01, maxExtent * 1.005);

  const HEADER_BYTES = 32;
  const delaysBytes = POINT_COUNT;
  const posBytes = poseCount * POINT_COUNT * 3 * 2;
  const normBytes = poseCount * POINT_COUNT * 3;
  const totalBytes = HEADER_BYTES + delaysBytes + posBytes + normBytes;

  const outBuf = Buffer.alloc(totalBytes);
  outBuf.write("JPRM", 0, 4, "ascii");
  outBuf.writeUInt32LE(1, 4);
  outBuf.writeUInt32LE(poseCount, 8);
  outBuf.writeUInt32LE(POINT_COUNT, 12);
  outBuf.writeFloatLE(knot.knotHeight, 16);
  outBuf.writeFloatLE(maxExtent, 20);
  outBuf.writeUInt32LE(0, 24);
  outBuf.writeUInt32LE(0, 28);

  const delayView = new Uint8Array(outBuf.buffer, outBuf.byteOffset + HEADER_BYTES, POINT_COUNT);
  for (let i = 0; i < POINT_COUNT; i++) {
    delayView[i] = Math.round(permutedDelays[i] * 255);
  }

  const posView = new Int16Array(
    outBuf.buffer,
    outBuf.byteOffset + HEADER_BYTES + delaysBytes,
    poseCount * POINT_COUNT * 3,
  );
  const normView = new Int8Array(
    outBuf.buffer,
    outBuf.byteOffset + HEADER_BYTES + delaysBytes + posBytes,
    poseCount * POINT_COUNT * 3,
  );

  const posScale = 32767 / maxExtent;
  for (let pIdx = 0; pIdx < poseCount; pIdx++) {
    const pose = permutedPoses[pIdx];
    const baseOffset = pIdx * POINT_COUNT * 3;
    for (let k = 0; k < POINT_COUNT * 3; k++) {
      posView[baseOffset + k] = Math.max(-32767, Math.min(32767, Math.round(pose.positions[k] * posScale)));
      normView[baseOffset + k] = Math.max(-127, Math.min(127, Math.round(pose.normals[k] * 127)));
    }
  }

  fs.writeFileSync(OUT_FILE, outBuf);
  const elapsedMs = (performance.now() - startMs).toFixed(0);
  console.log(
    `Wrote ${OUT_FILE} (${(totalBytes / 1024).toFixed(1)} KB, maxExtent=${maxExtent.toFixed(4)}) in ${elapsedMs}ms`,
  );
}

main();
