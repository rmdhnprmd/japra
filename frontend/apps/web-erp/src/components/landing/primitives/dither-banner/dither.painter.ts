import { CELL, drawGlyphRects, samplePolyhedronDensity } from "./dither.math";
import {
  evalForegroundDensity,
  evalOrbitalCoronaDensity,
  evalVaultEclipseDensity,
  type PainterFrameUniforms,
} from "./dither.painter-effects";
import { BG_MODE, PINPOINT_KIND, type GridCache } from "./dither.types";

const frameUniforms: PainterFrameUniforms = {
  lx: 0,
  ly: 0,
  cosLx: 0,
  sinLx: 0,
  saturnLdx: 0,
  saturnLdy: 0,
  defaultLdx: 0,
  defaultLdy: 0,
  tProm: 0,
  cosP1: 0,
  sinP1: 0,
  cosP2: 0,
  sinP2: 0,
  cosP3: 0,
  sinP3: 0,
  cosCMaj: 0,
  sinCMaj: 0,
  cosCMin: 0,
  sinCMin: 0,
  flareX: 0,
  flareY: 0,
  cosVW: 0,
  sinVW: 0,
  tThrust: 0,
  tSparkle: 0,
  tUfoRim: 0,
  tUfoBeam: 0,
};

function updateFrameUniforms(
  cache: GridCache,
  lx: number,
  ly: number,
  tSec: number,
): PainterFrameUniforms {
  const isOrbital = cache.variant === "orbital";
  const isVault = cache.variant === "vault";
  const isSaturn = cache.variant === "saturn";

  frameUniforms.lx = lx;
  frameUniforms.ly = ly;
  frameUniforms.cosLx = isSaturn ? Math.cos(lx) : 0;
  frameUniforms.sinLx = isSaturn ? Math.sin(lx) : 0;
  frameUniforms.saturnLdx = 0.45 + lx * 0.34;
  frameUniforms.saturnLdy = -0.36 + ly * 0.34;
  frameUniforms.defaultLdx = 0.48 + lx * 0.34;
  frameUniforms.defaultLdy = -0.36 + ly * 0.34;

  frameUniforms.tProm = tSec * 2.4;
  const tPlasma1 = tSec * 1.05;
  const tPlasma2 = tSec * 0.85;
  const tPlasma3 = tSec * 0.65;
  frameUniforms.cosP1 = isOrbital ? Math.cos(tPlasma1) : 0;
  frameUniforms.sinP1 = isOrbital ? Math.sin(tPlasma1) : 0;
  frameUniforms.cosP2 = isOrbital ? Math.cos(tPlasma2) : 0;
  frameUniforms.sinP2 = isOrbital ? Math.sin(tPlasma2) : 0;
  frameUniforms.cosP3 = isOrbital ? Math.cos(tPlasma3) : 0;
  frameUniforms.sinP3 = isOrbital ? Math.sin(tPlasma3) : 0;

  const tCoronaMajor = isOrbital ? Math.sin(tSec * 0.55) * 0.18 : 0;
  const tCoronaMinor = isOrbital ? tSec * 0.24 : 0;
  frameUniforms.cosCMaj = isOrbital ? Math.cos(tCoronaMajor) : 0;
  frameUniforms.sinCMaj = isOrbital ? Math.sin(tCoronaMajor) : 0;
  frameUniforms.cosCMin = isOrbital ? Math.cos(tCoronaMinor) : 0;
  frameUniforms.sinCMin = isOrbital ? Math.sin(tCoronaMinor) : 0;

  const vaultR = cache.vault?.vaultR ?? 0;
  const flareAng = -2.36 + lx * 0.12;
  frameUniforms.flareX = isVault ? vaultR * Math.cos(flareAng) : 0;
  frameUniforms.flareY = isVault ? 0.02 + vaultR * Math.sin(flareAng) : 0;
  const tVaultWisp = isVault ? Math.sin(tSec * 0.5) * 0.4 : 0;
  frameUniforms.cosVW = isVault ? Math.cos(tVaultWisp) : 0;
  frameUniforms.sinVW = isVault ? Math.sin(tVaultWisp) : 0;

  frameUniforms.tThrust = tSec * 6.4;
  frameUniforms.tSparkle = tSec * 1.8;
  frameUniforms.tUfoRim = tSec * 3.8;
  frameUniforms.tUfoBeam = tSec * 3.2;

  return frameUniforms;
}

