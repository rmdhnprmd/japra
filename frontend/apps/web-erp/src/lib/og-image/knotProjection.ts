import {
  FOV_DEG,
  KNOT_CENTER_COMPENSATION_X,
  KNOT_CENTER_COMPENSATION_Y,
  TWO_PI,
} from "@/components/landing/hero/core/math/heroCoreMath";

const BUFFER_W = 600;
const BUFFER_H = 315;
const U_STEPS = 96;
const V_STEPS = 16;

// Matches KNOT_BASE_EULER = new Euler(0.46, -0.28, 1.42, "XYZ")
const EULER_X = 0.46;
const EULER_Y = -0.28;
const EULER_Z = 1.42;

const CAM_DIST = 6.2;
const HERO_SCALE = 0.86;
const HALF_FOV_TAN = Math.tan((FOV_DEG * Math.PI) / 360);
const ASPECT = BUFFER_W / BUFFER_H;

const KEY_DIR = normalize3(0.54863, 0.678306, 0.488779);
const FILL_DIR = normalize3(-0.823851, -0.400792, 0.400792);
const RIM_DIR = normalize3(-0.220752, 0.581982, -0.782666);

export interface KnotPathLayer {
  color: string;
  d: string;
}

const COLOR_PALETTE = [
  "#15171a", // 0: deep body shadow
  "#1b1f25", // 1: obsidian core
  "#232932", // 2: slate body
  "#2e3642", // 3: mid slate
  "#3c4654", // 4: cool slate
  "#4c5868", // 5: steel slate
  "#5d6b7d", // 6: louver mid
  "#718094", // 7: silver slate
  "#8796aa", // 8: cool silver
  "#9dabbe", // 9: bright silver
  "#aebbd0", // 10: peak louver highlight
  "#5a86a8", // 11: cyan grazing fringe
  "#845746", // 12: warm grazing fringe
] as const;

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  const t = clamp((x - edge0) / (denom === 0 ? 1e-5 : denom), 0, 1);
  return t * t * (3 - 2 * t);
}

function evalKnotSpine(u: number): [number, number, number, number, number] {
  const phi = 2.0 * u + 0.3 * Math.sin(u) + 0.12 * Math.cos(2.0 * u);
  const q = 3.0 * u + 0.34 * Math.sin(u);
  const rMod = 1.52 + 0.58 * Math.cos(q) + 0.16 * Math.sin(2.0 * u);
  const px = rMod * Math.cos(phi) * 1.14 + 0.18 * Math.sin(u);
  const py = rMod * Math.sin(phi) * 1.04;
  const pz = 1.42 * Math.sin(q) + 0.34 * Math.cos(2.0 * u);
  return [px, py, pz, phi, q];
}

function evalRibbonFrame(u: number) {
  const du = 0.004;
  const [cx, cy, cz, phi0, q0] = evalKnotSpine(u);
  const [px, py, pz] = evalKnotSpine(u + du);
  const [nxS, nyS, nzS] = evalKnotSpine(u - du);

  const [tx, ty, tz] = normalize3(px - nxS, py - nyS, pz - nzS);
  const rx = Math.cos(phi0);
  const ry = Math.sin(phi0);

  // cross(tang, (rx, ry, 0))
  const [nbx, nby, nbz] = normalize3(-tz * ry, tz * rx, tx * ry - ty * rx);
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
  const swell = 0.2 + 0.28 * outerMask + 0.05 * Math.sin(2.0 * u);
  const wRad = swell * (1.22 + 0.16 * Math.sin(2.0 * u));
  const tRad = swell * (0.86 + 0.1 * Math.cos(3.0 * u));

  return { cx, cy, cz, nx, ny, nz, bx, by, bz, wRad, tRad, outerMask };
}

