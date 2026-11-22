import {
  applyCometOverlay,
  applyGalaxyOverlay,
  collectActivePlanets,
  populateActivePlanetsCell,
  populateCrescentMoonCell,
  populateNebulaAndPinpoints,
  populateStarLookupMaps,
  type CrescentMoonSpec,
} from "./dither.grid-celestial";
import {
  populateOrbitalBgOverlay,
  populateOrbitalSunCell,
  populateSaturnBodyCell,
  populateVaultEclipseCell,
} from "./dither.grid-scenes";
import { BAYER_SCALED } from "./dither.math";
import {
  COSMOS_COMETS,
  VAULT_COMETS,
  buildOrbitalSetup,
} from "./dither.presets";
import type {
  DitherBannerVariant,
  GridCache,
  OrbitalGridBuffers,
  OrbitalSetup,
  VaultGridBuffers,
} from "./dither.types";

function allocateOrbitalBuffers(
  orbital: OrbitalSetup,
  total: number,
): OrbitalGridBuffers {
  return {
    sunX: orbital.sunX,
    sunY: orbital.sunY,
    sunR: orbital.sunR,
    inCoronaZone: new Uint8Array(total),
    dSun: new Float32Array(total),
    radialFalloffPow: new Float32Array(total),
    sunCos9: new Float32Array(total),
    sunSin9: new Float32Array(total),
    sunCos5: new Float32Array(total),
    sunSin5: new Float32Array(total),
    sunSinX19: new Float32Array(total),
    sunCosX19: new Float32Array(total),
    sunCosY19: new Float32Array(total),
    sunSinY19: new Float32Array(total),
    sunSinD28: new Float32Array(total),
    sunCosD28: new Float32Array(total),
  };
}

function allocateVaultBuffers(
  cols: number,
  total: number,
  vaultR: number,
): VaultGridBuffers {
  return {
    vaultR,
    vaultWaveCell: new Uint8Array(total),
    vaultWaveColY: new Float32Array(cols),
    inVaultEclipseZone: new Uint8Array(total),
    vaultStaticVal: new Float32Array(total),
    vaultCos14: new Float32Array(total),
    vaultSin14: new Float32Array(total),
    vaultBaseTerm: new Float32Array(total),
    vaultRadialFadePow: new Float32Array(total),
  };
}

function allocateGridCache(
  variant: DitherBannerVariant,
  cols: number,
  rows: number,
  aspect: number,
  orbital: OrbitalSetup | null,
): GridCache {
  const total = cols * rows;
  const starClear = new Uint8Array(total);
  const starConstVal = new Float32Array(total);
  const starPulseIdx = new Int16Array(total);
  starPulseIdx.fill(-1);
  const starPulseWeight = new Float32Array(total);
  const activeStars = populateStarLookupMaps(
    variant,
    aspect,
    cols,
    rows,
    starClear,
    starConstVal,
    starPulseIdx,
    starPulseWeight,
  );

  const planetCellIdx = new Int8Array(total);
  planetCellIdx.fill(-1);
  const activePlanets = collectActivePlanets(variant, aspect, orbital);

  return {
    variant,
    cols,
    rows,
    total,
    aspect,
    px: new Float32Array(total),
    py: new Float32Array(total),
    bayerScaled: new Float32Array(total),
    nebBandProfile: new Float32Array(total),
    nebSinA: new Float32Array(total),
    nebCosA: new Float32Array(total),
    nebCosB: new Float32Array(total),
    nebSinB: new Float32Array(total),
    nebMaxVal: new Float32Array(total),
    nebThresh: new Float32Array(total),
    pinpointKind: new Uint8Array(total),
    pinpointPhase: new Float32Array(total),
    bgMode: new Uint8Array(total),
    bgVal: new Float32Array(total),
    starClear,
    starConstVal,
    starPulseIdx,
    starPulseWeight,
    activeStars,
    starPulses: new Float32Array(activeStars.length),
    fgMode: new Uint8Array(total),
    fgVal1: new Float32Array(total),
    fgVal2: new Float32Array(total),
    fgBase: new Float32Array(total),
    fgNx: new Float32Array(total),
    fgNy: new Float32Array(total),
    fgRimMin: new Float32Array(total),
    planetCellIdx,
    activePlanets,
    orbital: orbital ? allocateOrbitalBuffers(orbital, total) : null,
    vault:
      variant === "vault"
        ? allocateVaultBuffers(cols, total, aspect < 2.4 ? 0.21 : 0.255)
        : null,
    cellLevels: new Uint8Array(total),
    clearCells: new Int32Array(total),
    drawCells: new Int32Array(total),
  };
}

