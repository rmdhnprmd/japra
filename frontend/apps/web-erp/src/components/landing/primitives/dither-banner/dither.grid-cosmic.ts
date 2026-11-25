import { cellHash } from "./dither.math";
import { BG_MODE, FG_MODE, PINPOINT_KIND, type GridCache } from "./dither.types";

const SHIP_ANGLE = -0.34; // ~-19.5deg: crisp pixel-aligned diagonal ascent
const SHIP_COS = Math.cos(SHIP_ANGLE);
const SHIP_SIN = Math.sin(SHIP_ANGLE);

const UFO_ANGLE = -0.04; // ~-2.3deg: subtle hover tilt with razor-clean rim light row
const UFO_COS = Math.cos(UFO_ANGLE);
const UFO_SIN = Math.sin(UFO_ANGLE);

const UFO_RIM_LAMPS = [-0.32, -0.16, 0.0, 0.16, 0.32] as const;

/**
 * Full-frame galactic stardust & nebulosity backdrop so there is zero dead empty space,
 * while keeping static dust precomputed in `bgVal` (zero idle GPU/CPU overhead).
 */
export function populateFullGalaxyDust(
  cache: GridCache,
  idx: number,
  c: number,
  r: number,
  cellPx: number,
  cellPy: number,
  seedOffset: number,
  mode: "milkyway" | "ufo",
): void {
  // Multi-frequency cosmic dust rivers that reach all four corners of the banner
  const waveA = Math.sin(cellPx * 1.85 + cellPy * 4.4 + seedOffset * 0.7);
  const waveB = Math.cos(cellPx * 3.6 - cellPy * 5.1 - seedOffset * 0.4);
  const waveC = Math.sin((cellPx * 0.8 + cellPy * 2.1) * 3.1 + 1.2);
  const nebulaField = 0.50 + 0.24 * waveA + 0.16 * waveB + 0.10 * waveC;

  // For UFO mode, add twin sweeping spiral-galaxy arms arching behind the saucer & moon
  let armBoost = 0.0;
  if (mode === "ufo") {
    const arm1Y = -0.14 * cellPx + 0.14 * Math.sin(cellPx * 1.7 + 0.5);
    const arm2Y = 0.15 * cellPx - 0.16 * Math.cos(cellPx * 1.4 - 0.4);
    const p1 = Math.max(0, 1 - Math.abs(cellPy - arm1Y) / 0.30);
    const p2 = Math.max(0, 1 - Math.abs(cellPy - arm2Y) / 0.26);
    armBoost = Math.max(p1 * p1 * 0.48, p2 * p2 * 0.38);
  } else {
    // Gentle outer halo dust veils flanking the Milky Way so corners stay rich with stardust
    const veilY = 0.26 * Math.sin(cellPx * 1.25 + 1.1);
    const pVeil = Math.max(0, 1 - Math.abs(cellPy - veilY) / 0.56);
    armBoost = pVeil * 0.24;
  }

  const dustStrength = Math.min(1.0, nebulaField * 0.72 + armBoost);
  const hCloud = cellHash(c * 7 + 19 + seedOffset * 11, r * 13 + 37);
  const hStar = cellHash(c * 23 + seedOffset * 29, r * 31 + seedOffset * 17);

  let bgDensity = 0.0;
  // Dense layered galactic stardust filling the entire frame
  if (hCloud > 1 - dustStrength * 0.64) {
    bgDensity =
      hCloud > 0.94
        ? 0.76 + armBoost * 0.28
        : hCloud > 0.82
          ? 0.56 + armBoost * 0.24
          : 0.38 + dustStrength * 0.20;
  } else if (hStar > 0.88) {
    // Rich static distant background starfield (zero animation cost)
    bgDensity = hStar > 0.955 ? 0.74 : 0.46;
  }

  // Keep subtle twinkling stars controlled (~1.4% of cells) for minimal idle GPU load
  if (hStar > 0.986) {
    cache.pinpointKind[idx] = PINPOINT_KIND.TWINKLE;
    cache.pinpointPhase[idx] = hStar * 100;
  } else if (mode === "ufo" && armBoost > 0.28 && hCloud > 0.962) {
    cache.fgMode[idx] = FG_MODE.MILKYWAY_SPARKLE;
    cache.fgVal1[idx] = 0.88 + armBoost * 0.42;
    cache.fgVal2[idx] = hCloud * 62.8;
    return;
  }

  if (bgDensity > 0.0) {
    if (cache.bgMode[idx] === BG_MODE.NONE) {
      cache.bgMode[idx] = BG_MODE.MAX;
    }
    cache.bgVal[idx] = Math.max(cache.bgVal[idx], Math.min(1.08, bgDensity));
  }
}

