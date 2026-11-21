#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_MODELS_DIR = path.resolve(__dirname, "../assets/models");
const OUT_FILE = path.resolve(__dirname, "../public/models/intro-morph-poses.bin");

const POINT_COUNT = 26000;
const CHUNK_TRIS = 32768;
const TWO_PI = Math.PI * 2;
const KNOT_BASE_EULER = new Euler(0.46, -0.28, 1.42, "XYZ");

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

function evalKnotSpineStatic(u) {
  const phi = 2.0 * u + 0.3 * Math.sin(u) + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u + 0.34 * Math.sin(u);
  const rMod = 1.52 + 0.58 * Math.cos(q) + 0.16 * Math.sin(2.0 * u);

  const px = rMod * Math.cos(phi) * 1.14 + 0.18 * Math.sin(u);
  const py = rMod * Math.sin(phi) * 1.04;
  const pz = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [px, py, pz, phi, q];
}

function evalStaticRibbonPoint(u, v) {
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

function sampleCanonicalKnot(pointCount) {
  const uSeg = 144;
  const vSeg = 24;
  const rowStride = vSeg + 1;
  const vertCount = (uSeg + 1) * rowStride;
  const rawPos = new Float32Array(vertCount * 3);
  const indices = new Uint16Array(uSeg * vSeg * 6);

  for (let i = 0; i <= uSeg; i++) {
    const u = (i / uSeg) * TWO_PI;
    for (let j = 0; j <= vSeg; j++) {
      const v = (j / vSeg) * TWO_PI;
      const [px, py, pz] = evalStaticRibbonPoint(u, v);
      const o = (i * rowStride + j) * 3;
      rawPos[o] = px;
      rawPos[o + 1] = py;
      rawPos[o + 2] = pz;
    }
  }

  let ptr = 0;
  for (let i = 0; i < uSeg; i++) {
    for (let j = 0; j < vSeg; j++) {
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
  geo.setAttribute("position", new BufferAttribute(rawPos, 3));
  geo.setIndex(new BufferAttribute(indices, 1));
  geo.computeVertexNormals();

  const mat = new MeshBasicMaterial();
  const mesh = new Mesh(geo, mat);
  const sampler = new MeshSurfaceSampler(mesh).build();

  const knotQuat = new Quaternion().setFromEuler(KNOT_BASE_EULER);
  const tmpPos = new Vector3();
  const tmpNorm = new Vector3();

  const positions = new Float32Array(pointCount * 3);
  const normals = new Float32Array(pointCount * 3);

  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < pointCount; i++) {
    sampler.sample(tmpPos, tmpNorm);
    tmpPos.applyQuaternion(knotQuat);
    tmpNorm.applyQuaternion(knotQuat).normalize();
    if (tmpPos.y < minY) minY = tmpPos.y;
    if (tmpPos.y > maxY) maxY = tmpPos.y;
    const o = i * 3;
    positions[o] = tmpPos.x;
    positions[o + 1] = tmpPos.y;
    positions[o + 2] = tmpPos.z;
    normals[o] = tmpNorm.x;
    normals[o + 1] = tmpNorm.y;
    normals[o + 2] = tmpNorm.z;
  }

  geo.dispose();
  mat.dispose();

  return {
    positions,
    normals,
    knotHeight: Math.max(1e-4, maxY - minY),
  };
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
    throw new Error(`Unsupported or corrupt binary STL (${path.basename(filePath)}): expected ${expected} bytes, got ${stat.size}`);
  }

  const quat = new Quaternion().setFromEuler(euler);
  const m = [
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

  const buf = Buffer.allocUnsafe(CHUNK_TRIS * 50);

  // Pass 1: total surface area + oriented bounding box without retaining triangles in RAM
  let totalArea = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  let offset = 84;
  let remaining = triCount;
  while (remaining > 0) {
    const n = Math.min(remaining, CHUNK_TRIS);
    fs.readSync(fd, buf, 0, n * 50, offset);
    for (let i = 0; i < n; i++) {
      const b = i * 50;
      const ax0 = buf.readFloatLE(b + 12);
      const ay0 = buf.readFloatLE(b + 16);
      const az0 = buf.readFloatLE(b + 20);
      const bx0 = buf.readFloatLE(b + 24);
      const by0 = buf.readFloatLE(b + 28);
      const bz0 = buf.readFloatLE(b + 32);
      const cx0 = buf.readFloatLE(b + 36);
      const cy0 = buf.readFloatLE(b + 40);
      const cz0 = buf.readFloatLE(b + 44);

      const ax = m[0] * ax0 + m[1] * ay0 + m[2] * az0;
      const ay = m[3] * ax0 + m[4] * ay0 + m[5] * az0;
      const az = m[6] * ax0 + m[7] * ay0 + m[8] * az0;

      const bx = m[0] * bx0 + m[1] * by0 + m[2] * bz0;
      const by = m[3] * bx0 + m[4] * by0 + m[5] * bz0;
      const bz = m[6] * bx0 + m[7] * by0 + m[8] * bz0;

      const cx = m[0] * cx0 + m[1] * cy0 + m[2] * cz0;
      const cy = m[3] * cx0 + m[4] * cy0 + m[5] * cz0;
      const cz = m[6] * cx0 + m[7] * cy0 + m[8] * cz0;

      if (ax < minX) minX = ax; if (ax > maxX) maxX = ax;
      if (bx < minX) minX = bx; if (bx > maxX) maxX = bx;
      if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;

      if (ay < minY) minY = ay; if (ay > maxY) maxY = ay;
      if (by < minY) minY = by; if (by > maxY) maxY = by;
      if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;

      if (az < minZ) minZ = az; if (az > maxZ) maxZ = az;
      if (bz < minZ) minZ = bz; if (bz > maxZ) maxZ = bz;
      if (cz < minZ) minZ = cz; if (cz > maxZ) maxZ = cz;

      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      totalArea += 0.5 * Math.hypot(nx, ny, nz);
    }
    offset += n * 50;
    remaining -= n;
  }

  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const rawHeight = Math.max(1e-4, maxY - minY);
  const normScale = targetHeight / rawHeight;

  // Pre-generate sorted importance targets across [0, totalArea)
  const rng = createSeededRng(seed);
  const areaTargets = new Float64Array(pointCount);
  for (let i = 0; i < pointCount; i++) {
    // Stratified jitter across [0, 1) ensures balanced full-surface coverage
    areaTargets[i] = ((i + rng()) / pointCount) * totalArea;
  }
  areaTargets.sort();

  const positions = new Float32Array(pointCount * 3);
  const normals = new Float32Array(pointCount * 3);

  // Pass 2: stream triangles and emit surface samples whenever cumulative area passes target
  let cumArea = 0;
  let sampleIdx = 0;
  offset = 84;
  remaining = triCount;

  while (remaining > 0 && sampleIdx < pointCount) {
    const n = Math.min(remaining, CHUNK_TRIS);
    fs.readSync(fd, buf, 0, n * 50, offset);
    for (let i = 0; i < n && sampleIdx < pointCount; i++) {
      const b = i * 50;
      const ax0 = buf.readFloatLE(b + 12);
      const ay0 = buf.readFloatLE(b + 16);
      const az0 = buf.readFloatLE(b + 20);
      const bx0 = buf.readFloatLE(b + 24);
      const by0 = buf.readFloatLE(b + 28);
      const bz0 = buf.readFloatLE(b + 32);
      const cx0 = buf.readFloatLE(b + 36);
      const cy0 = buf.readFloatLE(b + 40);
      const cz0 = buf.readFloatLE(b + 44);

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
      const triArea = 0.5 * dblArea;
      const nextCum = cumArea + triArea;

      if (triArea > 0 && sampleIdx < pointCount && areaTargets[sampleIdx] <= nextCum) {
        const invLen = 1 / dblArea;
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        while (sampleIdx < pointCount && areaTargets[sampleIdx] <= nextCum) {
          let r1 = Math.sqrt(rng());
          let r2 = rng();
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
      }

      cumArea = nextCum;
    }
    offset += n * 50;
    remaining -= n;
  }

  fs.closeSync(fd);

  // Fill any floating-point tail sample cleanly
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
 * Computes a 30-bit 3D Morton code (10 bits/axis) inside normalized [-maxHalf, +maxHalf] box
 * so consecutive poses pair spatially nearby regions (no messy cross-screen point tangling).
 */
function spreadBits10(v) {
  let x = v & 0x3ff;
  x = (x | (x << 16)) & 0x30000ff;
  x = (x | (x << 8)) & 0x300f00f;
  x = (x | (x << 4)) & 0x30c30c3;
  x = (x | (x << 2)) & 0x9249249;
  return x;
}

function sortPoseBySpatialMorton(positions, normals, pointCount) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pointCount; i++) {
    const o = i * 3;
    const x = positions[o], y = positions[o + 1], z = positions[o + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const invDx = 1023 / Math.max(1e-5, maxX - minX);
  const invDy = 1023 / Math.max(1e-5, maxY - minY);
  const invDz = 1023 / Math.max(1e-5, maxZ - minZ);

  const order = new Uint32Array(pointCount);
  const keys = new Uint32Array(pointCount);
  for (let i = 0; i < pointCount; i++) {
    order[i] = i;
    const o = i * 3;
    // Weight Y (vertical slice) + azimuth/XZ cleanly by putting Y in top Morton bits via y*1.0
    const qx = Math.min(1023, Math.max(0, ((positions[o] - minX) * invDx) | 0));
    const qy = Math.min(1023, Math.max(0, ((positions[o + 1] - minY) * invDy) | 0));
    const qz = Math.min(1023, Math.max(0, ((positions[o + 2] - minZ) * invDz) | 0));
    keys[i] = (spreadBits10(qy) << 2) | (spreadBits10(qx) << 1) | spreadBits10(qz);
  }
  order.sort((a, b) => keys[a] - keys[b]);

  const sortedPos = new Float32Array(pointCount * 3);
  const sortedNorm = new Float32Array(pointCount * 3);
  for (let i = 0; i < pointCount; i++) {
    const src = order[i] * 3;
    const dst = i * 3;
    sortedPos[dst] = positions[src];
    sortedPos[dst + 1] = positions[src + 1];
    sortedPos[dst + 2] = positions[src + 2];
    sortedNorm[dst] = normals[src];
    sortedNorm[dst + 1] = normals[src + 1];
    sortedNorm[dst + 2] = normals[src + 2];
  }
  return { positions: sortedPos, normals: sortedNorm };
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
    const sorted = sortPoseBySpatialMorton(sampled.positions, sampled.normals, POINT_COUNT);
    poses.push(sorted);
    console.log(`Baked ${item.id} (${sampled.triCount.toLocaleString()} tris) -> ${POINT_COUNT} pts`);
  }

  const sortedKnot = sortPoseBySpatialMorton(knot.positions, knot.normals, POINT_COUNT);
  poses.push(sortedKnot);

  const poseCount = poses.length;

  // Apply ONE identical seeded Fisher-Yates permutation across ALL poses AFTER spatial matching
  // so `geometry.setDrawRange(0, subsetCount)` keeps full-sculpture density AND spatial coherence.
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

  // Compute global max extent across all poses for Int16 quantization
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
  outBuf.writeUInt32LE(1, 4); // format version
  outBuf.writeUInt32LE(poseCount, 8);
  outBuf.writeUInt32LE(POINT_COUNT, 12);
  outBuf.writeFloatLE(knot.knotHeight, 16);
  outBuf.writeFloatLE(maxExtent, 20);
  outBuf.writeUInt32LE(0, 24);
  outBuf.writeUInt32LE(0, 28);

  const delayView = new Uint8Array(outBuf.buffer, outBuf.byteOffset + HEADER_BYTES, POINT_COUNT);
  const delayRng = createSeededRng(0x64656c61);
  for (let i = 0; i < POINT_COUNT; i++) {
    // Match `heartGeometrySampler.ts` uniform `[0..1]` per-point stagger for Knot->Heart morph continuity
    delayView[i] = Math.round(delayRng() * 255);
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
  console.log(`Wrote ${OUT_FILE} (${(totalBytes / 1024).toFixed(1)} KB, maxExtent=${maxExtent.toFixed(4)}) in ${elapsedMs}ms`);
}

main();