function evalRibbonVertex(u: number, v: number) {
  const f = evalRibbonFrame(u);
  const cv = Math.cos(v);
  const sv = Math.sin(v);
  const lxScale = cv + 0.08 * (sv * sv - 0.5);
  const lyScale = sv * (0.94 + 0.06 * cv);

  const posX = f.cx + f.nx * (f.wRad * lxScale) + f.bx * (f.tRad * lyScale);
  const posY = f.cy + f.ny * (f.wRad * lxScale) + f.by * (f.tRad * lyScale);
  const posZ = f.cz + f.nz * (f.wRad * lxScale) + f.bz * (f.tRad * lyScale);

  const dlx = f.wRad * sv * (0.16 * cv - 1.0);
  const dly = f.tRad * (0.94 * cv + 0.06 * (cv * cv - sv * sv));
  const dPdvX = f.nx * dlx + f.bx * dly;
  const dPdvY = f.ny * dlx + f.by * dly;
  const dPdvZ = f.nz * dlx + f.bz * dly;

  const du = 0.0035;
  const f1 = evalRibbonFrame(u + du);
  const p1X = f1.cx + f1.nx * (f1.wRad * lxScale) + f1.bx * (f1.tRad * lyScale);
  const p1Y = f1.cy + f1.ny * (f1.wRad * lxScale) + f1.by * (f1.tRad * lyScale);
  const p1Z = f1.cz + f1.nz * (f1.wRad * lxScale) + f1.bz * (f1.tRad * lyScale);

  const dPduX = p1X - posX;
  const dPduY = p1Y - posY;
  const dPduZ = p1Z - posZ;

  const [normX, normY, normZ] = normalize3(
    dPduY * dPdvZ - dPduZ * dPdvY,
    dPduZ * dPdvX - dPduX * dPdvZ,
    dPduX * dPdvY - dPduY * dPdvX,
  );

  return { posX, posY, posZ, normX, normY, normZ, outer: f.outerMask };
}

/** Intrinsic XYZ Euler matrix components matching Three.js Euler("XYZ"). */
function buildEulerMatrix(ex: number, ey: number, ez: number): number[] {
  const a = Math.cos(ex);
  const b = Math.sin(ex);
  const c = Math.cos(ey);
  const d = Math.sin(ey);
  const e = Math.cos(ez);
  const f = Math.sin(ez);
  const ae = a * e;
  const af = a * f;
  const be = b * e;
  const bf = b * f;
  return [
    c * e, -c * f, d,
    af + be * d, ae - bf * d, -b * c,
    bf - ae * d, be + af * d, a * c,
  ];
}

function scanStripe(phase: number, lumVal: number, aaWidth: number): number {
  const carrier = 0.5 + 0.5 * Math.cos(phase);
  const duty = clamp(lumVal * 0.94, 0, 0.94);
  const thr = 1.0 - duty;
  return smoothstep(thr - aaWidth, thr + aaWidth, carrier);
}

interface ProjectedVertex {
  sx: number;
  sy: number;
  vx: number;
  vy: number;
  vz: number;
  nx: number;
  ny: number;
  nz: number;
  outer: number;
}