function evalCellDensity(
  cache: GridCache,
  idx: number,
  c: number,
  u: PainterFrameUniforms,
  sinLxNeb: number,
  cosLxNeb: number,
  sinLyNeb: number,
  cosLyNeb: number,
  tTwinkle: number,
): number {
  const fg = cache.fgMode[idx];
  if (fg !== 0) {
    return evalForegroundDensity(cache, cache.orbital, idx, fg, u);
  }

  let val = 0.0;
  const mNeb = cache.nebMaxVal[idx];
  if (mNeb > 0) {
    const s = cache.nebSinA[idx] * cosLxNeb + cache.nebCosA[idx] * sinLxNeb;
    const cs = cache.nebCosB[idx] * cosLyNeb + cache.nebSinB[idx] * sinLyNeb;
    const wisp = 0.5 + 0.32 * s + 0.18 * cs;
    const cloudStrength = Math.max(0.08, cache.nebBandProfile[idx] * 0.55 + wisp * 0.45);
    if (cloudStrength * 0.34 > cache.nebThresh[idx]) {
      val = mNeb;
    }
  }

  const pk = cache.pinpointKind[idx];
  if (pk === PINPOINT_KIND.TWINKLE) {
    const twinkle = 0.78 + 0.22 * Math.sin(tTwinkle + cache.pinpointPhase[idx]);
    const tv = 1.02 * twinkle;
    if (tv > val) val = tv;
  } else if (pk === PINPOINT_KIND.STATIC) {
    if (0.68 > val) val = 0.68;
  }

  const vlt = cache.vault;
  if (vlt && vlt.vaultWaveCell[idx]) {
    const waveY1 = vlt.vaultWaveColY[c];
    const cellPy = cache.py[idx];
    if (Math.abs(cellPy - waveY1) < 0.015 || Math.abs(cellPy + waveY1) < 0.015) {
      if (0.54 > val) val = 0.54;
    }
  }

  const bm = cache.bgMode[idx];
  if (bm === BG_MODE.SET) {
    val = cache.bgVal[idx];
  } else if (bm === BG_MODE.MAX && cache.bgVal[idx] > val) {
    val = cache.bgVal[idx];
  }

  if (cache.starClear[idx]) {
    val = 0.0;
  }
  if (cache.starConstVal[idx] > val) {
    val = cache.starConstVal[idx];
  }
  const psi = cache.starPulseIdx[idx];
  if (psi >= 0) {
    const sv = cache.starPulseWeight[idx] * cache.starPulses[psi];
    if (sv > val) val = sv;
  }

  const orb = cache.orbital;
  if (orb && orb.inCoronaZone[idx]) {
    val = evalOrbitalCoronaDensity(orb, idx, u, val);
  } else if (vlt && vlt.inVaultEclipseZone[idx] > 0) {
    val = evalVaultEclipseDensity(vlt, idx, cache.px[idx], cache.py[idx], u, val);
  }

  return val;
}

