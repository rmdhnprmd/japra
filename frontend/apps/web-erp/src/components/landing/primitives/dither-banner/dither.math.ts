import type { CosmosComet, CosmosPlanet } from "./dither.types";

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

export const BAYER_SCALED = new Float32Array(16);
for (let r = 0; r < 4; r++) {
  for (let c = 0; c < 4; c++) {
    BAYER_SCALED[r * 4 + c] = (BAYER_4X4[r][c] / 16) * 0.45;
  }
}

export const CELL = 7;

const MINI_RING_COS = Math.cos(-0.28);
const MINI_RING_SIN = Math.sin(-0.28);
export const SATURN_COS_T = Math.cos(0.25);
export const SATURN_SIN_T = Math.sin(0.25);

/** Deterministic cell hash in [0, 1) for crisp starfield micro-dots without Bayer scanlines. */
export function cellHash(c: number, r: number): number {
  let h = (c * 374761393 + r * 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawGlyphRects(
  ctx: CanvasRenderingContext2D,
  level: number,
  x: number,
  y: number,
): void {
  if (level <= 0) return;
  if (level === 1) {
    // Micro single dot (·)
    ctx.fillRect(x + 3, y + 3, 1, 1);
    return;
  }
  if (level === 2) {
    // Double vertical dot (:)
    ctx.fillRect(x + 3, y + 1, 1, 1);
    ctx.fillRect(x + 3, y + 4, 1, 1);
    return;
  }
  if (level === 3) {
    // 4-point quad dot pattern
    ctx.fillRect(x + 1, y + 1, 1, 1);
    ctx.fillRect(x + 4, y + 1, 1, 1);
    ctx.fillRect(x + 1, y + 4, 1, 1);
    ctx.fillRect(x + 4, y + 4, 1, 1);
    return;
  }
  if (level === 4) {
    // Crisp 3x3 pixel square glyph (preserves 9px ink area)
    ctx.fillRect(x + 2, y + 2, 3, 3);
    return;
  }
  // Level 5: Bold heavy 5x5 pixel square
  ctx.fillRect(x + 1, y + 1, 5, 5);
}

/** Shared tilted distant spiral galaxy. Returns `currentVal` outside galaxy bounds. */
export function sampleSpiralGalaxy(
  px: number,
  py: number,
  gx: number,
  gy: number,
  radius: number,
  currentVal: number,
): number {
  const gdx = px - gx;
  const gdy = py - gy;
  const grx = gdx * 0.94 - gdy * 0.34;
  const gry = (gdx * 0.34 + gdy * 0.94) / 0.46;
  const gr = Math.hypot(grx, gry);
  if (gr >= radius) return currentVal;

  const ang = Math.atan2(gry, grx);
  const arm = Math.cos(ang * 2 - gr * 20.0 + 0.6);
  if (gr < radius * 0.185) {
    return Math.max(currentVal, 1.26 - gr * 4.0);
  }
  if (arm > 0.24) {
    return Math.max(currentVal, 0.78 + arm * 0.28 - gr * 1.15);
  }
  if (gr < radius * 0.88) {
    return Math.min(currentVal, 0.0);
  }
  return currentVal;
}

/** Shared diagonal comets with glowing head + tapering tail + clean coma halo. */
export function renderComets(
  comets: readonly CosmosComet[],
  aspect: number,
  px: number,
  py: number,
  currentVal: number,
): number {
  let val = currentVal;
  for (let i = 0; i < comets.length; i++) {
    const cm = comets[i];
    if (Math.abs(cm.hx) > aspect * 0.48) continue;
    const dx = px - cm.hx;
    const dy = py - cm.hy;
    const along = dx * cm.dirX + dy * cm.dirY;
    const perp = Math.abs(-dx * cm.dirY + dy * cm.dirX);
    if (along > -0.04 && along < cm.len + 0.03 && perp < 0.055) {
      const headD = Math.hypot(dx, dy);
      if (headD < 0.025) return 1.32;
      if (along >= 0 && along < cm.len) {
        const taper = 1 - along / cm.len;
        if (perp < 0.024 * taper + 0.004) {
          return Math.max(val, 0.56 + taper * 0.68);
        }
      }
      if (headD < 0.045) val = 0.0;
    }
  }
  return val;
}

export type PlanetSampleScratch = {
  /** 0 = outside, 1 = static density (`val`), 2 = dynamically lit (`base`, `nx`, `ny`, `rimMin`) */
  kind: 0 | 1 | 2;
  val: number;
  base: number;
  nx: number;
  ny: number;
  rimMin: number;
};

export const planetScratch: PlanetSampleScratch = {
  kind: 0,
  val: 0,
  base: 0,
  nx: 0,
  ny: 0,
  rimMin: 0,
};

function writeLitSphereSample(
  out: PlanetSampleScratch,
  nx: number,
  ny: number,
  base: number,
  rimMin: number,
): void {
  out.kind = 2;
  out.base = base;
  out.nx = nx * 0.38;
  out.ny = ny * 0.38;
  out.rimMin = rimMin;
}

/** Precomputes static geometry and shading terms for a planet/moon/ringed exoplanet cell. */
export function samplePlanetGeometry(
  p: CosmosPlanet,
  px: number,
  py: number,
  out: PlanetSampleScratch,
): void {
  const dx = px - p.x;
  const dy = py - p.y;
  const d = Math.hypot(dx, dy);

  if (p.hasRing) {
    const prx = dx * MINI_RING_COS - dy * MINI_RING_SIN;
    const pry = dx * MINI_RING_SIN + dy * MINI_RING_COS;
    const prr = Math.hypot(prx, pry / 0.28);
    const inMiniRing = prr >= p.r * 1.24 && prr <= p.r * 1.88;
    const frontMiniRing = pry >= 0;

    if (inMiniRing && frontMiniRing) {
      out.kind = 1;
      out.val = 0.96 - (prr - p.r * 1.24) * 0.7;
      return;
    }
    if (d < p.r && frontMiniRing && prr >= p.r * 1.12 && prr < p.r * 1.24) {
      out.kind = 1;
      out.val = 0.0;
      return;
    }
    if (d < p.r) {
      const nx = dx / p.r;
      const ny = dy / p.r;
      const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
      const base = 1.06 - nz * 0.56 * 0.38 + Math.sin((pry / p.r) * 9.5) * 0.14;
      writeLitSphereSample(out, nx, ny, base, d > p.r * 0.85 ? 0.94 : 0.50);
      return;
    }
    if (d < p.r + 0.03) {
      out.kind = 1;
      out.val = 0.0;
      return;
    }
    if (inMiniRing && !frontMiniRing) {
      out.kind = 1;
      out.val = 0.86 - (prr - p.r * 1.24) * 0.6;
      return;
    }
    if (prr >= p.r * 1.1 && prr <= p.r * 1.98) {
      out.kind = 1;
      out.val = 0.0;
      return;
    }
    out.kind = 0;
    return;
  }

  if (d >= p.r + 0.032) {
    out.kind = 0;
    return;
  }
  if (d >= p.r) {
    out.kind = 1;
    out.val = 0.0;
    return;
  }

  const nx = dx / p.r;
  const ny = dy / p.r;
  const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
  let base = 1.06 - nz * 0.56 * 0.38;
  if (p.style === "banded") {
    base += Math.sin(ny * 9.5 + nx * 1.2) * 0.15;
  } else if (p.style === "crater") {
    const c1 = Math.hypot(nx + 0.22, ny - 0.14) < 0.25;
    const c2 = Math.hypot(nx - 0.28, ny + 0.22) < 0.19;
    const c3 = Math.hypot(nx + 0.05, ny + 0.38) < 0.14;
    if (c1 || c2 || c3) base += 0.18;
  }
  writeLitSphereSample(out, nx, ny, base, d > p.r * 0.85 ? 0.94 : 0.48);
}

export function samplePolyhedronDensity(
  u: number,
  v: number,
  px: number,
  py: number,
  lx: number,
  ly: number,
): number {
  let val = 0.22 + (1 - v) * 0.14 + Math.max(0, 0.35 - u) * 0.18;

  if (v > 0.72 - u * 0.42 && u < 0.56) {
    val = Math.max(val, 0.52 + (u * 0.3 + v * 0.2) + lx * 0.06);
  }

  if (u > 0.72 && v > 1.05 - u * 0.85) {
    val = Math.max(val, 0.62 + (u - 0.72) * 0.7);
  }

  const cx = px + 0.04;
  const cy = py - 0.02;
  const dist = Math.hypot(cx, cy);
  const ang = Math.atan2(cy, cx);
  const starR = 0.25 + 0.045 * Math.cos(ang * 8);
  if (dist < starR) {
    const nx = cx / starR;
    const ny = cy / starR;
    const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
    const facet = Math.floor((ang + Math.PI) / (Math.PI / 4));
    const shade =
      0.68 +
      (facet % 2 === 0 ? 0.14 : -0.06) +
      (nx * lx + ny * ly) * 0.22 -
      nz * 0.08;
    val = Math.max(val, Math.min(0.98, shade));
  }
  return val;
}