function computeKnotLouverLayers(): KnotPathLayer[] {
  const m = buildEulerMatrix(EULER_X, EULER_Y, EULER_Z);
  const compX = KNOT_CENTER_COMPENSATION_X * HERO_SCALE;
  const compY = KNOT_CENTER_COMPENSATION_Y * HERO_SCALE;

  const rowStride = V_STEPS + 1;
  const verts: ProjectedVertex[] = new Array((U_STEPS + 1) * rowStride);

  for (let i = 0; i <= U_STEPS; i++) {
    const u = (i / U_STEPS) * TWO_PI;
    for (let j = 0; j <= V_STEPS; j++) {
      const v = (j / V_STEPS) * TWO_PI;
      const raw = evalRibbonVertex(u, v);

      const rx = (m[0] * raw.posX + m[1] * raw.posY + m[2] * raw.posZ) * HERO_SCALE + compX;
      const ry = (m[3] * raw.posX + m[4] * raw.posY + m[5] * raw.posZ) * HERO_SCALE + compY;
      const rz = (m[6] * raw.posX + m[7] * raw.posY + m[8] * raw.posZ) * HERO_SCALE;

      const rnx = m[0] * raw.normX + m[1] * raw.normY + m[2] * raw.normZ;
      const rny = m[3] * raw.normX + m[4] * raw.normY + m[5] * raw.normZ;
      const rnz = m[6] * raw.normX + m[7] * raw.normY + m[8] * raw.normZ;

      const vz = rz - CAM_DIST;
      const invNegZ = 1 / Math.max(0.5, -vz);
      const ndcY = (ry * invNegZ) / HALF_FOV_TAN;
      const ndcX = (rx * invNegZ) / (HALF_FOV_TAN * ASPECT);

      verts[i * rowStride + j] = {
        sx: (ndcX * 0.5 + 0.5) * BUFFER_W,
        sy: (0.5 - ndcY * 0.5) * BUFFER_H,
        vx: rx,
        vy: ry,
        vz,
        nx: rnx,
        ny: rny,
        nz: rnz,
        outer: raw.outer,
      };
    }
  }

  const pixelCount = BUFFER_W * BUFFER_H;
  const zBuf = new Float32Array(pixelCount).fill(-1e9);
  const colorIdxBuf = new Int8Array(pixelCount).fill(-1);

  const rasterizeTri = (a: ProjectedVertex, b: ProjectedVertex, c: ProjectedVertex) => {
    const area = (b.sx - a.sx) * (c.sy - a.sy) - (b.sy - a.sy) * (c.sx - a.sx);
    // SVG y points down; front-facing CCW in 3D maps to area < 0 in screen coords
    if (area >= -0.05) return;
    const invArea = 1 / area;

    const minX = Math.max(0, Math.floor(Math.min(a.sx, b.sx, c.sx)));
    const maxX = Math.min(BUFFER_W - 1, Math.ceil(Math.max(a.sx, b.sx, c.sx)));
    const minY = Math.max(0, Math.floor(Math.min(a.sy, b.sy, c.sy)));
    const maxY = Math.min(BUFFER_H - 1, Math.ceil(Math.max(a.sy, b.sy, c.sy)));

    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((b.sx - px) * (c.sy - py) - (b.sy - py) * (c.sx - px)) * invArea;
        const w1 = ((c.sx - px) * (a.sy - py) - (c.sy - py) * (a.sx - px)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;

        const vz = w0 * a.vz + w1 * b.vz + w2 * c.vz;
        const idx = y * BUFFER_W + x;
        if (vz <= zBuf[idx]) continue;
        zBuf[idx] = vz;

        const vx = w0 * a.vx + w1 * b.vx + w2 * c.vx;
        const vy = w0 * a.vy + w1 * b.vy + w2 * c.vy;
        const [nx, ny, nz] = normalize3(
          w0 * a.nx + w1 * b.nx + w2 * c.nx,
          w0 * a.ny + w1 * b.ny + w2 * c.ny,
          w0 * a.nz + w1 * b.nz + w2 * c.nz,
        );
        const outer = w0 * a.outer + w1 * b.outer + w2 * c.outer;

        const [vdX, vdY, vdZ] = normalize3(-vx, -vy, -vz);
        const facing = clamp(nx * vdX + ny * vdY + nz * vdZ, 0, 1);

        const keyNdotL = nx * KEY_DIR[0] + ny * KEY_DIR[1] + nz * KEY_DIR[2];
        const keyDiff = Math.pow(Math.max(keyNdotL, 0), 1.35);
        const keyWrap = smoothstep(-0.35, 0.85, keyNdotL);
        const fillDiff = Math.pow(
          Math.max(nx * FILL_DIR[0] + ny * FILL_DIR[1] + nz * FILL_DIR[2], 0),
          1.5,
        );
        const backRim = Math.max(nx * RIM_DIR[0] + ny * RIM_DIR[1] + nz * RIM_DIR[2], 0);

        const [hx, hy, hz] = normalize3(KEY_DIR[0] + vdX, KEY_DIR[1] + vdY, KEY_DIR[2] + vdZ);
        const keySpec = Math.pow(Math.max(nx * hx + ny * hy + nz * hz, 0), 36.0);
        const fresnel = Math.pow(1.0 - facing, 2.8);

        const relZ = vz + CAM_DIST;
        const depthAtten = smoothstep(-1.45, 1.25, relZ);
        const ao = 0.56 + (1.04 - 0.56) * outer;
        const edgeFeather = smoothstep(0.01, 0.14, facing);

        const bodyShade = 0.04 + 0.34 * keyWrap + 0.38 * keyDiff + 0.11 * fillDiff + 0.2 * backRim * fresnel;
        const bodyLum = clamp(bodyShade * (0.32 + 0.68 * depthAtten) * ao * edgeFeather, 0, 1);

        const rawLum = 0.02 + 0.52 * keyDiff + 0.16 * keyWrap + 0.12 * fillDiff + 0.44 * keySpec + 0.34 * fresnel + 0.22 * backRim * fresnel;
        const lum = clamp(smoothstep(0.08, 0.94, rawLum) * (0.3 + 0.74 * depthAtten) * ao * edgeFeather, 0, 0.96);

        const graze = Math.pow(1.0 - facing, 1.85) * edgeFeather;
        const contourDeflect = ny * 1.45 - nz * 0.75 + relZ * 0.55;
        const fragY = (BUFFER_H - 1 - y) * 2;
        const phase = fragY * 0.9 + contourDeflect;

        const barG = scanStripe(phase, lum, 0.252);
        const shift = (ny * 0.62 + nx * 0.24 + 0.28) * graze * 1.25;
        const barR = scanStripe(phase + shift, clamp(lum * (1 + 0.14 * graze), 0, 1), 0.252);
        const barB = scanStripe(phase - shift, clamp(lum * (1 + 0.16 * graze), 0, 1), 0.252);

        const rLead = Math.max(0, barR - barB) * graze;
        const bLead = Math.max(0, barB - barR) * graze;

        let bucket: number;
        if (bLead > 0.22 && lum > 0.2) {
          bucket = 11;
        } else if (rLead > 0.22 && lum > 0.2) {
          bucket = 12;
        } else if (barG > 0.42) {
          const litIdx = Math.round(3 + clamp(lum * 1.05, 0, 1) * 7);
          bucket = clamp(litIdx, 3, 10);
        } else {
          bucket = bodyLum > 0.45 ? 1 : 0;
        }
        colorIdxBuf[idx] = bucket;
      }
    }
  };

  for (let i = 0; i < U_STEPS; i++) {
    for (let j = 0; j < V_STEPS; j++) {
      const a = verts[i * rowStride + j];
      const b = verts[(i + 1) * rowStride + j];
      const c = verts[(i + 1) * rowStride + (j + 1)];
      const d = verts[i * rowStride + (j + 1)];
      rasterizeTri(a, b, c);
      rasterizeTri(a, c, d);
    }
  }

  const pathChunks: string[][] = COLOR_PALETTE.map(() => []);
  for (let y = 0; y < BUFFER_H; y++) {
    const sy = y * 2;
    let x = 0;
    while (x < BUFFER_W) {
      const bucket = colorIdxBuf[y * BUFFER_W + x];
      if (bucket < 0) {
        x++;
        continue;
      }
      let end = x + 1;
      while (end < BUFFER_W && colorIdxBuf[y * BUFFER_W + end] === bucket) {
        end++;
      }
      const sx = x * 2;
      const sw = (end - x) * 2;
      pathChunks[bucket].push(`M${sx} ${sy}h${sw}v2h-${sw}z`);
      x = end;
    }
  }

  return COLOR_PALETTE.map((color, idx) => ({
    color,
    d: pathChunks[idx].join(""),
  })).filter((layer) => layer.d.length > 0);
}

let cachedKnotLayers: KnotPathLayer[] | null = null;

/** Returns cached 3D horizontal-louver ribbon knot SVG paths matching HeroCoreBackground3D. */
export function getHeroKnotLouverLayers(): readonly KnotPathLayer[] {
  if (!cachedKnotLayers) {
    cachedKnotLayers = computeKnotLouverLayers();
  }
  return cachedKnotLayers;
}