/**
 * Diagonal Milky Way galaxy band with bright galactic core bulge, dark Great Rift dust lane,
 * unresolved star-cloud ridges, and gently shimmering galactic star clusters.
 */
export function populateMilkyWayBgCell(
  cache: GridCache,
  idx: number,
  c: number,
  r: number,
  cellPx: number,
  cellPy: number,
): void {
  // Broad sweeping diagonal galactic plane spanning edge-to-edge
  const spineY = -0.175 * cellPx + 0.045 * Math.sin(cellPx * 1.45 - 0.3);
  const perp = cellPy - spineY;
  const absPerp = Math.abs(perp);

  // Wide lush Milky Way band that fills most of the frame height around the bulge
  const bulgeEnv = Math.exp(-Math.pow(cellPx - 0.14, 2) * 0.42);
  const bandHalfW = 0.28 + 0.14 * bulgeEnv;

  // Bright tilted galactic nucleus slightly right of center
  const cdx = cellPx - 0.16;
  const cdy = cellPy + 0.025;
  const crx = cdx * 0.984 + cdy * 0.175;
  const cry = -cdx * 0.175 + cdy * 0.984;
  const coreDist = Math.hypot(crx / 0.48, cry / 0.18);

  let mwVal = 0.0;

  if (absPerp < bandHalfW) {
    const radial = 1 - absPerp / bandHalfW;
    const ridgeProfile = radial * radial * (3 - 2 * radial);

    // Organic star-cloud mottling (precomputed once on cache build, zero per-frame trig)
    const cloudA = Math.sin(cellPx * 3.6 + cellPy * 5.4 + 0.7);
    const cloudB = Math.cos(cellPx * 6.2 - cellPy * 4.5 - 0.5);
    const cloud = 0.62 + 0.23 * cloudA + 0.15 * cloudB;

    // Signature Great Rift dark dust lane running down the Milky Way spine
    const riftCenter = 0.015 * Math.sin(cellPx * 4.2 + 0.6);
    const riftDist = Math.abs(perp - riftCenter);
    const riftHalfW = 0.042 + 0.012 * Math.sin(cellPx * 2.5 - 0.4);
    const riftCut =
      coreDist > 0.34 && riftDist < riftHalfW
        ? Math.pow(riftDist / riftHalfW, 1.9) * 0.28
        : 1.0;

    const hDust = cellHash(c * 11 + 23, r * 17 + 41);
    const density = ridgeProfile * cloud * riftCut;

    if (density > 0.10) {
      if (hDust > 0.952 && density > 0.34) {
        // Twinkling star cluster embedded in the Milky Way ridge
        cache.fgMode[idx] = FG_MODE.MILKYWAY_SPARKLE;
        cache.fgVal1[idx] = Math.min(1.24, 0.80 + density * 0.46);
        cache.fgVal2[idx] = hDust * 62.8;
        return;
      }
      if (hDust > 1 - density * 0.96) {
        mwVal = 0.46 + density * 0.72;
      }
    }
  }

  // Luminous galactic bulge core
  if (coreDist < 1.0) {
    const coreGlow = Math.pow(1 - coreDist, 1.15);
    const hCore = cellHash(c * 19 + 7, r * 23 + 13);
    if (coreDist < 0.28) {
      mwVal = Math.max(mwVal, 1.26 - coreDist * 0.78);
    } else if (hCore > 0.16 - coreGlow * 0.14) {
      mwVal = Math.max(mwVal, 0.58 + coreGlow * 0.68);
    }
  }

  if (mwVal > 0.0) {
    if (cache.bgMode[idx] === BG_MODE.NONE) {
      cache.bgMode[idx] = BG_MODE.MAX;
    }
    cache.bgVal[idx] = Math.max(cache.bgVal[idx], Math.min(1.28, mwVal));
  }
}

