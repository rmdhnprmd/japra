import {
  cellHash,
  planetScratch,
  renderComets,
  samplePlanetGeometry,
  sampleSpiralGalaxy,
} from "./dither.math";
import {
  COSMOS_PLANETS,
  COSMOS_STARS,
  MILKYWAY_PLANETS,
  MILKYWAY_STARS,
  ORBITAL_STARS,
  UFO_PLANETS,
  UFO_STARS,
  VAULT_PLANETS,
  VAULT_STARS,
} from "./dither.presets";
import {
  BG_MODE,
  FG_MODE,
  PINPOINT_KIND,
  type ActivePlanet,
  type CosmosComet,
  type CosmosStar,
  type DitherBannerVariant,
  type GridCache,
  type OrbitalSetup,
} from "./dither.types";

export type CrescentMoonSpec = {
  x: number;
  y: number;
  r: number;
  haloMargin: number;
  cutX: number;
  cutY: number;
  cutR: number;
  craters: readonly (readonly [dx: number, dy: number, r: number])[];
  dynamicLit: boolean;
};

export function collectActivePlanets(
  variant: DitherBannerVariant,
  aspect: number,
  orbital: OrbitalSetup | null,
): ActivePlanet[] {
  const activePlanets: ActivePlanet[] = [];
  if (variant === "saturn") {
    for (let i = 0; i < COSMOS_PLANETS.length; i++) {
      const p = COSMOS_PLANETS[i];
      if (Math.abs(p.x) <= aspect * 0.485) {
        activePlanets.push({ planet: p });
      }
    }
  } else if (variant === "orbital" && orbital) {
    const { sunX, sunY } = orbital;
    for (let i = 0; i < orbital.solarPlanets.length; i++) {
      const p = orbital.solarPlanets[i];
      if (p.x + p.r <= aspect * 0.49) {
        const toSunX = sunX - p.x;
        const toSunY = sunY - p.y;
        const toSunLen = Math.max(0.01, Math.hypot(toSunX, toSunY));
        activePlanets.push({
          planet: p,
          lightDirX: toSunX / toSunLen,
          lightDirY: toSunY / toSunLen,
        });
      }
    }
  } else if (variant === "vault") {
    for (let i = 0; i < VAULT_PLANETS.length; i++) {
      const p = VAULT_PLANETS[i];
      if (Math.abs(p.x) + p.r <= aspect * 0.49) {
        activePlanets.push({ planet: p });
      }
    }
  } else if (variant === "milkyway") {
    for (let i = 0; i < MILKYWAY_PLANETS.length; i++) {
      const p = MILKYWAY_PLANETS[i];
      if (Math.abs(p.x) + p.r <= aspect * 0.485) {
        activePlanets.push({ planet: p });
      }
    }
  } else if (variant === "ufo") {
    for (let i = 0; i < UFO_PLANETS.length; i++) {
      const p = UFO_PLANETS[i];
      if (Math.abs(p.x) + p.r <= aspect * 0.485) {
        activePlanets.push({ planet: p });
      }
    }
  }
  return activePlanets;
}

export function populateStarLookupMaps(
  variant: DitherBannerVariant,
  aspect: number,
  cols: number,
  rows: number,
  starClear: Uint8Array,
  starConstVal: Float32Array,
  starPulseIdx: Int16Array,
  starPulseWeight: Float32Array,
): CosmosStar[] {
  const sourceStars =
    variant === "saturn"
      ? COSMOS_STARS
      : variant === "orbital"
        ? ORBITAL_STARS
        : variant === "vault"
          ? VAULT_STARS
          : variant === "milkyway"
            ? MILKYWAY_STARS
            : variant === "ufo"
              ? UFO_STARS
              : [];
  const activeStars: CosmosStar[] = [];

  const applyPulse = (idx: number, weight: number, starIdx: number) => {
    if (weight > starPulseWeight[idx]) {
      starPulseWeight[idx] = weight;
      starPulseIdx[idx] = starIdx;
    }
  };

  for (let i = 0; i < sourceStars.length; i++) {
    const s = sourceStars[i];
    if (Math.abs(s.x) > aspect * 0.485) continue;
    const starIdx = activeStars.length;
    activeStars.push(s);
    const sc = Math.round((s.x / aspect + 0.5) * cols - 0.5);
    const sr = Math.round((s.y + 0.5) * rows - 0.5);
    const rMin = Math.max(0, sr - 3);
    const rMax = Math.min(rows - 1, sr + 3);
    const cMin = Math.max(0, sc - 3);
    const cMax = Math.min(cols - 1, sc + 3);

    for (let r = rMin; r <= rMax; r++) {
      const dr = Math.abs(r - sr);
      for (let c = cMin; c <= cMax; c++) {
        const dc = Math.abs(c - sc);
        const idx = r * cols + c;
        if (s.kind === "big") {
          if (dc === 0 && dr === 0) {
            starConstVal[idx] = Math.max(starConstVal[idx], 1.35);
          } else if (dc + dr === 1) {
            applyPulse(idx, 1.18, starIdx);
          } else if ((dc === 2 && dr === 0) || (dr === 2 && dc === 0)) {
            applyPulse(idx, 0.90, starIdx);
          } else if (dc === 1 && dr === 1) {
            applyPulse(idx, 0.66, starIdx);
          } else if (dc + dr <= 3) {
            starClear[idx] = 1;
          }
        } else if (s.kind === "med") {
          if (dc === 0 && dr === 0) {
            starConstVal[idx] = Math.max(starConstVal[idx], 1.28);
          } else if (dc + dr === 1) {
            applyPulse(idx, 0.96, starIdx);
          } else if (dc + dr <= 2) {
            starClear[idx] = 1;
          }
        } else if (dc === 0 && dr === 0) {
          applyPulse(idx, 1.04, starIdx);
        } else if (dc + dr === 1) {
          starClear[idx] = 1;
        }
      }
    }
  }
  return activeStars;
}