export function paintGridCache(
  ctx: CanvasRenderingContext2D,
  cache: GridCache,
  offsetX: number,
  offsetY: number,
  lx: number,
  ly: number,
  tSec: number,
  fullRepaint: boolean,
  lightChanged: boolean,
) {
  const {
    variant,
    cols,
    rows,
    px,
    py,
    bayerScaled,
    activeStars,
    starPulses,
    vault: vlt,
    cellLevels,
    clearCells,
    drawCells,
    idleAnimatedCells,
    idleAnimatedCount,
    lightSensitiveCells,
    lightSensitiveCount,
  } = cache;

  for (let i = 0; i < activeStars.length; i++) {
    starPulses[i] = 0.9 + 0.1 * Math.sin(tSec * 1.6 + activeStars[i].phase);
  }

  const lxNeb = lx * 0.25;
  const lyNeb = ly * 0.2;
  const sinLxNeb = Math.sin(lxNeb);
  const cosLxNeb = Math.cos(lxNeb);
  const sinLyNeb = Math.sin(lyNeb);
  const cosLyNeb = Math.cos(lyNeb);
  const tTwinkle = tSec * 2.1;

  const isPolyhedron = variant === "polyhedron";
  const u = updateFrameUniforms(cache, lx, ly, tSec);

  if (vlt) {
    const tWave = tSec * 0.35;
    for (let c = 0; c < cols; c++) {
      vlt.vaultWaveColY[c] = 0.22 * Math.sin(px[c] * 2.1 + tWave);
    }
  }

  if (fullRepaint) {
    for (let r = 0; r < rows; r++) {
      const drawY = offsetY + r * CELL;
      const vPoly = isPolyhedron ? (r + 0.5) / rows : 0;
      const rowBase = r * cols;

      for (let c = 0; c < cols; c++) {
        const idx = rowBase + c;
        const density = isPolyhedron
          ? samplePolyhedronDensity((c + 0.5) / cols, vPoly, px[idx], py[idx], lx, ly)
          : evalCellDensity(cache, idx, c, u, sinLxNeb, cosLxNeb, sinLyNeb, cosLyNeb, tTwinkle);

        const delta = density - bayerScaled[idx];
        const level = delta <= 0 ? 0 : Math.min(5, Math.floor(delta * 6.2));
        cellLevels[idx] = level;
        if (level > 0) {
          drawGlyphRects(ctx, level, offsetX + c * CELL, drawY);
        }
      }
    }
    return;
  }

  let clearCount = 0;
  let drawCount = 0;

  const diffCell = (idx: number) => {
    const r = (idx / cols) | 0;
    const c = idx - r * cols;
    const density = isPolyhedron
      ? samplePolyhedronDensity(
          (c + 0.5) / cols,
          (r + 0.5) / rows,
          px[idx],
          py[idx],
          lx,
          ly,
        )
      : evalCellDensity(cache, idx, c, u, sinLxNeb, cosLxNeb, sinLyNeb, cosLyNeb, tTwinkle);

    const delta = density - bayerScaled[idx];
    const level = delta <= 0 ? 0 : Math.min(5, Math.floor(delta * 6.2));
    const prevLevel = cellLevels[idx];
    if (level !== prevLevel) {
      if (prevLevel !== 0) clearCells[clearCount++] = idx;
      cellLevels[idx] = level;
      if (level !== 0) drawCells[drawCount++] = idx;
    }
  };

  // Idle fast-path: evaluate only the compact list of time-animated cells (~5-10% of grid).
  for (let i = 0; i < idleAnimatedCount; i++) {
    diffCell(idleAnimatedCells[i]);
  }

  // Hover/settling path: also evaluate disjoint pointer-lit cells only when (lx, ly) moved.
  if (lightChanged) {
    for (let i = 0; i < lightSensitiveCount; i++) {
      diffCell(lightSensitiveCells[i]);
    }
  }

  // Zero-touch GPU skip: if no quantized cell changed level, issue 0 Canvas 2D draw calls.
  if (clearCount === 0 && drawCount === 0) return;

  for (let i = 0; i < clearCount; i++) {
    const idx = clearCells[i];
    const r = (idx / cols) | 0;
    const c = idx - r * cols;
    ctx.clearRect(offsetX + c * CELL, offsetY + r * CELL, CELL, CELL);
  }

  for (let i = 0; i < drawCount; i++) {
    const idx = drawCells[i];
    const r = (idx / cols) | 0;
    const c = idx - r * cols;
    drawGlyphRects(ctx, cellLevels[idx], offsetX + c * CELL, offsetY + r * CELL);
  }
}