/**
 * Retro-futuristic rocket / spaceship ascending along the Milky Way with ogive nosecone,
 * recessed cockpit porthole, crisp swept delta fins, nozzle bell, and animated thruster plume.
 */
export function populateSpaceshipCell(
  cache: GridCache,
  idx: number,
  cellPx: number,
  cellPy: number,
  shipX: number,
  shipY: number,
  scale: number,
): boolean {
  const dx = cellPx - shipX;
  const dy = cellPy - shipY;
  if (Math.abs(dx) > scale * 1.75 || Math.abs(dy) > scale * 1.25) return false;

  const sx = (dx * SHIP_COS + dy * SHIP_SIN) / scale;
  const sy = (-dx * SHIP_SIN + dy * SHIP_COS) / scale;
  const ay = Math.abs(sy);

  // 1. Animated thruster exhaust plume behind nozzle (sx in [-1.52, -0.68])
  if (sx >= -1.52 && sx < -0.68) {
    const plumeT = (-0.68 - sx) / 0.84;
    const plumeHalfW = 0.21 * (1 - plumeT * 0.78) + 0.03;
    if (ay <= plumeHalfW) {
      cache.fgMode[idx] = FG_MODE.THRUSTER_PLUME;
      cache.fgVal1[idx] = plumeT;
      cache.fgVal2[idx] = ay / Math.max(0.05, plumeHalfW);
      return true;
    }
    if (ay <= plumeHalfW + 0.13 && plumeT < 0.82) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.0;
      return true;
    }
  }

  // 2. Engine nozzle bell (sx in [-0.70, -0.50])
  if (sx >= -0.70 && sx < -0.50) {
    const nozzleHalfW = 0.16 + (-0.50 - sx) * 0.30;
    if (ay <= nozzleHalfW) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = ay > nozzleHalfW - 0.06 ? 1.06 : 0.78;
      return true;
    }
  }

  // 3. Main fuselage + pointed ogive nosecone (sx in [-0.52, +1.12])
  let hullHalfW = -1;
  if (sx >= 0.30 && sx <= 1.12) {
    const t = Math.max(0, (1.12 - sx) / 0.82);
    hullHalfW = 0.29 * Math.pow(t, 0.76);
  } else if (sx >= -0.52 && sx < 0.30) {
    hullHalfW = 0.29 - 0.04 * Math.max(0, -0.10 - sx);
  }

  if (hullHalfW > 0 && ay <= hullHalfW) {
    const dPort = Math.hypot(sx - 0.18, sy);
    if (dPort < 0.13) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = dPort < 0.052 ? 1.24 : 0.14;
      return true;
    }
    if (dPort < 0.175) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 1.26;
      return true;
    }

    if (sx > 0.45 && sx < 0.52) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.48;
      return true;
    }

    const ny = sy / Math.max(0.08, hullHalfW);
    const nx = sx * 0.42;
    const isRim = ay > hullHalfW - 0.07 || sx > 0.90;
    cache.fgMode[idx] = FG_MODE.SHIP_HULL;
    cache.fgBase[idx] = isRim ? 1.22 : 1.04 - ay * 0.26;
    cache.fgNx[idx] = nx * 0.24;
    cache.fgNy[idx] = ny * 0.26;
    cache.fgRimMin[idx] = isRim ? 1.02 : 0.72;
    return true;
  }

  // 4. Swept-back delta tail fins (upper & lower)
  if (sx >= -0.68 && sx <= -0.06 && ay > 0.24) {
    const finSpanT = (-0.06 - sx) / 0.62;
    const finOuter = 0.26 + 0.52 * Math.pow(finSpanT, 0.86);
    const finTrailingCut = -0.68 + Math.max(0, ay - 0.26) * 0.26;
    if (ay <= finOuter && sx >= finTrailingCut) {
      const isFinEdge = ay > finOuter - 0.075 || sx < finTrailingCut + 0.075;
      cache.fgMode[idx] = FG_MODE.SHIP_HULL;
      cache.fgBase[idx] = isFinEdge ? 1.18 : 0.92;
      cache.fgNx[idx] = -0.14;
      cache.fgNy[idx] = (sy >= 0 ? 1 : -1) * 0.22;
      cache.fgRimMin[idx] = isFinEdge ? 0.96 : 0.68;
      return true;
    }
  }

  // 5. Crisp 1-cell negative-space halo so the spaceship pops cleanly over full-galaxy stardust
  const haloHullW =
    sx >= -0.70 && sx <= 1.25
      ? sx >= 0.30
        ? 0.29 * Math.pow(Math.max(0, (1.25 - sx) / 0.95), 0.74) + 0.15
        : 0.44
      : -1;
  const inFinHalo =
    sx >= -0.80 &&
    sx <= 0.08 &&
    ay <= 0.26 + 0.58 * Math.pow(Math.max(0, (0.08 - sx) / 0.88), 0.82) + 0.12;
  if ((haloHullW > 0 && ay <= haloHullW) || inFinHalo) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }

  return false;
}

