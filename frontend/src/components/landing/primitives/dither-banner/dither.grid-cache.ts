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
  populateFullGalaxyDust,
  populateFullMoonCell,
  populateMilkyWayBgCell,
  populateSpaceshipCell,
  populateUfoCell,
} from "./dither.grid-cosmic";
import {
  populateOrbitalBgOverlay,
  populateOrbitalSunCell,
  populateSaturnBodyCell,
  populateVaultEclipseCell,
} from "./dither.grid-scenes";
import { BAYER_SCALED } from "./dither.math";
import {
  COSMOS_COMETS,
  MILKYWAY_COMETS,
  UFO_COMETS,
  VAULT_COMETS,
  buildOrbitalSetup,
} from "./dither.presets";
import {
  FG_MODE,
  PINPOINT_KIND,
  VAULT_ECLIPSE_ZONE,
  type DitherBannerVariant,
  type GridCache,
  type OrbitalGridBuffers,
  type OrbitalSetup,
  type VaultGridBuffers,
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
    idleAnimatedCells: new Int32Array(total),
    idleAnimatedCount: 0,
    lightSensitiveCells: new Int32Array(total),
    lightSensitiveCount: 0,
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
  if (variant === "ufo") {
    return {
      x: aspect < 2.5 ? -0.72 : -0.96,
      y: -0.14,
      r: aspect < 2.5 ? 0.16 : 0.195,
      haloMargin: 0.036,
      cutX: 0.44,
      cutY: 0.20,
      cutR: 0.78,
      craters: [
        [0.34, -0.12, 0.17],
        [0.12, 0.36, 0.13],
        [0.48, 0.18, 0.11],
      ],
      dynamicLit: true,
    };
  }
  return null;
}

function populateDynamicCellIndices(cache: GridCache): void {
  const {
    variant,
    total,
    fgMode,
    nebMaxVal,
    pinpointKind,
    starPulseIdx,
    orbital: orb,
    vault: vlt,
    idleAnimatedCells,
    lightSensitiveCells,
  } = cache;

  if (variant === "polyhedron") {
    for (let idx = 0; idx < total; idx++) {
      lightSensitiveCells[idx] = idx;
    }
    cache.idleAnimatedCount = 0;
    cache.lightSensitiveCount = total;
    return;
  }

  let idleCount = 0;
  let lightCount = 0;

  for (let idx = 0; idx < total; idx++) {
    const fg = fgMode[idx];
    let isIdle = false;
    let isLight = false;

    if (fg !== FG_MODE.NONE) {
      if (
        fg === FG_MODE.SUN_PROMINENCE ||
        fg === FG_MODE.SUN_SURFACE ||
        fg === FG_MODE.THRUSTER_PLUME ||
        fg === FG_MODE.UFO_RIM_LIGHT ||
        fg === FG_MODE.UFO_BEAM ||
        fg === FG_MODE.MILKYWAY_SPARKLE
      ) {
        isIdle = true;
      }
      if (
        fg === FG_MODE.PLANET_LIT ||
        fg === FG_MODE.MOON_LIT ||
        fg === FG_MODE.SATURN_BODY ||
        fg === FG_MODE.SATURN_OUTER_RING ||
        fg === FG_MODE.SATURN_INNER_RING ||
        fg === FG_MODE.SUN_SURFACE ||
        fg === FG_MODE.SHIP_HULL ||
        fg === FG_MODE.UFO_HULL
      ) {
        isLight = true;
      }
    } else {
      if (
        pinpointKind[idx] === PINPOINT_KIND.TWINKLE ||
        starPulseIdx[idx] >= 0 ||
        (orb !== null && orb.inCoronaZone[idx] === 1) ||
        (vlt !== null &&
          (vlt.vaultWaveCell[idx] === 1 ||
            vlt.inVaultEclipseZone[idx] === VAULT_ECLIPSE_ZONE.CORONA))
      ) {
        isIdle = true;
      }
      if (
        nebMaxVal[idx] > 0 ||
        (vlt !== null && vlt.inVaultEclipseZone[idx] > 0)
      ) {
        isLight = true;
      }
    }

    if (isIdle) {
      idleAnimatedCells[idleCount++] = idx;
    } else if (isLight) {
      // Strictly disjoint from idleAnimatedCells so hover frames never evaluate a cell twice.
      lightSensitiveCells[lightCount++] = idx;
    }
  }

  cache.idleAnimatedCount = idleCount;
  cache.lightSensitiveCount = lightCount;
}