function createMoonSpec(
  variant: DitherBannerVariant,
  aspect: number,
): CrescentMoonSpec | null {
  if (variant === "saturn") {
    return {
      x: aspect < 2.6 ? -0.74 : -1.04,
      y: aspect < 2.6 ? -0.25 : -0.19,
      r: aspect < 2.6 ? 0.145 : 0.185,
      haloMargin: 0.036,
      cutX: 0.44,
      cutY: 0.22,
      cutR: 0.80,
      craters: [
        [0.34, -0.11, 0.17],
        [0.13, 0.37, 0.13],
        [0.51, 0.20, 0.11],
      ],
      dynamicLit: true,
    };
  }
  if (variant === "vault") {
    return {
      x: aspect < 2.4 ? -0.58 : -0.78,
      y: -0.17,
      r: aspect < 2.4 ? 0.11 : 0.128,
      haloMargin: 0.032,
      cutX: 0.42,
      cutY: 0.18,
      cutR: 0.78,
      craters: [
        [0.32, -0.10, 0.17],
        [0.14, 0.34, 0.12],
      ],
      dynamicLit: false,
    };
  }
  return null;
}

export function buildGridCache(
  variant: DitherBannerVariant,
  cols: number,
  rows: number,
): GridCache {
  const aspect = Math.max(1.4, cols / Math.max(1, rows));
  const isOrbital = variant === "orbital";
  const isVault = variant === "vault";
  const seedOffset = isOrbital ? 7 : isVault ? 13 : 0;
  const orbital = isOrbital ? buildOrbitalSetup(aspect) : null;
  const cache = allocateGridCache(variant, cols, rows, aspect, orbital);
  const moonSpec = createMoonSpec(variant, aspect);

  const probeSc =
    orbital && aspect > 2.6
      ? Math.round(
          (Math.min(aspect * 0.19, orbital.sunX + orbital.sunR + 1.85) / aspect + 0.5) *
            cols -
            0.5,
        )
      : -999;
  const probeSr =
    orbital && aspect > 2.6 ? Math.round((-0.32 + 0.5) * rows - 0.5) : -999;

  for (let r = 0; r < rows; r++) {
    const v = (r + 0.5) / rows;
    const cellPy = v - 0.5;
    const bayerRowOffset = (r & 3) * 4;

    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const u = (c + 0.5) / cols;
      const cellPx = (u - 0.5) * aspect;
      cache.px[idx] = cellPx;
      cache.py[idx] = cellPy;
      cache.bayerScaled[idx] = BAYER_SCALED[bayerRowOffset + (c & 3)];

      if (variant === "polyhedron") continue;

      if (moonSpec && populateCrescentMoonCell(cache, idx, cellPx, cellPy, moonSpec)) {
        continue;
      }
      if (populateActivePlanetsCell(cache, idx, cellPx, cellPy)) {
        continue;
      }
      if (variant === "saturn") {
        if (populateSaturnBodyCell(cache, idx, cellPx, cellPy)) continue;
      } else if (isOrbital && orbital) {
        if (populateOrbitalSunCell(cache, idx, cellPx, cellPy, orbital)) continue;
      } else if (isVault) {
        populateVaultEclipseCell(cache, idx, c, r, cellPx, cellPy);
      }

      populateNebulaAndPinpoints(cache, idx, c, r, cellPx, cellPy, seedOffset);

      if (variant === "saturn") {
        if (aspect > 4.2) {
          applyGalaxyOverlay(cache.bgMode, cache.bgVal, idx, cellPx, cellPy, -2.02, -0.23, 0.26);
        }
        applyCometOverlay(cache.bgMode, cache.bgVal, idx, COSMOS_COMETS, aspect, cellPx, cellPy);
      } else if (isOrbital && orbital) {
        populateOrbitalBgOverlay(
          cache,
          idx,
          c,
          r,
          cellPx,
          cellPy,
          aspect,
          orbital,
          probeSc,
          probeSr,
        );
      } else if (isVault) {
        applyCometOverlay(cache.bgMode, cache.bgVal, idx, VAULT_COMETS, aspect, cellPx, cellPy);
      }
    }
  }

  return cache;
}