/**
 * Rich cratered gibbous/full Moon with lunar maria, sunlit limb highlight, and pointer shading.
 */
export function populateFullMoonCell(
  cache: GridCache,
  idx: number,
  cellPx: number,
  cellPy: number,
  moonX: number,
  moonY: number,
  moonR: number,
): boolean {
  const dx = cellPx - moonX;
  const dy = cellPy - moonY;
  const d = Math.hypot(dx, dy);
  if (d >= moonR + 0.038) return false;

  if (d >= moonR) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }

  const nx = dx / moonR;
  const ny = dy / moonR;
  const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));

  const dC1 = Math.hypot(nx + 0.26, ny + 0.18);
  const dC2 = Math.hypot(nx - 0.22, ny - 0.24);
  const dC3 = Math.hypot(nx + 0.08, ny - 0.42);
  const dC4 = Math.hypot(nx - 0.36, ny + 0.22);
  const dMare = Math.hypot((nx + 0.12) / 0.46, (ny + 0.06) / 0.32);

  let base = 1.12 - nz * 0.18;
  if (dMare < 1.0) base -= 0.14;
  if (dC1 < 0.22 || dC2 < 0.18 || dC3 < 0.14 || dC4 < 0.13) {
    base -= 0.28;
  } else if (
    (dC1 >= 0.22 && dC1 < 0.27) ||
    (dC2 >= 0.18 && dC2 < 0.22) ||
    (dC3 >= 0.14 && dC3 < 0.18)
  ) {
    base += 0.14;
  }

  cache.fgMode[idx] = FG_MODE.SHIP_HULL;
  cache.fgBase[idx] = base;
  cache.fgNx[idx] = nx * 0.36;
  cache.fgNy[idx] = ny * 0.36;
  cache.fgRimMin[idx] = d > moonR * 0.86 ? 1.0 : 0.52;
  return true;
}

/**
 * Classic UFO flying saucer with glass cockpit dome, beveled metallic saucer disc,
 * 5 chasing rim lights on a razor-clean belt, lower emitter pod, and animated tractor beam.
 */