export function buildGridCache(
  variant: DitherBannerVariant,
  cols: number,
  rows: number,
): GridCache {
  const aspect = Math.max(1.4, cols / Math.max(1, rows));
  const isOrbital = variant === "orbital";
  const isVault = variant === "vault";
  const isMilkyWay = variant === "milkyway";
  const isUfo = variant === "ufo";
  const seedOffset = isOrbital
    ? 7
    : isVault
      ? 13
      : isMilkyWay
        ? 19
        : isUfo
          ? 23
          : 0;
  const orbital = isOrbital ? buildOrbitalSetup(aspect) : null;
  const cache = allocateGridCache(variant, cols, rows, aspect, orbital);
  const moonSpec = createMoonSpec(variant, aspect);

  const shipX = aspect < 2.5 ? -0.36 : -0.62;
  const shipY = 0.06;
  const shipScale = aspect < 2.5 ? 0.27 : 0.34;
  const mwMoonX = aspect < 2.5 ? 0.68 : 1.06;
  const mwMoonY = -0.10;
  const mwMoonR = aspect < 2.5 ? 0.175 : 0.215;

  const ufoX = aspect < 2.5 ? 0.16 : 0.08;
  const ufoY = -0.11;
  const ufoScale = aspect < 2.5 ? 0.84 : 1.0;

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
      if (isMilkyWay) {
        if (populateSpaceshipCell(cache, idx, cellPx, cellPy, shipX, shipY, shipScale)) {
          continue;
        }
        if (populateFullMoonCell(cache, idx, cellPx, cellPy, mwMoonX, mwMoonY, mwMoonR)) {
          continue;
        }
      } else if (isUfo) {
        if (populateUfoCell(cache, idx, c, r, cellPx, cellPy, ufoX, ufoY, ufoScale)) {
          continue;
        }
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

      if (isMilkyWay) {
        populateFullGalaxyDust(cache, idx, c, r, cellPx, cellPy, seedOffset, "milkyway");
        populateMilkyWayBgCell(cache, idx, c, r, cellPx, cellPy);
        if (cache.fgMode[idx] !== FG_MODE.NONE) continue;
        if (aspect > 2.8) {
          applyGalaxyOverlay(
            cache.bgMode,
            cache.bgVal,
            idx,
            cellPx,
            cellPy,
            aspect * 0.39,
            0.25,
            0.22,
          );
          applyGalaxyOverlay(
            cache.bgMode,
            cache.bgVal,
            idx,
            cellPx,
            cellPy,
            -aspect * 0.28,
            -0.30,
            0.18,
          );
        }
        applyCometOverlay(cache.bgMode, cache.bgVal, idx, MILKYWAY_COMETS, aspect, cellPx, cellPy);
        continue;
      }

      if (isUfo) {
        populateFullGalaxyDust(cache, idx, c, r, cellPx, cellPy, seedOffset, "ufo");
        if (cache.fgMode[idx] !== FG_MODE.NONE) continue;
        if (aspect > 2.7) {
          applyGalaxyOverlay(
            cache.bgMode,
            cache.bgVal,
            idx,
            cellPx,
            cellPy,
            aspect * 0.38,
            -0.21,
            0.23,
          );
          applyGalaxyOverlay(
            cache.bgMode,
            cache.bgVal,
            idx,
            cellPx,
            cellPy,
            -aspect * 0.39,
            -0.24,
            0.21,
          );
        }
        applyCometOverlay(cache.bgMode, cache.bgVal, idx, UFO_COMETS, aspect, cellPx, cellPy);
        continue;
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

  populateDynamicCellIndices(cache);
  return cache;
}