export function populateCrescentMoonCell(
  cache: GridCache,
  idx: number,
  cellPx: number,
  cellPy: number,
  spec: CrescentMoonSpec,
): boolean {
  const mdx = cellPx - spec.x;
  const mdy = cellPy - spec.y;
  const md = Math.hypot(mdx, mdy);
  if (md >= spec.r + spec.haloMargin) return false;

  if (md >= spec.r) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }

  const dCut = Math.hypot(mdx - spec.r * spec.cutX, mdy + spec.r * spec.cutY);
  if (dCut <= spec.r * spec.cutR) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }

  let inCrater = false;
  for (let i = 0; i < spec.craters.length; i++) {
    const [cx, cy, cr] = spec.craters[i];
    if (Math.hypot(mdx + spec.r * cx, mdy + spec.r * cy) < spec.r * cr) {
      inCrater = true;
      break;
    }
  }

  if (inCrater) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.66;
  } else if (spec.dynamicLit) {
    cache.fgMode[idx] = FG_MODE.MOON_LIT;
    cache.fgVal1[idx] = mdx / spec.r;
    cache.fgVal2[idx] = mdy / spec.r;
  } else {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 1.14;
  }
  return true;
}

export function populateActivePlanetsCell(
  cache: GridCache,
  idx: number,
  cellPx: number,
  cellPy: number,
): boolean {
  const { activePlanets, planetCellIdx } = cache;
  for (let i = 0; i < activePlanets.length; i++) {
    samplePlanetGeometry(activePlanets[i].planet, cellPx, cellPy, planetScratch);
    if (planetScratch.kind === 0) continue;
    if (planetScratch.kind === 1) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = planetScratch.val;
    } else {
      cache.fgMode[idx] = FG_MODE.PLANET_LIT;
      planetCellIdx[idx] = i;
      cache.fgBase[idx] = planetScratch.base;
      cache.fgNx[idx] = planetScratch.nx;
      cache.fgNy[idx] = planetScratch.ny;
      cache.fgRimMin[idx] = planetScratch.rimMin;
    }
    return true;
  }
  return false;
}

export function populateNebulaAndPinpoints(
  cache: GridCache,
  idx: number,
  c: number,
  r: number,
  cellPx: number,
  cellPy: number,
  seedOffset: number,
): void {
  const bandCenter =
    0.08 * Math.sin(cellPx * 0.85 + 0.3 + seedOffset) - 0.04 * cellPx;
  const bandProfile = Math.max(0, 1 - Math.abs(cellPy - bandCenter) / 0.52);
  const hNeb = cellHash(c * 7 + 19 + seedOffset * 11, r * 13 + 37);
  const maxCloud = Math.max(0.08, bandProfile * 0.55 + 0.45);
  if (hNeb > 1 - maxCloud * 0.34) {
    const sinArg = cellPx * 1.35 - cellPy * 3.2 + seedOffset;
    const cosArg = cellPx * 2.6 + cellPy * 4.4;
    cache.nebBandProfile[idx] = bandProfile;
    cache.nebSinA[idx] = Math.sin(sinArg);
    cache.nebCosA[idx] = Math.cos(sinArg);
    cache.nebCosB[idx] = Math.cos(cosArg);
    cache.nebSinB[idx] = Math.sin(cosArg);
    cache.nebMaxVal[idx] = hNeb > 0.94 ? 0.84 : hNeb > 0.86 ? 0.70 : 0.54;
    cache.nebThresh[idx] = 1 - hNeb;
  }

  const h = cellHash(c + seedOffset * 29, r + seedOffset * 17);
  if (h > 0.985) {
    cache.pinpointKind[idx] = PINPOINT_KIND.TWINKLE;
    cache.pinpointPhase[idx] = h * 100;
  } else if (h > 0.955) {
    cache.pinpointKind[idx] = PINPOINT_KIND.STATIC;
  }
}

export function applyCometOverlay(
  bgMode: Uint8Array,
  bgVal: Float32Array,
  idx: number,
  comets: readonly CosmosComet[],
  aspect: number,
  cellPx: number,
  cellPy: number,
): void {
  const cRes = renderComets(comets, aspect, cellPx, cellPy, -1);
  if (cRes < 0) return;
  if (cRes === 1.32 || cRes === 0.0) {
    bgMode[idx] = BG_MODE.SET;
    bgVal[idx] = cRes;
  } else if (bgMode[idx] === BG_MODE.SET) {
    bgVal[idx] = Math.max(bgVal[idx], cRes);
  } else {
    bgMode[idx] = BG_MODE.MAX;
    bgVal[idx] = Math.max(bgVal[idx], cRes);
  }
}

export function applyGalaxyOverlay(
  bgMode: Uint8Array,
  bgVal: Float32Array,
  idx: number,
  cellPx: number,
  cellPy: number,
  gx: number,
  gy: number,
  radius: number,
): void {
  const gVal = sampleSpiralGalaxy(cellPx, cellPy, gx, gy, radius, -1);
  if (gVal < 0) return;
  if (gVal === 0) {
    bgMode[idx] = BG_MODE.SET;
    bgVal[idx] = 0.0;
  } else {
    bgMode[idx] = BG_MODE.MAX;
    bgVal[idx] = gVal;
  }
}