export function populateUfoCell(
  cache: GridCache,
  idx: number,
  c: number,
  r: number,
  cellPx: number,
  cellPy: number,
  ufoX: number,
  ufoY: number,
  scale: number,
): boolean {
  const dx = cellPx - ufoX;
  const dy = cellPy - ufoY;
  if (Math.abs(dx) > 0.60 * scale) return false;

  const ux = (dx * UFO_COS + dy * UFO_SIN) / scale;
  const uy = (-dx * UFO_SIN + dy * UFO_COS) / scale;
  const aux = Math.abs(ux);

  const dSaucer = Math.hypot(ux / 0.48, (uy - 0.025) / 0.118);
  const dDome = Math.hypot(ux / 0.215, (uy + 0.055) / 0.165);

  if (dSaucer < 1.0) {
    if (Math.abs(uy - 0.025) < 0.036 && aux < 0.415) {
      for (let li = 0; li < UFO_RIM_LAMPS.length; li++) {
        const ldx = ux - UFO_RIM_LAMPS[li];
        const ldy = uy - 0.025;
        if (ldx * ldx + ldy * ldy < 0.039 * 0.039) {
          cache.fgMode[idx] = FG_MODE.UFO_RIM_LIGHT;
          cache.fgVal1[idx] = li;
          return true;
        }
      }
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.28;
      return true;
    }

    const nx = ux / 0.48;
    const ny = (uy - 0.025) / 0.118;
    const isOuterRim = dSaucer > 0.84;
    cache.fgMode[idx] = FG_MODE.UFO_HULL;
    cache.fgBase[idx] = isOuterRim ? 1.22 : uy < 0.025 ? 1.08 : 0.94;
    cache.fgNx[idx] = nx * 0.26;
    cache.fgNy[idx] = ny * 0.22;
    cache.fgRimMin[idx] = isOuterRim ? 0.98 : 0.66;
    return true;
  }

  if (dDome < 1.0 && uy < 0.02) {
    if (ux < -0.02 && ux > -0.15 && uy < -0.095 && dDome > 0.46 && dDome < 0.86) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 1.28;
      return true;
    }
    if (dDome > 0.80) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 1.16;
      return true;
    }
    cache.fgMode[idx] = FG_MODE.UFO_HULL;
    cache.fgBase[idx] = 0.70;
    cache.fgNx[idx] = (ux / 0.215) * 0.24;
    cache.fgNy[idx] = ((uy + 0.055) / 0.165) * 0.22;
    cache.fgRimMin[idx] = 0.52;
    return true;
  }

  const dPod = Math.hypot(ux / 0.175, (uy - 0.13) / 0.048);
  if (dPod < 1.0 && uy >= 0.095) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = aux < 0.09 ? 1.28 : 0.86;
    return true;
  }

  const dSaucerHalo = Math.hypot(ux / 0.525, (uy - 0.025) / 0.16);
  const dDomeHalo = Math.hypot(ux / 0.255, (uy + 0.055) / 0.205);
  if (dSaucerHalo < 1.0 || (dDomeHalo < 1.0 && uy < 0.02)) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }

  if (uy >= 0.168 && uy <= 0.66) {
    const beamProgress = Math.min(1, (uy - 0.168) / 0.45);
    const beamHalfW = 0.11 + beamProgress * 0.295;
    if (aux <= beamHalfW) {
      const edgeFade = 1 - aux / beamHalfW;
      cache.fgMode[idx] = FG_MODE.UFO_BEAM;
      cache.fgVal1[idx] = beamProgress;
      cache.fgVal2[idx] = edgeFade;
      cache.fgBase[idx] = cellHash(c * 13 + 5, r * 29 + 11);
      return true;
    }
    if (aux <= beamHalfW + 0.036) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.0;
      return true;
    }
  }

  return false;
}
